-- MCP Memory Server Database Schema
-- Requires PostgreSQL with pgvector extension

-- Enable pgvector extension (requires superuser or extension installed)
CREATE EXTENSION IF NOT EXISTS vector;

-- Memory entries table
CREATE TABLE IF NOT EXISTS memories (
    id SERIAL PRIMARY KEY,
    content JSONB NOT NULL,                    -- { text: string, metadata: any }
    type VARCHAR(50) DEFAULT 'insight',        -- insight, error, example, fact, etc.
    source VARCHAR(100),                       -- where the memory came from
    tags TEXT[],                               -- searchable tags
    embedding vector(384),                     -- all-MiniLM-L6-v2 dimension
    importance_score FLOAT DEFAULT 0.5,        -- 0-1 importance weight
    user_context VARCHAR(100),                 -- app context identifier
    confidence FLOAT DEFAULT 1.0,              -- 0-1 confidence level
    access_count INTEGER DEFAULT 0,            -- how many times accessed
    last_accessed TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Relations table for knowledge graph
CREATE TABLE IF NOT EXISTS memory_relations (
    id SERIAL PRIMARY KEY,
    source_memory_id INTEGER REFERENCES memories(id) ON DELETE CASCADE,
    target_memory_id INTEGER REFERENCES memories(id) ON DELETE CASCADE,
    relation_type VARCHAR(50) NOT NULL,        -- related_to, causes, contradicts, supplements, etc.
    strength FLOAT DEFAULT 1.0,                -- 0-1 relation strength
    metadata JSONB,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(source_memory_id, target_memory_id, relation_type)
);

-- Create indexes after table has data for better IVFFlat performance
-- For small datasets, use exact search first
CREATE INDEX IF NOT EXISTS idx_memories_type ON memories(type);
CREATE INDEX IF NOT EXISTS idx_memories_user_context ON memories(user_context);
CREATE INDEX IF NOT EXISTS idx_memories_tags ON memories USING GIN(tags);
CREATE INDEX IF NOT EXISTS idx_memories_importance ON memories(importance_score DESC);
CREATE INDEX IF NOT EXISTS idx_memories_created ON memories(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_memory_relations_source ON memory_relations(source_memory_id);
CREATE INDEX IF NOT EXISTS idx_memory_relations_target ON memory_relations(target_memory_id);
CREATE INDEX IF NOT EXISTS idx_memory_relations_type ON memory_relations(relation_type);

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Trigger for auto-updating updated_at
DROP TRIGGER IF EXISTS update_memories_updated_at ON memories;
CREATE TRIGGER update_memories_updated_at
    BEFORE UPDATE ON memories
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Note: Create IVFFlat index after having at least 1000 rows for best performance:
-- CREATE INDEX idx_memories_embedding ON memories USING ivfflat (embedding vector_cosine_ops) WITH (lists = 100);
