/**
 * Model constants and configuration
 * 
 * @module constants/models
 */

/**
 * Default model to use when no specific model is selected
 * @type {string}
 */
const DEFAULT_MODEL = process.env.DEFAULT_MODEL || "claude-opus-4-5-20251101";

/**
 * Model priorities for different tasks and quality modes
 * @type {Object}
 * @property {Object} planner - Model priorities for planning tasks
 * @property {Object} skill - Model priorities for skill generation
 * @property {Object} mob - Model priorities for mob generation
 * @property {Object} refiner - Model priorities for refinement tasks
 */
const MODEL_PRIORITIES = {
  planner: {
    fast: ["sonnet", "gpt-4o", "claude-sonnet"],
    balanced: ["opus", "claude-opus", "gpt-5", "sonnet", "gpt-4o"],
    quality: ["opus", "claude-opus", "gpt-5"]
  },
  skill: {
    fast: ["sonnet", "gpt-4o", "claude-sonnet"],
    balanced: ["opus", "claude-opus", "gpt-5", "sonnet", "gpt-4o"],
    quality: ["opus", "claude-opus", "gpt-5"]
  },
  mob: {
    default: ["sonnet", "gpt-4o", "claude-sonnet", "opus"]
  },
  refiner: {
    default: ["sonnet", "gpt-4o", "claude-sonnet"]
  }
};

/**
 * Model list cache TTL in milliseconds
 * @type {number}
 * @default 300000 (5 minutes)
 */
const MODEL_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

module.exports = {
  DEFAULT_MODEL,
  MODEL_PRIORITIES,
  MODEL_CACHE_TTL_MS
};

