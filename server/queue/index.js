/**
 * Queue layer: BullMQ (Redis) with inline fallback.
 * When Redis isn't available, jobs run immediately in-process.
 * Phase 4: Enhanced with structured progress tracking
 */

const logger = require("../utils/logger");
const config = require("../config/env");

let Queue = null;
let Worker = null;
let QueueEvents = null;
let Redis = null;

try {
  ({ Queue, Worker, QueueEvents } = require("bullmq"));
  Redis = require("ioredis");
} catch {
  Queue = null;
  Worker = null;
  QueueEvents = null;
  Redis = null;
}

let enabled = false;
let connection = null;
let queue = null;
let worker = null;
let events = null;
let processFnRef = null;

/**
 * Progress step definitions for generation pipeline
 */
const PROGRESS_STEPS = {
  QUEUED: { step: "queued", percent: 0, message: "Job queued" },
  STARTED: { step: "started", percent: 5, message: "Started processing" },
  PLANNER: { step: "planner", percent: 15, message: "Planning skill structure" },
  RAG_LOOKUP: { step: "rag_lookup", percent: 30, message: "Retrieving wiki context" },
  REFINER: { step: "refiner", percent: 45, message: "Refining prompt" },
  SKILL_GEN: { step: "skill_generation", percent: 60, message: "Generating skill YAML" },
  MOB_GEN: { step: "mob_generation", percent: 75, message: "Generating mob YAML" },
  VALIDATION: { step: "validation", percent: 85, message: "Validating output" },
  AUTOFIX: { step: "autofix", percent: 90, message: "Applying auto-fixes" },
  LEARNING: { step: "learning", percent: 95, message: "Updating learning context" },
  COMPLETE: { step: "complete", percent: 100, message: "Complete" },
};

/**
 * Default backoff configuration for retries
 */
const DEFAULT_BACKOFF = {
  type: "exponential",
  delay: 1000, // 1 second initial delay
};

async function init(processFn, opts = {}) {
  if (!Queue || !Redis) return false;
  if (enabled) return true;

  try {
    processFnRef = processFn;
    connection = new Redis(config.REDIS_URL, {
      maxRetriesPerRequest: 1,
      retryStrategy: (times) => {
        if (times > 3) return null;
        return Math.min(times * 200, 1000);
      },
    });

    connection.on("error", (err) => {
      logger.warn("Queue Redis error", { error: err?.message });
    });

    queue = new Queue("mythicmobs-jobs", { connection });
    events = new QueueEvents("mythicmobs-jobs", { connection });

    const runWorkerInProcess =
      typeof opts.runWorkerInProcess === "boolean"
        ? opts.runWorkerInProcess
        : ["1", "true"].includes(String(config.QUEUE_RUN_WORKER_IN_PROCESS).toLowerCase());

    if (runWorkerInProcess) {
      worker = new Worker("mythicmobs-jobs", processFn, {
        connection,
        concurrency: Number(config.QUEUE_CONCURRENCY) || 2,
      });

      worker.on("failed", (job, err) => {
        logger.error("Job failed", { jobId: job?.id, error: err?.message });
      });

      worker.on("completed", (job) => {
        logger.debug("Job completed", { jobId: job?.id });
      });
    }

    enabled = true;
    logger.info("Queue enabled (BullMQ + Redis)");
    return true;
  } catch (e) {
    enabled = false;
    logger.warn("Queue not available; using inline execution", { error: e?.message || String(e) });
    return false;
  }
}

/**
 * Create a structured progress updater for a job
 * @param {import('bullmq').Job} job 
 * @returns {function(keyof typeof PROGRESS_STEPS, object?): Promise<void>}
 */
function createProgressUpdater(job) {
  return async (stepKey, additionalData = {}) => {
    const stepInfo = PROGRESS_STEPS[stepKey] || { step: stepKey, percent: 50, message: stepKey };
    const progressData = {
      ...stepInfo,
      ...additionalData,
      timestamp: Date.now(),
    };

    if (job && typeof job.updateProgress === "function") {
      await job.updateProgress(progressData);
    }

    return progressData;
  };
}

/**
 * Run a named job. If queue enabled, enqueue and wait for completion.
 * Otherwise run inline.
 */
async function run(name, data, inlineFn, opts = {}) {
  if (!enabled || !queue) {
    return inlineFn();
  }

  const job = await queue.add(name, data, {
    jobId: opts.jobId,
    removeOnComplete: true,
    removeOnFail: true,
    attempts: Number(opts.attempts) || 3,
    backoff: opts.backoff || DEFAULT_BACKOFF,
    priority: typeof opts.priority === "number" ? opts.priority : undefined,
  });

  return job.waitUntilFinished(events);
}

/**
 * Enqueue a job and return its id (does not wait for completion).
 */
async function enqueue(name, data, opts = {}) {
  if (!enabled || !queue) {
    // inline fallback: execute immediately and return a pseudo job id
    if (!processFnRef) throw new Error("Queue not initialized");
    const startedAt = Date.now();
    const id = `inline-${startedAt}-${Math.random().toString(36).slice(2, 9)}`;

    // Create mock progress function for inline execution
    let lastProgress = PROGRESS_STEPS.QUEUED;
    const progressFn = async (stepKey, additionalData = {}) => {
      const stepInfo = PROGRESS_STEPS[stepKey] || { step: stepKey, percent: 50, message: stepKey };
      lastProgress = { ...stepInfo, ...additionalData, timestamp: Date.now() };
      return lastProgress;
    };

    const result = await processFnRef({ name, data, id, progress: progressFn, updateProgress: progressFn });
    return { id, inline: true, result, progress: lastProgress };
  }

  const job = await queue.add(name, data, {
    jobId: opts.jobId,
    removeOnComplete: opts.removeOnComplete ?? false,
    removeOnFail: opts.removeOnFail ?? false,
    attempts: Number(opts.attempts) || 3,
    backoff: opts.backoff || DEFAULT_BACKOFF,
    priority: typeof opts.priority === "number" ? opts.priority : undefined,
  });

  return { id: job.id, inline: false };
}

async function getJob(id) {
  if (!enabled || !queue) return null;
  const job = await queue.getJob(id);
  if (!job) return null;
  const state = await job.getState();

  // Parse progress if it's a structured object
  let progress = job.progress;
  if (typeof progress === "object" && progress !== null) {
    // Already structured
  } else if (typeof progress === "number") {
    // Convert number to structured object
    progress = { percent: progress, step: "processing", message: `${progress}% complete` };
  }

  return {
    id: job.id,
    name: job.name,
    state,
    progress,
    attemptsMade: job.attemptsMade,
    timestamp: job.timestamp,
    processedOn: job.processedOn,
    finishedOn: job.finishedOn,
    returnvalue: job.returnvalue,
    failedReason: job.failedReason,
    stacktrace: job.stacktrace,
  };
}

async function cancelJob(id) {
  if (!enabled || !queue) return false;
  const job = await queue.getJob(id);
  if (!job) return false;
  // remove will also delete from redis; it won't stop a currently running job
  await job.remove();
  return true;
}

/**
 * Get queue statistics
 * @returns {Promise<{waiting: number, active: number, completed: number, failed: number, delayed: number}>}
 */
async function getQueueStats() {
  if (!enabled || !queue) {
    return { waiting: 0, active: 0, completed: 0, failed: 0, delayed: 0 };
  }

  try {
    const [waiting, active, completed, failed, delayed] = await Promise.all([
      queue.getWaitingCount(),
      queue.getActiveCount(),
      queue.getCompletedCount(),
      queue.getFailedCount(),
      queue.getDelayedCount(),
    ]);

    return { waiting, active, completed, failed, delayed };
  } catch (err) {
    logger.warn("Failed to get queue stats", { error: err?.message });
    return { waiting: -1, active: -1, completed: -1, failed: -1, delayed: -1 };
  }
}

/**
 * Close queue and worker connections
 */
async function close() {
  if (worker) {
    await worker.close();
    worker = null;
  }
  if (events) {
    await events.close();
    events = null;
  }
  if (queue) {
    await queue.close();
    queue = null;
  }
  if (connection) {
    await connection.quit();
    connection = null;
  }
  enabled = false;
  logger.info("Queue closed");
}

module.exports = {
  init,
  run,
  enqueue,
  getJob,
  cancelJob,
  getQueueStats,
  close,
  createProgressUpdater,
  PROGRESS_STEPS,
  get status() {
    return {
      enabled,
      redisUrl: config.REDIS_URL,
      workerInProcess: Boolean(worker),
    };
  },
  get enabled() {
    return enabled;
  },
};
