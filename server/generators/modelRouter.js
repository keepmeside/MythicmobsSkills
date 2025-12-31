/**
 * Model router for selecting appropriate LLM models based on task and quality mode
 * 
 * @module generators/modelRouter
 */

const { DEFAULT_MODEL, MODEL_PRIORITIES, MODEL_CACHE_TTL_MS } = require("../constants/models");
const { DEFAULT_VALUES } = require("../constants/defaults");
const logger = require("../utils/logger");
const cache = require("../cache");

/**
 * Model router class for intelligent model selection
 */
class ModelRouter {
  /**
   * @param {Object} client - OpenAI client instance
   * @param {Object} options - Router options
   * @param {number} options.cacheTtlMs - Cache TTL in milliseconds
   */
  constructor(client, { cacheTtlMs = MODEL_CACHE_TTL_MS } = {}) {
    this.client = client;
    this.cacheTtlMs = cacheTtlMs;
    this._cache = null;
    this._cacheAt = 0;
  }

  /**
   * List available model IDs from the API
   * @returns {Promise<Array<string>>} Array of model IDs
   */
  async listModelIds() {
    const now = Date.now();
    if (this._cache && now - this._cacheAt < this.cacheTtlMs) return this._cache;
    try {
      // Phase 3: cache model list across requests (Redis-optional)
      const cached = await cache.get("models:list");
      if (Array.isArray(cached) && cached.length) {
        this._cache = cached;
        this._cacheAt = now;
        return cached;
      }

      const res = await this.client.models.list();
      const ids = (res?.data || []).map((m) => m.id).filter(Boolean);
      this._cache = ids;
      this._cacheAt = now;
      await cache.set("models:list", ids, this.cacheTtlMs);
      return ids;
    } catch (error) {
      logger.warn("Failed to list models, using cache", { error: error.message });
      this._cache = [];
      this._cacheAt = now;
      return [];
    }
  }

  /**
   * Extract date from model ID
   * @param {string} id - Model ID
   * @returns {number} Extracted date or 0
   */
  static extractDate(id) {
    const m = String(id || "").match(/(\d{8})(?!.*\d{8})/);
    return m ? Number(m[1]) : 0;
  }

  /**
   * Rank model ID by date
   * @param {string} id - Model ID
   * @returns {Object} Ranked model object
   */
  static rankId(id) {
    return { date: ModelRouter.extractDate(id), id: String(id) };
  }

  /**
   * Compare two ranked models
   * @param {Object} a - First ranked model
   * @param {Object} b - Second ranked model
   * @returns {number} Comparison result
   */
  static compare(a, b) {
    if (a.date !== b.date) return b.date - a.date;
    return b.id.localeCompare(a.id);
  }

  /**
   * Pick best matching model from IDs based on includes list
   * @param {Array<string>} ids - Available model IDs
   * @param {Array<string>} includes - Keywords to match
   * @returns {string|null} Best matching model ID or null
   */
  pick(ids, includes) {
    const inc = (includes || []).map((x) => String(x).toLowerCase()).filter(Boolean);
    const filtered = (ids || []).filter((id) => inc.some((k) => String(id).toLowerCase().includes(k)));
    if (!filtered.length) return null;
    return filtered.map((id) => ModelRouter.rankId(id)).sort(ModelRouter.compare)[0].id;
  }

  /**
   * Choose appropriate model for a task
   * @param {string} task - Task type (planner, skill, mob, refiner, validate, effects)
   * @param {number} complexity - Complexity score (optional)
   * @param {string} qualityMode - Quality mode (fast, balanced, quality)
   * @returns {Promise<string>} Selected model ID
   */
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

module.exports = ModelRouter;


