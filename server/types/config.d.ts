/**
 * Configuration Types
 */

/** Environment configuration */
export interface EnvConfig {
  NODE_ENV: 'development' | 'production' | 'test';
  PORT: number;

  // API Keys
  TROLLLLM_API_KEY?: string;
  ANTHROPIC_API_KEY?: string;
  OPENAI_API_KEY?: string;

  // Base URL
  TROLLLLM_BASE_URL: string;

  // Default model
  DEFAULT_MODEL?: string;

  // Database
  DATABASE_URL?: string;
  MEMORY_DB_URL?: string;

  // Redis
  REDIS_URL: string;

  // MCP Configuration
  USE_MCP_MEMORY?: string;
  GITHUB_TOKEN?: string;

  // Logging
  LOG_LEVEL: 'error' | 'warn' | 'info' | 'debug';

  // Rate Limiting
  RATE_LIMIT_WINDOW_MS: number;
  RATE_LIMIT_MAX_REQUESTS: number;

  // Queue
  QUEUE_RUN_WORKER_IN_PROCESS?: string;

  // LLM Retry/Timeout
  LLM_TIMEOUT_MS: number;
  LLM_MAX_ATTEMPTS: number;

  // RAG Retry/Timeout
  RAG_TIMEOUT_MS: number;
  RAG_MAX_ATTEMPTS: number;

  // Embeddings (Phase 4)
  EMBEDDING_PROVIDER: 'local' | 'openai';
  OPENAI_EMBEDDING_MODEL: string;
}

/** Model priorities configuration */
export interface ModelPriorities {
  skill: {
    fast: string[];
    balanced: string[];
    quality: string[];
  };
  mob: {
    default: string[];
  };
  refiner: {
    default: string[];
  };
  planner: {
    fast: string[];
    balanced: string[];
    quality: string[];
  };
}

/** Default values configuration */
export interface DefaultValues {
  MAX_RETRIES: number;
  TRUNCATE_DEBUG_CHARS: number;
  MAX_TOKENS: number;
  TEMPERATURE: {
    DEFAULT: number;
    RETRY: number;
  };
  RAG: {
    TOP_K: number;
    MAX_CHARS_PER_DOC: number;
    MAX_TOTAL_CHARS: number;
  };
  QUALITY_MODE: {
    FAST: string;
    BALANCED: string;
    QUALITY: string;
  };
  MODE: {
    AUTO: string;
    SKILL: string;
    MOB: string;
    BOTH: string;
  };
}

