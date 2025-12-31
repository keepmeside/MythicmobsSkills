"use strict";

const OpenAI = require("openai");
const path = require("path");

const { MythicWikiRag } = require("./wikiRag");
const autoFixEngine = require("./api/autoFixEngine");
const { detectAssumptions } = require("./assumptionManager");
const learningManager = require("./learningManager");
const githubExamples = require("./githubExamples");
const analytics = require("./analytics");
const McpGenericClient = require("./mcp/mcpClient");
const prompts = require("./prompts");

// Import constants
const { DEFAULT_MODEL, MODEL_PRIORITIES, MODEL_CACHE_TTL_MS } = require("./constants/models");
const { BASE_RAG_QUERIES } = require("./constants/ragQueries");
const { DEFAULT_VALUES } = require("./constants/defaults");

// Import error classes
const { ConfigurationError, LLMError, RAGError } = require("./errors/GeneratorError");

// Import logger
const logger = require("./utils/logger");
const config = require("./config/env");
const generators = require("./generators");
const { withTimeout, retryAsync } = require("./utils/retryUtils");

// ============================
// Config
// ============================
// Note: Environment validation is done in server.js via config/env.js
// This is a fallback check for direct usage
const BASE_URL = process.env.TROLLLLM_BASE_URL || "https://chat.trollllm.xyz/v1";
const API_KEY =
  process.env.TROLLLLM_API_KEY ||
  process.env.ANTHROPIC_API_KEY ||
  process.env.OPENAI_API_KEY;

if (!API_KEY) {
  throw new ConfigurationError(
    "Missing API key. Set TROLLLLM_API_KEY (recommended) or ANTHROPIC_API_KEY / OPENAI_API_KEY."
  );
}

const openai = new OpenAI({
  apiKey: API_KEY,
  baseURL: BASE_URL,
  defaultHeaders: {
    "User-Agent":
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    Origin: "https://chat.trollllm.xyz",
    Referer: "https://chat.trollllm.xyz/",
  },
});

// ============================
// Utilities
// ============================
function stripCodeFences(text) {
  if (!text) return "";
  let t = String(text);

  // remove leading fence: ```yaml / ``` / ```anything
  t = t.replace(/^\s*```[a-zA-Z0-9_-]*\s*\n?/i, "");
  // remove trailing fence
  t = t.replace(/\n?\s*```\s*$/i, "");
  // if model inserted multiple fences, remove residual standalone fences
  t = t.replace(/^\s*```\s*$/gim, "");

  return t.trim();
}

function safeJsonExtract(text) {
  const s = String(text || "");
  const firstBrace = s.indexOf("{");
  const lastBrace = s.lastIndexOf("}");
  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) return null;
  const candidate = s.slice(firstBrace, lastBrace + 1);
  try {
    return JSON.parse(candidate);
  } catch {
    return null;
  }
}

function normNone(x) {
  if (x == null) return "";
  const s = String(x).trim();
  if (!s) return "";
  if (/^(none|null|no|n\/a)$/i.test(s)) return "";
  return s;
}

function estimateComplexityScore(obj) {
  const s = JSON.stringify(obj || {});
  return s.length;
}

function truncateForDebug(text, maxChars = DEFAULT_VALUES.TRUNCATE_DEBUG_CHARS) {
  const t = String(text || "");
  if (t.length <= maxChars) return t;
  return t.slice(0, maxChars) + "\n...(truncated)";
}

async function callChat({
  model,
  system,
  user,
  temperature = DEFAULT_VALUES.TEMPERATURE.DEFAULT,
  max_tokens = DEFAULT_VALUES.MAX_TOKENS,
  timeoutMs = config.LLM_TIMEOUT_MS,
}) {
  try {
    const attemptCount = Number(config.LLM_MAX_ATTEMPTS) || 2;

    const resp = await retryAsync(
      async () =>
        withTimeout(
          openai.chat.completions.create({
            model,
            messages: [
              { role: "system", content: system },
              { role: "user", content: user },
            ],
            temperature,
            max_tokens,
          }),
          timeoutMs,
          `LLM(${model})`
        ),
      { attempts: attemptCount, label: `LLM(${model})` }
    );

    const content = resp?.choices?.[0]?.message?.content || "";
    return stripCodeFences(content);
  } catch (e) {
    logger.error("callChat failed", {
      model,
      error: e?.message || String(e),
      code: e?.code,
      status: e?.status || e?.statusCode,
      stack: e?.stack,
    });
    throw new LLMError(e?.message || "LLM API call failed", model, { originalError: e?.message, code: e?.code });
  }
}

// Remove “Skills/xxx.yml”, “Mobs/xxx.yml”, “xxx.yml:” headers that LLM sometimes prints
function stripFilenameHeaders(yamlText) {
  let t = String(yamlText || "");

  // Common cases: Skills/FireStorm.yml, Mobs/Marker.yml, FireStorm.yml, FireStorm.yml:
  t = t.replace(/^\s*(?:[\w\-\s]+\/)?[\w\-\s]+\.ya?ml:?\s*$/gim, "");

  // Also remove explicit “Skills/” or “Mobs/” prefix lines even if weird spacing
  t = t.replace(/^\s*(Skills|Mobs)\s*\/\s*[\w\-\s]+\.ya?ml:?\s*$/gim, "");

  return t.trim();
}

// If the model wraps everything inside a root "Skills:" key, unwrap safely
function unwrapRootSkillsKey(yamlText) {
  const raw = String(yamlText || "");
  const lines = raw.split("\n");

  // Find first non-empty, non-comment line
  const firstIdx = lines.findIndex((l) => {
    const t = l.trim();
    return t.length > 0 && !t.startsWith("#");
  });
  if (firstIdx === -1) return raw;

  if (!/^Skills:\s*$/i.test(lines[firstIdx].trim())) return raw;

  // Remove that line; then unindent the rest by minimum indentation observed
  const after = lines.slice(firstIdx + 1);
  const indentCandidates = after
    .map((l) => {
      const t = l.trim();
      if (!t || t.startsWith("#")) return null;
      const m = l.match(/^(\s+)/);
      return m ? m[1].length : 0;
    })
    .filter((n) => typeof n === "number" && n > 0);

  const minIndent = indentCandidates.length ? Math.min(...indentCandidates) : 2;

  const unindented = after.map((l) => {
    if (!l.trim()) return l;
    if (l.startsWith(" ".repeat(minIndent))) return l.slice(minIndent);
    // fallback: remove up to 4 spaces
    return l.replace(/^ {2,4}/, "");
  });

  return unindented.join("\n").trim();
}

function sanitizeYamlCandidate(text) {
  let t = stripCodeFences(text);
  t = stripFilenameHeaders(t);
  t = unwrapRootSkillsKey(t);
  return t.trim();
}

// ============================
// Domain Separation (Skill vs Mob) — robust heuristic
// ============================
function splitSkillAndMobYaml(yamlStr) {
  const skills = [];
  const mobs = [];

  const seenSkillKeys = new Set();
  const seenMobKeys = new Set();

  const lines = String(yamlStr || "").split("\n");

  let currentBlock = [];
  let currentKey = null;

  const isRootKeyLine = (line) => {
    if (!line) return null;
    if (line.startsWith(" ") || line.startsWith("-") || line.startsWith("#")) return null;
    const m = line.match(/^([A-Za-z0-9_-]+):\s*$/);
    return m ? m[1] : null;
  };

  const classifyBlock = (blockStr) => {
    // MOB indicators (indent 2 typical)
    let mobScore = 0;
    if (/^\s{2}Type:\s+/m.test(blockStr)) mobScore += 10;
    if (/^\s{2}Options:\s*$/m.test(blockStr)) mobScore += 5;
    if (/^\s{2}Display:\s+/m.test(blockStr)) mobScore += 3;
    if (/^\s{2}Health:\s+/m.test(blockStr)) mobScore += 3;
    if (/^\s{2}Damage:\s+/m.test(blockStr)) mobScore += 3;
    if (/^\s{2}AIGoalSelectors:\s*$/m.test(blockStr)) mobScore += 2;
    if (/^\s{2}AITargetSelectors:\s*$/m.test(blockStr)) mobScore += 2;

    // SKILL indicators
    let skillScore = 0;
    if (/^\s{2}Skills:\s*$/m.test(blockStr)) skillScore += 8;
    if (/^\s{2}Cooldown:\s+/m.test(blockStr)) skillScore += 5;
    if (/^\s{2}Conditions:\s*$/m.test(blockStr)) skillScore += 4;
    if (/^\s{2}TargetConditions:\s*$/m.test(blockStr)) skillScore += 3;
    if (/^\s{2}Triggers:\s*$/m.test(blockStr)) skillScore += 3;

    // If Type exists at the correct indentation => almost certainly mob
    if (mobScore > skillScore) return "mob";
    return "skill";
  };

  const flush = () => {
    if (!currentKey || currentBlock.length === 0) return;

    const blockStr = currentBlock.join("\n").trimEnd();
    const kind = classifyBlock(blockStr);

    if (kind === "mob") {
      if (seenMobKeys.has(currentKey)) return;
      seenMobKeys.add(currentKey);
      mobs.push(blockStr);
    } else {
      if (seenSkillKeys.has(currentKey)) return;
      seenSkillKeys.add(currentKey);
      skills.push(blockStr);
    }
  };

  for (const line of lines) {
    const trimmed = line.trim();

    // Skip file headers
    if (/^(?:[\w\-\s]+\/)?[\w\-\s]+\.ya?ml:?\s*$/i.test(trimmed)) continue;

    const newKey = isRootKeyLine(line);
    if (newKey) {
      flush();
      currentKey = newKey;
      currentBlock = [line];
      continue;
    }

    currentBlock.push(line);
  }

  flush();

  return {
    skillYaml: skills.join("\n\n").trim(),
    mobYaml: mobs.join("\n\n").trim(),
  };
}

function extractMobRefsFromSkill(skillYaml) {
  const refs = new Set();
  const re = /\bm\s*=\s*([A-Za-z0-9_-]+)\b/g;
  const s = String(skillYaml || "");
  let m;
  while ((m = re.exec(s)) !== null) {
    if (m[1]) refs.add(m[1]);
  }
  return refs;
}

function filterMobYamlByRefs(mobYaml, refs) {
  const refSet = refs instanceof Set ? refs : new Set(refs || []);
  if (!mobYaml || refSet.size === 0) return String(mobYaml || "").trim();

  const { mobYaml: onlyMobs } = splitSkillAndMobYaml(mobYaml);
  if (!onlyMobs) return "";

  const blocks = [];
  const lines = onlyMobs.split("\n");
  let current = [];
  let key = null;

  const flush = () => {
    if (!key || current.length === 0) return;
    if (refSet.has(key)) blocks.push(current.join("\n").trimEnd());
  };

  for (const line of lines) {
    const k = line.match(/^([A-Za-z0-9_-]+):\s*$/);
    if (k && !line.startsWith(" ")) {
      flush();
      key = k[1];
      current = [line];
    } else {
      current.push(line);
    }
  }
  flush();

  // If filtering removed everything but we had mobYaml, keep original (safer) to avoid losing needed mobs
  const out = blocks.join("\n\n").trim();
  return out || String(onlyMobs).trim();
}

function mergeMobYaml(existingMobYaml, newMobYaml) {
  const a = String(existingMobYaml || "").trim();
  const b = String(newMobYaml || "").trim();
  if (!a) return b;
  if (!b) return a;

  // Merge by top-level mob key, keep first occurrence from existing, then add missing
  const parseKeys = (yaml) => {
    const keys = new Map(); // key -> block
    const lines = yaml.split("\n");
    let cur = [];
    let key = null;

    const flush = () => {
      if (!key || cur.length === 0) return;
      if (!keys.has(key)) keys.set(key, cur.join("\n").trimEnd());
    };

    for (const line of lines) {
      const m = line.match(/^([A-Za-z0-9_-]+):\s*$/);
      if (m && !line.startsWith(" ")) {
        flush();
        key = m[1];
        cur = [line];
      } else {
        cur.push(line);
      }
    }
    flush();
    return keys;
  };

  const mapA = parseKeys(a);
  const mapB = parseKeys(b);

  for (const [k, block] of mapB.entries()) {
    if (!mapA.has(k)) mapA.set(k, block);
  }

  return [...mapA.values()].join("\n\n").trim();
}

// ============================
// Learning prompt injection (hard constraints + preferred skeletons)
// ============================
function buildLearningBlocks({ mistakes = [], examples = [] }) {
  const sysParts = [];
  const userParts = [];
  const refinerParts = [];

  // Always enforce these “anti-bug” policies at runtime (even if prompts.js changes)
  sysParts.push(
    "\n\n[DOMAIN OUTPUT POLICY — MUST FOLLOW]\n" +
      "- Output YAML ONLY (no markdown, no explanations).\n" +
      "- NEVER output filenames/paths (no 'Skills/...', no 'Mobs/...', no '.yml').\n" +
      "- For SKILL generation: output SKILL YAML only. Never define mobs here (no top-level block containing 'Type:', 'Options:', 'AIGoalSelectors:', 'AITargetSelectors:').\n" +
      "- Do NOT wrap output in a root 'Skills:' key. Start directly at the Skill name(s).\n"
  );

  if (Array.isArray(mistakes) && mistakes.length > 0) {
    sysParts.push(
      "[PROJECT MEMORY — HARD CONSTRAINTS]\n" +
        "These constraints come from past failures and MUST be obeyed:\n" +
        mistakes.slice(0, 6).map((m) => `- ${String(m).trim()}`).join("\n") +
        "\n"
    );

    refinerParts.push(
      "\n\n[KNOWN PITFALLS TO AVOID]\n" +
        mistakes.slice(0, 6).map((m) => `- ${String(m).trim()}`).join("\n") +
        "\n"
    );
  }

  if (Array.isArray(examples) && examples.length > 0) {
    // Prefer examples in user prompt, not system, to reduce “over-constraint”
    userParts.push(
      "\n\n[PROJECT MEMORY — PREFERRED PATTERNS]\n" +
        "Use these as reference skeletons (do not copy blindly; adapt to request):\n" +
        examples.slice(0, 4).map((e, i) => `\n(Example ${i + 1})\n${String(e).trim()}`).join("\n") +
        "\n"
    );

    refinerParts.push(
      "\n\n[PREFERRED IMPLEMENTATION STYLE]\n" +
        examples.slice(0, 2).map((e) => `- ${String(e).split("\n")[0].trim()}`).join("\n") +
        "\n"
    );
  }

  return {
    systemAppendix: sysParts.join("\n"),
    userAppendix: userParts.join("\n"),
    refinerAppendix: refinerParts.join("\n"),
  };
}

// ============================
// Model Router
// ============================
class ModelRouter {
  constructor(client, { cacheTtlMs = MODEL_CACHE_TTL_MS } = {}) {
    this.client = client;
    this.cacheTtlMs = cacheTtlMs;
    this._cache = null;
    this._cacheAt = 0;
  }

  async listModelIds() {
    const now = Date.now();
    if (this._cache && now - this._cacheAt < this.cacheTtlMs) return this._cache;
    try {
      const res = await this.client.models.list();
      const ids = (res?.data || []).map((m) => m.id).filter(Boolean);
      this._cache = ids;
      this._cacheAt = now;
      return ids;
    } catch {
      this._cache = [];
      this._cacheAt = now;
      return [];
    }
  }

  static extractDate(id) {
    const m = String(id || "").match(/(\d{8})(?!.*\d{8})/);
    return m ? Number(m[1]) : 0;
  }

  static rankId(id) {
    return { date: ModelRouter.extractDate(id), id: String(id) };
  }

  static compare(a, b) {
    if (a.date !== b.date) return b.date - a.date;
    return b.id.localeCompare(a.id);
  }

  pick(ids, includes) {
    const inc = (includes || []).map((x) => String(x).toLowerCase()).filter(Boolean);
    const filtered = (ids || []).filter((id) => inc.some((k) => String(id).toLowerCase().includes(k)));
    if (!filtered.length) return null;
    return filtered.map((id) => ModelRouter.rankId(id)).sort(ModelRouter.compare)[0].id;
  }

  async choose(task, complexity = 0, qualityMode = DEFAULT_VALUES.QUALITY_MODE.BALANCED) {
    const ids = await this.listModelIds();

    // Skill model selection
    if (task === "skill") {
      const priorities = MODEL_PRIORITIES.skill[qualityMode] || MODEL_PRIORITIES.skill.balanced;
      return this.pick(ids, priorities) || DEFAULT_MODEL;
    }

    // Mob can be lighter
    if (task === "mob") {
      const priorities = MODEL_PRIORITIES.mob.default;
      return this.pick(ids, priorities) || DEFAULT_MODEL;
    }

    // Refiner (architect)
    if (task === "refiner") {
      const priorities = MODEL_PRIORITIES.refiner.default;
      return this.pick(ids, priorities) || DEFAULT_MODEL;
    }

    // Planner/knowledge/validate/effects
    if (task === "planner" || task === "validate" || task === "effects") {
      const priorities = MODEL_PRIORITIES.planner[qualityMode] || MODEL_PRIORITIES.planner.balanced;
      return this.pick(ids, priorities) || DEFAULT_MODEL;
    }

    return DEFAULT_MODEL;
  }
}

// ============================
// Execution Tracer
// ============================
class ExecutionTracer {
  constructor() {
    this.steps = [];
  }
  start(id, label, type, output_ref = null) {
    const step = {
      id,
      label,
      type, // "mcp" | "system" | "engine" | "llm"
      status: "running",
      started_at: Date.now(),
      ended_at: null,
      duration_ms: 0,
      output_ref,
    };
    this.steps.push(step);
    return step;
  }
  complete(id, status = "success") {
    const step = this.steps.find((s) => s.id === id && s.status === "running");
    if (step) {
      step.status = status;
      step.ended_at = Date.now();
      step.duration_ms = step.ended_at - step.started_at;
    }
  }
  getTrace() {
    return this.steps;
  }
}

// ============================
// Infrastructure singletons
// ============================
const wikiRag = new MythicWikiRag();
const mcpEvaluator = new McpGenericClient("mcp-evaluator", "node", [
  path.join(__dirname, "mcp", "mcpEvaluatorServer.js"),
]);

let evaluatorConnectPromise = null;
async function ensureEvaluatorConnected() {
  if (mcpEvaluator.isConnected) return true;
  if (evaluatorConnectPromise) return evaluatorConnectPromise;

  evaluatorConnectPromise = (async () => {
    try {
      logger.info("Connecting to MCP Evaluator");
      await mcpEvaluator.connect();
      logger.info("MCP Evaluator connected");
      return true;
    } catch (e) {
      logger.warn("MCP Evaluator connect failed", { error: e?.message || String(e) });
      return false;
    } finally {
      // allow reconnect attempts later
      evaluatorConnectPromise = null;
    }
  })();

  return evaluatorConnectPromise;
}

function normalizeEvaluatorErrors(errs) {
  if (!Array.isArray(errs)) return [];
  return errs
    .map((e) => {
      if (typeof e === "string") return e;
      if (!e || typeof e !== "object") return "";
      return e.message || e.msg || e.error || JSON.stringify(e);
    })
    .filter(Boolean)
    .slice(0, 10);
}

// ============================
// Main generator
// ============================
// BASE_RAG_QUERIES is now imported from constants/ragQueries.js

async function generateMythic(payload) {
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

  // --------------------
  // Step 1: Normalize input
  // --------------------
  tracer.start("input_processing", "Processing Input Parameters", "system");
  const input = {
    mode: (payload?.mode || "auto").toLowerCase(), // auto|skill|mob|both
    freeform: normNone(payload?.freeform),

    // skill
    skill_name: normNone(payload?.skill_name) || normNone(payload?.skill?.skill_name),
    conditions_input: normNone(payload?.conditions_input) || normNone(payload?.skill?.conditions_input),
    mechanic_input: normNone(payload?.mechanic_input) || normNone(payload?.skill?.mechanic_input),
    effect_input: normNone(payload?.effect_input) || normNone(payload?.skill?.effect_input),
    damage_input: normNone(payload?.damage_input) || normNone(payload?.skill?.damage_input),
    cooldown: payload?.cooldown ?? payload?.skill?.cooldown ?? "0",
    range: payload?.range ?? payload?.skill?.range ?? "0",
    target: normNone(payload?.target) || normNone(payload?.skill?.target),
    repeat: normNone(payload?.repeat) || normNone(payload?.skill?.repeat),

    // mob
    mob_name: normNone(payload?.mob_name) || normNone(payload?.mob?.mob_name),
    mob_type: normNone(payload?.mob_type) || normNone(payload?.mob?.mob_type),
    mob_display: normNone(payload?.mob_display) || normNone(payload?.mob?.mob_display),
    mob_health: normNone(payload?.mob_health) || normNone(payload?.mob?.mob_health),
    mob_damage: normNone(payload?.mob_damage) || normNone(payload?.mob?.mob_damage),
    mob_ai: normNone(payload?.mob_ai) || normNone(payload?.mob?.mob_ai),
    mob_options: normNone(payload?.mob_options) || normNone(payload?.mob?.mob_options),

    // Advanced Options
    mythic_version: payload?.mythic_version || "5.x",
    target_type: payload?.target_type || "Single",
    mechanics_checklist: payload?.mechanics_checklist || [],
    generation_mode: payload?.generation_mode || "Standard",

    qualityMode: (payload?.qualityMode || "balanced").toLowerCase(), // fast|balanced|quality
    rag: {
      topK: Number(payload?.rag?.topK || 8),
      maxCharsPerDoc: Number(payload?.rag?.maxCharsPerDoc || 1100),
      maxTotalChars: Number(payload?.rag?.maxTotalChars || 7000),
      refreshWiki: Boolean(payload?.rag?.refreshWiki),
    },
  };
  tracer.complete("input_processing");

  const complexity = estimateComplexityScore(input);
  const router = new ModelRouter(openai);
  const modelsUsed = {};

  // init memory
  await learningManager.init();

  // init GitHub examples (optional, don't fail if unavailable)
  try {
    await githubExamples.init();
  } catch (error) {
    logger.warn("GitHub examples init failed", { error: error.message });
  }

  // connect evaluator best-effort (don't fail generation if evaluator is down)
  await ensureEvaluatorConnected();

  // --------------------
  // Step 2: Planner
  // --------------------
  tracer.start("planner", "Planning Intent & RAG Queries", "llm");
  let intent = "skill";
  let ragQueries = [];
  let plan = {};

  const plannerModel = await router.choose("planner", complexity, input.qualityMode);
  modelsUsed.planner = plannerModel;

  const planRaw = await callChat({
    model: plannerModel,
    system: prompts.SYSTEM_PLANNER,
    user: prompts.buildPlannerUserPrompt(input),
    temperature: 0.0,
    max_tokens: 900,
  });

  plan = safeJsonExtract(planRaw) || {};

  if (input.mode === "auto") {
    intent = ["skill", "mob", "both"].includes(plan.intent) ? plan.intent : "skill";
  } else {
    intent = input.mode;
  }

  ragQueries = Array.isArray(plan.rag_queries) ? plan.rag_queries : [];

  if (!input.skill_name && plan.skill_name) input.skill_name = String(plan.skill_name);
  if (!input.mob_name && plan.mob_name) input.mob_name = String(plan.mob_name);

  tracer.complete("planner");

  // --------------------
  // Step 3: RAG (Wiki)
  // --------------------
  tracer.start("rag_lookup", "RAG (Wiki) & Memory Lookup", "system", "mcp_context.knowledge");

  try {
    if (input.rag.refreshWiki) await wikiRag.refresh();
    else await wikiRag.init();
  } catch (e) {
    logger.warn("wikiRag init/refresh failed", { error: e?.message || String(e) });
  }

  const finalQueries = [...new Set([...BASE_RAG_QUERIES, ...ragQueries].filter(Boolean))];

  const ragHit = await wikiRag.retrieve({
    queries: finalQueries,
    topK: input.rag.topK,
    maxCharsPerDoc: input.rag.maxCharsPerDoc,
    maxTotalChars: input.rag.maxTotalChars,
  });

  const wikiContext = ragHit?.context || "";
  const wikiSources = ragHit?.sources || [];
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
    
    // Extract skill blocks from GitHub examples
    const githubSkillExamples = [];
    for (const result of githubResults) {
      const skills = githubExamples.extractSkills(result.content);
      for (const skill of skills.slice(0, 2)) { // Limit to 2 skills per file
        if (skill.trim().length > 50) { // Only include substantial skills
          githubSkillExamples.push(skill.trim());
        }
      }
    }
    
    // Merge GitHub examples with memory examples (prioritize memory examples)
    examples = [...examples, ...githubSkillExamples].slice(0, 5); // Limit total to 5
    
    if (githubSkillExamples.length > 0) {
      debug_info.derived_memory.github_examples = githubSkillExamples.length;
      logger.debug(`Added ${githubSkillExamples.length} GitHub examples`);
    }
  } catch (error) {
    logger.warn("GitHub examples fetch failed", { error: error.message });
    // Continue without GitHub examples
  }
  
  debug_info.derived_memory.memory_matches = [...mistakes, ...examples];

  const learningBlocks = buildLearningBlocks({ mistakes, examples });

  tracer.complete("rag_lookup");

  // --------------------
  // Outputs
  // --------------------
  const outputs = {
    // For UI
    skillYaml: "", // final branded skill yaml
    mobYaml: "", // final branded mob yaml (if any)

    // For diff/diagnostics
    yamlOriginal: "",
    yamlFixed: "",
    fixReport: null,
    evaluation: null,
    assumptions: [],
  };

  const warnings = [];

  // ============================
  // SKILL FLOW
  // ============================
  if (intent === "skill" || intent === "both") {
    // --------------------
    // Refiner (Architect)
    // --------------------
    tracer.start("refiner", "Refining Skill Architecture", "llm", "llm_input.refiner");

    const refinerModel = await router.choose("refiner", complexity, input.qualityMode);
    modelsUsed.refiner = refinerModel;

    const advancedContext =
      `\n\n[System Constraints from User UI]\n` +
      `- MythicMobs Version: ${input.mythic_version}\n` +
      `- Target Type: ${input.target_type}\n` +
      `- Mandatory Mechanics: ${(input.mechanics_checklist || []).join(", ")}\n` +
      `- Mode: ${input.generation_mode}\n`;

    const refinerUserPrompt =
      prompts.buildRefinerUserPrompt(input, plan, wikiContext) +
      learningBlocks.refinerAppendix +
      advancedContext;

    debug_info.llm_input.refiner = {
      model: refinerModel,
      system_prompt: truncateForDebug(prompts.SYSTEM_REFINER),
      user_prompt: truncateForDebug(refinerUserPrompt),
    };

    const refinedPrompt = await callChat({
      model: refinerModel,
      system: prompts.SYSTEM_REFINER,
      user: refinerUserPrompt,
      temperature: 0.1,
      max_tokens: 2000,
    });

    tracer.complete("refiner");

    // --------------------
    // Generator & Validation Loop
    // --------------------
    const skillModel = await router.choose("skill", complexity, input.qualityMode);
    modelsUsed.skill = skillModel;

    const MAX_RETRIES = DEFAULT_VALUES.MAX_RETRIES;
    let attempt = 0;
    let generatedSkillYaml = "";
    let validationErrors = [];

    // Skill system prompt: base + runtime domain policy + memory hard constraints
    const skillSystemPrompt = prompts.SYSTEM_SKILL + learningBlocks.systemAppendix;

    while (attempt < MAX_RETRIES) {
      attempt++;

      tracer.start(`skill_attempt_${attempt}`, `Generating Skill (Attempt ${attempt})`, "llm", "llm_input.skill");

      const retryBlock =
        validationErrors.length > 0
          ? `\n\n[RETRY DIRECTIVES — MUST FIX]\n` +
            validationErrors.map((e) => `- ${e}`).join("\n") +
            `\n`
          : "";

      const skillUserPrompt =
        `You are implementing a MythicMobs skill YAML.\n\n` +
        `[ARCHITECTURE PROMPT]\n${refinedPrompt}\n\n` +
        retryBlock +
        learningBlocks.userAppendix +
        `\n[WIKI_CONTEXT]\n${wikiContext}\n\n` +
        `Output YAML only.`;

      debug_info.llm_input.skill = {
        model: skillModel,
        system_prompt: truncateForDebug(skillSystemPrompt),
        user_prompt: truncateForDebug(skillUserPrompt),
      };

      logger.debug(`Attempt ${attempt}/${MAX_RETRIES} for skill generation`);
      const draft = await callChat({
        model: skillModel,
        system: skillSystemPrompt,
        user: skillUserPrompt,
        temperature: attempt > 1 ? DEFAULT_VALUES.TEMPERATURE.RETRY : DEFAULT_VALUES.TEMPERATURE.DEFAULT,
        max_tokens: DEFAULT_VALUES.MAX_TOKENS,
      });

      tracer.complete(`skill_attempt_${attempt}`);

      // Sanitize + split domains
      const cleaned = sanitizeYamlCandidate(draft);
      const domains = splitSkillAndMobYaml(cleaned);

      generatedSkillYaml = (domains.skillYaml || "").trim();

      // If the model tried to sneak in mob YAML, capture it (best-effort), but we still enforce skill-only for validation
      if (domains.mobYaml) {
        outputs.mobYaml = mergeMobYaml(outputs.mobYaml, domains.mobYaml);
        logger.debug("Extracted mixed-in Mob YAML from skill output");
      }

      // Validate cleaned skill candidate
      if (mcpEvaluator.isConnected) {
        tracer.start(`mcp_eval_${attempt}`, "Validating Skill with MCP Evaluator", "mcp", "mcp_context.evaluator");
        try {
          const result = await mcpEvaluator.callTool("evaluate_yaml", {
            yaml: generatedSkillYaml,
            context: wikiContext ? wikiContext.slice(0, 2000) : "",
          });

          const text = result?.content?.[0]?.text || "";
          let audit = null;
          try {
            audit = text ? JSON.parse(text) : null;
          } catch {
            audit = null;
          }

          const isValid = audit?.isValid !== false; // default true if unknown
          const errs = normalizeEvaluatorErrors(audit?.errors);

          debug_info.mcp_context.evaluator.issues = audit?.errors || [];

          if (!isValid && errs.length > 0) {
            validationErrors = errs;
            tracer.complete(`mcp_eval_${attempt}`, "warning");

            if (attempt < MAX_RETRIES) {
              logger.warn(`Attempt ${attempt} failed validation`, { errors: errs });
              continue;
            }
          } else {
            tracer.complete(`mcp_eval_${attempt}`, "success");
            validationErrors = [];
          }
        } catch (e) {
          logger.warn("MCP Evaluator crashed", { error: e?.message || String(e) });
          tracer.complete(`mcp_eval_${attempt}`, "error");
          // If evaluator fails, accept current generated YAML (best effort)
          validationErrors = [];
        }
      } else {
        logger.warn("MCP Evaluator not connected; skipping validation");
        validationErrors = [];
      }

      // If we reached here, either valid or last attempt
      break;
    }

    if (attempt >= MAX_RETRIES && validationErrors.length > 0) {
      warnings.push(
        `[Generator] Failed to generate perfectly valid skill after ${MAX_RETRIES} attempts. Returning best-effort output.`
      );
    }

    // --------------------
    // AutoFixEngine (Skill)
    // --------------------
    tracer.start("autofix_engine", "Applying MM5 AutoFixEngine", "engine", "outputs.fixReport");
    try {
      const fixResult = autoFixEngine.apply(generatedSkillYaml);

      outputs.yamlOriginal = String(fixResult.yaml_original || generatedSkillYaml || "").trim();
      outputs.yamlFixed = String(fixResult.yaml_fixed || generatedSkillYaml || "").trim();

      outputs.fixReport = fixResult.fix_report || null;
      outputs.evaluation = fixResult.evaluation || null;

      outputs.assumptions = detectAssumptions(outputs.yamlFixed) || [];

      // Warning notes for UI
      if (outputs.fixReport?.applied?.length) {
        warnings.push(...outputs.fixReport.applied.map((f) => `[AutoFix] ${f.message}`));
        tracer.complete("autofix_engine", "warning");
      } else {
        tracer.complete("autofix_engine", "success");
      }

      if (outputs.evaluation?.issues?.length) {
        warnings.push(
          ...outputs.evaluation.issues.map(
            (i) => `[Issue] ${i.message || i.code || "Unknown issue"} (Line ${i.lineId || "?"})`
          )
        );
      }

      // Set final (pre-brand) skill
      outputs.skillYaml = outputs.yamlFixed;
    } catch (e) {
      logger.error("AutoFixEngine crash", { error: e?.message || String(e), stack: e?.stack });
      tracer.complete("autofix_engine", "error");

      outputs.yamlOriginal = generatedSkillYaml;
      outputs.yamlFixed = generatedSkillYaml;
      outputs.skillYaml = generatedSkillYaml;
      outputs.fixReport = null;
      outputs.evaluation = null;
      outputs.assumptions = detectAssumptions(generatedSkillYaml) || [];
    }
  }

  // ============================
  // MOB FLOW
  // ============================
  if (intent === "mob" || intent === "both") {
    // If mobYaml exists but does not contain the planned mob_name (when provided), generate one
    const needsMob =
      !outputs.mobYaml ||
      outputs.mobYaml.trim().length === 0 ||
      (input.mob_name && !new RegExp(`^${input.mob_name}:\\s*$`, "m").test(outputs.mobYaml));

    if (needsMob) {
      tracer.start("mob_generation", "Generating Mob YAML", "llm", "llm_input.mob");

      const mobModel = await router.choose("mob", complexity, input.qualityMode);
      modelsUsed.mob = mobModel;

      const referencedSkillName = input.skill_name || "";
      const mobUserPrompt = prompts.buildMobUserPrompt(input, referencedSkillName, wikiContext);

      debug_info.llm_input.mob = {
        model: mobModel,
        system_prompt: truncateForDebug(prompts.SYSTEM_MOB),
        user_prompt: truncateForDebug(mobUserPrompt),
      };

      const mobDraft = await callChat({
        model: mobModel,
        system: prompts.SYSTEM_MOB,
        user: mobUserPrompt,
        temperature: DEFAULT_VALUES.TEMPERATURE.DEFAULT,
        max_tokens: DEFAULT_VALUES.MAX_TOKENS,
      });

      tracer.complete("mob_generation");

      // Sanitize + ensure we only keep mob blocks
      const mobClean = sanitizeYamlCandidate(mobDraft);
      const domains = splitSkillAndMobYaml(mobClean);

      const mobOnly = (domains.mobYaml || mobClean || "").trim();
      outputs.mobYaml = mergeMobYaml(outputs.mobYaml, mobOnly);
    } else {
      logger.debug("Mob YAML already present (extracted or previously generated)");
    }
  }

  // ============================
  // Final Mob filtering (keep only referenced mobs if we have a skill)
  // ============================
  if (outputs.yamlFixed && outputs.mobYaml) {
    const refs = extractMobRefsFromSkill(outputs.yamlFixed);
    outputs.mobYaml = filterMobYamlByRefs(outputs.mobYaml, refs);
  }

  // ============================
  // Branding Injection (ONLY to final display YAML)
  // IMPORTANT: do NOT mutate yamlOriginal/yamlFixed (diff must stay clean)
  // ============================
  const BRAND_SKILL_HEADER =
    "#SKILL TẠO BỞI: MYTHICMOBS GENERATOR AI (FORMAT LẠI NGHE HAY HƠN)\n#AUTHOR AI: SALYYY\n";
  const BRAND_MOB_HINT = "#Skill có đi kèm với Mobs. Qua Tab MOBS YAML để xem\n";
  const BRAND_MOB_HEADER = "#MOB TẠO BỞI: MYTHICMOBS GENERATOR AI\n#AUTHOR AI: SALYYY\n";

  const hasMob = outputs.mobYaml && outputs.mobYaml.trim().length > 0;

  // Brand Skill
  if (outputs.skillYaml) {
    let skillOut = outputs.skillYaml.trim();
    if (hasMob && !skillOut.startsWith(BRAND_MOB_HINT.trim())) {
      skillOut = BRAND_MOB_HINT + skillOut;
    }
    if (!skillOut.includes("#SKILL TẠO BỞI")) {
      skillOut = BRAND_SKILL_HEADER + skillOut;
    }
    outputs.skillYaml = skillOut.trimEnd() + "\n";
  }

  // Brand Mob
  if (hasMob) {
    let mobOut = outputs.mobYaml.trim();
    if (!mobOut.includes("#AUTHOR AI: SALYYY")) {
      mobOut = BRAND_MOB_HEADER + mobOut;
    }
    outputs.mobYaml = mobOut.trimEnd() + "\n";
  } else {
    outputs.mobYaml = "";
  }

  debug_info.execution_steps = tracer.getTrace();

  // Track analytics
  const generationTime = Date.now() - startTime;
  const skillName = input.skill_name || input.freeform || "unknown";
  modelUsed = Object.keys(modelsUsed)[0] || "unknown";
  success = !!(outputs.skillYaml || outputs.mobYaml);
  validationPassed = !warnings || warnings.length === 0;

  // Track generation event
  try {
    generationId = await analytics.trackGeneration({
      skill_name: skillName,
      user_input: input.freeform || JSON.stringify(input),
      model_used: modelUsed,
      success: success,
      validation_passed: validationPassed,
      generation_time_ms: generationTime,
      retry_count: 0, // TODO: track retries if implemented
      error_message: errorMessage,
      skill_yaml: outputs.skillYaml ? outputs.skillYaml.substring(0, 1000) : null // Limit size
    });

    // Update popular skills
    if (success && input.skill_name) {
      await analytics.updatePopularSkills(input.skill_name);
    }
  } catch (error) {
    logger.warn("Analytics tracking failed", { error: error.message });
  }

  return {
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
}

/**
 * Delegated main generator using modular orchestrator in ./generators
 * Keeps external API the same while using the new pipeline.
 * @param {Object} payload - Generation payload
 * @param {Object} [jobContext] - Optional job context for BullMQ progress reporting
 */
async function generateMythicDelegated(payload, jobContext = {}) {
  return generators.generateMythic(payload, {
    openai,
    prompts,
    wikiRag,
    learningManager,
    githubExamples,
    analytics,
    mcpEvaluator,
    autoFixEngine,
    detectAssumptions,
    // Reuse existing helpers
    callChat,
    ensureEvaluatorConnected,
  }, jobContext);
}

async function generateSkill(data) {
  const res = await generateMythicDelegated({ ...data, mode: "skill" });
  return (res?.outputs?.skillYaml || "").trim();
}

module.exports = { generateMythic: generateMythicDelegated, generateSkill };
