/**
 * Default values and configuration constants
 */

const DEFAULT_VALUES = {
  // Retry configuration
  MAX_RETRIES: 3,
  
  // Debug and truncation
  TRUNCATE_DEBUG_CHARS: 4500,
  
  // LLM configuration
  MAX_TOKENS: 4096,
  TEMPERATURE: {
    DEFAULT: 0.0,
    RETRY: 0.2
  },
  
  // RAG configuration
  RAG: {
    TOP_K: 8,
    MAX_CHARS_PER_DOC: 1100,
    MAX_TOTAL_CHARS: 7000
  },
  
  // Quality modes
  QUALITY_MODE: {
    FAST: "fast",
    BALANCED: "balanced",
    QUALITY: "quality"
  },
  
  // Generation modes
  MODE: {
    AUTO: "auto",
    SKILL: "skill",
    MOB: "mob",
    BOTH: "both"
  }
};

module.exports = {
  DEFAULT_VALUES
};




