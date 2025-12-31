/**
 * Environment variables validation
 */

const Joi = require('joi');

const envSchema = Joi.object({
  NODE_ENV: Joi.string()
    .valid('development', 'production', 'test')
    .default('development'),
  
  PORT: Joi.number().default(5000),
  
  // API Keys - at least one required
  TROLLLLM_API_KEY: Joi.string().optional(),
  ANTHROPIC_API_KEY: Joi.string().optional(),
  OPENAI_API_KEY: Joi.string().optional(),
  
  // Base URL
  TROLLLLM_BASE_URL: Joi.string().uri().default('https://chat.trollllm.xyz/v1'),
  
  // Default model
  DEFAULT_MODEL: Joi.string().optional(),
  
  // Database (optional)
  DATABASE_URL: Joi.string().optional(),
  MEMORY_DB_URL: Joi.string().optional(),
  
  // Redis (optional)
  REDIS_URL: Joi.string().default('redis://localhost:6379'),

  // Queue (optional)
  // If true, the API process will also run a BullMQ Worker in-process (simple dev mode).
  // If false, you should run `node server/queue/worker.js` as a separate process.
  QUEUE_RUN_WORKER_IN_PROCESS: Joi.string().valid('true', 'false', '1', '0').default('true'),

  // Pipeline timeouts / retries (optional)
  LLM_TIMEOUT_MS: Joi.number().default(60000),
  LLM_MAX_ATTEMPTS: Joi.number().default(2),
  RAG_TIMEOUT_MS: Joi.number().default(20000),
  RAG_MAX_ATTEMPTS: Joi.number().default(2),
  
  // MCP Configuration
  USE_MCP_MEMORY: Joi.string().valid('true', 'false', '1', '0').optional(),
  GITHUB_TOKEN: Joi.string().optional(),
  // Optional per-minute cap for MCP memory/search calls (defensive throttle)
  MCP_MEMORY_MAX_CALLS_PER_MINUTE: Joi.number().min(1).default(120),
  
  // Logging
  LOG_LEVEL: Joi.string()
    .valid('error', 'warn', 'info', 'debug')
    .default('info'),

  // Phase 4: Embeddings configuration
  EMBEDDING_PROVIDER: Joi.string()
    .valid('local', 'openai')
    .default('local'),
  OPENAI_EMBEDDING_MODEL: Joi.string()
    .default('text-embedding-3-small'),
  
  // Rate Limiting (optional)
  RATE_LIMIT_WINDOW_MS: Joi.number().default(900000), // 15 minutes
  RATE_LIMIT_MAX_REQUESTS: Joi.number().default(10)
}).unknown();

const { error, value } = envSchema.validate(process.env);

if (error) {
  throw new Error(`Config validation error: ${error.message}`);
}

// Validate at least one API key exists
if (!value.TROLLLLM_API_KEY && !value.ANTHROPIC_API_KEY && !value.OPENAI_API_KEY) {
  throw new Error(
    'At least one API key (TROLLLLM_API_KEY, ANTHROPIC_API_KEY, or OPENAI_API_KEY) must be set'
  );
}

module.exports = value;




