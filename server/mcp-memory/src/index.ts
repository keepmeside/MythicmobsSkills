#!/usr/bin/env node
/**
 * MCP Memory Server
 * 
 * A Model Context Protocol server for AI memory storage and retrieval
 * using PostgreSQL with pgvector for semantic search and knowledge graph relations.
 */

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
    CallToolRequestSchema,
    ListToolsRequestSchema
} from '@modelcontextprotocol/sdk/types.js';

import { getPool, closePool } from './db/connection';
import {
    storeMemory,
    searchMemories,
    deleteMemory,
    listMemories,
    relateMemories,
    getRelations,
} from './services/memoryService';
import {
    MemoryStoreInput,
    MemorySearchInput,
    MemoryDeleteInput,
    MemoryListInput,
    MemoryRelateInput,
    MemoryGetRelationsInput,
} from './types';

// Tool definitions
const TOOLS = [
    {
        name: 'memory_store',
        description: 'Store a new memory with auto-generated embedding for semantic search',
        inputSchema: {
            type: 'object',
            properties: {
                content: {
                    type: 'object',
                    description: 'Memory content with text and optional metadata',
                    properties: {
                        text: { type: 'string', description: 'Main text content of the memory' },
                        metadata: { type: 'object', description: 'Optional metadata' },
                    },
                    required: ['text'],
                },
                type: {
                    type: 'string',
                    enum: ['insight', 'error', 'example', 'fact', 'preference', 'context', 'rule'],
                    description: 'Type of memory',
                    default: 'insight',
                },
                source: {
                    type: 'string',
                    description: 'Source of the memory (e.g., user_review, generation, etc.)',
                },
                tags: {
                    type: 'array',
                    items: { type: 'string' },
                    description: 'Tags for categorization and filtering',
                },
                importance_score: {
                    type: 'number',
                    minimum: 0,
                    maximum: 1,
                    description: 'Importance score (0-1)',
                    default: 0.5,
                },
                user_context: {
                    type: 'string',
                    description: 'Application context identifier',
                },
                confidence: {
                    type: 'number',
                    minimum: 0,
                    maximum: 1,
                    description: 'Confidence level (0-1)',
                    default: 1.0,
                },
            },
            required: ['content'],
        },
    },
    {
        name: 'memory_search',
        description: 'Search memories using semantic similarity (vector search)',
        inputSchema: {
            type: 'object',
            properties: {
                query: {
                    type: 'string',
                    description: 'Search query text',
                },
                limit: {
                    type: 'number',
                    description: 'Maximum number of results',
                    default: 10,
                },
                threshold: {
                    type: 'number',
                    minimum: 0,
                    maximum: 1,
                    description: 'Minimum similarity threshold (0-1)',
                    default: 0.7,
                },
                type: {
                    type: 'string',
                    enum: ['insight', 'error', 'example', 'fact', 'preference', 'context', 'rule'],
                    description: 'Filter by memory type',
                },
                tags: {
                    type: 'array',
                    items: { type: 'string' },
                    description: 'Filter by tags (OR matching)',
                },
                user_context: {
                    type: 'string',
                    description: 'Filter by application context',
                },
                include_relations: {
                    type: 'boolean',
                    description: 'Include related memories in results',
                    default: false,
                },
            },
            required: ['query'],
        },
    },
    {
        name: 'memory_delete',
        description: 'Delete a memory by ID',
        inputSchema: {
            type: 'object',
            properties: {
                id: {
                    type: 'number',
                    description: 'Memory ID to delete',
                },
            },
            required: ['id'],
        },
    },
    {
        name: 'memory_list',
        description: 'List memories with filtering and pagination',
        inputSchema: {
            type: 'object',
            properties: {
                limit: {
                    type: 'number',
                    description: 'Maximum number of results',
                    default: 20,
                },
                offset: {
                    type: 'number',
                    description: 'Offset for pagination',
                    default: 0,
                },
                type: {
                    type: 'string',
                    enum: ['insight', 'error', 'example', 'fact', 'preference', 'context', 'rule'],
                    description: 'Filter by memory type',
                },
                tags: {
                    type: 'array',
                    items: { type: 'string' },
                    description: 'Filter by tags',
                },
                user_context: {
                    type: 'string',
                    description: 'Filter by application context',
                },
                order_by: {
                    type: 'string',
                    enum: ['created_at', 'importance_score', 'access_count'],
                    description: 'Field to order by',
                    default: 'created_at',
                },
                order: {
                    type: 'string',
                    enum: ['asc', 'desc'],
                    description: 'Sort order',
                    default: 'desc',
                },
            },
        },
    },
    {
        name: 'memory_relate',
        description: 'Create a relation between two memories (knowledge graph)',
        inputSchema: {
            type: 'object',
            properties: {
                source_id: {
                    type: 'number',
                    description: 'Source memory ID',
                },
                target_id: {
                    type: 'number',
                    description: 'Target memory ID',
                },
                relation_type: {
                    type: 'string',
                    enum: ['related_to', 'causes', 'contradicts', 'supplements', 'supersedes', 'depends_on', 'similar_to'],
                    description: 'Type of relation',
                },
                strength: {
                    type: 'number',
                    minimum: 0,
                    maximum: 1,
                    description: 'Relation strength (0-1)',
                    default: 1.0,
                },
                metadata: {
                    type: 'object',
                    description: 'Optional relation metadata',
                },
            },
            required: ['source_id', 'target_id', 'relation_type'],
        },
    },
    {
        name: 'memory_get_relations',
        description: 'Get relations for a memory',
        inputSchema: {
            type: 'object',
            properties: {
                memory_id: {
                    type: 'number',
                    description: 'Memory ID to get relations for',
                },
                relation_type: {
                    type: 'string',
                    enum: ['related_to', 'causes', 'contradicts', 'supplements', 'supersedes', 'depends_on', 'similar_to'],
                    description: 'Filter by relation type',
                },
                direction: {
                    type: 'string',
                    enum: ['outgoing', 'incoming', 'both'],
                    description: 'Direction of relations to fetch',
                    default: 'both',
                },
            },
            required: ['memory_id'],
        },
    },
];

// Create MCP Server
const server = new Server(
    {
        name: 'mcp-memory-server',
        version: '1.0.0',
    },
    {
        capabilities: {
            tools: {},
        },
    }
);

// Initialize database connection
let dbReady = false;
(async () => {
    try {
        await getPool();
        dbReady = true;
        console.error('[MCP Memory] Server initialized');
    } catch (error) {
        console.error('[MCP Memory] Failed to initialize:', error);
    }
})();

// List Tools Handler
server.setRequestHandler(ListToolsRequestSchema, async () => {
    return { tools: TOOLS };
});

// Call Tool Handler
server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: args } = request.params;

    if (!dbReady) {
        return {
            content: [
                {
                    type: 'text',
                    text: JSON.stringify({ error: 'Database not initialized' }, null, 2),
                },
            ],
            isError: true,
        };
    }

    try {
        let result: any;

        switch (name) {
            case 'memory_store':
                result = await storeMemory(args as MemoryStoreInput);
                break;

            case 'memory_search':
                result = await searchMemories(args as MemorySearchInput);
                break;

            case 'memory_delete':
                result = await deleteMemory(args as MemoryDeleteInput);
                break;

            case 'memory_list':
                result = await listMemories(args as MemoryListInput);
                break;

            case 'memory_relate':
                result = await relateMemories(args as MemoryRelateInput);
                break;

            case 'memory_get_relations':
                result = await getRelations(args as MemoryGetRelationsInput);
                break;

            default:
                throw new Error(`Unknown tool: ${name}`);
        }

        return {
            content: [
                {
                    type: 'text',
                    text: JSON.stringify(result, null, 2),
                },
            ],
        };
    } catch (error: any) {
        console.error(`[MCP Memory] Tool ${name} failed:`, error);
        return {
            content: [
                {
                    type: 'text',
                    text: JSON.stringify(
                        {
                            error: error.message,
                            stack: process.env.NODE_ENV === 'development' ? error.stack : undefined,
                        },
                        null,
                        2
                    ),
                },
            ],
            isError: true,
        };
    }
});

// Graceful shutdown
process.on('SIGINT', async () => {
    console.error('[MCP Memory] Shutting down...');
    await closePool();
    process.exit(0);
});

process.on('SIGTERM', async () => {
    console.error('[MCP Memory] Shutting down...');
    await closePool();
    process.exit(0);
});

// Start server
async function main() {
    const transport = new StdioServerTransport();
    await server.connect(transport);
    console.error('[MCP Memory] Server running on stdio');
}

main().catch((error) => {
    console.error('[MCP Memory] Fatal error:', error);
    process.exit(1);
});
