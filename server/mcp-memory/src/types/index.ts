/**
 * TypeScript type definitions for MCP Memory Server
 */

export interface MemoryContent {
    text: string;
    metadata?: Record<string, any>;
}

export interface Memory {
    id: number;
    content: MemoryContent;
    type: MemoryType;
    source?: string;
    tags: string[];
    embedding?: number[];
    importance_score: number;
    user_context?: string;
    confidence: number;
    access_count: number;
    last_accessed?: Date;
    created_at: Date;
    updated_at: Date;
}

export type MemoryType =
    | 'insight'    // useful patterns or learnings
    | 'error'      // mistakes to avoid
    | 'example'    // good examples to follow
    | 'fact'       // factual information
    | 'preference' // user preferences
    | 'context'    // contextual information
    | 'rule';      // rules or constraints

export interface MemoryRelation {
    id: number;
    source_memory_id: number;
    target_memory_id: number;
    relation_type: RelationType;
    strength: number;
    metadata?: Record<string, any>;
    created_at: Date;
}

export type RelationType =
    | 'related_to'   // general relation
    | 'causes'       // A causes B
    | 'contradicts'  // A contradicts B
    | 'supplements'  // A adds to B
    | 'supersedes'   // A replaces B
    | 'depends_on'   // A requires B
    | 'similar_to';  // A is similar to B

// Tool input schemas
export interface MemoryStoreInput {
    content: MemoryContent;
    type?: MemoryType;
    source?: string;
    tags?: string[];
    importance_score?: number;
    user_context?: string;
    confidence?: number;
}

export interface MemorySearchInput {
    query: string;
    limit?: number;
    threshold?: number;
    type?: MemoryType;
    tags?: string[];
    user_context?: string;
    include_relations?: boolean;
}

export interface MemoryDeleteInput {
    id: number;
}

export interface MemoryListInput {
    limit?: number;
    offset?: number;
    type?: MemoryType;
    tags?: string[];
    user_context?: string;
    order_by?: 'created_at' | 'importance_score' | 'access_count';
    order?: 'asc' | 'desc';
}

export interface MemoryRelateInput {
    source_id: number;
    target_id: number;
    relation_type: RelationType;
    strength?: number;
    metadata?: Record<string, any>;
}

export interface MemoryGetRelationsInput {
    memory_id: number;
    relation_type?: RelationType;
    direction?: 'outgoing' | 'incoming' | 'both';
}

// Tool output types
export interface MemoryStoreResult {
    success: boolean;
    id: number;
    message: string;
}

export interface MemorySearchResult {
    memories: (Memory & { similarity: number; relations?: MemoryRelation[] })[];
    total: number;
}

export interface MemoryDeleteResult {
    success: boolean;
    message: string;
}

export interface MemoryListResult {
    memories: Memory[];
    total: number;
    limit: number;
    offset: number;
}

export interface MemoryRelateResult {
    success: boolean;
    id: number;
    message: string;
}

export interface MemoryGetRelationsResult {
    relations: (MemoryRelation & {
        source_memory?: Memory;
        target_memory?: Memory
    })[];
    total: number;
}
