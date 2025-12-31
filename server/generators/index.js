/**
 * Main generator orchestrator
 * 
 * @module generators
 */

const ExecutionTracer = require("./executionTracer");
const ModelRouter = require("./modelRouter");
const Planner = require("./planner");
const Refiner = require("./refiner");
const SkillGenerator = require("./skillGenerator");
const MobGenerator = require("./mobGenerator");

const { BASE_RAG_QUERIES, ADVANCED_RAG_QUERIES, MECHANIC_RAG_QUERIES } = require("../constants/ragQueries");
const { estimateComplexityScore } = require("../utils/complexityEstimator");
const { normalizeInput } = require("../utils/inputNormalizer");
const { extractMobRefsFromSkill, filterMobYamlByRefs } = require("../utils/mobUtils");
const { brandSkillYaml, brandMobYaml } = require("../utils/branding");
const logger = require("../utils/logger");
const cache = require("../cache");
const config = require("../config/env");
const { idempotencyKeyFromPayload } = require("../utils/hashUtils");
const { withTimeout, retryAsync } = require("../utils/retryUtils");

/**
 * Main generation function - orchestrates the entire pipeline
 * @param {Object} payload - Generation payload
 * @param {Object} dependencies - Dependencies (openai, prompts, wikiRag, etc.)
 * @param {Object} [jobContext] - Optional BullMQ job context for progress reporting
 * @param {Function} [jobContext.updateProgress] - Function to call job.updateProgress(percent)
 * @returns {Promise<Object>} Generation result
 */
async function generateMythic(payload, dependencies, jobContext = {}) {
  const {
    openai,
    prompts,
    wikiRag,
    learningManager,
    githubExamples,
    analytics,
    mcpEvaluator,
    autoFixEngine,
    detectAssumptions,
    callChat,
    ensureEvaluatorConnected
  } = dependencies;

  // Helper to report progress (no-op if not in queue context)
  const reportProgress = async (percent, step) => {
    if (typeof jobContext.updateProgress === "function") {
      try {
        await jobContext.updateProgress({ percent, step });
      } catch {
        // ignore progress update errors
      }
    }
  };

  const tracer = new ExecutionTracer();
  const startTime = Date.now();
  let generationId = null;
  let modelUsed = null;
  let success = false;
  let validationPassed = false;
  let errorMessage = null;

  // Initialize analytics
  try {
    await analytics.init();
  } catch (error) {
    logger.warn("Analytics init failed", { error: error.message });
  }

  const debug_info = {
    llm_input: {},
    mcp_context: {
      knowledge: { server: "wikiRag", results: [] },
      evaluator: { server: "local-mcp-evaluator", issues: [] },
    },
    derived_memory: { memory_matches: [] },
    execution_steps: [],
  };

  // Step 1: Normalize input
  tracer.start("input_processing", "Processing Input Parameters", "system");
  const input = normalizeInput(payload);
  tracer.complete("input_processing");
  await reportProgress(5, "input_processing");

  // Phase 3: deep caching/dedupe for identical requests (Redis optional)
  await cache.init().catch(() => {});
  const idemKey = idempotencyKeyFromPayload({ payload: input, qualityMode: input.qualityMode });
  const finalCacheKey = `gen:result:v1:${idemKey}`;
  const cachedFinal = await cache.get(finalCacheKey);
  if (cachedFinal) {
    return { ...cachedFinal, debug_info: { ...(cachedFinal.debug_info || {}), cache: { hit: true, key: finalCacheKey } } };
  }

  const complexity = estimateComplexityScore(input);
  const router = new ModelRouter(openai);
  const modelsUsed = {};

  // Initialize services
  await learningManager.init();

  try {
    await githubExamples.init();
  } catch (error) {
    logger.warn("GitHub examples init failed", { error: error.message });
  }

  await ensureEvaluatorConnected();

  // Step 2: Planner
  tracer.start("planner", "Planning Intent & RAG Queries", "llm");
  const planner = new Planner(openai, prompts, callChat, router);
  const plannerCacheKey = `gen:planner:v1:${idemKey}`;
  let planResult = await cache.get(plannerCacheKey);
  if (!planResult) {
    planResult = await planner.plan(input, complexity, input.qualityMode);
    await cache.set(plannerCacheKey, planResult, 10 * 60 * 1000);
  }
  const { intent, ragQueries, plan, model: plannerModel } = planResult;
  modelsUsed.planner = plannerModel;
  tracer.complete("planner");
  await reportProgress(15, "planner");

  // Step 3: RAG (Wiki) & Memory Lookup
  tracer.start("rag_lookup", "RAG (Wiki) & Memory Lookup", "system", "mcp_context.knowledge");

  try {
    if (input.rag.refreshWiki) await wikiRag.refresh();
    else await wikiRag.init();
  } catch (e) {
    logger.warn("wikiRag init/refresh failed", { error: e?.message || String(e) });
  }

  // Phase 4: Detect advanced features and include appropriate RAG queries
  const inputText = `${input.freeform || ""} ${input.mechanic_input || ""} ${input.effect_input || ""}`.toLowerCase();
  const needsAdvanced =
    complexity > 500 ||
    /metaskill|skill\s*chain|ontick|onhit|onend|aura|totem|summon|minion/i.test(inputText) ||
    ragQueries.some((q) => /metaskill|chain|aura|totem|summon/i.test(q));

  // Build query list with optional advanced queries
  let allQueries = [...BASE_RAG_QUERIES, ...ragQueries];
  if (needsAdvanced) {
    allQueries = [...allQueries, ...ADVANCED_RAG_QUERIES];
    // Add mechanic-specific queries based on detected keywords
    if (/projectile|missile/i.test(inputText)) allQueries.push(...(MECHANIC_RAG_QUERIES.projectile || []));
    if (/aura/i.test(inputText)) allQueries.push(...(MECHANIC_RAG_QUERIES.aura || []));
    if (/totem/i.test(inputText)) allQueries.push(...(MECHANIC_RAG_QUERIES.totem || []));
    if (/summon|minion/i.test(inputText)) allQueries.push(...(MECHANIC_RAG_QUERIES.summon || []));
    if (/metaskill|skill\s*chain|skill\{/i.test(inputText)) allQueries.push(...(MECHANIC_RAG_QUERIES.metaskill || []));
    if (/skilltree/i.test(inputText)) allQueries.push(...(MECHANIC_RAG_QUERIES.skilltree || []));
  }
  const finalQueries = [...new Set(allQueries.filter(Boolean))];

  const ragKey = `gen:rag:v1:${idempotencyKeyFromPayload({
    queries: finalQueries,
    topK: input.rag.topK,
    maxCharsPerDoc: input.rag.maxCharsPerDoc,
    maxTotalChars: input.rag.maxTotalChars,
  })}`;
  let ragHit = input.rag.refreshWiki ? null : await cache.get(ragKey);
  if (!ragHit) {
    ragHit = await retryAsync(
      () =>
        withTimeout(
          wikiRag.retrieve({
            queries: finalQueries,
            topK: input.rag.topK,
            maxCharsPerDoc: input.rag.maxCharsPerDoc,
            maxTotalChars: input.rag.maxTotalChars,
            useCache: !input.rag.refreshWiki,
          }),
          config.RAG_TIMEOUT_MS,
          "RAG(retrieve)"
        ),
      { attempts: config.RAG_MAX_ATTEMPTS, label: "RAG(retrieve)" }
    );
    if (!input.rag.refreshWiki) await cache.set(ragKey, ragHit, 10 * 60 * 1000);
  }

  const wikiContext = ragHit?.context || "";
  const wikiSources = ragHit?.sources || [];
  
  // Log RAG results for debugging
  logger.info("[WikiRag] RAG retrieval result", {
    hasRagHit: !!ragHit,
    contextLength: wikiContext?.length || 0,
    sourcesCount: wikiSources?.length || 0,
    sources: wikiSources?.slice(0, 3).map(s => ({ title: s.title, path: s.path, score: s.score }))
  });
  
  debug_info.mcp_context.knowledge.results = wikiSources;

  // Memory retrieval (semantic)
  const searchQuery = `${input.freeform || ""} ${input.skill_name || ""} ${input.mechanic_input || ""}`.trim();
  const mem = await learningManager.retrieveContext(searchQuery);
  const mistakes = mem?.mistakes || [];
  let examples = mem?.examples || [];

  // Fetch GitHub examples if available
  try {
    await githubExamples.init();
    const githubResults = await githubExamples.searchSkillExamples(searchQuery, {
      limit: 3,
      fileExtensions: [".yml", ".yaml"]
    });

    const githubSkillExamples = [];
    for (const result of githubResults) {
      const skills = githubExamples.extractSkills(result.content);
      for (const skill of skills.slice(0, 2)) {
        if (skill.trim().length > 50) {
          githubSkillExamples.push(skill.trim());
        }
      }
    }

    if (githubSkillExamples.length > 0) {
      examples = [...examples, ...githubSkillExamples];
      logger.info(`Added ${githubSkillExamples.length} GitHub examples`);
    }
  } catch (error) {
    logger.warn("GitHub examples fetch failed", { error: error.message });
  }

  const learningBlocks = learningManager.buildLearningBlocks ? 
    learningManager.buildLearningBlocks(mistakes, examples) :
    { systemAppendix: "", userAppendix: "", refinerAppendix: "" };
  debug_info.derived_memory.memory_matches = mistakes.length + examples.length;

  tracer.complete("rag_lookup");
  await reportProgress(30, "rag_lookup");

  // Initialize outputs
  const outputs = {
    skillYaml: "",
    mobYaml: "",
    yamlOriginal: "",
    yamlFixed: "",
    fixReport: null,
    evaluation: null,
    assumptions: [],
  };
  const warnings = [];

  // Step 4: Skill Generation (if needed)
  if (intent === "skill" || intent === "both") {
    tracer.start("refiner", "Refining Skill Architecture", "llm", "llm_input.refiner");
    const refiner = new Refiner(openai, prompts, callChat, router);
    const refinerKey = `gen:refiner:v1:${idemKey}`;
    let refinedPrompt = await cache.get(refinerKey);
    if (!refinedPrompt) {
      refinedPrompt = await refiner.refine(input, plan, wikiContext, learningBlocks, complexity, input.qualityMode);
      await cache.set(refinerKey, refinedPrompt, 10 * 60 * 1000);
    }
    const refinerModel = await router.choose("refiner", complexity, input.qualityMode);
    modelsUsed.refiner = refinerModel;
    tracer.complete("refiner");
    await reportProgress(40, "refiner");

    const skillGen = new SkillGenerator(
      openai,
      prompts,
      callChat,
      router,
      mcpEvaluator,
      autoFixEngine,
      detectAssumptions
    );

    const skillResult = await skillGen.generate({
      input,
      plan,
      refinedPrompt,
      wikiContext,
      learningBlocks,
      complexity,
      qualityMode: input.qualityMode,
      tracer,
      debug_info,
      warnings,
      outputs
    });

    outputs.skillYaml = skillResult.skillYaml;
    outputs.mobYaml = skillResult.mobYaml || outputs.mobYaml;
    outputs.yamlOriginal = skillResult.yamlOriginal;
    outputs.yamlFixed = skillResult.yamlFixed;
    outputs.fixReport = skillResult.fixReport;
    outputs.evaluation = skillResult.evaluation;
    outputs.assumptions = skillResult.assumptions;
    modelsUsed.skill = skillResult.model;
    await reportProgress(70, "skill_generation");
  }

  // Step 5: Mob Generation (if needed)
  if (intent === "mob" || intent === "both") {
    const mobGen = new MobGenerator(openai, prompts, callChat, router);
    const mobYaml = await mobGen.generate({
      input,
      wikiContext,
      complexity,
      qualityMode: input.qualityMode,
      tracer,
      debug_info,
      existingMobYaml: outputs.mobYaml
    });
    outputs.mobYaml = mobYaml;
    await reportProgress(85, "mob_generation");
  }

  // Final Mob filtering (keep only referenced mobs if we have a skill)
  if (outputs.yamlFixed && outputs.mobYaml) {
    const refs = extractMobRefsFromSkill(outputs.yamlFixed);
    outputs.mobYaml = filterMobYamlByRefs(outputs.mobYaml, refs);
  }

  // Branding Injection
  const hasMob = outputs.mobYaml && outputs.mobYaml.trim().length > 0;
  outputs.skillYaml = brandSkillYaml(outputs.skillYaml, hasMob);
  outputs.mobYaml = hasMob ? brandMobYaml(outputs.mobYaml) : "";

  debug_info.execution_steps = tracer.getSteps ? tracer.getSteps() : tracer.getTrace();

  // Track analytics
  const generationTime = Date.now() - startTime;
  const skillName = input.skill_name || input.freeform || "unknown";
  modelUsed = Object.keys(modelsUsed)[0] || "unknown";
  success = !!(outputs.skillYaml || outputs.mobYaml);
  validationPassed = !warnings || warnings.length === 0;

  try {
    generationId = await analytics.trackGeneration({
      skill_name: skillName,
      user_input: input.freeform || JSON.stringify(input),
      model_used: modelUsed,
      success: success,
      validation_passed: validationPassed,
      generation_time_ms: generationTime,
      retry_count: 0,
      error_message: errorMessage,
      skill_yaml: outputs.skillYaml ? outputs.skillYaml.substring(0, 1000) : null
    });

    if (success && input.skill_name) {
      await analytics.updatePopularSkills(input.skill_name);
    }
  } catch (error) {
    logger.warn("Analytics tracking failed", { error: error.message });
  }

  // Log wikiSources for debugging
  logger.info("[WikiRag] wikiSources count", { 
    count: wikiSources?.length || 0,
    sample: wikiSources?.slice(0, 2).map(s => ({ title: s.title, path: s.path, score: s.score }))
  });

  const response = {
    intent,
    models: modelsUsed,
    wikiSources,
    outputs,
    warnings,
    assumptions: outputs.assumptions || [],
    debug_info,
    analytics: {
      generation_id: generationId,
      generation_time_ms: generationTime
    }
  };

  // Cache final response for short TTL to dedupe repeated requests (do not cache if user requested wiki refresh)
  if (!input.rag.refreshWiki) {
    await cache.set(finalCacheKey, response, 10 * 60 * 1000);
  }

  await reportProgress(100, "complete");
  return response;
}

module.exports = {
  generateMythic,
  ExecutionTracer,
  ModelRouter,
  Planner,
  Refiner,
  SkillGenerator,
  MobGenerator
};

