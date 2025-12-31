"use strict";

const fssync = require("fs");
const fs = require("fs/promises");
const path = require("path");
const crypto = require("crypto");

// Phase 3: Redis-optional caching for retrieval
let cache = null;
try {
  cache = require("./cache");
} catch (e) {
  cache = null;
}

// Phase 4: Cloud embeddings (OpenAI) support
let OpenAI = null;
let config = null;
try {
  OpenAI = require("openai");
  config = require("./config/env");
} catch (e) {
  OpenAI = null;
  config = null;
}

// MCP Manager for enhanced memory storage
let mcpManager = null;
try {
  mcpManager = require("./mcp/mcpManager");
} catch (e) {
  console.warn("[LearningManager] MCP Manager not available, using local storage only");
}

// dynamic import for @xenova/transformers
let pipeline = null;

// ============================
// MM5 Rules (user provided)
// ============================
let RULE_SPECS_MM5 = [];
try {
    // CHANGE THIS PATH if your file is elsewhere
    ({ RULE_SPECS_MM5 } = require("./rules_mm5"));
} catch (e) {
    console.warn("[LearningManager] MM5 rules not loaded (rule-based lessons limited).");
}

const RULE_MAP = new Map((RULE_SPECS_MM5 || []).map((r) => [r.id, r]));

// Canonical short lessons (override verbose messages)
const RULE_LESSON_OVERRIDES = {
    TARGETER_MISSING_FOR_DAMAGE:
        "Damage phải có targeter rõ ràng (ví dụ: @Target hoặc @EntitiesInRadius{r=<num>}).",
    DAMAGE_WITHOUT_AMOUNT:
        "damage{} phải có amount (ví dụ: damage{a=<num>} hoặc damage{amount=<num>}).",
    PROJECTILE_MISSING_VELOCITY_CHAIN:
        "projectile/missile bắt buộc có velocity v=<num> (nếu thiếu, projectile đứng yên).",
    POTION_MISSING_DURATION:
        "potion{} nên có duration=<ticks> (ví dụ: potion{type=SLOW;duration=<num>;level=<num>}).",
    AURA_WITHOUT_RADIUS:
        "aura/tác vụ AoE cần radius (ví dụ: r=<num> hoặc targeter @EntitiesInRadius{r=<num>}).",
    TOTEM_NO_DURATION:
        "totem cần duration/lifetime (ví dụ: d=<ticks> hoặc tham số tương đương theo wiki).",
    VELOCITY_TARGETER_SELF_SUSPICIOUS:
        "velocity dùng @Self thường sai mục tiêu; ưu tiên @Forward{f=<num>} hoặc @Target tuỳ mục đích.",
    SKILL_MECHANIC_MISSING_SKILL_PARAM:
        "skill{} phải chỉ rõ skill=<SkillName> (ví dụ: skill{skill=<SkillName>}).",
    SKILL_MECHANIC_USE_ALIAS_S:
        "Nên dùng skill{skill=<SkillName>} thay vì skill{s=<SkillName>} để thống nhất.",
};

const ACTION_FIX_HINTS = {
    INJECT_TARGETER_TRIGGER: "Fix gợi ý: thêm @trigger (hoặc @Target nếu là single-target).",
    INJECT_DEFAULT_DAMAGE: "Fix gợi ý: thêm a=<num> / amount=<num> vào damage{...}.",
    INSERT_DEFAULT_PROJECTILE_VELOCITY: "Fix gợi ý: thêm v=<num> vào projectile/missile.",
    INJECT_DEFAULT_POTION_DURATION: "Fix gợi ý: thêm duration=<ticks> vào potion{...}.",
    INJECT_DEFAULT_RADIUS: "Fix gợi ý: thêm r=<num> (radius) hoặc dùng @EntitiesInRadius{r=<num>}.",
    INJECT_DEFAULT_TOTEM_DURATION: "Fix gợi ý: thêm d=<ticks> (duration/lifetime) cho totem.",
    VELOCITY_TO_FORWARD: "Fix gợi ý: chuyển targeter sang @Forward{f=<num>} cho velocity.",
    ADD_MISSING_SKILL_NAME_PARAM: "Fix gợi ý: thêm skill=<SkillName> vào skill{...}.",
    SKILL_ALIAS_S_TO_SKILL: "Fix gợi ý: đổi s=<SkillName> thành skill=<SkillName>.",
};

// ============================
// Storage
// ============================
const DATA_DIR = path.join(__dirname, "data");
const FEEDBACK_FILE = path.join(DATA_DIR, "feedback_vectors.json");
const FEEDBACK_TMP = path.join(DATA_DIR, "feedback_vectors.json.tmp");

// PostgreSQL fallback storage (shared DB with MCP memory)
let pgStore = null;
try {
    pgStore = require("./learning/pgStore");
} catch (e) {
    pgStore = null;
}

// ============================
// Tunables
// ============================
const DEFAULTS = {
    // storage size
    maxRecords: 1200,

    // prompt injection limits
    maxLessonChars: 220,
    maxSkeletonChars: 700,
    maxMistakes: 3,
    maxExamples: 3,

    // retrieval
    topK: 10,
    minSimilarity: 0.33,
    diversifyEmbThreshold: 0.92, // avoid near-duplicate memory items
    diversifyByPack: true,
    diversifyByPattern: true,

    // recency
    halfLifeDays: 21,

    // embedding
    maxEmbedChars: 4200,

    // storing YAML
    storeRawYaml: false, // <-- IMPORTANT: “1 bậc” hiệu quả hơn = không nhét YAML đầy đủ
};

function clampText(s, n) {
    const t = String(s || "");
    if (t.length <= n) return t;
    return t.slice(0, n) + "\n...(truncated)";
}

function sha1(s) {
    return crypto.createHash("sha1").update(String(s || "")).digest("hex");
}

function nowId() {
    if (crypto.randomUUID) return crypto.randomUUID();
    return `${Date.now()}_${crypto.randomBytes(6).toString("hex")}`;
}

function cosineSimilarity(a, b) {
    if (!a || !b || a.length !== b.length) return 0;
    let dot = 0,
        normA = 0,
        normB = 0;
    for (let i = 0; i < a.length; i++) {
        dot += a[i] * b[i];
        normA += a[i] * a[i];
        normB += b[i] * b[i];
    }
    const denom = Math.sqrt(normA) * Math.sqrt(normB);
    if (!denom) return 0;
    return dot / denom;
}

function recencyWeight(createdAt, halfLifeDays) {
    const t = Number(createdAt || 0);
    if (!t) return 0.3;
    const ageMs = Date.now() - t;
    const halfLifeMs = halfLifeDays * 24 * 60 * 60 * 1000;
    return Math.exp(-Math.max(0, ageMs) / halfLifeMs);
}

function ratingBoost(type, userScore) {
    const s = Number(userScore || 0);
    if (!s) return 0;
    if (type === "example") return Math.min(1, s / 5);
    if (type === "mistake") return Math.min(1, (6 - s) / 5);
    return 0.2;
}

// ============================
// Rule helpers
// ============================
function rulePack(ruleId) {
    const spec = RULE_MAP.get(ruleId);
    return spec?.pack || "unknown";
}

function ruleLesson(ruleId) {
    if (!ruleId) return "";
    if (RULE_LESSON_OVERRIDES[ruleId]) return RULE_LESSON_OVERRIDES[ruleId];

    const spec = RULE_MAP.get(ruleId);
    if (spec?.message) return spec.message;

    return `Rule ${ruleId}: Vi phạm quy tắc MM5.`;
}

function ruleFixHint(ruleId) {
    const spec = RULE_MAP.get(ruleId);
    const actionId = spec?.fix?.actionId;
    if (actionId && ACTION_FIX_HINTS[actionId]) return ACTION_FIX_HINTS[actionId];
    return "";
}

function extractRuleIdsFromEvaluation(evaluation) {
    // Accept both shapes:
    // - evaluation.issues: [{code, message, ...}]
    // - evaluation.errors: ["..."] (legacy)
    const out = new Set();

    if (!evaluation) return [];

    const issues = evaluation.issues || evaluation.errors || [];
    if (Array.isArray(issues)) {
        for (const it of issues) {
            if (typeof it === "string") continue;
            if (it?.code) out.add(String(it.code));
            if (it?.id) out.add(String(it.id));
            if (it?.rule) out.add(String(it.rule));
        }
    }

    return [...out];
}

function extractRuleIdsFromFixReport(fixReport) {
    const out = new Set();
    if (!fixReport) return [];

    const applied = fixReport.applied || [];
    if (Array.isArray(applied)) {
        for (const a of applied) {
            if (!a) continue;
            if (a.ruleId) out.add(String(a.ruleId));
            if (a.code) out.add(String(a.code));
            if (a.rule) out.add(String(a.rule));
            // actionId is not a ruleId, so not included here
        }
    }
    return [...out];
}

function extractFixActionIds(fixReport) {
    const out = new Set();
    if (!fixReport) return [];
    const applied = fixReport.applied || [];
    if (Array.isArray(applied)) {
        for (const a of applied) {
            const id = a?.actionId || a?.action || a?.fixActionId;
            if (id) out.add(String(id));
        }
    }
    return [...out];
}

// ============================
// Feature + pattern extraction
// ============================
function extractYamlFeatures(yaml) {
    const s = String(yaml || "");
    const mechanics = new Set();
    const targeters = new Set();
    const triggers = new Set();
    const mobRefs = new Set();

    for (const line of s.split("\n")) {
        const t = line.trim();
        if (!t.startsWith("-")) continue;
        const body = t.replace(/^-+\s*/, "");

        const mech = body.match(/^([A-Za-z0-9:_-]+)/);
        if (mech) mechanics.add(mech[1]);

        const tgs = body.match(/@([A-Za-z0-9:_-]+)/g);
        if (tgs) for (const tg of tgs) targeters.add(tg.slice(1));

        const trs = body.match(/~([A-Za-z0-9:_\-.]+)/g);
        if (trs) for (const tr of trs) triggers.add(tr.slice(1));

        const mob = body.match(/summon\{[^}]*\bm\s*=\s*([A-Za-z0-9_-]+)[^}]*\}/i);
        if (mob?.[1]) mobRefs.add(mob[1]);
    }

    const mechLower = [...mechanics].map((m) => String(m).toLowerCase());
    const hasProjectile = mechLower.some((m) => m.includes("projectile") || m.includes("missile"));
    const hasAura = mechLower.includes("aura");
    const hasTotem = mechLower.includes("totem");
    const hasPotion = mechLower.includes("potion");
    const hasSkillCall = mechLower.includes("skill");

    return {
        mechanics: [...mechanics].slice(0, 30),
        targeters: [...targeters].slice(0, 30),
        triggers: [...triggers].slice(0, 30),
        mobRefs: [...mobRefs].slice(0, 12),
        flags: { hasProjectile, hasAura, hasTotem, hasPotion, hasSkillCall },
    };
}

function derivePatternKey(features, ruleIds = []) {
    const tags = new Set();

    if (features?.flags?.hasProjectile) tags.add("projectile");
    if (features?.flags?.hasAura) tags.add("aura");
    if (features?.flags?.hasTotem) tags.add("totem");
    if (features?.flags?.hasPotion) tags.add("potion");
    if (features?.flags?.hasSkillCall) tags.add("skill-call");
    if (features?.mobRefs?.length) tags.add("marker-mob");

    // rule-driven tags
    for (const r of ruleIds) {
        if (r === "TARGETER_MISSING_FOR_DAMAGE" || r === "DAMAGE_WITHOUT_AMOUNT") tags.add("damage");
        if (r === "PROJECTILE_MISSING_VELOCITY_CHAIN") tags.add("velocity");
    }

    if (tags.size === 0) tags.add("generic");

    return [...tags].sort().join("+");
}

function buildLessons(ruleIds = []) {
    const uniq = [...new Set(ruleIds.map(String))].filter(Boolean);
    // sort by priority if available
    uniq.sort((a, b) => {
        const pa = RULE_MAP.get(a)?.priority ?? 9999;
        const pb = RULE_MAP.get(b)?.priority ?? 9999;
        return pa - pb;
    });

    // Turn into short lesson lines
    return uniq.map((rid) => {
        const pack = rulePack(rid);
        const lesson = ruleLesson(rid);
        const fixHint = ruleFixHint(rid);
        const tail = fixHint ? ` | ${fixHint}` : "";
        return `[${pack}/${rid}] ${lesson}${tail}`.trim();
    });
}

// Skeletonize YAML: remove noise, replace numbers/names with placeholders
function buildYamlSkeleton(yaml, ruleIds = [], maxChars = 700) {
    const raw = String(yaml || "");
    const lines = raw.split("\n");

    // Prefer lines relevant to ruleIds (pick key mechanics)
    const ruleLineRegex = {
        TARGETER_MISSING_FOR_DAMAGE: /damage\{/i,
        DAMAGE_WITHOUT_AMOUNT: /damage\{/i,
        PROJECTILE_MISSING_VELOCITY_CHAIN: /(projectile|missile)\{/i,
        POTION_MISSING_DURATION: /potion\{/i,
        AURA_WITHOUT_RADIUS: /aura\{/i,
        TOTEM_NO_DURATION: /totem\{/i,
        VELOCITY_TARGETER_SELF_SUSPICIOUS: /velocity\{/i,
        SKILL_MECHANIC_MISSING_SKILL_PARAM: /^-\s*skill\{/i,
        SKILL_MECHANIC_USE_ALIAS_S: /^-\s*skill\{/i,
    };

    const wanted = [];
    const used = new Set();

    const regexes = ruleIds.map((r) => ruleLineRegex[r]).filter(Boolean);

    const takeLine = (i) => {
        if (i < 0 || i >= lines.length) return;
        if (used.has(i)) return;
        const t = lines[i];
        if (!t.trim() || t.trim().startsWith("#")) return;
        used.add(i);
        wanted.push(t);
    };

    if (regexes.length) {
        for (let i = 0; i < lines.length; i++) {
            const t = lines[i];
            if (regexes.some((re) => re.test(t))) {
                takeLine(i - 1);
                takeLine(i);
                takeLine(i + 1);
            }
        }
    }

    // If nothing captured, just take first ~16 non-empty lines
    if (!wanted.length) {
        for (const l of lines) {
            if (!l.trim() || l.trim().startsWith("#")) continue;
            wanted.push(l);
            if (wanted.length >= 16) break;
        }
    }

    let sk = wanted.join("\n");

    // normalize placeholders
    sk = sk.replace(/\b\d+(\.\d+)?\b/g, "<num>");
    sk = sk.replace(/\b(onTick|onHit|onEnd)\s*=\s*([A-Za-z0-9_-]+)/g, "$1=<Skill>");
    sk = sk.replace(/\bskill\s*=\s*([A-Za-z0-9_-]+)/g, "skill=<Skill>");
    sk = sk.replace(/\bm\s*=\s*([A-Za-z0-9_-]+)/g, "m=<Mob>");

    // remove potential file-path noise
    sk = sk.replace(/^(?:[\w\-\s]+\/)?[\w\-\s]+\.yml:?\s*$/gim, "");

    return clampText(sk.trim(), maxChars);
}

// Embedding text should be: prompt+comment+lessons+pattern+features (NOT full YAML)
function buildEmbeddingText({ type, prompt, comment, lessons, patternKey, features }) {
    const parts = [];
    parts.push(`TYPE:${type}`);
    if (patternKey) parts.push(`PATTERN:${patternKey}`);
    if (lessons?.length) parts.push(`LESSONS:\n${lessons.join("\n")}`);
    if (features?.mechanics?.length) parts.push(`MECH:${features.mechanics.join(",")}`);
    if (features?.targeters?.length) parts.push(`TARGETERS:${features.targeters.join(",")}`);
    if (features?.triggers?.length) parts.push(`TRIGGERS:${features.triggers.join(",")}`);
    if (features?.mobRefs?.length) parts.push(`MOBREFS:${features.mobRefs.join(",")}`);
    if (comment) parts.push(`FEEDBACK:${comment}`);
    if (prompt) parts.push(`PROMPT:${prompt}`);
    return clampText(parts.join("\n"), DEFAULTS.maxEmbedChars);
}

// ============================
// LearningManager
// ============================
class LearningManager {
  constructor(opts = {}) {
    this.opts = { ...DEFAULTS, ...opts };
    this.useMCP = opts.useMCP !== false && mcpManager !== null; // Enable MCP by default if available

    this.embedder = null;
    this.memories = [];
    this.isInitialized = false;

    this._initPromise = null;
    this._embedderPromise = null;

    this._dedupe = new Set();
    this._embeddingCache = new Map(); // sha1(text)->embedding

    this._saveTimer = null;
    this._writePromise = Promise.resolve();

    // lightweight stats for telemetry (optional)
    this.ruleCounts = {}; // {ruleId: count}
  }

  async init() {
    if (this.isInitialized) return;
    if (this._initPromise) return this._initPromise;

    this._initPromise = (async () => {
      if (!fssync.existsSync(DATA_DIR)) {
        await fs.mkdir(DATA_DIR, { recursive: true });
      }

      // Initialize MCP Manager if enabled
      if (this.useMCP && mcpManager) {
        try {
          await mcpManager.initialize();
          const mcpAvailable = await mcpManager.isAvailable();
          if (mcpAvailable) {
            console.log("[LearningManager] MCP Memory enabled and connected");
          } else {
            console.warn("[LearningManager] MCP Memory not available, falling back to local storage");
            this.useMCP = false;
          }
        } catch (e) {
          console.warn("[LearningManager] MCP Memory init failed, using local storage:", e?.message);
          this.useMCP = false;
        }
      }

      // Always initialize local embedder as fallback
      await this._initEmbedder();

      // Load local memories only if MCP is not available or as backup
      if (!this.useMCP || !(await mcpManager?.isAvailable())) {
        await this._loadMemories();
      }

      this.isInitialized = true;
      const memoryCount = (this.useMCP && await mcpManager?.isAvailable()) ? "MCP" : this.memories.length;
      console.log(`[LearningManager] Ready. Using ${memoryCount} storage.`);
    })();

    return this._initPromise;
  }

    async _initEmbedder() {
        if (this._embedderPromise) return this._embedderPromise;

        this._embedderPromise = (async () => {
            try {
                if (!pipeline) {
                    const mod = await import("@xenova/transformers");
                    pipeline = mod.pipeline;
                }
                this.embedder = await pipeline("feature-extraction", "Xenova/all-MiniLM-L6-v2");
                console.log("[LearningManager] Embedder loaded: all-MiniLM-L6-v2");
            } catch (e) {
                this.embedder = null;
                console.warn("[LearningManager] Embedder init failed:", e?.message || e);
            }
        })();

        return this._embedderPromise;
    }

    async _loadMemories() {
        // Prefer PostgreSQL-backed storage if available (when MCP is not used/available)
        if (pgStore?.available) {
            try {
                await pgStore.init();
                const list = await pgStore.loadRecent(this.opts.maxRecords);
                const cleaned = [];

                for (const r of list) {
                    if (!r || typeof r !== "object") continue;
                    if (!Array.isArray(r.embedding) || r.embedding.length === 0) continue;

                    const dedupeKey = r.dedupeKey || sha1(`${r.type}|${r.patternKey}|${r.prompt}|${r.comment}|${r.yamlHash || ""}`);
                    if (this._dedupe.has(dedupeKey)) continue;
                    this._dedupe.add(dedupeKey);

                    cleaned.push({
                        ...r,
                        dedupeKey,
                        embedding: r.embedding,
                    });
                }

                cleaned.sort((a, b) => b.createdAt - a.createdAt);
                this.memories = cleaned.slice(0, this.opts.maxRecords);
                this._dedupe = new Set(this.memories.map((m) => m.dedupeKey).filter(Boolean));
                return;
            } catch (e) {
                console.warn("[LearningManager] Postgres load failed, falling back to file:", e?.message || e);
            }
        }

        if (!fssync.existsSync(FEEDBACK_FILE)) {
            this.memories = [];
            this._dedupe.clear();
            this.ruleCounts = {};
            return;
        }

        try {
            const raw = await fs.readFile(FEEDBACK_FILE, "utf8");
            const parsed = JSON.parse(raw);

            const list = Array.isArray(parsed) ? parsed : (parsed?.records || []);
            const cleaned = [];

            // optional stats
            this.ruleCounts = parsed?.ruleCounts && typeof parsed.ruleCounts === "object"
                ? parsed.ruleCounts
                : {};

            for (const r of list) {
                if (!r || typeof r !== "object") continue;
                if (!Array.isArray(r.embedding) || r.embedding.length === 0) continue;

                const dedupeKey = r.dedupeKey || sha1(`${r.type}|${r.patternKey}|${r.prompt}|${r.comment}|${r.yamlHash || ""}`);
                if (this._dedupe.has(dedupeKey)) continue;
                this._dedupe.add(dedupeKey);

                cleaned.push({
                    id: String(r.id || nowId()),
                    type: r.type === "mistake" ? "mistake" : "example",
                    prompt: String(r.prompt || ""),
                    comment: String(r.comment || ""),
                    userScore: Number(r.userScore ?? r.metadata?.score ?? 0),
                    createdAt: Number(r.createdAt ?? r.metadata?.created_at ?? Date.now()),
                    source: String(r.source || r.metadata?.source || "unknown"),
                    useForPrompt: r.useForPrompt !== false,
                    ruleIds: Array.isArray(r.ruleIds) ? r.ruleIds.map(String) : [],
                    packKeys: Array.isArray(r.packKeys) ? r.packKeys.map(String) : [],
                    lessons: Array.isArray(r.lessons) ? r.lessons.map(String) : [],
                    patternKey: String(r.patternKey || "generic"),
                    features: r.features || {},
                    yamlSkeleton: String(r.yamlSkeleton || ""),
                    yamlHash: String(r.yamlHash || ""),
                    embedding: r.embedding,
                    dedupeKey,
                });
            }

            cleaned.sort((a, b) => b.createdAt - a.createdAt);
            this.memories = cleaned.slice(0, this.opts.maxRecords);

            // rebuild dedupe set
            this._dedupe = new Set(this.memories.map((m) => m.dedupeKey).filter(Boolean));
        } catch (e) {
            console.warn("[LearningManager] Load failed, reset memory:", e?.message || e);
            this.memories = [];
            this._dedupe.clear();
            this.ruleCounts = {};
        }
    }

    /**
     * Get embedding for text - Phase 4: supports both local and OpenAI embeddings
     * @param {string} text - Text to embed
     * @returns {Promise<number[]|null>} Embedding vector or null
     */
    async getEmbedding(text) {
        const t = clampText(text, this.opts.maxEmbedChars);
        const key = sha1(t);
        if (this._embeddingCache.has(key)) return this._embeddingCache.get(key);

        // Phase 4: Try cloud embeddings (OpenAI) if configured
        const embeddingProvider = config?.EMBEDDING_PROVIDER || "local";
        if (embeddingProvider === "openai" && OpenAI && config?.OPENAI_API_KEY) {
            try {
                const vec = await this._getOpenAIEmbedding(t);
                if (vec) {
                    this._embeddingCache.set(key, vec);
                    return vec;
                }
            } catch (e) {
                console.warn("[LearningManager] OpenAI embedding failed, falling back to local:", e?.message || e);
            }
        }

        // Fallback to local embedder
        if (!this.embedder) return null;

        try {
            const out = await this.embedder(t, { pooling: "mean", normalize: true });
            const vec = Array.from(out.data);
            this._embeddingCache.set(key, vec);
            return vec;
        } catch (e) {
            console.warn("[LearningManager] Embedding failed:", e?.message || e);
            return null;
        }
    }

    /**
     * Get embedding from OpenAI API (Phase 4: Cloud embeddings)
     * @param {string} text - Text to embed
     * @returns {Promise<number[]|null>} Embedding vector
     */
    async _getOpenAIEmbedding(text) {
        if (!OpenAI || !config?.OPENAI_API_KEY) return null;

        // Lazy init OpenAI client
        if (!this._openaiClient) {
            const apiKey = config.TROLLLLM_API_KEY || config.ANTHROPIC_API_KEY || config.OPENAI_API_KEY;
            const baseUrl = config.TROLLLLM_BASE_URL || "https://api.openai.com/v1";
            this._openaiClient = new OpenAI({ apiKey, baseURL: baseUrl });
        }

        try {
            const model = config.OPENAI_EMBEDDING_MODEL || "text-embedding-3-small";
            const response = await this._openaiClient.embeddings.create({
                model,
                input: text,
            });
            const vec = response?.data?.[0]?.embedding;
            if (Array.isArray(vec) && vec.length > 0) {
                console.log(`[LearningManager] OpenAI embedding (${model}): ${vec.length} dims`);
                return vec;
            }
        } catch (e) {
            console.warn("[LearningManager] OpenAI embedding API error:", e?.message || e);
        }
        return null;
    }

    /**
     * MAIN: retrieveContext
     * - returns short lessons + skeleton patterns, not full YAML.
     * - Phase 3: results are cached in Redis/memory for faster repeated lookups.
     */
    async retrieveContext(userPrompt) {
        if (!this.isInitialized) await this.init();
        if (!userPrompt) return { mistakes: [], examples: [] };

        // Phase 3: cache retrieval results
        const cacheKey = `learning:ctx:${sha1(userPrompt)}`;
        if (cache) {
          await cache.init().catch(() => {});
          const cached = await cache.get(cacheKey);
          if (cached) {
            console.log(`[LearningManager] Cache hit for retrieval`);
            return cached;
          }
        }

        // Try MCP first if available
        if (this.useMCP && mcpManager && await mcpManager.isAvailable()) {
            try {
                const mcpResult = await mcpManager.searchMemories(userPrompt, {
                    limit: this.opts.topK,
                    minSimilarity: this.opts.minSimilarity,
                    filters: { useForPrompt: true }
                });

                if (mcpResult.memories && mcpResult.memories.length > 0) {
                    // Transform to match expected format
                    const mistakes = mcpResult.mistakes
                        .filter(m => m && m.trim())
                        .slice(0, this.opts.maxMistakes)
                        .map(m => clampText(m, this.opts.maxLessonChars));
                    
                    const examples = mcpResult.examples
                        .filter(e => e && e.trim())
                        .slice(0, this.opts.maxExamples)
                        .map(e => clampText(e, this.opts.maxSkeletonChars + this.opts.maxLessonChars));

                    if (mistakes.length > 0 || examples.length > 0) {
                        console.log(`[LearningManager] Retrieved ${mistakes.length} mistakes, ${examples.length} examples from MCP`);
                        const result = { mistakes, examples };
                        // Cache result for 5 minutes
                        if (cache) await cache.set(cacheKey, result, 5 * 60 * 1000).catch(() => {});
                        return result;
                    }
                }
            } catch (error) {
                console.warn("[LearningManager] MCP retrieval failed, falling back to local:", error?.message);
            }
        }

        // Fallback to local retrieval
        if (!this.embedder) return { mistakes: [], examples: [] };

        const queryVec = await this.getEmbedding(`QUERY:\n${String(userPrompt)}`);
        if (!queryVec) return { mistakes: [], examples: [] };

        const scored = [];
        for (const mem of this.memories) {
            if (!mem.useForPrompt) continue;
            if (!mem.embedding) continue;

            const sim = cosineSimilarity(queryVec, mem.embedding);
            if (sim < this.opts.minSimilarity) continue;

            const rec = recencyWeight(mem.createdAt, this.opts.halfLifeDays);
            const rat = ratingBoost(mem.type, mem.userScore);

            const finalScore = sim * 0.82 + rec * 0.13 + rat * 0.05;

            scored.push({ mem, sim, finalScore });
        }

        scored.sort((a, b) => b.finalScore - a.finalScore);

        // Diversify selection:
        // - avoid near-duplicate embeddings
        // - optionally diversify by pack/pattern for wider coverage
        const selected = [];
        const usedPacks = new Set();
        const usedPatterns = new Set();

        for (const item of scored) {
            if (selected.length >= this.opts.topK) break;

            // Embedding near-duplicate filter
            let tooSimilar = false;
            for (const s of selected) {
                const d = cosineSimilarity(item.mem.embedding, s.mem.embedding);
                if (d >= this.opts.diversifyEmbThreshold) {
                    tooSimilar = true;
                    break;
                }
            }
            if (tooSimilar) continue;

            // diversify by pack (mostly for mistakes)
            if (this.opts.diversifyByPack && item.mem.type === "mistake" && item.mem.packKeys?.length) {
                const pack = item.mem.packKeys[0];
                if (pack && usedPacks.has(pack)) continue;
            }

            // diversify by pattern
            if (this.opts.diversifyByPattern && item.mem.patternKey) {
                if (usedPatterns.has(item.mem.patternKey)) continue;
            }

            selected.push(item);

            if (item.mem.packKeys?.length) usedPacks.add(item.mem.packKeys[0]);
            if (item.mem.patternKey) usedPatterns.add(item.mem.patternKey);
        }

        // Build prompt injection lines (short)
        const mistakes = [];
        const examples = [];

        for (const { mem } of selected) {
            if (mem.type === "mistake" && mistakes.length < this.opts.maxMistakes) {
                // choose 1-2 top lessons only
                const lesson = (mem.lessons?.[0] || mem.ruleIds?.[0] || mem.comment || "").trim();
                const line = clampText(lesson, this.opts.maxLessonChars);
                if (line) mistakes.push(line);
            }

            if (mem.type === "example" && examples.length < this.opts.maxExamples) {
                const head = `[Pattern:${mem.patternKey}] ${mem.comment || "Good pattern"}`
                    .trim()
                    .slice(0, this.opts.maxLessonChars);

                const sk = mem.yamlSkeleton ? `\nSkeleton:\n${clampText(mem.yamlSkeleton, this.opts.maxSkeletonChars)}` : "";
                examples.push((head + sk).trim());
            }

            if (mistakes.length >= this.opts.maxMistakes && examples.length >= this.opts.maxExamples) break;
        }

        const result = { mistakes, examples };
        // Cache result for 5 minutes
        if (cache) await cache.set(cacheKey, result, 5 * 60 * 1000).catch(() => {});
        return result;
    }

    /**
     * Phase 4: Validate feedback before storing
     * @param {Object} feedback - Feedback object
     * @returns {{valid: boolean, reason?: string}} Validation result
     */
    validateFeedback({ prompt, generatedYaml, score, comment }) {
        // Check for minimum content
        const yamlLen = String(generatedYaml || "").trim().length;
        const promptLen = String(prompt || "").trim().length;
        const commentLen = String(comment || "").trim().length;

        // Reject empty or too short YAML
        if (yamlLen < 20) {
            return { valid: false, reason: "YAML too short (< 20 chars)" };
        }

        // Require at least prompt or comment for context
        if (promptLen < 3 && commentLen < 3) {
            return { valid: false, reason: "Need prompt or comment for context" };
        }

        // Score validation
        const userScore = Number(score ?? 0);
        if (isNaN(userScore) || userScore < 1 || userScore > 5) {
            return { valid: false, reason: "Score must be 1-5" };
        }

        // Spam detection: check for repeated characters
        const spamPattern = /(.)\1{10,}/;
        if (spamPattern.test(comment || "") || spamPattern.test(prompt || "")) {
            return { valid: false, reason: "Spam pattern detected" };
        }

        // Check for valid YAML structure (has skill/mob block)
        const hasValidStructure = /^[A-Za-z0-9_-]+:\s*$/m.test(generatedYaml || "");
        if (!hasValidStructure) {
            return { valid: false, reason: "No valid YAML block structure detected" };
        }

        return { valid: true };
    }

    /**
     * storeReview — "1 bậc hiệu quả hơn"
     * - Không nhồi raw YAML vào embedding
     * - Lưu lessons + skeleton + patternKey + features
     * - ruleIds lấy từ evaluation/fixReport
     * - Phase 4: includes feedback validation
     */
    async storeReview({
        prompt,
        generatedYaml,
        score,
        comment,
        evaluation = null,
        fixReport = null,
        source = "user_review",
        useForPrompt = true,
        skipValidation = false,
    }) {
        if (!this.isInitialized) await this.init();

        // Phase 4: Validate feedback before storing
        if (!skipValidation) {
            const validation = this.validateFeedback({ prompt, generatedYaml, score, comment });
            if (!validation.valid) {
                console.warn(`[LearningManager] Feedback rejected: ${validation.reason}`);
                return false;
            }
        }

        const userScore = Number(score ?? 0);
        const type = userScore <= 3 ? "mistake" : "example";

        const yaml = String(generatedYaml || "");
        const yamlHash = sha1(clampText(yaml, 15000)); // hash stable, avoid huge compute

        const ruleIds = [
            ...extractRuleIdsFromFixReport(fixReport),
            ...extractRuleIdsFromEvaluation(evaluation),
        ];
        const fixActions = extractFixActionIds(fixReport);

        // lessons derived from MM5 rules
        const lessons = buildLessons(ruleIds);

        // pack keys (for diversify)
        const packKeys = [...new Set(ruleIds.map(rulePack))].filter(Boolean);

        // features + pattern
        const features = extractYamlFeatures(yaml);
        const patternKey = derivePatternKey(features, ruleIds);

        // skeleton: short, human-usable, không dài
        const yamlSkeleton = buildYamlSkeleton(yaml, ruleIds, this.opts.maxSkeletonChars);

        // embedding text is structured, compact
        const embedText = buildEmbeddingText({
            type,
            prompt: clampText(prompt || "", 1500),
            comment: clampText(comment || "", 1000),
            lessons: lessons.slice(0, 6), // cap
            patternKey,
            features,
        });

        // Get embedding - try MCP first, fallback to local
        let embedding = null;
        if (this.useMCP && mcpManager && await mcpManager.isAvailable()) {
            try {
                embedding = await mcpManager.getEmbedding(embedText);
            } catch (error) {
                console.warn("[LearningManager] MCP embedding failed, using local:", error?.message);
            }
        }

        // Fallback to local embedder
        if (!embedding) {
            embedding = await this.getEmbedding(embedText);
        }

        if (!embedding) return false;

        // stats telemetry
        for (const rid of ruleIds) {
            this.ruleCounts[rid] = (this.ruleCounts[rid] || 0) + 1;
        }

        // record
        const record = {
            id: nowId(),
            type,
            prompt: String(prompt || ""),
            comment: String(comment || ""),
            userScore,
            createdAt: Date.now(),
            source,
            useForPrompt: !!useForPrompt,

            ruleIds,
            fixActions,
            packKeys,
            lessons,

            patternKey,
            features,
            yamlSkeleton,

            yamlHash,

            // optionally store raw yaml for debugging (off by default)
            yamlRaw: this.opts.storeRawYaml ? clampText(yaml, 30000) : undefined,

            embedding,
        };

        // dedupe
        const dedupeKey = sha1(`${record.type}|${record.patternKey}|${record.prompt}|${record.comment}|${record.yamlHash}`);
        if (this._dedupe.has(dedupeKey)) return true;
        this._dedupe.add(dedupeKey);
        record.dedupeKey = dedupeKey;

        // Best-effort: also persist into PostgreSQL (shared with MCP memory)
        if (pgStore?.available) {
            try {
                await pgStore.insert(record);
            } catch (e) {
                console.warn("[LearningManager] Postgres insert failed:", e?.message || e);
            }
        }

        // Store in MCP if available
        if (this.useMCP && mcpManager && await mcpManager.isAvailable()) {
            try {
                const success = await mcpManager.storeMemory(embedText, embedding, {
                    type: type,
                    prompt: String(prompt || ""),
                    comment: String(comment || ""),
                    userScore: userScore,
                    source: source,
                    useForPrompt: useForPrompt,
                    ruleIds: ruleIds,
                    fixActions: fixActions,
                    packKeys: packKeys,
                    lessons: lessons,
                    patternKey: patternKey,
                    features: features,
                    yamlSkeleton: yamlSkeleton,
                    yamlHash: yamlHash,
                    dedupeKey: dedupeKey
                });

                if (success) {
                    console.log(`[LearningManager] Stored ${type} in MCP. score=${userScore}, rules=${ruleIds.length}, pattern=${patternKey}`);
                    // Also store locally as backup
                    this.memories.unshift(record);
                    if (this.memories.length > this.opts.maxRecords) {
                        this.memories = this.memories.slice(0, this.opts.maxRecords);
                        this._dedupe = new Set(this.memories.map((m) => m.dedupeKey).filter(Boolean));
                    }
                    this._saveSoon();
                    return true;
                }
            } catch (error) {
                console.warn("[LearningManager] MCP store failed, falling back to local:", error?.message);
            }
        }

        // Fallback to local storage
        this.memories.unshift(record);

        // prune
        if (this.memories.length > this.opts.maxRecords) {
            this.memories = this.memories.slice(0, this.opts.maxRecords);
            this._dedupe = new Set(this.memories.map((m) => m.dedupeKey).filter(Boolean));
        }

        this._saveSoon();
        console.log(`[LearningManager] Stored ${type} locally. score=${userScore}, rules=${ruleIds.length}, pattern=${patternKey}`);
        return true;
    }

    _saveSoon() {
        if (this._saveTimer) return;
        this._saveTimer = setTimeout(() => {
            this._saveTimer = null;
            this._writePromise = this._writePromise.then(() => this._flush()).catch(() => { });
        }, 250);
    }

    async _flush() {
        try {
            const payload = {
                version: 3,
                savedAt: Date.now(),
                ruleCounts: this.ruleCounts,
                records: this.memories,
            };
            await fs.writeFile(FEEDBACK_TMP, JSON.stringify(payload, null, 2), "utf8");
            await fs.rename(FEEDBACK_TMP, FEEDBACK_FILE);
        } catch (e) {
            console.warn("[LearningManager] Save failed:", e?.message || e);
        }
    }

    // ---------------- Backward compatibility ----------------
    async searchContext(query) {
        return this.retrieveContext(query);
    }

    async addFeedback(entry) {
        return this.storeReview({
            prompt: entry.query,
            generatedYaml: entry.generatedYaml,
            score: entry.score,
            comment: entry.userFeedback,
            evaluation: entry.evaluation || null,
            fixReport: entry.fixReport || null,
            source: "user_review",
            useForPrompt: true,
        });
    }

    /**
     * IMPORTANT: Auto feedback only for telemetry; do not inject into prompt.
     * This prevents “memory pollution”.
     */
    async addAutoFeedback(query, errors) {
        return this.storeReview({
            prompt: query,
            generatedYaml: "",
            score: 1,
            comment: `System detected errors: ${(errors || []).join("; ")}`,
            evaluation: null,
            fixReport: null,
            source: "system_autocheck",
            useForPrompt: false,
        });
    }
}

module.exports = new LearningManager();
