/**
 * Database Migration Script for MCP Memory Server
 */

import * as fs from 'fs';
import * as path from 'path';
import { getPool, closePool } from './connection';

async function migrate(): Promise<void> {
    console.log('[MCP Memory] Starting database migration...');

    try {
        const pool = await getPool();

        // Read and execute schema
        const schemaPath = path.join(__dirname, 'schema.sql');

        // Handle both development (src) and production (dist) paths
        let schemaSQL: string;
        if (fs.existsSync(schemaPath)) {
            schemaSQL = fs.readFileSync(schemaPath, 'utf8');
        } else {
            // Try looking in src directory relative to dist
            const srcSchemaPath = path.join(__dirname, '..', '..', 'src', 'db', 'schema.sql');
            if (fs.existsSync(srcSchemaPath)) {
                schemaSQL = fs.readFileSync(srcSchemaPath, 'utf8');
            } else {
                throw new Error(`Schema file not found at ${schemaPath} or ${srcSchemaPath}`);
            }
        }

        // Execute schema
        await pool.query(schemaSQL);

        console.log('[MCP Memory] Migration completed successfully');
    } catch (error) {
        console.error('[MCP Memory] Migration failed:', error);
        throw error;
    } finally {
        await closePool();
    }
}

// Run migration if executed directly
if (require.main === module) {
    migrate()
        .then(() => process.exit(0))
        .catch(() => process.exit(1));
}

export { migrate };
