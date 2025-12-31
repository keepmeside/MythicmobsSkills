## Server Folder Overview

This folder contains the **backend API + generation engine** for MythicMobs Generator.

The code is already mostly modular; the main groups are:

- **Core**
  - `server.js` – Express API server (routes, health, analytics API, MCP stats).
  - `generator.js` – High‑level orchestration / wrapper around `generators/index.js`.
  - `generators/` – Planner, refiner, skill & mob generators, execution tracer, model router.
  - `learningManager.js` / `learning/` – Learning system (feedback, memories, embeddings).
  - `analytics.js` – Analytics tracking (Postgres/SQLite).
  - `wikiRag.js` – MythicMobs wiki RAG (AWS MCP + filesystem cache).
  - `api/` – AutoFix + Mythic rules APIs.
  - `parser/` – Mythic line & simple YAML parsers.

- **Infra (platform + shared utilities)**
  - `config/` – Joi‑validated env config.
  - `db/` & `db_data/` – Postgres connection + on‑disk DB data (shared with MCP Memory).
  - `cache/` – In‑memory + Redis cache abstraction.
  - `queue/` – BullMQ + inline queue abstraction and worker.
  - `middleware/` – Express middlewares: security headers, rate limit, sanitizer, error handler.
  - `utils/` – Shared utilities (hashing, retry, sanitizer, branding, input normalization, etc.).
  - `constants/` – Default values, model config, RAG query templates, advanced mechanics.
  - `rules/` – MM5 rule specs + runtime rule engine.
  - `validators/` – Input validation (Joi / express‑validator).

- **MCP**
  - `mcp/` – All local MCP plumbing:
    - `mcpClient.js` – Generic stdio MCP client.
    - `mcpManager.js` – Orchestrates filesystem, analytics, memory, GitHub MCP servers.
    - `mcpAnalyticsServer.js` – MCP server exposing analytics via tools.
    - `mcpEvaluatorServer.js` – MCP server for YAML evaluation / autofix.
    - `mcpSseClient.js` – SSE‑based MCP client (used by `wikiRag` when needed).
    - `mcpSecurity.js` – MCP rate limit + metering + stats (`/api/system/mcp-stats`).
  - `mcp-memory/` – Separate package for the Memory MCP server (TypeScript project).
  - `MCP_SECURITY.md` – Notes on MCP security model (stdio‑only, DNS rebinding considerations).

- **Data / Logs**
  - `data/` – Local data: analytics DB, feedback, dictionary, wiki/github caches.
  - `logs/` – Runtime logs (should be git‑ignored in production).

### How to run

- **API server**:
  - From `server/`:
    - `npm install`
    - `npm run start` (or `node server.js`)
- **Queue worker** (for async jobs if you run BullMQ out‑of‑process):
  - From `server/`:
    - `npm run start:worker` (or `node queue/worker.js`)
- **MCP Memory (optional, for learning system)**:
  - From `server/mcp-memory/`:
    - `npm install`
    - `npm run build`
  - Then ensure `.env` in `server/` has:
    - `USE_MCP_MEMORY=true`
    - `MEMORY_DB_URL=postgres://.../mcp_ai_memory`

The top‑level tests have been removed from `server/` for a production‑light tree; `npm test` runs `jest --passWithNoTests` and will exit cleanly even without test files.


