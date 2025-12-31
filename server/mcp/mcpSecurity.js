/**
 * MCP security helpers: rate limiting, metering, and logging wrappers
 *
 * This is intentionally lightweight and in-process only.
 */

const logger = require("../utils/logger");

// Simple in-memory counters keyed by server + tool
const mcpStats = {
  // [serverName]: { [toolName]: { calls, lastErrorAt, lastSuccessAt } }
};

/**
 * Record a successful MCP tool call.
 */
function recordMcpSuccess(serverName, toolName) {
  const server = (mcpStats[serverName] = mcpStats[serverName] || {});
  const tool = (server[toolName] = server[toolName] || { calls: 0, errors: 0 });
  tool.calls += 1;
  tool.lastSuccessAt = Date.now();
}

/**
 * Record a failed MCP tool call.
 */
function recordMcpError(serverName, toolName, error) {
  const server = (mcpStats[serverName] = mcpStats[serverName] || {});
  const tool = (server[toolName] = server[toolName] || { calls: 0, errors: 0 });
  tool.calls += 1;
  tool.errors += 1;
  tool.lastErrorAt = Date.now();
  logger.warn("[MCP] Tool call failed", {
    server: serverName,
    tool: toolName,
    message: error?.message || String(error),
  });
}

/**
 * Very small in-process rate limiter for MCP calls.
 * Limits calls per (server + tool) per sliding window.
 */
const mcpBuckets = {};

function checkMcpRateLimit({ serverName, toolName, maxPerMinute = 60 }) {
  const key = `${serverName}:${toolName}`;
  const now = Date.now();
  const windowMs = 60 * 1000;

  let bucket = mcpBuckets[key];
  if (!bucket || now - bucket.start >= windowMs) {
    bucket = { start: now, count: 0 };
  }

  bucket.count += 1;
  mcpBuckets[key] = bucket;

  if (bucket.count > maxPerMinute) {
    const resetInMs = bucket.start + windowMs - now;
    const err = new Error(
      `MCP rate limit exceeded for ${serverName}/${toolName} (>${maxPerMinute}/min)`
    );
    err.code = "MCP_RATE_LIMITED";
    err.retryAfterMs = Math.max(0, resetInMs);
    throw err;
  }
}

/**
 * Wrap a callTool function with metering + rate limiting.
 * Used by mcpManager / mcpClient call sites rather than SDK itself.
 */
async function secureCallTool(serverName, client, toolName, args, opts = {}) {
  const limit = typeof opts.maxPerMinute === "number" ? opts.maxPerMinute : 60;
  checkMcpRateLimit({ serverName, toolName, maxPerMinute: limit });

  try {
    const result = await client.callTool(toolName, args);
    recordMcpSuccess(serverName, toolName);
    return result;
  } catch (error) {
    recordMcpError(serverName, toolName, error);
    throw error;
  }
}

/**
 * Read-only snapshot of current MCP stats.
 * Useful for debugging / future health endpoints.
 */
function getMcpStats() {
  return JSON.parse(JSON.stringify(mcpStats));
}

module.exports = {
  secureCallTool,
  getMcpStats,
};


