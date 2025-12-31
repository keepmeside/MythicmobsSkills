// server.js
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, ".env") });

// Validate environment variables
try {
  require("./config/env");
} catch (error) {
  console.error("[Server] Configuration error:", error.message);
  process.exit(1);
}

const express = require("express");
const cors = require("cors");
const { generateMythic } = require("./generator");
const { validateGenerationInput } = require("./validators/generationValidator");
const errorHandler = require("./middleware/errorHandler");
const { setupSecurity } = require("./middleware/security");
const sanitizeInput = require("./middleware/sanitizeInput");
const logger = require("./utils/logger");
const { setupSwagger } = require("./docs/swagger");
const jobQueue = require("./queue");
const cache = require("./cache");
const { rateLimit } = require("./middleware/rateLimit");
const { hasPool } = require("./db/postgres");
const { idempotencyKeyFromPayload } = require("./utils/hashUtils");
const { getMcpStats } = require("./mcp/mcpSecurity");
const { MythicWikiRag } = require("./wikiRag");

const app = express();

// Security middleware (must be first)
setupSecurity(app);

app.use(cors());
app.use(express.json({ limit: "1mb" }));

// Input sanitization (before validation)
app.use(sanitizeInput);

// Request ID middleware
app.use((req, res, next) => {
  req.id = req.headers['x-request-id'] || `req-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  res.setHeader('X-Request-ID', req.id);
  next();
});

const fs = require("fs/promises");

// Initialize MCP Manager on startup
let mcpManager = null;
try {
  mcpManager = require("./mcp/mcpManager");
  (async () => {
    try {
      await mcpManager.initialize();
      logger.info("MCP Manager initialized successfully");
    } catch (error) {
      logger.warn("MCP Manager initialization failed, continuing without MCP", { error: error?.message });
    }
  })();
} catch (error) {
  logger.warn("MCP Manager not available", { error: error?.message });
}

// Phase 3: initialize cache/queue once (Redis-optional)
cache.init().catch(() => {});

// Rate limit the hottest endpoints (Phase 3) - must be registered before routes
const generateLimiter = rateLimit({ keyPrefix: "rl:generate" });
const analyticsLimiter = rateLimit({ keyPrefix: "rl:analytics" });
const mcpStatsLimiter = rateLimit({ keyPrefix: "rl:mcp-stats", windowMs: 60 * 1000, max: 30 });

app.get('/api/mythic/dictionary', async (req, res, next) => {
    try {
        const cached = await cache.get("dictionary:v1");
        if (cached) return res.json(cached);

        const dictPath = path.join(__dirname, 'data', 'dictionary.json');
        const data = await fs.readFile(dictPath, 'utf8');
        const parsed = JSON.parse(data);
        await cache.set("dictionary:v1", parsed, 5 * 60 * 1000); // 5 min
        res.json(parsed);
    } catch (error) {
        logger.warn("Dictionary not found", { error: error.message });
        res.status(404).json({ error: 'Dictionary not found' });
    }
});

app.post("/api/mythic/generate", generateLimiter, validateGenerationInput, async (req, res, next) => {
    try {
        // Phase 3: optional queue (Redis/BullMQ). If Redis not available, runs inline.
        // Pass job context for progress reporting: job.updateProgress({ percent, step })
        await jobQueue.init(async (job) => {
            if (job.name === "generate") {
                const jobContext = {
                    updateProgress: job.updateProgress ? job.updateProgress.bind(job) : async () => {},
                };
                return generateMythic(job.data, jobContext);
            }
            throw new Error(`Unknown job: ${job.name}`);
        }, { runWorkerInProcess: true });

        const prefer = String(req.headers["prefer"] || "").toLowerCase();
        const isAsync = prefer.includes("respond-async") || String(req.query.async || "") === "1";

        const headerKey = req.headers["idempotency-key"] || req.headers["x-idempotency-key"];
        const idemKey = String(headerKey || idempotencyKeyFromPayload(req.validatedBody));
        const jobId = `gen:${idemKey}`;

        if (isAsync && jobQueue.enabled) {
            const enq = await jobQueue.enqueue("generate", req.validatedBody, { jobId, removeOnComplete: false, removeOnFail: false, attempts: 2 });
            return res.status(202).json({
                ok: true,
                jobId: enq.id,
                statusUrl: `/api/jobs/${enq.id}`,
            });
        }

        const result = await jobQueue.run(
            "generate",
            req.validatedBody,
            async () => generateMythic(req.validatedBody),
            { jobId, attempts: 2 }
        );
        logger.withContext({ requestId: req.id }).info("Generation completed", { intent: result.intent, models: result.models });
        res.json(result);
    } catch (err) {
        next(err);
    }
});

// Phase 3: job monitoring endpoints (BullMQ only)
app.get("/api/jobs/:id", async (req, res) => {
  try {
    if (!jobQueue.enabled) {
      return res.status(503).json({ error: "QUEUE_DISABLED", message: "Queue is not enabled (Redis/BullMQ unavailable)." });
    }
    const job = await jobQueue.getJob(req.params.id);
    if (!job) return res.status(404).json({ error: "NOT_FOUND", message: "Job not found" });
    res.json({ ok: true, job });
  } catch (error) {
    logger.withContext({ requestId: req.id }).error("Job status error", { error: error.message });
    res.status(500).json({ error: error.message });
  }
});

app.delete("/api/jobs/:id", async (req, res) => {
  try {
    if (!jobQueue.enabled) {
      return res.status(503).json({ error: "QUEUE_DISABLED", message: "Queue is not enabled (Redis/BullMQ unavailable)." });
    }
    const ok = await jobQueue.cancelJob(req.params.id);
    if (!ok) return res.status(404).json({ error: "NOT_FOUND", message: "Job not found" });
    res.json({ ok: true });
  } catch (error) {
    logger.withContext({ requestId: req.id }).error("Job cancel error", { error: error.message });
    res.status(500).json({ error: error.message });
  }
});

// Phase 3: health endpoints for ops/monitoring
app.get("/api/system/health", async (req, res) => {
  res.json({
    ok: true,
    postgres: { enabled: hasPool, db: "mcp_ai_memory" },
    cache: { redisReady: cache.redisReady },
    queue: jobQueue.status,
    timestamp: Date.now()
  });
});

// MCP usage stats (for UI / debugging only)
app.get("/api/system/mcp-stats", mcpStatsLimiter, (req, res) => {
  try {
    const stats = getMcpStats();
    res.json({
      ok: true,
      stats,
      timestamp: Date.now(),
    });
  } catch (error) {
    logger.withContext({ requestId: req.id }).error("MCP stats error", { error: error.message });
    res.status(500).json({ ok: false, error: error.message });
  }
});

const learningManager = require("./learningManager"); // [NEW]
const analytics = require("./analytics"); // [NEW] Analytics module

// Initialize Analytics on startup
(async () => {
  try {
    await analytics.init();
    logger.info("Analytics initialized successfully");
  } catch (error) {
    logger.warn("Analytics initialization failed", { error: error?.message });
  }
})();

// ============================
// Analytics API Endpoints
// ============================

/**
 * GET /api/analytics/stats
 * Get overall statistics
 * Query params: timeRange (1d, 7d, 30d) - default: 7d
 */
app.get("/api/analytics/stats", analyticsLimiter, async (req, res) => {
  try {
    const timeRange = req.query.timeRange || '7d';
    const cacheKey = `analytics:stats:${timeRange}`;
    const cached = await cache.get(cacheKey);
    if (cached) return res.json(cached);

    const stats = await analytics.getStats(timeRange);
    
    if (!stats) {
      return res.status(500).json({ error: "Failed to retrieve statistics" });
    }

    // Format response
    const response = {
      timeRange,
      totalGenerations: stats.totalGenerations?.count || 0,
      successRate: stats.successRate ? {
        total: stats.successRate.total || 0,
        successful: stats.successRate.successful || 0,
        percentage: stats.successRate.total > 0 
          ? ((stats.successRate.successful / stats.successRate.total) * 100).toFixed(1) 
          : 0
      } : null,
      avgGenerationTime: stats.avgGenerationTime?.avg 
        ? Math.round(stats.avgGenerationTime.avg) 
        : null,
      avgUserScore: stats.avgUserScore?.avg 
        ? parseFloat(stats.avgUserScore.avg.toFixed(1)) 
        : null,
      topModels: stats.topModels || [],
      topSkills: stats.topSkills || [],
      commonErrors: stats.commonErrors || []
    };

    await cache.set(cacheKey, response, 30 * 1000); // 30s
    res.json(response);
  } catch (error) {
    logger.withContext({ requestId: req.id }).error("Analytics stats error", { error: error.message });
    res.status(500).json({ error: error.message });
  }
});

/**
 * GET /api/analytics/generations
 * Get generation history with pagination
 * Query params: 
 *   - limit (default: 50)
 *   - offset (default: 0)
 *   - timeRange (1d, 7d, 30d) - default: 7d
 */
app.get("/api/analytics/generations", analyticsLimiter, async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 50;
    const offset = parseInt(req.query.offset) || 0;
    const timeRange = req.query.timeRange || '7d';
    const cacheKey = `analytics:generations:${timeRange}:${limit}:${offset}`;
    const cached = await cache.get(cacheKey);
    if (cached) return res.json(cached);

    const { total, rows } = await analytics.getGenerations({ limit, offset, timeRange });

    const response = {
      total,
      limit,
      offset,
      data: rows || []
    };
    await cache.set(cacheKey, response, 10 * 1000); // 10s
    res.json(response);
  } catch (error) {
    logger.withContext({ requestId: req.id }).error("Analytics generations error", { error: error.message });
    res.status(500).json({ error: error.message });
  }
});

/**
 * GET /api/analytics/popular-skills
 * Get popular skills
 * Query params: limit (default: 10)
 */
app.get("/api/analytics/popular-skills", analyticsLimiter, async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 10;
    const cacheKey = `analytics:popular-skills:${limit}`;
    const cached = await cache.get(cacheKey);
    if (cached) return res.json(cached);

    const rows = await analytics.query(
      `
      SELECT 
        skill_name, generation_count, avg_user_score, 
        last_generated, first_generated
      FROM popular_skills 
      ORDER BY generation_count DESC, avg_user_score DESC
      LIMIT $1
      `,
      [limit]
    );

    const response = {
      data: rows || []
    };
    await cache.set(cacheKey, response, 60 * 1000); // 60s
    res.json(response);
  } catch (error) {
    logger.withContext({ requestId: req.id }).error("Analytics popular skills error", { error: error.message });
    res.status(500).json({ error: error.message });
  }
});

/**
 * GET /api/analytics/errors
 * Get common errors
 * Query params: 
 *   - limit (default: 10)
 *   - timeRange (1d, 7d, 30d) - default: 7d
 */
app.get("/api/analytics/errors", analyticsLimiter, async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 10;
    const timeRange = req.query.timeRange || '7d';
    const cacheKey = `analytics:errors:${timeRange}:${limit}`;
    const cached = await cache.get(cacheKey);
    if (cached) return res.json(cached);
    
    const days = timeRange === '7d' ? 7 : timeRange === '30d' ? 30 : 1;

    const rows = await analytics.query(
      `
      SELECT 
        error_type, error_message, occurrence_count, skill_name, context, timestamp
      FROM common_errors 
      WHERE timestamp >= (CURRENT_TIMESTAMP - INTERVAL '${days} days')
      ORDER BY occurrence_count DESC, timestamp DESC
      LIMIT $1
      `,
      [limit]
    );

    const response = {
      timeRange,
      data: rows || []
    };
    await cache.set(cacheKey, response, 60 * 1000); // 60s
    res.json(response);
  } catch (error) {
    logger.withContext({ requestId: req.id }).error("Analytics errors error", { error: error.message });
    res.status(500).json({ error: error.message });
  }
});

/**
 * GET /api/analytics/models
 * Get model performance statistics
 * Query params: timeRange (1d, 7d, 30d) - default: 7d
 */
app.get("/api/analytics/models", analyticsLimiter, async (req, res) => {
  try {
    const timeRange = req.query.timeRange || '7d';
    const cacheKey = `analytics:models:${timeRange}`;
    const cached = await cache.get(cacheKey);
    if (cached) return res.json(cached);
    
    const days = timeRange === '7d' ? 7 : timeRange === '30d' ? 30 : 1;

    const rows = await analytics.query(
      `
      SELECT 
        model_used,
        COUNT(*) as request_count,
        AVG(generation_time_ms) as avg_generation_time_ms,
        SUM(CASE WHEN success = 1 THEN 1 ELSE 0 END) * 100.0 / COUNT(*) as success_rate
      FROM skill_generations 
      WHERE timestamp >= (CURRENT_TIMESTAMP - INTERVAL '${days} days')
      GROUP BY model_used
      ORDER BY request_count DESC
      `,
      []
    );

    const formatted = (rows || []).map(row => ({
      model: row.model_used,
      requestCount: Number(row.request_count) || 0,
      avgGenerationTime: row.avg_generation_time_ms 
        ? Math.round(Number(row.avg_generation_time_ms)) 
        : null,
      successRate: row.success_rate 
        ? parseFloat(Number(row.success_rate).toFixed(1)) 
        : null
    }));
    
    const response = {
      timeRange,
      data: formatted
    };
    await cache.set(cacheKey, response, 60 * 1000); // 60s
    res.json(response);
  } catch (error) {
    logger.withContext({ requestId: req.id }).error("Analytics models error", { error: error.message });
    res.status(500).json({ error: error.message });
  }
});

/**
 * POST /api/analytics/feedback
 * Track user feedback for a generation
 * Body: { generationId, userScore, feedbackText?, wasEdited? }
 */
app.post("/api/analytics/feedback", analyticsLimiter, async (req, res) => {
  try {
    const { generationId, userScore, feedbackText, wasEdited } = req.body;

    if (!generationId || userScore === undefined) {
      return res.status(400).json({ 
        error: "Missing required fields: generationId, userScore" 
      });
    }

    await analytics.trackFeedback(
      generationId, 
      userScore, 
      feedbackText || null, 
      wasEdited || false
    );

    // Update popular skills if we have skill name
    const row = await analytics.queryOne(
      `SELECT skill_name FROM skill_generations WHERE id = $1`,
      [generationId]
    );

    if (row && row.skill_name) {
      try {
        await analytics.updatePopularSkills(row.skill_name, userScore);
      } catch (e) {
        logger.warn("Failed to update popular skills", { error: e.message });
      }
    }

    // Best-effort cache invalidation (TTLs are short anyway)
    await Promise.allSettled([
      cache.del("analytics:stats:1d"),
      cache.del("analytics:stats:7d"),
      cache.del("analytics:stats:30d"),
      cache.del("analytics:models:1d"),
      cache.del("analytics:models:7d"),
      cache.del("analytics:models:30d"),
      cache.del("analytics:popular-skills:10"),
      cache.del("analytics:errors:1d:10"),
      cache.del("analytics:errors:7d:10"),
      cache.del("analytics:errors:30d:10"),
    ]);
    
    res.json({ success: true, message: "Feedback tracked successfully" });
  } catch (error) {
    logger.withContext({ requestId: req.id }).error("Analytics feedback error", { error: error.message });
    res.status(500).json({ error: error.message });
  }
});

// [NEW] Review Endpoint
app.post("/api/mythic/review", async (req, res) => {
    try {
        const { skillName, userFeedback, query, generatedYaml, score } = req.body;

        // Use userFeedback directly (extractLearningRule not implemented yet)
        // TODO: Implement extractLearningRule to generalize feedback into learning rules
        let saved = false;
        try {
            await learningManager.init();
            saved = await learningManager.addFeedback({
                skillName,
                userFeedback: userFeedback, // Store user feedback directly
                originalFeedback: userFeedback,
                query,
                generatedYaml,
                score: score || 1 // Default to 1 if not provided (assume negative report if no score)
            });
        } catch (learnErr) {
            logger.withContext({ requestId: req.id }).warn("Learning feedback failed (non-fatal)", { error: learnErr.message });
            saved = false;
        }

        res.json({
            success: true,
            saved,
            message: saved
                ? "Feedback saved. AI will learn from this."
                : "Feedback received but learning storage is currently unavailable.",
        });
    } catch (error) {
        logger.withContext({ requestId: req.id }).error("Review error", { error: error.message });
        res.status(500).json({ error: error.message });
    }
});

// Swagger/OpenAPI documentation (before error handler)
if (process.env.NODE_ENV !== 'production' || process.env.ENABLE_SWAGGER === 'true') {
  setupSwagger(app);
  logger.info("Swagger documentation available at /api-docs");
}

// Error handler middleware (must be last)
app.use(errorHandler);

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
    logger.info(`Server listening on :${PORT}`, {
        routes: [
            "POST /api/mythic/generate",
            "POST /api/mythic/review",
            "GET /api/mythic/dictionary",
            "GET /api/system/health",
            "GET /api/system/mcp-stats",
            "GET /api/analytics/stats",
            "GET /api/analytics/generations",
            "GET /api/analytics/popular-skills",
            "GET /api/analytics/errors",
            "GET /api/analytics/models",
            "POST /api/analytics/feedback"
        ]
    });
});

