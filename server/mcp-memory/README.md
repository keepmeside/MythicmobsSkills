# MCP Memory Server

A Model Context Protocol (MCP) server for AI memory storage and retrieval using PostgreSQL with pgvector for semantic search and knowledge graph relations.

## Features

- **Semantic Search**: Store and search memories using vector embeddings (all-MiniLM-L6-v2)
- **Knowledge Graph**: Create relations between memories
- **Auto-Embedding**: Automatically generates embeddings when storing memories
- **Filtering**: Filter by type, tags, user context
- **Pagination**: List memories with pagination support

## Prerequisites

1. **PostgreSQL** with pgvector extension installed
2. **Node.js** 18+ 

### Installing pgvector

#### Docker (Recommended)
```bash
docker run -d --name postgres-vector \
  -e POSTGRES_PASSWORD=yourpassword \
  -e POSTGRES_DB=mythic_memory \
  -p 5432:5432 \
  pgvector/pgvector:pg16
```

#### Manual Installation
```bash
# Ubuntu/Debian
sudo apt install postgresql-16-pgvector

# macOS with Homebrew
brew install pgvector

# Build from source
git clone --branch v0.7.0 https://github.com/pgvector/pgvector.git
cd pgvector
make
make install
```

## Installation

```bash
cd server/mcp-memory
npm install
npm run build
```

## Database Setup

1. Create database:
```sql
CREATE DATABASE mythic_memory;
```

2. Run migrations:
```bash
npm run migrate
```

Or manually:
```sql
-- Connect to mythic_memory database
\c mythic_memory

-- Enable pgvector
CREATE EXTENSION IF NOT EXISTS vector;

-- Run schema.sql
\i src/db/schema.sql
```

## Environment Variables

Set in your `.env` file:

```env
# Required
MEMORY_DB_URL=postgresql://user:password@localhost:5432/mythic_memory
USE_MCP_MEMORY=true

# Optional
NODE_ENV=development
```

## Usage

### Start the server directly
```bash
npm start
```

### With MCPManager
The server is automatically started by `MCPManager` when `USE_MCP_MEMORY=true`.

## MCP Tools

### memory_store
Store a new memory with auto-generated embedding.

```json
{
  "content": {
    "text": "Always validate YAML syntax before output",
    "metadata": { "skill": "damage_skill", "score": 9 }
  },
  "type": "insight",
  "tags": ["yaml", "validation"],
  "importance_score": 0.8,
  "user_context": "mythicmobs-generator"
}
```

### memory_search
Search memories using semantic similarity.

```json
{
  "query": "how to validate yaml output",
  "limit": 5,
  "threshold": 0.7,
  "type": "insight",
  "include_relations": true
}
```

### memory_delete
Delete a memory by ID.

```json
{
  "id": 123
}
```

### memory_list
List memories with filters and pagination.

```json
{
  "limit": 20,
  "offset": 0,
  "type": "error",
  "order_by": "importance_score",
  "order": "desc"
}
```

### memory_relate
Create a relation between two memories (knowledge graph).

```json
{
  "source_id": 1,
  "target_id": 2,
  "relation_type": "related_to",
  "strength": 0.9
}
```

### memory_get_relations
Get relations for a memory.

```json
{
  "memory_id": 1,
  "direction": "both"
}
```

## Memory Types

| Type | Description |
|------|-------------|
| `insight` | Useful patterns or learnings |
| `error` | Mistakes to avoid |
| `example` | Good examples to follow |
| `fact` | Factual information |
| `preference` | User preferences |
| `context` | Contextual information |
| `rule` | Rules or constraints |

## Relation Types

| Type | Description |
|------|-------------|
| `related_to` | General relation |
| `causes` | A causes B |
| `contradicts` | A contradicts B |
| `supplements` | A adds to B |
| `supersedes` | A replaces B |
| `depends_on` | A requires B |
| `similar_to` | A is similar to B |

## Development

```bash
# Run in development mode
npm run dev

# Build
npm run build

# Run migrations
npm run migrate
```

## Troubleshooting

### pgvector extension not found
```sql
-- Check if extension is available
SELECT * FROM pg_available_extensions WHERE name = 'vector';

-- If not, install pgvector for your PostgreSQL version
```

### Slow vector search
For large datasets (>1000 rows), create an IVFFlat index:
```sql
CREATE INDEX idx_memories_embedding ON memories 
  USING ivfflat (embedding vector_cosine_ops) 
  WITH (lists = 100);
```

### Memory not found errors
Check that the memory ID exists:
```sql
SELECT id, type, created_at FROM memories ORDER BY id DESC LIMIT 10;
```
