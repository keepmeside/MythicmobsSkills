const McpSseClient = require('./mcp/mcpSseClient');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const cache = require("./cache");
const config = require("./config/env");
const { withTimeout, retryAsync } = require("./utils/retryUtils");

// AWS Knowledge MCP URL (Public Endpoint)
const AWS_MCP_URL = "https://knowledge-mcp.global.api.aws";

class MythicWikiRag {
    constructor() {
        this.awsMcp = new McpSseClient(AWS_MCP_URL);
        this.isConnected = false;
        this.mcpManager = null;
        this.cacheDir = path.join(__dirname, "data", "wiki-cache");
        
        // Try to get MCP Manager for filesystem caching
        try {
            this.mcpManager = require('./mcp/mcpManager');
        } catch (e) {
            console.warn("[WikiRag] MCP Manager not available, using AWS MCP only");
        }

        // Ensure cache directory exists
        if (!fs.existsSync(this.cacheDir)) {
            fs.mkdirSync(this.cacheDir, { recursive: true });
        }

        // init cache (Redis optional)
        cache.init().catch(() => {});
    }

    async init() {
        if (this.isConnected) return;
        
        // Initialize MCP Manager if available
        if (this.mcpManager) {
            try {
                await this.mcpManager.initialize();
            } catch (e) {
                console.warn("[WikiRag] MCP Manager init failed:", e.message);
            }
        }

        // Connect to AWS MCP
        try {
            await this.awsMcp.connect();
            this.isConnected = true;
        } catch (e) {
            console.error("WikiRag: Failed to connect to AWS MCP", e);
        }
    }

    async refresh() {
        // Clear cache and re-fetch from AWS
        console.log("WikiRag: Refreshing cache from AWS MCP...");
        // Could implement cache clearing logic here
    }

    _getCacheKey(query) {
        // Create a safe filename from query
        const hash = crypto.createHash('md5').update(query).digest('hex');
        return path.join(this.cacheDir, `${hash}.md`);
    }

    async _getCachedContent(query) {
        // First check in-memory/Redis cache (fast path)
        const key = `wiki:${crypto.createHash('md5').update(String(query)).digest('hex')}`;
        const cached = await cache.get(key);
        if (cached) return cached;

        if (!this.mcpManager) return null;

        const cacheKey = this._getCacheKey(query);
        try {
            const content = await this.mcpManager.readFile(cacheKey);
            if (content) {
                console.log(`[WikiRag] Cache hit for: ${query.substring(0, 50)}...`);
                await cache.set(key, content, 60 * 60 * 1000); // 1h
                return content;
            }
        } catch (e) {
            // Cache miss or error - continue to fetch
        }
        return null;
    }

    async _cacheContent(query, content) {
        if (!content) return;

        const key = `wiki:${crypto.createHash('md5').update(String(query)).digest('hex')}`;
        await cache.set(key, content, 60 * 60 * 1000); // 1h

        if (!this.mcpManager) return;

        const cacheKey = this._getCacheKey(query);
        try {
            await this.mcpManager.writeFile(cacheKey, content);
            console.log(`[WikiRag] Cached content for: ${query.substring(0, 50)}...`);
        } catch (e) {
            console.warn("[WikiRag] Failed to cache content:", e.message);
        }
    }

    async retrieve({ queries, topK = 5, useCache = true }) {
        if (!this.isConnected) await this.init();

        let combinedContext = "";
        let sources = [];

        try {
            for (const q of queries) {
                let content = "";

                // Try cache first if enabled
                if (useCache) {
                    const cached = await this._getCachedContent(q);
                    if (cached) {
                        content = cached;
                        sources.push(`Cached: ${q}`);
                    }
                }

                // If not in cache, fetch from AWS MCP
                if (!content && this.isConnected) {
                    try {
                        const result = await retryAsync(
                            () => withTimeout(this.awsMcp.callTool("search", { query: q }), config.RAG_TIMEOUT_MS, "AWS MCP search"),
                            { attempts: config.RAG_MAX_ATTEMPTS, label: "AWS MCP search" }
                        );
                        content = result.content?.[0]?.text || "";

                        // Cache the result
                        if (content && useCache) {
                            await this._cacheContent(q, content);
                        }

                        sources.push("AWS Knowledge Base");
                    } catch (e) {
                        console.error(`[WikiRag] Failed to fetch "${q}":`, e.message);
                        // Try filesystem search as fallback
                        if (this.mcpManager) {
                            const fsResults = await this.mcpManager.searchFiles(q, {
                                limit: topK,
                                fileExtensions: [".md", ".txt"]
                            });
                            if (fsResults && fsResults.length > 0) {
                                content = fsResults.map(r => r.content || r.text || "").join("\n\n");
                                sources.push("Local Cache");
                            }
                        }
                    }
                }

                if (content) {
                    combinedContext += `\n\n--- Wiki Context (${q}) ---\n${content}`;
                }
            }

        } catch (e) {
            console.error("WikiRag Retrieval Error:", e);
            combinedContext += `\nError retrieving wiki data: ${e.message}`;
        }

        return {
            context: combinedContext,
            sources: [...new Set(sources)]
        };
    }

    async searchLocalCache(query, limit = 5) {
        if (!this.mcpManager) return [];

        try {
            await this.mcpManager.initialize();
            return await this.mcpManager.searchFiles(query, {
                directory: this.cacheDir,
                limit: limit,
                fileExtensions: [".md", ".txt"]
            });
        } catch (e) {
            console.error("[WikiRag] Local cache search failed:", e.message);
            return [];
        }
    }
}

module.exports = { MythicWikiRag };
