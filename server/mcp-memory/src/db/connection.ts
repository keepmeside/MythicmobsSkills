/**
 * PostgreSQL Connection Pool for MCP Memory Server
 */

import { Pool, PoolConfig } from 'pg';
import * as pgvector from 'pgvector/pg';

let pool: Pool | null = null;

export async function getPool(): Promise<Pool> {
    if (pool) return pool;

    const dbUrl = process.env.MEMORY_DB_URL;

    if (!dbUrl) {
        throw new Error('MEMORY_DB_URL environment variable is not set');
    }

    const config: PoolConfig = {
        connectionString: dbUrl,
        max: 10,
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: 5000,
    };

    pool = new Pool(config);

    // Register pgvector type
    pool.on('connect', async (client) => {
        await pgvector.registerTypes(client);
    });

    // Test connection
    try {
        const client = await pool.connect();
        await pgvector.registerTypes(client);
        client.release();
        console.error('[MCP Memory] Database connected successfully');
    } catch (error) {
        console.error('[MCP Memory] Database connection failed:', error);
        throw error;
    }

    return pool;
}

export async function closePool(): Promise<void> {
    if (pool) {
        await pool.end();
        pool = null;
        console.error('[MCP Memory] Database connection closed');
    }
}

export async function query<T = any>(
    text: string,
    params?: any[]
): Promise<T[]> {
    const pool = await getPool();
    const result = await pool.query(text, params);
    return result.rows as T[];
}

export async function queryOne<T = any>(
    text: string,
    params?: any[]
): Promise<T | null> {
    const rows = await query<T>(text, params);
    return rows[0] || null;
}
