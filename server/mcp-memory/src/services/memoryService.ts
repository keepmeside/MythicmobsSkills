/**
 * Memory Service - CRUD operations for memories
 */

import { query, queryOne } from '../db/connection';
import { generateEmbedding } from './embeddingService';
import * as pgvector from 'pgvector';
import {
    Memory,
    MemoryContent,
    MemoryType,
    MemoryRelation,
    RelationType,
    MemoryStoreInput,
    MemoryStoreResult,
    MemorySearchInput,
    MemorySearchResult,
    MemoryDeleteInput,
    MemoryDeleteResult,
    MemoryListInput,
    MemoryListResult,
    MemoryRelateInput,
    MemoryRelateResult,
    MemoryGetRelationsInput,
    MemoryGetRelationsResult,
} from '../types';

/**
 * Store a new memory with auto-generated embedding
 */
export async function storeMemory(input: MemoryStoreInput): Promise<MemoryStoreResult> {
    const {
        content,
        type = 'insight',
        source,
        tags = [],
        importance_score = 0.5,
        user_context,
        confidence = 1.0,
    } = input;

    // Generate embedding from content text
    const textToEmbed = content.text + (content.metadata ? ` ${JSON.stringify(content.metadata)}` : '');
    const embedding = await generateEmbedding(textToEmbed);
    const embeddingVector = pgvector.toSql(embedding);

    const result = await queryOne<{ id: number }>(
        `INSERT INTO memories 
     (content, type, source, tags, embedding, importance_score, user_context, confidence)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING id`,
        [
            JSON.stringify(content),
            type,
            source || null,
            tags,
            embeddingVector,
            importance_score,
            user_context || null,
            confidence,
        ]
    );

    if (!result) {
        throw new Error('Failed to store memory');
    }

    return {
        success: true,
        id: result.id,
        message: `Memory stored successfully with ID ${result.id}`,
    };
}

/**
 * Search memories using semantic similarity
 */
export async function searchMemories(input: MemorySearchInput): Promise<MemorySearchResult> {
    const {
        query: searchQuery,
        limit = 10,
        threshold = 0.7,
        type,
        tags,
        user_context,
        include_relations = false,
    } = input;

    // Generate embedding for query
    const queryEmbedding = await generateEmbedding(searchQuery);
    const queryVector = pgvector.toSql(queryEmbedding);

    // Build WHERE clauses
    const conditions: string[] = [];
    const params: any[] = [queryVector, limit];
    let paramIndex = 3;

    if (type) {
        conditions.push(`type = $${paramIndex}`);
        params.push(type);
        paramIndex++;
    }

    if (user_context) {
        conditions.push(`user_context = $${paramIndex}`);
        params.push(user_context);
        paramIndex++;
    }

    if (tags && tags.length > 0) {
        conditions.push(`tags && $${paramIndex}`);
        params.push(tags);
        paramIndex++;
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    // Query with cosine similarity
    const sql = `
    SELECT 
      id, content, type, source, tags, importance_score, 
      user_context, confidence, access_count, last_accessed,
      created_at, updated_at,
      1 - (embedding <=> $1) as similarity
    FROM memories
    ${whereClause}
    ORDER BY embedding <=> $1
    LIMIT $2
  `;

    const rows = await query<Memory & { similarity: number }>(sql, params);

    // Filter by threshold
    const filteredMemories = rows.filter(m => m.similarity >= threshold);

    // Update access count for returned memories
    if (filteredMemories.length > 0) {
        const ids = filteredMemories.map(m => m.id);
        await query(
            `UPDATE memories 
       SET access_count = access_count + 1, last_accessed = CURRENT_TIMESTAMP 
       WHERE id = ANY($1)`,
            [ids]
        );
    }

    // Optionally include relations
    let memoriesWithRelations = filteredMemories;
    if (include_relations && filteredMemories.length > 0) {
        const ids = filteredMemories.map(m => m.id);
        const relations = await query<MemoryRelation>(
            `SELECT * FROM memory_relations 
       WHERE source_memory_id = ANY($1) OR target_memory_id = ANY($1)`,
            [ids]
        );

        memoriesWithRelations = filteredMemories.map(m => ({
            ...m,
            relations: relations.filter(
                r => r.source_memory_id === m.id || r.target_memory_id === m.id
            ),
        }));
    }

    // Get total count
    const countResult = await queryOne<{ count: string }>(
        `SELECT COUNT(*) as count FROM memories ${whereClause}`,
        params.slice(2) // Skip vector and limit params
    );

    return {
        memories: memoriesWithRelations,
        total: parseInt(countResult?.count || '0', 10),
    };
}

/**
 * Delete a memory by ID
 */
export async function deleteMemory(input: MemoryDeleteInput): Promise<MemoryDeleteResult> {
    const { id } = input;

    const result = await queryOne<{ id: number }>(
        'DELETE FROM memories WHERE id = $1 RETURNING id',
        [id]
    );

    if (!result) {
        return {
            success: false,
            message: `Memory with ID ${id} not found`,
        };
    }

    return {
        success: true,
        message: `Memory ${id} deleted successfully`,
    };
}

/**
 * List memories with filters and pagination
 */
export async function listMemories(input: MemoryListInput): Promise<MemoryListResult> {
    const {
        limit = 20,
        offset = 0,
        type,
        tags,
        user_context,
        order_by = 'created_at',
        order = 'desc',
    } = input;

    // Build WHERE clauses
    const conditions: string[] = [];
    const params: any[] = [];
    let paramIndex = 1;

    if (type) {
        conditions.push(`type = $${paramIndex}`);
        params.push(type);
        paramIndex++;
    }

    if (user_context) {
        conditions.push(`user_context = $${paramIndex}`);
        params.push(user_context);
        paramIndex++;
    }

    if (tags && tags.length > 0) {
        conditions.push(`tags && $${paramIndex}`);
        params.push(tags);
        paramIndex++;
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    // Validate order_by to prevent SQL injection
    const validOrderBy = ['created_at', 'importance_score', 'access_count'];
    const safeOrderBy = validOrderBy.includes(order_by) ? order_by : 'created_at';
    const safeOrder = order === 'asc' ? 'ASC' : 'DESC';

    // Add limit and offset params
    params.push(limit);
    const limitParam = paramIndex++;
    params.push(offset);
    const offsetParam = paramIndex++;

    const sql = `
    SELECT 
      id, content, type, source, tags, importance_score, 
      user_context, confidence, access_count, last_accessed,
      created_at, updated_at
    FROM memories
    ${whereClause}
    ORDER BY ${safeOrderBy} ${safeOrder}
    LIMIT $${limitParam} OFFSET $${offsetParam}
  `;

    const memories = await query<Memory>(sql, params);

    // Get total count
    const countResult = await queryOne<{ count: string }>(
        `SELECT COUNT(*) as count FROM memories ${whereClause}`,
        params.slice(0, -2) // Remove limit and offset
    );

    return {
        memories,
        total: parseInt(countResult?.count || '0', 10),
        limit,
        offset,
    };
}

/**
 * Create a relation between two memories
 */
export async function relateMemories(input: MemoryRelateInput): Promise<MemoryRelateResult> {
    const {
        source_id,
        target_id,
        relation_type,
        strength = 1.0,
        metadata,
    } = input;

    // Verify both memories exist
    const sourceExists = await queryOne('SELECT id FROM memories WHERE id = $1', [source_id]);
    const targetExists = await queryOne('SELECT id FROM memories WHERE id = $1', [target_id]);

    if (!sourceExists) {
        throw new Error(`Source memory with ID ${source_id} not found`);
    }
    if (!targetExists) {
        throw new Error(`Target memory with ID ${target_id} not found`);
    }

    const result = await queryOne<{ id: number }>(
        `INSERT INTO memory_relations 
     (source_memory_id, target_memory_id, relation_type, strength, metadata)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (source_memory_id, target_memory_id, relation_type) 
     DO UPDATE SET strength = $4, metadata = $5
     RETURNING id`,
        [
            source_id,
            target_id,
            relation_type,
            strength,
            metadata ? JSON.stringify(metadata) : null,
        ]
    );

    if (!result) {
        throw new Error('Failed to create relation');
    }

    return {
        success: true,
        id: result.id,
        message: `Relation created: ${source_id} -[${relation_type}]-> ${target_id}`,
    };
}

/**
 * Get relations for a memory
 */
export async function getRelations(input: MemoryGetRelationsInput): Promise<MemoryGetRelationsResult> {
    const { memory_id, relation_type, direction = 'both' } = input;

    // Build conditions based on direction
    const conditions: string[] = [];
    const params: any[] = [memory_id];
    let paramIndex = 2;

    if (direction === 'outgoing') {
        conditions.push('source_memory_id = $1');
    } else if (direction === 'incoming') {
        conditions.push('target_memory_id = $1');
    } else {
        conditions.push('(source_memory_id = $1 OR target_memory_id = $1)');
    }

    if (relation_type) {
        conditions.push(`relation_type = $${paramIndex}`);
        params.push(relation_type);
        paramIndex++;
    }

    const whereClause = conditions.join(' AND ');

    const relations = await query<MemoryRelation>(
        `SELECT * FROM memory_relations WHERE ${whereClause} ORDER BY created_at DESC`,
        params
    );

    // Fetch related memories
    const memoryIds = new Set<number>();
    relations.forEach(r => {
        memoryIds.add(r.source_memory_id);
        memoryIds.add(r.target_memory_id);
    });
    memoryIds.delete(memory_id); // Don't fetch the source memory

    let relatedMemories: Memory[] = [];
    if (memoryIds.size > 0) {
        relatedMemories = await query<Memory>(
            'SELECT * FROM memories WHERE id = ANY($1)',
            [Array.from(memoryIds)]
        );
    }

    const memoryMap = new Map(relatedMemories.map(m => [m.id, m]));

    const relationsWithMemories = relations.map(r => ({
        ...r,
        source_memory: r.source_memory_id === memory_id ? undefined : memoryMap.get(r.source_memory_id),
        target_memory: r.target_memory_id === memory_id ? undefined : memoryMap.get(r.target_memory_id),
    }));

    return {
        relations: relationsWithMemories,
        total: relations.length,
    };
}
