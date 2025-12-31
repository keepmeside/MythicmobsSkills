/**
 * PostgreSQL connection helper with pgvector support
 * Uses shared DATABASE_URL or MEMORY_DB_URL (mcp_ai_memory) from env config
 */

const { Pool } = require("pg");
const config = require("../config/env");
const logger = require("../utils/logger");

let pgvector = null;
try {
  pgvector = require("pgvector/pg");
} catch {
  pgvector = null;
}

const connectionString = config.DATABASE_URL || config.MEMORY_DB_URL || null;

let pool = null;
let vectorInitialized = false;

if (connectionString) {
  pool = new Pool({
    connectionString,
    max: 20,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000,
  });

  pool.on("error", (err) => {
    logger.error("PostgreSQL pool error", { error: err?.message || String(err) });
  });

  // Register pgvector types on connect
  if (pgvector) {
    pool.on("connect", async (client) => {
      try {
        await pgvector.registerTypes(client);
        if (!vectorInitialized) {
          vectorInitialized = true;
          logger.info("PostgreSQL pgvector types registered");
        }
      } catch (err) {
        logger.warn("pgvector registration failed (extension may not be installed)", {
          error: err?.message
        });
      }
    });
  }
} else {
  logger.warn("PostgreSQL not configured (no DATABASE_URL or MEMORY_DB_URL)");
}

/**
 * Run a parameterized query
 * @param {string} text
 * @param {Array} params
 * @returns {Promise<import('pg').QueryResult>}
 */
async function query(text, params = []) {
  if (!pool) {
    throw new Error("PostgreSQL not configured");
  }
  return pool.query(text, params);
}

/**
 * Get a client from the pool for transactions
 * @returns {Promise<import('pg').PoolClient>}
 */
async function getClient() {
  if (!pool) {
    throw new Error("PostgreSQL not configured");
  }
  return pool.connect();
}

/**
 * Execute a transaction with automatic commit/rollback
 * @param {function(import('pg').PoolClient): Promise<any>} fn
 * @returns {Promise<any>}
 */
async function transaction(fn) {
  const client = await getClient();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Convert array to pgvector format
 * @param {number[]} embedding 
 * @returns {string}
 */
function toVector(embedding) {
  if (!pgvector) {
    throw new Error("pgvector not available");
  }
  return pgvector.toSql(embedding);
}

/**
 * Close the pool
 */
async function close() {
  if (pool) {
    await pool.end();
    pool = null;
    logger.info("PostgreSQL pool closed");
  }
}

module.exports = {
  pool,
  hasPool: !!pool,
  hasPgvector: !!pgvector,
  query,
  getClient,
  transaction,
  toVector,
  close,
};
