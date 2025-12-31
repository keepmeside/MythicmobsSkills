 X# Phân Tích Nhược Điểm và Kế Hoạch Cải Thiện
## MythicMobs AI Generator Tool

**Ngày tạo:** 2024  
**Phiên bản:** 1.0  
**Tác giả:** Development Team

---

## 📋 Executive Summary

### Trạng Thái Hiện Tại (2025)

- ✅ Đã hoàn thành **Phase 1**: Security, Error handling, Basic testing đã được triển khai trong code hiện tại (`env.js`, `errorHandler`, `validators`, `logger`, `security/sanitize middleware`, Jest, unit tests).
- ✅ Đã triển khai phần lớn **Phase 2 - Code refactoring** cho `generator.js`: tách thành các modules trong thư mục `generators/` và `utils/`, sau đó `generator.js` delegate sang orchestrator mới.
- ✅ Đã thêm **OpenAPI/Swagger docs** và một phần JSDoc cho modules mới.
- ⏳ Chưa triển khai: Database migration sang PostgreSQL/pgvector, queue system, Redis cache, advanced MM5 support (metaskills, skill trees), TypeScript.

### Tổng Quan

MythicMobs AI Generator là một công cụ web-based sử dụng AI để tự động tạo YAML configuration cho plugin MythicMobs của Minecraft. Dự án hiện tại có nền tảng tốt với kiến trúc AI pipeline phức tạp, learning system, và auto-fix engine, nhưng cần cải thiện ở nhiều khía cạnh để đạt production-ready quality.

### Điểm Mạnh Chính

✅ **AI Pipeline Mạnh Mẽ**
- Multi-stage generation pipeline (Planner → RAG → Refiner → Generator)
- Intelligent model routing dựa trên complexity
- Retry mechanism với validation loop

✅ **Learning System Tiên Tiến**
- Semantic memory với embeddings
- Pattern recognition và rule extraction
- Feedback loop để cải thiện chất lượng

✅ **Auto-Fix Engine**
- AST-based parsing và validation
- Rule-based auto-correction
- MM5 compliance checking

✅ **UI/UX Hiện Đại**
- CodeMirror editor với syntax highlighting
- Real-time diagnostics
- History management

### Điểm Yếu Chính

❌ **Code Organization**
- File `generator.js` quá dài (1000+ dòng)
- Thiếu TypeScript
- Magic numbers/strings

❌ **Testing & QA**
- Thiếu unit tests
- Thiếu integration tests
- Test coverage thấp

❌ **Security & Performance**
- API keys trong code
- Không có authentication
- File-based storage không scale

❌ **Documentation**
- Thiếu API documentation
- Comments chưa đầy đủ
- Không có architecture docs

---

## 🔍 Phân Tích Chi Tiết Theo Category

### 2.1 Code Organization & Architecture

#### Nhược Điểm

**File: `server/generator.js` (1039 dòng)**

1. **Monolithic Structure**
   - File quá dài, khó maintain
   - Nhiều responsibilities trong một file
   - Khó test và debug

2. **Thiếu TypeScript**
   - Không có type safety
   - Dễ có runtime errors
   - IDE support kém

3. **Magic Numbers/Strings**
   ```javascript
   // Line 82: Magic number
   function truncateForDebug(text, maxChars = 4500) {
   
   // Line 397: Magic string
   const DEFAULT_MODEL = process.env.DEFAULT_MODEL || "claude-opus-4-5-20251101";
   
   // Line 557-571: Hardcoded RAG queries
   const BASE_RAG_QUERIES = Object.freeze([
     "Skills Mechanics",
     "Skills Conditions",
     // ...
   ]);
   ```

4. **Tight Coupling**
   - Generator phụ thuộc trực tiếp vào nhiều modules
   - Khó mock cho testing
   - Khó thay thế components

#### Cách Sửa Chữa

**1. Refactor thành Modules**

Tách `generator.js` thành các modules riêng biệt:

```
server/
  generators/
    index.js              # Main export
    planner.js            # Planning logic
    refiner.js            # Refinement logic
    skillGenerator.js     # Skill generation
    mobGenerator.js       # Mob generation
    modelRouter.js        # Model selection
    executionTracer.js    # Tracing logic
  utils/
    yamlSanitizer.js      # YAML cleaning utilities
    domainSeparator.js    # Skill/Mob separation
    complexityEstimator.js # Complexity scoring
  constants/
    models.js             # Model constants
    ragQueries.js         # RAG query templates
    defaults.js           # Default values
```

**Code Example: Before**

```javascript
// server/generator.js (current - monolithic)
async function generateMythic(payload) {
  // 200+ lines of planning logic
  const planRaw = await callChat({...});
  
  // 100+ lines of RAG logic
  const ragHit = await wikiRag.retrieve({...});
  
  // 300+ lines of skill generation
  if (intent === "skill" || intent === "both") {
    // ... complex logic
  }
  
  // 200+ lines of mob generation
  if (intent === "mob" || intent === "both") {
    // ... complex logic
  }
}
```

**Code Example: After**

```javascript
// server/generators/planner.js
class Planner {
  constructor(openaiClient, prompts) {
    this.client = openaiClient;
    this.prompts = prompts;
  }
  
  async plan(input, complexity, qualityMode) {
    const model = await this.modelRouter.choose("planner", complexity, qualityMode);
    const planRaw = await this.callChat({
      model,
      system: this.prompts.SYSTEM_PLANNER,
      user: this.prompts.buildPlannerUserPrompt(input),
      temperature: 0.0,
      max_tokens: 900,
    });
    return this.safeJsonExtract(planRaw) || {};
  }
}

// server/generators/skillGenerator.js
class SkillGenerator {
  constructor(openaiClient, prompts, wikiRag, autoFixEngine) {
    this.client = openaiClient;
    this.prompts = prompts;
    this.wikiRag = wikiRag;
    this.autoFixEngine = autoFixEngine;
  }
  
  async generate(input, plan, wikiContext, learningBlocks) {
    // Focused skill generation logic
    const refiner = new Refiner(this.client, this.prompts);
    const refinedPrompt = await refiner.refine(input, plan, wikiContext);
    
    // Generation with retry loop
    return await this.generateWithRetry(refinedPrompt, wikiContext, learningBlocks);
  }
}

// server/generators/index.js
async function generateMythic(payload) {
  const planner = new Planner(openai, prompts);
  const skillGen = new SkillGenerator(openai, prompts, wikiRag, autoFixEngine);
  const mobGen = new MobGenerator(openai, prompts, wikiRag);
  
  const plan = await planner.plan(input, complexity, qualityMode);
  const skillYaml = await skillGen.generate(input, plan, wikiContext, learningBlocks);
  const mobYaml = await mobGen.generate(input, plan, wikiContext);
  
  return { skillYaml, mobYaml, ... };
}
```

**2. Thêm TypeScript Definitions**

```typescript
// server/types/generator.ts
export interface GenerationInput {
  mode: 'auto' | 'skill' | 'mob' | 'both';
  freeform?: string;
  skill_name?: string;
  mechanic_input?: string;
  // ... other fields
  qualityMode: 'fast' | 'balanced' | 'quality';
  rag: {
    topK: number;
    maxCharsPerDoc: number;
    maxTotalChars: number;
    refreshWiki: boolean;
  };
}

export interface GenerationOutput {
  intent: string;
  models: Record<string, string>;
  wikiSources: Array<{ title: string; path: string; score: number }>;
  outputs: {
    skillYaml: string;
    mobYaml: string;
    yamlOriginal: string;
    yamlFixed: string;
    fixReport: FixReport | null;
    evaluation: Evaluation | null;
    assumptions: Assumption[];
  };
  warnings: string[];
  debug_info: DebugInfo;
}

// server/generators/index.ts
export async function generateMythic(
  payload: GenerationInput
): Promise<GenerationOutput> {
  // Type-safe implementation
}
```

**3. Extract Constants**

```javascript
// server/constants/models.js
export const DEFAULT_MODEL = "claude-opus-4-5-20251101";
export const MODEL_PRIORITIES = {
  skill: {
    fast: ["sonnet", "gpt-4o", "claude-sonnet"],
    balanced: ["opus", "claude-opus", "gpt-5", "sonnet", "gpt-4o"],
    quality: ["opus", "claude-opus", "gpt-5"]
  },
  mob: {
    default: ["sonnet", "gpt-4o", "claude-sonnet", "opus"]
  }
};

// server/constants/ragQueries.js
export const BASE_RAG_QUERIES = [
  "Skills Mechanics",
  "Skills Conditions",
  "Skills Targeters",
  "Skills Triggers",
  "Skills Effects Particles",
  "Projectile",
  "Missile",
  "onHit",
  "onEnd",
  "Damage",
  "Totem",
  "Aura",
  "Potion"
];

// server/constants/defaults.js
export const DEFAULT_VALUES = {
  MAX_RETRIES: 3,
  TRUNCATE_DEBUG_CHARS: 4500,
  MAX_TOKENS: 4096,
  TEMPERATURE: {
    DEFAULT: 0.0,
    RETRY: 0.2
  }
};
```

**Priority:** P1 (High)  
**Estimated Effort:** 2-3 weeks  
**Dependencies:** None

---

### 2.2 Testing & Quality Assurance

#### Nhược Điểm

**Thiếu Test Coverage**

1. **Không có Unit Tests**
   - Parser không được test
   - Validator không được test
   - Auto-fix engine không được test
   - Utilities không được test

2. **Không có Integration Tests**
   - Generation pipeline không được test end-to-end
   - API endpoints không được test
   - Learning system không được test

3. **Test Files Hiện Có**
   - `server/test/patcher.test.js` - Chỉ có một test file
   - Không có test cho core functionality

#### Cách Sửa Chữa

**1. Setup Testing Framework**

```json
// server/package.json
{
  "scripts": {
    "test": "jest",
    "test:watch": "jest --watch",
    "test:coverage": "jest --coverage",
    "test:integration": "jest --config jest.integration.config.js"
  },
  "devDependencies": {
    "jest": "^29.7.0",
    "@jest/globals": "^29.7.0",
    "supertest": "^6.3.3"
  }
}
```

```javascript
// server/jest.config.js
module.exports = {
  testEnvironment: 'node',
  coveragePathIgnorePatterns: [
    '/node_modules/',
    '/test/',
    '/db_data/'
  ],
  collectCoverageFrom: [
    '**/*.js',
    '!**/node_modules/**',
    '!**/test/**'
  ],
  coverageThreshold: {
    global: {
      branches: 70,
      functions: 70,
      lines: 70,
      statements: 70
    }
  }
};
```

**2. Unit Tests cho Parser**

```javascript
// server/parser/__tests__/mythicLineParser.test.js
const { MythicLineParser } = require('../mythicLineParser');

describe('MythicLineParser', () => {
  let parser;
  
  beforeEach(() => {
    parser = new MythicLineParser();
  });
  
  describe('parse', () => {
    test('should parse simple mechanic', () => {
      const result = parser.parse('- damage{a=10} @Target');
      expect(result.mechanic).toBe('damage');
      expect(result.args.a).toBe('10');
      expect(result.targeter.name).toBe('Target');
    });
    
    test('should parse projectile with velocity', () => {
      const result = parser.parse('- projectile{v=20;i=1} @Forward{f=15}');
      expect(result.mechanic).toBe('projectile');
      expect(result.args.v).toBe('20');
      expect(result.targeter.name).toBe('Forward');
      expect(result.targeter.args.f).toBe('15');
    });
    
    test('should parse skill mechanic with trigger', () => {
      const result = parser.parse('- skill{skill=Fireball} @Target ~onInteract');
      expect(result.mechanic).toBe('skill');
      expect(result.args.skill).toBe('Fireball');
      expect(result.trigger).toBe('~onInteract');
    });
    
    test('should handle inline conditions', () => {
      const result = parser.parse('- damage{a=10} @Target ?targetwithin{d=10}');
      expect(result.inlineConds).toHaveLength(1);
      expect(result.inlineConds[0].raw).toContain('targetwithin');
    });
  });
});
```

**3. Unit Tests cho Validator**

```javascript
// server/rules/__tests__/runtime.test.js
const { evaluateMm5 } = require('../runtime');
const { parse } = require('../../parser/simpleParser');

describe('MM5 Rule Evaluation', () => {
  test('should detect missing skill parameter', () => {
    const yaml = `
Fireball:
  Cooldown: 5
  Skills:
    - skill{} @Target
    `;
    const ast = parse(yaml);
    const issues = evaluateMm5(ast);
    
    expect(issues).toHaveLength(1);
    expect(issues[0].code).toBe('SKILL_MECHANIC_MISSING_SKILL_PARAM');
    expect(issues[0].fixable).toBe(true);
  });
  
  test('should detect missing projectile velocity', () => {
    const yaml = `
Fireball:
  Cooldown: 5
  Skills:
    - projectile{i=1} @Forward{f=20}
    `;
    const ast = parse(yaml);
    const issues = evaluateMm5(ast);
    
    expect(issues.some(i => i.code === 'PROJECTILE_MISSING_VELOCITY_CHAIN')).toBe(true);
  });
  
  test('should detect damage without targeter', () => {
    const yaml = `
Fireball:
  Cooldown: 5
  Skills:
    - damage{a=10}
    `;
    const ast = parse(yaml);
    const issues = evaluateMm5(ast);
    
    expect(issues.some(i => i.code === 'TARGETER_MISSING_FOR_DAMAGE')).toBe(true);
  });
});
```

**4. Integration Tests cho Generation Pipeline**

```javascript
// server/__tests__/integration/generation.test.js
const request = require('supertest');
const app = require('../../server');

describe('Generation Pipeline Integration', () => {
  test('should generate skill from freeform input', async () => {
    const response = await request(app)
      .post('/api/mythic/generate')
      .send({
        mode: 'skill',
        freeform: 'Tạo skill Fireball bắn cầu lửa gây 10 damage',
        qualityMode: 'fast'
      })
      .expect(200);
    
    expect(response.body.outputs.skillYaml).toBeDefined();
    expect(response.body.outputs.skillYaml).toContain('Fireball');
    expect(response.body.intent).toBe('skill');
  });
  
  test('should handle both skill and mob generation', async () => {
    const response = await request(app)
      .post('/api/mythic/generate')
      .send({
        mode: 'both',
        skill_name: 'SummonMinion',
        mob_name: 'MinionZombie',
        mob_type: 'ZOMBIE'
      })
      .expect(200);
    
    expect(response.body.outputs.skillYaml).toBeDefined();
    expect(response.body.outputs.mobYaml).toBeDefined();
  });
  
  test('should apply auto-fixes', async () => {
    // Mock LLM to return YAML with known issues
    const response = await request(app)
      .post('/api/mythic/generate')
      .send({
        mode: 'skill',
        skill_name: 'TestSkill',
        mechanic_input: 'damage without targeter'
      })
      .expect(200);
    
    // Check that auto-fix was applied
    if (response.body.outputs.fixReport) {
      expect(response.body.outputs.fixReport.applied.length).toBeGreaterThan(0);
    }
  });
});
```

**5. Test cho Learning System**

```javascript
// server/__tests__/learningManager.test.js
const learningManager = require('../learningManager');

describe('LearningManager', () => {
  beforeAll(async () => {
    await learningManager.init();
  });
  
  test('should store feedback', async () => {
    const result = await learningManager.storeReview({
      prompt: 'test skill',
      generatedYaml: 'TestSkill:\n  Cooldown: 5',
      score: 5,
      comment: 'Good skill',
      evaluation: { issues: [] },
      fixReport: null
    });
    
    expect(result).toBe(true);
  });
  
  test('should retrieve relevant context', async () => {
    const context = await learningManager.retrieveContext('fireball projectile');
    expect(context.mistakes).toBeInstanceOf(Array);
    expect(context.examples).toBeInstanceOf(Array);
  });
});
```

**Priority:** P0 (Critical)  
**Estimated Effort:** 1-2 weeks  
**Dependencies:** None

---

### 2.3 Error Handling & Logging

#### Nhược Điểm

**File: `server/generator.js`**

1. **Error Messages Không Rõ Ràng**
   ```javascript
   // Line 102: Generic error
   catch (e) {
     console.error("[Generator] callChat failed:", e?.message || e);
     throw e;
   }
   ```

2. **Thiếu Structured Logging**
   - Chỉ dùng `console.error` và `console.log`
   - Không có log levels
   - Không có request tracing
   - Không có error context

3. **Không Có Error Recovery**
   - Fail fast without retry strategies
   - Không có fallback mechanisms
   - Không có graceful degradation

**File: `server/server.js`**

```javascript
// Line 30-35: Generic error handling
catch (err) {
  console.error("Generate error:", err);
  res.status(500).json({
    error: "GENERATION_FAILED",
    message: err?.message || String(err),
  });
}
```

#### Cách Sửa Chữa

**1. Custom Error Classes**

```javascript
// server/errors/GeneratorError.js
class GeneratorError extends Error {
  constructor(message, code, statusCode = 500, details = {}) {
    super(message);
    this.name = 'GeneratorError';
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
    Error.captureStackTrace(this, this.constructor);
  }
}

class LLMError extends GeneratorError {
  constructor(message, model, details = {}) {
    super(
      `LLM call failed: ${message}`,
      'LLM_ERROR',
      502,
      { model, ...details }
    );
    this.name = 'LLMError';
  }
}

class ValidationError extends GeneratorError {
  constructor(message, issues = []) {
    super(
      `Validation failed: ${message}`,
      'VALIDATION_ERROR',
      400,
      { issues }
    );
    this.name = 'ValidationError';
  }
}

class RAGError extends GeneratorError {
  constructor(message, query, details = {}) {
    super(
      `RAG retrieval failed: ${message}`,
      'RAG_ERROR',
      503,
      { query, ...details }
    );
    this.name = 'RAGError';
  }
}

module.exports = {
  GeneratorError,
  LLMError,
  ValidationError,
  RAGError
};
```

**2. Structured Logging với Winston**

```javascript
// server/utils/logger.js
const winston = require('winston');
const path = require('path');

const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.errors({ stack: true }),
    winston.format.json()
  ),
  defaultMeta: {
    service: 'mythicmobs-generator',
    version: process.env.npm_package_version || '1.0.0'
  },
  transports: [
    new winston.transports.File({
      filename: path.join(__dirname, '../logs/error.log'),
      level: 'error'
    }),
    new winston.transports.File({
      filename: path.join(__dirname, '../logs/combined.log')
    })
  ]
});

if (process.env.NODE_ENV !== 'production') {
  logger.add(new winston.transports.Console({
    format: winston.format.combine(
      winston.format.colorize(),
      winston.format.simple()
    )
  }));
}

// Request context middleware
logger.withContext = (context) => {
  return logger.child({ requestId: context.requestId, userId: context.userId });
};

module.exports = logger;
```

**3. Error Handling Middleware**

```javascript
// server/middleware/errorHandler.js
const logger = require('../utils/logger');
const { GeneratorError } = require('../errors/GeneratorError');

function errorHandler(err, req, res, next) {
  const requestId = req.id || 'unknown';
  const context = { requestId, path: req.path, method: req.method };
  
  // Log error
  logger.withContext(context).error('Request failed', {
    error: {
      message: err.message,
      stack: err.stack,
      code: err.code,
      details: err.details
    }
  });
  
  // Handle known errors
  if (err instanceof GeneratorError) {
    return res.status(err.statusCode).json({
      error: err.code,
      message: err.message,
      details: err.details,
      requestId
    });
  }
  
  // Handle unknown errors
  const isDevelopment = process.env.NODE_ENV === 'development';
  res.status(500).json({
    error: 'INTERNAL_SERVER_ERROR',
    message: isDevelopment ? err.message : 'An internal error occurred',
    requestId,
    ...(isDevelopment && { stack: err.stack })
  });
}

module.exports = errorHandler;
```

**4. Retry Strategy với Exponential Backoff**

```javascript
// server/utils/retry.js
const logger = require('./logger');

async function retryWithBackoff(
  fn,
  options = {}
) {
  const {
    maxRetries = 3,
    initialDelay = 1000,
    maxDelay = 10000,
    backoffFactor = 2,
    retryable = (err) => err.statusCode >= 500
  } = options;
  
  let lastError;
  let delay = initialDelay;
  
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      
      if (attempt === maxRetries || !retryable(error)) {
        throw error;
      }
      
      logger.warn(`Retry attempt ${attempt + 1}/${maxRetries}`, {
        error: error.message,
        delay
      });
      
      await new Promise(resolve => setTimeout(resolve, delay));
      delay = Math.min(delay * backoffFactor, maxDelay);
    }
  }
  
  throw lastError;
}

module.exports = { retryWithBackoff };
```

**5. Usage trong Generator**

```javascript
// server/generators/skillGenerator.js
const { LLMError } = require('../errors/GeneratorError');
const { retryWithBackoff } = require('../utils/retry');
const logger = require('../utils/logger');

class SkillGenerator {
  async generateWithRetry(refinedPrompt, wikiContext, learningBlocks) {
    const context = { skillName: this.input.skill_name };
    
    try {
      return await retryWithBackoff(
        async () => {
          const draft = await this.callChat({
            model: this.skillModel,
            system: this.skillSystemPrompt,
            user: this.buildSkillUserPrompt(refinedPrompt, wikiContext, learningBlocks),
            temperature: 0.0,
            max_tokens: 4096
          });
          
          return this.sanitizeYamlCandidate(draft);
        },
        {
          maxRetries: 3,
          retryable: (err) => err instanceof LLMError && err.statusCode >= 500
        }
      );
    } catch (error) {
      logger.withContext(context).error('Skill generation failed after retries', {
        error: error.message,
        skillName: this.input.skill_name
      });
      throw new LLMError(
        `Failed to generate skill after retries: ${error.message}`,
        this.skillModel,
        { skillName: this.input.skill_name }
      );
    }
  }
}
```

**Priority:** P0 (Critical)  
**Estimated Effort:** 1 week  
**Dependencies:** None

---

### 2.4 Performance & Scalability

#### Nhược Điểm

1. **Không Có Request Queuing**
   - Tất cả requests xử lý đồng thời
   - Không có rate limiting
   - Có thể overwhelm server

2. **File-Based Storage**
   - `server/data/feedback_vectors.json` - Single file storage
   - Không scale với nhiều users
   - Race conditions khi write
   - Không có indexing

3. **Không Có Caching**
   - RAG queries chạy lại mỗi lần
   - Model list không được cache lâu
   - Dictionary không được cache

4. **Synchronous Operations**
   - Một số operations chạy tuần tự không cần thiết
   - Không tận dụng parallel processing

#### Cách Sửa Chữa

**1. Job Queue với Bull**

```javascript
// server/queue/generationQueue.js
const Queue = require('bull');
const Redis = require('ioredis');

const redis = new Redis(process.env.REDIS_URL || 'redis://localhost:6379');

const generationQueue = new Queue('generation', {
  redis: {
    host: process.env.REDIS_HOST || 'localhost',
    port: process.env.REDIS_PORT || 6379
  },
  defaultJobOptions: {
    attempts: 3,
    backoff: {
      type: 'exponential',
      delay: 2000
    },
    removeOnComplete: {
      age: 3600, // Keep completed jobs for 1 hour
      count: 100 // Keep max 100 completed jobs
    }
  }
});

// Process jobs
generationQueue.process('generate', async (job) => {
  const { payload } = job.data;
  const { generateMythic } = require('../generators');
  
  job.progress(10);
  const result = await generateMythic(payload);
  job.progress(100);
  
  return result;
});

// Add job with priority
async function queueGeneration(payload, priority = 0) {
  return await generationQueue.add('generate', { payload }, {
    priority,
    jobId: `gen-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`
  });
}

module.exports = { generationQueue, queueGeneration };
```

**2. Rate Limiting Middleware**

```javascript
// server/middleware/rateLimiter.js
const rateLimit = require('express-rate-limit');
const RedisStore = require('rate-limit-redis');
const Redis = require('ioredis');

const redis = new Redis(process.env.REDIS_URL || 'redis://localhost:6379');

const generationLimiter = rateLimit({
  store: new RedisStore({
    client: redis,
    prefix: 'rl:gen:'
  }),
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10, // 10 requests per window
  message: 'Too many generation requests, please try again later',
  standardHeaders: true,
  legacyHeaders: false
});

const apiLimiter = rateLimit({
  store: new RedisStore({
    client: redis,
    prefix: 'rl:api:'
  }),
  windowMs: 1 * 60 * 1000, // 1 minute
  max: 60, // 60 requests per minute
  message: 'Too many requests, please try again later'
});

module.exports = { generationLimiter, apiLimiter };
```

**3. Database Migration (PostgreSQL)**

```javascript
// server/database/schema.sql
CREATE TABLE IF NOT EXISTS feedback_vectors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type VARCHAR(20) NOT NULL CHECK (type IN ('mistake', 'example')),
  prompt TEXT NOT NULL,
  comment TEXT,
  user_score INTEGER DEFAULT 0,
  created_at TIMESTAMP DEFAULT NOW(),
  source VARCHAR(50) DEFAULT 'user_review',
  use_for_prompt BOOLEAN DEFAULT true,
  rule_ids TEXT[],
  pack_keys TEXT[],
  lessons TEXT[],
  pattern_key VARCHAR(100),
  features JSONB,
  yaml_skeleton TEXT,
  yaml_hash VARCHAR(64),
  embedding VECTOR(384), -- pgvector extension
  dedupe_key VARCHAR(64) UNIQUE,
  INDEX idx_embedding ON feedback_vectors USING ivfflat (embedding vector_cosine_ops),
  INDEX idx_pattern_key ON feedback_vectors(pattern_key),
  INDEX idx_created_at ON feedback_vectors(created_at DESC)
);

CREATE INDEX IF NOT EXISTS idx_embedding_similarity 
ON feedback_vectors 
USING ivfflat (embedding vector_cosine_ops)
WITH (lists = 100);
```

```javascript
// server/database/feedbackRepository.js
const { Pool } = require('pg');
const pool = new Pool({
  connectionString: process.env.DATABASE_URL
});

class FeedbackRepository {
  async store(record) {
    const query = `
      INSERT INTO feedback_vectors (
        type, prompt, comment, user_score, source, use_for_prompt,
        rule_ids, pack_keys, lessons, pattern_key, features,
        yaml_skeleton, yaml_hash, embedding, dedupe_key
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
      ON CONFLICT (dedupe_key) DO NOTHING
      RETURNING id
    `;
    
    const values = [
      record.type,
      record.prompt,
      record.comment,
      record.userScore,
      record.source,
      record.useForPrompt,
      record.ruleIds,
      record.packKeys,
      record.lessons,
      record.patternKey,
      JSON.stringify(record.features),
      record.yamlSkeleton,
      record.yamlHash,
      JSON.stringify(record.embedding),
      record.dedupeKey
    ];
    
    const result = await pool.query(query, values);
    return result.rows[0]?.id;
  }
  
  async retrieveSimilar(queryEmbedding, limit = 10, minSimilarity = 0.33) {
    const query = `
      SELECT 
        id, type, prompt, comment, user_score, created_at,
        rule_ids, lessons, pattern_key, features, yaml_skeleton,
        1 - (embedding <=> $1::vector) as similarity
      FROM feedback_vectors
      WHERE use_for_prompt = true
        AND 1 - (embedding <=> $1::vector) >= $2
      ORDER BY embedding <=> $1::vector
      LIMIT $3
    `;
    
    const result = await pool.query(query, [
      JSON.stringify(queryEmbedding),
      minSimilarity,
      limit
    ]);
    
    return result.rows;
  }
}

module.exports = new FeedbackRepository();
```

**4. Caching Layer**

```javascript
// server/cache/cacheManager.js
const Redis = require('ioredis');

const redis = new Redis(process.env.REDIS_URL || 'redis://localhost:6379');

class CacheManager {
  async get(key) {
    const value = await redis.get(key);
    return value ? JSON.parse(value) : null;
  }
  
  async set(key, value, ttl = 3600) {
    await redis.setex(key, ttl, JSON.stringify(value));
  }
  
  async invalidate(pattern) {
    const keys = await redis.keys(pattern);
    if (keys.length > 0) {
      await redis.del(...keys);
    }
  }
  
  // Cache RAG results
  async getRAGResult(queries) {
    const key = `rag:${this.hashQueries(queries)}`;
    return await this.get(key);
  }
  
  async setRAGResult(queries, result, ttl = 7200) {
    const key = `rag:${this.hashQueries(queries)}`;
    await this.set(key, result, ttl);
  }
  
  // Cache model list
  async getModelList(ttl = 300) {
    const cached = await this.get('models:list');
    if (cached) return cached;
    
    // Fetch and cache
    const models = await this.fetchModelList();
    await this.set('models:list', models, ttl);
    return models;
  }
  
  hashQueries(queries) {
    const crypto = require('crypto');
    return crypto.createHash('sha256')
      .update(queries.sort().join('|'))
      .digest('hex');
  }
}

module.exports = new CacheManager();
```

**Architecture Diagram: Queue System**

```mermaid
flowchart TD
    A[Client Request] --> B[Rate Limiter]
    B --> C{Within Limit?}
    C -->|No| D[429 Too Many Requests]
    C -->|Yes| E[Queue Job]
    E --> F[Redis Queue]
    F --> G[Worker Process]
    G --> H[Generation Pipeline]
    H --> I[Cache Check]
    I -->|Hit| J[Return Cached]
    I -->|Miss| K[Execute Generation]
    K --> L[Store Result]
    L --> M[Update Cache]
    M --> N[Return Result]
    G --> O[WebSocket/SSE]
    O --> P[Client Updates]
```

**Priority:** P1 (High)  
**Estimated Effort:** 2-3 weeks  
**Dependencies:** Redis, PostgreSQL setup

---

### 2.5 Security

#### Nhược Điểm

**File: `server/generator.js`**

```javascript
// Line 16-20: API keys từ environment nhưng không validate
const API_KEY =
  process.env.TROLLLLM_API_KEY ||
  process.env.ANTHROPIC_API_KEY ||
  process.env.OPENAI_API_KEY;

if (!API_KEY) {
  throw new Error("Missing API key...");
}
```

**File: `server/server.js`**

1. **Không Có Authentication**
   - API endpoints public
   - Không có user management
   - Không có authorization

2. **Input Validation Yếu**
   - Không validate request body structure
   - Không sanitize user input
   - Không check payload size limits

3. **Sensitive Data Exposure**
   - Error messages có thể leak internal info
   - Debug info exposed trong responses

#### Cách Sửa Chữa

**1. Environment Variables Validation**

```javascript
// server/config/env.js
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
  
  // Database
  DATABASE_URL: Joi.string().required(),
  REDIS_URL: Joi.string().default('redis://localhost:6379'),
  
  // JWT
  JWT_SECRET: Joi.string().required(),
  JWT_EXPIRES_IN: Joi.string().default('7d'),
  
  // Rate Limiting
  RATE_LIMIT_WINDOW_MS: Joi.number().default(900000),
  RATE_LIMIT_MAX_REQUESTS: Joi.number().default(10)
}).unknown();

const { error, value } = envSchema.validate(process.env);

if (error) {
  throw new Error(`Config validation error: ${error.message}`);
}

// Validate at least one API key exists
if (!value.TROLLLLM_API_KEY && !value.ANTHROPIC_API_KEY && !value.OPENAI_API_KEY) {
  throw new Error('At least one API key (TROLLLLM_API_KEY, ANTHROPIC_API_KEY, or OPENAI_API_KEY) must be set');
}

module.exports = value;
```

**2. JWT Authentication**

```javascript
// server/middleware/auth.js
const jwt = require('jsonwebtoken');
const config = require('../config/env');

function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  
  if (!token) {
    return res.status(401).json({ error: 'AUTH_REQUIRED', message: 'Authentication token required' });
  }
  
  jwt.verify(token, config.JWT_SECRET, (err, user) => {
    if (err) {
      return res.status(403).json({ error: 'INVALID_TOKEN', message: 'Invalid or expired token' });
    }
    
    req.user = user;
    next();
  });
}

function optionalAuth(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  
  if (token) {
    jwt.verify(token, config.JWT_SECRET, (err, user) => {
      if (!err) {
        req.user = user;
      }
    });
  }
  
  next();
}

module.exports = { authenticateToken, optionalAuth };
```

**3. Input Validation với Joi**

```javascript
// server/validators/generationValidator.js
const Joi = require('joi');

const generationSchema = Joi.object({
  mode: Joi.string().valid('auto', 'skill', 'mob', 'both').default('auto'),
  freeform: Joi.string().max(2000).allow(''),
  
  skill_name: Joi.string().max(100).allow(''),
  conditions_input: Joi.string().max(1000).allow(''),
  mechanic_input: Joi.string().max(2000).allow(''),
  effect_input: Joi.string().max(2000).allow(''),
  damage_input: Joi.string().max(1000).allow(''),
  cooldown: Joi.string().max(50).default('0'),
  range: Joi.string().max(50).default('0'),
  target: Joi.string().max(100).allow(''),
  repeat: Joi.string().max(100).allow(''),
  
  mob_name: Joi.string().max(100).allow(''),
  mob_type: Joi.string().max(50).allow(''),
  mob_display: Joi.string().max(200).allow(''),
  mob_health: Joi.string().max(50).allow(''),
  mob_damage: Joi.string().max(50).allow(''),
  mob_ai: Joi.string().max(500).allow(''),
  mob_options: Joi.string().max(2000).allow(''),
  
  qualityMode: Joi.string().valid('fast', 'balanced', 'quality').default('balanced'),
  
  rag: Joi.object({
    topK: Joi.number().integer().min(1).max(20).default(8),
    maxCharsPerDoc: Joi.number().integer().min(100).max(5000).default(1100),
    maxTotalChars: Joi.number().integer().min(1000).max(20000).default(7000),
    refreshWiki: Joi.boolean().default(false)
  }).default()
}).unknown(false); // Reject unknown fields

function validateGenerationInput(req, res, next) {
  const { error, value } = generationSchema.validate(req.body, {
    abortEarly: false,
    stripUnknown: true
  });
  
  if (error) {
    return res.status(400).json({
      error: 'VALIDATION_ERROR',
      message: 'Invalid input data',
      details: error.details.map(d => ({
        field: d.path.join('.'),
        message: d.message
      }))
    });
  }
  
  req.validatedBody = value;
  next();
}

module.exports = { validateGenerationInput };
```

**4. Security Headers Middleware**

```javascript
// server/middleware/security.js
const helmet = require('helmet');

function setupSecurity(app) {
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        scriptSrc: ["'self'"],
        imgSrc: ["'self'", "data:", "https:"]
      }
    },
    hsts: {
      maxAge: 31536000,
      includeSubDomains: true,
      preload: true
    }
  }));
  
  // Remove sensitive headers
  app.use((req, res, next) => {
    res.removeHeader('X-Powered-By');
    next();
  });
}

module.exports = { setupSecurity };
```

**5. Sanitize Error Messages**

```javascript
// server/middleware/errorHandler.js (updated)
function errorHandler(err, req, res, next) {
  const isDevelopment = process.env.NODE_ENV === 'development';
  const requestId = req.id || 'unknown';
  
  // Log full error
  logger.withContext({ requestId }).error('Request failed', {
    error: {
      message: err.message,
      stack: err.stack,
      code: err.code
    }
  });
  
  // Sanitize error for client
  const sanitizedError = {
    error: err.code || 'INTERNAL_SERVER_ERROR',
    message: isDevelopment ? err.message : 'An error occurred',
    requestId
  };
  
  // Only include details in development
  if (isDevelopment && err.details) {
    sanitizedError.details = err.details;
  }
  
  res.status(err.statusCode || 500).json(sanitizedError);
}
```

**Priority:** P0 (Critical)  
**Estimated Effort:** 1 week  
**Dependencies:** JWT library, Joi

---

### 2.6 Documentation

#### Nhược Điểm

1. **Thiếu API Documentation**
   - Không có OpenAPI/Swagger specs
   - Endpoints không được document
   - Request/response schemas không rõ

2. **Comments Chưa Đầy Đủ**
   - Nhiều functions không có JSDoc
   - Complex logic không có explanations
   - Magic numbers không có comments

3. **Không Có Architecture Docs**
   - Không có ADRs (Architecture Decision Records)
   - Không có system design docs
   - Không có data flow diagrams

#### Cách Sửa Chữa

**1. OpenAPI/Swagger Documentation**

```yaml
# server/docs/openapi.yaml
openapi: 3.0.0
info:
  title: MythicMobs AI Generator API
  version: 1.0.0
  description: API for generating MythicMobs YAML configurations using AI

servers:
  - url: http://localhost:5000
    description: Development server
  - url: https://api.mythicmobs.ai
    description: Production server

paths:
  /api/mythic/generate:
    post:
      summary: Generate MythicMobs YAML
      tags:
        - Generation
      requestBody:
        required: true
        content:
          application/json:
            schema:
              $ref: '#/components/schemas/GenerationRequest'
      responses:
        '200':
          description: Generation successful
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/GenerationResponse'
        '400':
          description: Invalid input
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/ErrorResponse'
        '429':
          description: Rate limit exceeded
        '500':
          description: Internal server error

  /api/mythic/review:
    post:
      summary: Submit feedback for learning
      tags:
        - Learning
      security:
        - bearerAuth: []
      requestBody:
        required: true
        content:
          application/json:
            schema:
              $ref: '#/components/schemas/ReviewRequest'
      responses:
        '200':
          description: Feedback stored successfully
        '401':
          description: Unauthorized

components:
  schemas:
    GenerationRequest:
      type: object
      required: []
      properties:
        mode:
          type: string
          enum: [auto, skill, mob, both]
          default: auto
        freeform:
          type: string
          maxLength: 2000
        skill_name:
          type: string
          maxLength: 100
        qualityMode:
          type: string
          enum: [fast, balanced, quality]
          default: balanced
    
    GenerationResponse:
      type: object
      properties:
        intent:
          type: string
        models:
          type: object
        outputs:
          type: object
          properties:
            skillYaml:
              type: string
            mobYaml:
              type: string
        warnings:
          type: array
          items:
            type: string
    
    ErrorResponse:
      type: object
      properties:
        error:
          type: string
        message:
          type: string
        requestId:
          type: string
  
  securitySchemes:
    bearerAuth:
      type: http
      scheme: bearer
      bearerFormat: JWT
```

```javascript
// server/docs/swagger.js
const swaggerJsdoc = require('swagger-jsdoc');
const swaggerUi = require('swagger-ui-express');

const options = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'MythicMobs AI Generator API',
      version: '1.0.0'
    }
  },
  apis: ['./server/**/*.js'] // Path to API files
};

const swaggerSpec = swaggerJsdoc(options);

function setupSwagger(app) {
  app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));
}

module.exports = { setupSwagger };
```

**2. JSDoc Comments**

```javascript
// server/generators/skillGenerator.js
/**
 * Generates MythicMobs skill YAML from user input
 * 
 * @class SkillGenerator
 * @param {OpenAI} openaiClient - OpenAI client instance
 * @param {Object} prompts - Prompt templates
 * @param {MythicWikiRag} wikiRag - RAG system for wiki context
 * @param {AutoFixEngine} autoFixEngine - Engine for auto-fixing YAML
 */
class SkillGenerator {
  /**
   * Generates skill YAML with retry mechanism
   * 
   * @param {string} refinedPrompt - Refined prompt from architect
   * @param {string} wikiContext - Context from wiki RAG
   * @param {Object} learningBlocks - Learning blocks from memory system
   * @param {number} maxRetries - Maximum number of retry attempts (default: 3)
   * @returns {Promise<string>} Generated and sanitized YAML
   * @throws {LLMError} If generation fails after all retries
   * 
   * @example
   * const generator = new SkillGenerator(openai, prompts, wikiRag, autoFixEngine);
   * const yaml = await generator.generateWithRetry(refinedPrompt, wikiContext, learningBlocks);
   */
  async generateWithRetry(refinedPrompt, wikiContext, learningBlocks, maxRetries = 3) {
    // Implementation
  }
}
```

**3. Architecture Decision Records (ADRs)**

```markdown
# docs/adr/001-use-ast-based-parsing.md

# ADR 001: Use AST-based Parsing for YAML Validation

## Status
Accepted

## Context
We need to validate and fix MythicMobs YAML code. Two approaches were considered:
1. String-based regex parsing
2. AST-based parsing

## Decision
We chose AST-based parsing because:
- More reliable for complex YAML structures
- Easier to apply transformations
- Better error reporting with line numbers
- Supports incremental fixes

## Consequences
- Positive: More accurate validation, easier to extend
- Negative: Slightly more complex implementation, requires YAML parser dependency

## Alternatives Considered
- Regex-based parsing: Rejected due to fragility with nested structures
- Full YAML schema validation: Rejected due to MythicMobs-specific syntax
```

**Priority:** P1 (High)  
**Estimated Effort:** 1 week  
**Dependencies:** swagger-jsdoc, swagger-ui-express

---

### 2.7 MythicMobs Integration

#### Nhược Điểm

Dựa trên [MythicMobs Wiki](https://git.mythiccraft.io/mythiccraft/MythicMobs/-/wikis/home), hệ thống hiện tại chưa hỗ trợ đầy đủ:

1. **Thiếu Support cho Advanced Mechanics**
   - Chỉ validate một số mechanics cơ bản
   - Không support tất cả mechanics trong wiki
   - Thiếu validation cho complex mechanics

2. **Thiếu Support cho Metaskills**
   - Không generate metaskills
   - Không validate metaskill structure
   - Không support skill chaining

3. **Thiếu Support cho SkillTree**
   - Không generate skill trees
   - Không validate skill tree structure

4. **Thiếu Support cho Advanced Targeters**
   - Chỉ support basic targeters
   - Không support complex targeter combinations
   - Thiếu validation cho targeter parameters

5. **Thiếu Support cho Conditions**
   - Không generate complex conditions
   - Không validate condition syntax
   - Thiếu support cho inline conditions

#### Cách Sửa Chữa

**1. Expand Rule Engine với More Mechanics**

```javascript
// server/rules/mm5.js (expanded)
const RULE_SPECS_MM5 = [
  // Existing rules...
  
  // Advanced Mechanics
  {
    id: "MECHANIC_MISSING_REQUIRED_PARAMS",
    pack: "mechanics",
    severity: "error",
    priority: 1,
    message: "Mechanic requires specific parameters based on type",
    check: (line, mechanicRegistry) => {
      const required = mechanicRegistry.getRequiredParams(line.mechanic);
      return required.every(param => line.args[param] || line.args[param.toLowerCase()]);
    }
  },
  
  {
    id: "MECHANIC_INVALID_PARAM_VALUE",
    pack: "mechanics",
    severity: "warning",
    priority: 5,
    message: "Parameter value is outside recommended range",
    check: (line, mechanicRegistry) => {
      const constraints = mechanicRegistry.getParamConstraints(line.mechanic);
      // Validate each parameter against constraints
    }
  },
  
  // Metaskills
  {
    id: "METASKILL_CIRCULAR_REFERENCE",
    pack: "metaskills",
    severity: "error",
    priority: 2,
    message: "Metaskill creates circular reference",
    check: (ast) => {
      // Detect circular skill calls
      const skillGraph = buildSkillGraph(ast);
      return !hasCycle(skillGraph);
    }
  },
  
  {
    id: "METASKILL_MISSING_TARGET",
    pack: "metaskills",
    severity: "error",
    priority: 3,
    message: "Metaskill call should specify target context",
    check: (line) => {
      return line.targeter || line.inheritsTarget;
    }
  },
  
  // SkillTree
  {
    id: "SKILLTREE_INVALID_STRUCTURE",
    pack: "skilltree",
    severity: "error",
    priority: 1,
    message: "SkillTree structure is invalid",
    check: (skillTree) => {
      // Validate skill tree structure
      return validateSkillTreeStructure(skillTree);
    }
  },
  
  // Advanced Targeters
  {
    id: "TARGETER_INVALID_COMBINATION",
    pack: "targeters",
    severity: "warning",
    priority: 6,
    message: "Targeter combination may not work as expected",
    check: (line) => {
      // Check for conflicting targeters
      return !hasConflictingTargeters(line);
    }
  },
  
  // Conditions
  {
    id: "CONDITION_INVALID_SYNTAX",
    pack: "conditions",
    severity: "error",
    priority: 2,
    message: "Condition syntax is invalid",
    check: (condition) => {
      return validateConditionSyntax(condition);
    }
  }
];
```

**2. Mechanic Registry**

```javascript
// server/registry/mechanicRegistry.js
const MECHANIC_REGISTRY = {
  damage: {
    requiredParams: ['amount', 'a'],
    optionalParams: ['ignoreArmor', 'preventKnockback'],
    paramConstraints: {
      amount: { min: 0, max: 1000, type: 'number' }
    }
  },
  projectile: {
    requiredParams: [],
    optionalParams: ['velocity', 'v', 'interval', 'i', 'onTick', 'onHit', 'onEnd'],
    paramConstraints: {
      velocity: { min: 0.1, max: 100, type: 'number' },
      interval: { min: 1, max: 100, type: 'integer' }
    }
  },
  skill: {
    requiredParams: ['skill', 's'],
    optionalParams: ['delay', 'target', 'trigger'],
    paramConstraints: {
      delay: { min: 0, max: 10000, type: 'integer' }
    }
  },
  // ... more mechanics from wiki
};

class MechanicRegistry {
  getRequiredParams(mechanicName) {
    const mechanic = MECHANIC_REGISTRY[mechanicName.toLowerCase()];
    return mechanic?.requiredParams || [];
  }
  
  getParamConstraints(mechanicName) {
    const mechanic = MECHANIC_REGISTRY[mechanicName.toLowerCase()];
    return mechanic?.paramConstraints || {};
  }
  
  isValidMechanic(mechanicName) {
    return mechanicName.toLowerCase() in MECHANIC_REGISTRY;
  }
}

module.exports = new MechanicRegistry();
```

**3. Metaskill Support**

```javascript
// server/generators/metaskillGenerator.js
class MetaskillGenerator {
  /**
   * Generates metaskill that chains multiple skills
   * 
   * @param {Array<string>} skillNames - Skills to chain
   * @param {Object} options - Chaining options
   * @returns {string} Metaskill YAML
   */
  generateMetaskill(skillNames, options = {}) {
    const { delay = 0, target = '@trigger', trigger } = options;
    
    const lines = skillNames.map((skillName, index) => {
      const lineDelay = delay * index;
      return `- skill{skill=${skillName};delay=${lineDelay}} ${target}${trigger ? ` ${trigger}` : ''}`;
    });
    
    return lines.join('\n');
  }
  
  /**
   * Detects circular references in skill calls
   */
  detectCircularReferences(ast) {
    const graph = this.buildSkillGraph(ast);
    return this.findCycles(graph);
  }
  
  buildSkillGraph(ast) {
    const graph = {};
    
    for (const [skillName, skill] of Object.entries(ast.skills)) {
      graph[skillName] = [];
      
      for (const line of skill.lines) {
        if (line.mechanic.toLowerCase() === 'skill') {
          const calledSkill = line.args.skill || line.args.s;
          if (calledSkill) {
            graph[skillName].push(calledSkill);
          }
        }
      }
    }
    
    return graph;
  }
}
```

**4. SkillTree Support**

```javascript
// server/generators/skillTreeGenerator.js
class SkillTreeGenerator {
  /**
   * Generates SkillTree YAML structure
   * Based on MythicMobs SkillTree documentation
   */
  generateSkillTree(treeConfig) {
    const { rootSkill, branches, requirements } = treeConfig;
    
    let yaml = `${rootSkill}Tree:\n`;
    yaml += `  Root: ${rootSkill}\n`;
    
    if (branches && branches.length > 0) {
      yaml += `  Branches:\n`;
      branches.forEach(branch => {
        yaml += `    - ${branch.skill}`;
        if (branch.requirement) {
          yaml += ` {requirement=${branch.requirement}}`;
        }
        yaml += '\n';
      });
    }
    
    return yaml;
  }
}
```

**Architecture Diagram: MM5 Structure Mapping**

```mermaid
graph TB
    A[MythicMobs YAML] --> B[Skills]
    A --> C[Mobs]
    A --> D[Items]
    A --> E[DropTables]
    A --> F[SkillTrees]
    
    B --> B1[Skill Block]
    B1 --> B2[Cooldown]
    B1 --> B3[Skills List]
    B3 --> B4[Mechanics]
    B3 --> B5[Targeters]
    B3 --> B6[Triggers]
    B3 --> B7[Conditions]
    
    B4 --> B4a[Basic Mechanics]
    B4 --> B4b[Advanced Mechanics]
    B4 --> B4c[Metaskills]
    
    B4a --> B4a1[damage]
    B4a --> B4a2[projectile]
    B4a --> B4a3[potion]
    B4a --> B4a4[aura]
    B4a --> B4a5[totem]
    
    B4b --> B4b1[effect]
    B4b --> B4b2[message]
    B4b --> B4b3[summon]
    B4b --> B4b4[velocity]
    
    B4c --> B4c1[skill calls]
    B4c --> B4c2[skill chains]
    B4c --> B4c3[circular refs]
    
    style B4c3 fill:#ff6b6b
    style B4c2 fill:#4ecdc4
    style B4c1 fill:#4ecdc4
```

**Priority:** P2 (Medium)  
**Estimated Effort:** 3-4 weeks  
**Dependencies:** Deep research into MM5 wiki

---

### 2.8 Learning System Improvements

#### Nhược Điểm

**File: `server/learningManager.js`**

1. **Local Embedding Model Chậm**
   ```javascript
   // Line 434: Local model có thể chậm
   this.embedder = await pipeline("feature-extraction", "Xenova/all-MiniLM-L6-v2");
   ```

2. **Không Có Feedback Validation**
   - Không validate feedback quality
   - Có thể bị memory pollution
   - Không filter spam/irrelevant feedback

3. **Memory Deduplication Có Thể Cải Thiện**
   - Chỉ dùng dedupeKey đơn giản
   - Không detect semantic duplicates
   - Không merge similar memories

#### Cách Sửa Chữa

**1. Cloud Embeddings**

```javascript
// server/learning/embeddingService.js
const OpenAI = require('openai');

class EmbeddingService {
  constructor() {
    this.openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY
    });
    this.model = 'text-embedding-3-small'; // 1536 dimensions
    this.useLocal = process.env.USE_LOCAL_EMBEDDINGS === 'true';
    
    if (this.useLocal) {
      this.initLocalEmbedder();
    }
  }
  
  async getEmbedding(text) {
    if (this.useLocal) {
      return await this.getLocalEmbedding(text);
    }
    
    return await this.getCloudEmbedding(text);
  }
  
  async getCloudEmbedding(text) {
    try {
      const response = await this.openai.embeddings.create({
        model: this.model,
        input: text.slice(0, 8000) // API limit
      });
      
      return response.data[0].embedding;
    } catch (error) {
      logger.error('Cloud embedding failed, falling back to local', { error });
      return await this.getLocalEmbedding(text);
    }
  }
  
  async getLocalEmbedding(text) {
    // Fallback to local model
    if (!this.localEmbedder) {
      await this.initLocalEmbedder();
    }
    
    const out = await this.localEmbedder(text, { 
      pooling: 'mean', 
      normalize: true 
    });
    return Array.from(out.data);
  }
}
```

**2. Feedback Validation Pipeline**

```javascript
// server/learning/feedbackValidator.js
class FeedbackValidator {
  /**
   * Validates feedback before storing
   */
  async validate(feedback) {
    const issues = [];
    
    // Check minimum length
    if (feedback.comment && feedback.comment.length < 10) {
      issues.push('Feedback comment too short');
    }
    
    // Check for spam patterns
    if (this.isSpam(feedback.comment)) {
      issues.push('Feedback appears to be spam');
    }
    
    // Check YAML validity if provided
    if (feedback.generatedYaml) {
      const yamlValid = await this.validateYAML(feedback.generatedYaml);
      if (!yamlValid) {
        issues.push('Generated YAML is invalid');
      }
    }
    
    // Check relevance score
    const relevance = await this.calculateRelevance(feedback);
    if (relevance < 0.3) {
      issues.push('Feedback relevance too low');
    }
    
    return {
      valid: issues.length === 0,
      issues
    };
  }
  
  isSpam(text) {
    const spamPatterns = [
      /(.)\1{10,}/, // Repeated characters
      /https?:\/\/[^\s]+/g, // URLs (might be legitimate, but flag for review)
      /[A-Z]{20,}/ // ALL CAPS
    ];
    
    return spamPatterns.some(pattern => pattern.test(text));
  }
  
  async calculateRelevance(feedback) {
    // Use embedding similarity to check if feedback is relevant to the prompt
    const promptEmbedding = await this.embeddingService.getEmbedding(feedback.prompt);
    const commentEmbedding = await this.embeddingService.getEmbedding(feedback.comment || '');
    
    const similarity = this.cosineSimilarity(promptEmbedding, commentEmbedding);
    return similarity;
  }
}
```

**3. Enhanced Memory Deduplication**

```javascript
// server/learning/memoryDeduplicator.js
class MemoryDeduplicator {
  /**
   * Detects and merges similar memories
   */
  async deduplicate(memories, similarityThreshold = 0.95) {
    const clusters = [];
    const processed = new Set();
    
    for (let i = 0; i < memories.length; i++) {
      if (processed.has(i)) continue;
      
      const cluster = [memories[i]];
      processed.add(i);
      
      for (let j = i + 1; j < memories.length; j++) {
        if (processed.has(j)) continue;
        
        const similarity = this.calculateSimilarity(memories[i], memories[j]);
        if (similarity >= similarityThreshold) {
          cluster.push(memories[j]);
          processed.add(j);
        }
      }
      
      if (cluster.length > 1) {
        clusters.push(this.mergeCluster(cluster));
      } else {
        clusters.push(cluster[0]);
      }
    }
    
    return clusters;
  }
  
  calculateSimilarity(mem1, mem2) {
    // Use embedding similarity
    if (mem1.embedding && mem2.embedding) {
      return this.cosineSimilarity(mem1.embedding, mem2.embedding);
    }
    
    // Fallback to text similarity
    return this.textSimilarity(mem1.comment, mem2.comment);
  }
  
  mergeCluster(cluster) {
    // Merge similar memories into one
    const merged = {
      ...cluster[0],
      comment: this.mergeComments(cluster.map(m => m.comment)),
      userScore: Math.round(cluster.reduce((sum, m) => sum + m.userScore, 0) / cluster.length),
      createdAt: Math.max(...cluster.map(m => m.createdAt)),
      ruleIds: [...new Set(cluster.flatMap(m => m.ruleIds || []))],
      lessons: this.mergeLessons(cluster.map(m => m.lessons || []))
    };
    
    return merged;
  }
}
```

**Priority:** P2 (Medium)  
**Estimated Effort:** 2 weeks  
**Dependencies:** OpenAI API for embeddings

---

## 📊 Priority Matrix

### P0 (Critical - Fix Ngay)

| Issue | Impact | Effort | Dependencies |
|-------|--------|--------|--------------|
| Security: API keys validation | High | 1 day | None |
| Error handling improvements | High | 1 week | None |
| Basic testing setup | High | 1-2 weeks | Jest |
| Input validation | High | 3 days | Joi |

**Timeline:** 2-3 weeks

### P1 (High - Fix Trong 1-2 Tuần)

| Issue | Impact | Effort | Dependencies |
|-------|--------|--------|--------------|
| Code refactoring (generator.js) | High | 2-3 weeks | None |
| Database migration | High | 1-2 weeks | PostgreSQL |
| API documentation | Medium | 1 week | swagger-jsdoc |
| Structured logging | Medium | 3 days | Winston |

**Timeline:** 4-6 weeks

### P2 (Medium - Fix Trong 1 Tháng)

| Issue | Impact | Effort | Dependencies |
|-------|--------|--------|--------------|
| Performance: Queue system | Medium | 2 weeks | Redis, Bull |
| Advanced MythicMobs support | Medium | 3-4 weeks | MM5 research |
| Enhanced learning system | Medium | 2 weeks | OpenAI API |
| Caching layer | Medium | 1 week | Redis |

**Timeline:** 6-8 weeks

### P3 (Low - Nice to Have)

| Issue | Impact | Effort | Dependencies |
|-------|--------|--------|--------------|
| TypeScript migration | Low | 4-6 weeks | TypeScript |
| Advanced UI features | Low | 2-3 weeks | None |
| Monitoring & analytics | Low | 2 weeks | Monitoring tools |

**Timeline:** 8-12 weeks

---

## 🗺️ Roadmap

### Phase 1: Foundation (Weeks 1-2) — **ĐÃ HOÀN THÀNH**

**Mục tiêu:** Fix critical issues, establish testing foundation

- [x] Security fixes
  - Environment variables validation (**đã có** `server/config/env.js`)
  - Input sanitization (**đã có** `middleware/sanitizeInput`, `utils/sanitizer`)
  - Security headers (**đã có** `middleware/security` dùng `helmet`)
- [x] Error handling
  - Custom error classes (**đã có** `errors/GeneratorError.js`)
  - Structured logging (**đã có** `utils/logger.js` dùng Winston)
  - Error recovery (**đã có retry loop + centralized `errorHandler`, còn có thể nâng cấp với queue/backoff)
- [x] Basic testing
  - Jest setup (**đã có** `jest.config.js`, scripts trong `package.json`)
  - Unit tests cho parser (**TODO** cho `parser/` – chưa triển khai)
  - Unit tests cho validator (**đã có** tests cho `generationValidator`, MM5 validator vẫn TODO)
  - Integration tests cho API (**đã có** `__tests__/integration/api.test.js` cho các route chính)

**Deliverables:**
- Secure, tested codebase
- Error handling framework
- Test coverage > 50%

### Phase 2: Stability (Weeks 3-4) — **ĐANG TRIỂN KHAI**

**Mục tiêu:** Improve code quality, add documentation

- [x] Code refactoring
  - Split generator.js (**đã tách** thành `generators/{planner,refiner,skillGenerator,mobGenerator,modelRouter,executionTracer}.js` + `utils/*`)
  - Extract constants (**đã có** `constants/{models,ragQueries,defaults}.js`)
  - Improve modularity (**đã có orchestrator** `generators/index.js` và `generator.js` chỉ còn role delegate)
- [ ] Database migration
  - PostgreSQL setup
  - Schema migration
  - Data migration script
- [x] Documentation
  - OpenAPI specs (**đã có** `docs/openapi.yaml` + Swagger UI `/api-docs`)
  - JSDoc comments (**đã thêm** cho các modules mới, cần mở rộng dần cho toàn bộ codebase)
  - Architecture docs

**Deliverables:**
- Modular, documented codebase
- Database-backed storage
- Complete API documentation

### Phase 3: Performance (Weeks 5-6)

**Mục tiêu:** Improve scalability and performance

- [ ] Queue system
  - Bull queue setup
  - Worker processes
  - Job monitoring
- [ ] Caching
  - Redis setup
  - Cache strategies
  - Cache invalidation
- [ ] Rate limiting
  - Rate limit middleware
  - Per-user limits
  - Priority queuing

**Deliverables:**
- Scalable architecture
- Improved response times
- Better resource utilization

### Phase 4: Enhancement (Weeks 7-10)

**Mục tiêu:** Advanced features and MM5 support

- [ ] Advanced MM5 support
  - Expanded mechanics
  - Metaskills
  - SkillTree
  - Advanced targeters
- [ ] Learning system improvements
  - Cloud embeddings
  - Feedback validation
  - Enhanced deduplication
- [ ] TypeScript migration (optional)
  - Type definitions
  - Gradual migration
  - Type safety

**Deliverables:**
- Full MM5 support
- Improved learning system
- Type-safe codebase (optional)

---

## 📈 Architecture Diagrams

### Current Architecture

```mermaid
flowchart TD
    A[Client] --> B[Express Server]
    B --> C[Generator.js<br/>1039 lines]
    C --> D[Planner]
    C --> E[RAG System]
    C --> F[Refiner]
    C --> G[Skill Generator]
    C --> H[Mob Generator]
    C --> I[Auto-Fix Engine]
    C --> J[Learning Manager]
    
    E --> K[AWS MCP]
    I --> L[Parser]
    I --> M[Validator]
    J --> N[File Storage<br/>feedback_vectors.json]
    J --> O[Local Embeddings]
    
    style C fill:#ff6b6b
    style N fill:#ff6b6b
    style O fill:#ffd93d
```

**Pain Points Highlighted:**
- 🔴 Monolithic generator.js
- 🔴 File-based storage
- 🟡 Local embeddings (slow)

### Proposed Architecture

```mermaid
flowchart TD
    A[Client] --> B[Rate Limiter]
    B --> C[Auth Middleware]
    C --> D[Express Server]
    D --> E[Job Queue<br/>Bull/Redis]
    
    E --> F[Worker Process]
    F --> G[Generation Pipeline]
    
    G --> H[Planner Module]
    G --> I[RAG System]
    G --> J[Refiner Module]
    G --> K[Skill Generator]
    G --> L[Mob Generator]
    G --> M[Auto-Fix Engine]
    G --> N[Learning Manager]
    
    I --> O[AWS MCP]
    I --> P[Cache Layer<br/>Redis]
    
    M --> Q[Parser]
    M --> R[Validator]
    M --> S[Rule Engine]
    
    N --> T[PostgreSQL<br/>pgvector]
    N --> U[Cloud Embeddings<br/>OpenAI]
    
    G --> V[WebSocket/SSE]
    V --> A
    
    style E fill:#4ecdc4
    style T fill:#4ecdc4
    style U fill:#4ecdc4
    style P fill:#4ecdc4
```

**Improvements:**
- ✅ Modular architecture
- ✅ Queue system for scalability
- ✅ Database storage
- ✅ Cloud embeddings
- ✅ Caching layer

### MM5 Structure Mapping

```mermaid
graph LR
    A[MythicMobs YAML] --> B[Skills]
    A --> C[Mobs]
    
    B --> D[Skill Block]
    D --> E[Metadata]
    D --> F[Skills List]
    
    E --> E1[Cooldown]
    E --> E2[Conditions]
    E --> E3[TargetConditions]
    
    F --> G[Mechanic Line]
    G --> G1[Mechanic]
    G --> G2[Args]
    G --> G3[Targeter]
    G --> G4[Trigger]
    G --> G5[Inline Conditions]
    
    G1 --> H1[Basic]
    G1 --> H2[Advanced]
    G1 --> H3[Metaskill]
    
    H1 --> I1[damage]
    H1 --> I2[projectile]
    H1 --> I3[potion]
    H1 --> I4[aura]
    H1 --> I5[totem]
    
    H2 --> J1[effect]
    H2 --> J2[message]
    H2 --> J3[summon]
    H2 --> J4[velocity]
    
    H3 --> K1[skill calls]
    H3 --> K2[skill chains]
    
    style H3 fill:#ffd93d
    style K1 fill:#ffd93d
    style K2 fill:#ffd93d
```

**Current Coverage:**
- ✅ Basic mechanics (damage, projectile, potion, aura, totem)
- 🟡 Advanced mechanics (partial)
- ❌ Metaskills (not supported)
- ❌ SkillTree (not supported)

---

## 📝 Code Examples Summary

### Before/After Patterns

**1. Error Handling**

```javascript
// BEFORE
catch (e) {
  console.error("Error:", e);
  throw e;
}

// AFTER
catch (error) {
  logger.withContext({ requestId }).error('Operation failed', {
    error: { message: error.message, stack: error.stack }
  });
  throw new GeneratorError('Operation failed', 'OPERATION_ERROR', 500, { originalError: error.message });
}
```

**2. Module Structure**

```javascript
// BEFORE: Everything in generator.js
async function generateMythic(payload) {
  // 1000+ lines
}

// AFTER: Modular
// generators/planner.js
class Planner { ... }

// generators/skillGenerator.js
class SkillGenerator { ... }

// generators/index.js
async function generateMythic(payload) {
  const planner = new Planner(...);
  const skillGen = new SkillGenerator(...);
  // Clean orchestration
}
```

**3. Storage**

```javascript
// BEFORE: File-based
const data = await fs.readFile('feedback_vectors.json');
const memories = JSON.parse(data);

// AFTER: Database
const memories = await feedbackRepository.retrieveSimilar(queryEmbedding, 10);
```

---

## 🔗 References

- [MythicMobs Wiki](https://git.mythiccraft.io/mythiccraft/MythicMobs/-/wikis/home)
- [MythicMobs Skills Documentation](https://git.mythiccraft.io/mythiccraft/MythicMobs/-/wikis/Skills)
- [MythicMobs Mechanics Documentation](https://git.mythiccraft.io/mythiccraft/MythicMobs/-/wikis/Mechanics)
- [Node.js Best Practices](https://github.com/goldbergyoni/nodebestpractices)
- [Express.js Security Best Practices](https://expressjs.com/en/advanced/best-practice-security.html)

---

## 📅 Changelog

- **2024-01-XX**: Initial analysis document created
- **Future**: Updates as improvements are implemented

---

**Document Status:** ✅ Complete  
**Last Updated:** 2024  
**Next Review:** After Phase 1 completion

