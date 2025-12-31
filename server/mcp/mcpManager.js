// server/mcpManager.js
const path = require("path");
const fssync = require("fs");
const McpGenericClient = require("./mcpClient");
const { secureCallTool } = require("./mcpSecurity");

class MCPManager {
  constructor() {
    this.servers = new Map();
    this.isInitialized = false;
    this._initPromise = null;
  }

  async initialize() {
    if (this.isInitialized) return;
    if (this._initPromise) return this._initPromise;

    this._initPromise = (async () => {
      // Initialize MCP Filesystem for wiki cache (always try to enable)
      try {
        const wikiCacheDir = path.join(__dirname, "data", "wiki-cache");
        if (!fssync.existsSync(wikiCacheDir)) {
          fssync.mkdirSync(wikiCacheDir, { recursive: true });
        }

        // Try to use local package first, then fallback to npx
        const localPackagePath = path.join(__dirname, "node_modules", "@modelcontextprotocol", "server-filesystem", "dist", "index.js");
        const hasLocalPackage = fssync.existsSync(localPackagePath);

        let filesystemMCP;
        if (hasLocalPackage) {
          // Use local package via npx (since it's installed locally, npx will use it)
          // This handles ES module correctly
          filesystemMCP = new McpGenericClient(
            "filesystem",
            "npx",
            [
              "@modelcontextprotocol/server-filesystem",
              "--allowed-directories",
              wikiCacheDir
            ],
            {}
          );
          console.log("[MCPManager] Using local @modelcontextprotocol/server-filesystem package");
        } else {
          // Fallback to npx with -y flag
          filesystemMCP = new McpGenericClient(
            "filesystem",
            "npx",
            [
              "-y",
              "@modelcontextprotocol/server-filesystem",
              "--allowed-directories",
              wikiCacheDir
            ],
            {}
          );
          console.log("[MCPManager] Using @modelcontextprotocol/server-filesystem via npx");
        }

        this.servers.set("filesystem", filesystemMCP);
        console.log("[MCPManager] Initializing Filesystem MCP for wiki cache...");
        await filesystemMCP.connect();
        console.log("[MCPManager] Filesystem MCP connected successfully");
      } catch (error) {
        console.warn("[MCPManager] Filesystem MCP not available:", error.message);
        console.warn("[MCPManager] Wiki caching disabled, using direct AWS MCP only");
      }

      // Initialize MCP Analytics (custom MCP server)
      try {
        const analyticsMCP = new McpGenericClient(
          "analytics",
          "node",
          [path.join(__dirname, "mcpAnalyticsServer.js")],
          {}
        );

        this.servers.set("analytics", analyticsMCP);
        console.log("[MCPManager] Initializing Analytics MCP...");
        await analyticsMCP.connect();
        console.log("[MCPManager] Analytics MCP connected successfully");
      } catch (error) {
        console.warn("[MCPManager] Analytics MCP not available:", error.message);
      }

      // Initialize MCP GitHub for official examples (optional, requires GITHUB_TOKEN)
      if (process.env.GITHUB_TOKEN) {
        try {
          const githubMCP = new McpGenericClient(
            "github",
            "npx",
            [
              "-y",
              "@modelcontextprotocol/server-github",
            ],
            {
              GITHUB_PERSONAL_ACCESS_TOKEN: process.env.GITHUB_TOKEN
            }
          );

          this.servers.set("github", githubMCP);
          console.log("[MCPManager] Initializing GitHub MCP...");
          await githubMCP.connect();
          console.log("[MCPManager] GitHub MCP connected successfully");
        } catch (error) {
          console.warn("[MCPManager] GitHub MCP not available:", error.message);
          console.warn("[MCPManager] GitHub examples disabled. Set GITHUB_TOKEN to enable.");
        }
      } else {
        console.log("[MCPManager] GitHub MCP disabled (GITHUB_TOKEN not set)");
      }

      // Check if MCP Memory is enabled
      const useMCP = process.env.USE_MCP_MEMORY === 'true' || process.env.USE_MCP_MEMORY === '1';
      
      if (!useMCP) {
        console.log("[MCPManager] MCP Memory disabled (USE_MCP_MEMORY not set to true)");
        console.log("[MCPManager] Using local file storage fallback");
        this.isInitialized = true; // Mark as initialized even without Memory MCP
        return;
      }

      try {
        // Initialize Memory MCP Server
        const dbUrl = process.env.MEMORY_DB_URL;
        
        if (!dbUrl) {
          console.warn("[MCPManager] MEMORY_DB_URL not set. MCP Memory disabled.");
          console.warn("[MCPManager] Set MEMORY_DB_URL in .env to enable MCP Memory");
          this.isInitialized = false;
          return;
        }

        let memoryMCP;
        
        // Option 1: Use local mcp-memory if built
        const localMCPPath = path.join(__dirname, "mcp-memory", "dist", "index.js");
        const hasLocalBuild = fssync.existsSync(localMCPPath);
        
        if (hasLocalBuild) {
          // Use local built version
          memoryMCP = new McpGenericClient(
            "memory",
            "node",
            [localMCPPath],
            {
              MEMORY_DB_URL: dbUrl,
              NODE_ENV: process.env.NODE_ENV || "development"
            }
          );
          console.log("[MCPManager] Using local MCP Memory build");
        } else {
          // Try using npx with published package
          try {
            memoryMCP = new McpGenericClient(
              "memory",
              "npx",
              ["-y", "mcp-ai-memory"],
              {
                MEMORY_DB_URL: dbUrl,
                NODE_ENV: process.env.NODE_ENV || "development"
              }
            );
            console.log("[MCPManager] Using MCP Memory via npx");
          } catch (e) {
            // If npx fails, skip MCP and use local storage
            console.warn("[MCPManager] MCP Memory not available. Options:");
            console.warn("  1. Run 'cd server/mcp-memory && npm install && npm run build'");
            console.warn("  2. Install globally: 'npm install -g mcp-ai-memory'");
            this.isInitialized = false;
            return;
          }
        }

        this.servers.set("memory", memoryMCP);

        // Connect to Memory MCP
        console.log("[MCPManager] Initializing Memory MCP...");
        await memoryMCP.connect();
        console.log("[MCPManager] Memory MCP connected successfully");

        this.isInitialized = true;
        console.log("[MCPManager] All MCP servers initialized");
      } catch (error) {
        console.error("[MCPManager] Initialization failed:", error.message || error);
        console.warn("[MCPManager] Falling back to local file storage");
        // Continue without MCP - fallback to local storage
        this.isInitialized = false;
      }
    })();

    return this._initPromise;
  }

  getServer(name) {
    const server = this.servers.get(name);
    if (!server || !server.isConnected) {
      return null;
    }
    return server;
  }

  async storeMemory(content, embedding, metadata = {}) {
    const memoryMCP = this.getServer("memory");
    if (!memoryMCP) {
      return false; // Fallback to local storage
    }

    try {
      // mcp-memory uses 'memory_store' tool with different schema
      const result = await secureCallTool("memory", memoryMCP, "memory_store", {
        content: {
          text: typeof content === 'string' ? content : JSON.stringify(content),
          ...metadata
        },
        type: metadata.type || (metadata.userScore <= 3 ? "error" : "insight"),
        source: metadata.source || "user_review",
        confidence: Math.min(1, Math.max(0, (metadata.userScore || 5) / 5)),
        tags: [
          metadata.patternKey,
          ...(metadata.ruleIds || []),
          ...(metadata.packKeys || [])
        ].filter(Boolean),
        importance_score: metadata.userScore ? Math.min(1, metadata.userScore / 5) : 0.5,
        user_context: "mythicmobs-generator"
      });

      const text = result?.content?.[0]?.text || "";
      try {
        const parsed = JSON.parse(text);
        return parsed.id !== undefined || parsed.success === true;
      } catch {
        return text.includes("id") || text.includes("success") || text.includes("stored");
      }
    } catch (error) {
      console.error("[MCPManager] Store memory failed:", error);
      return false;
    }
  }

  async searchMemories(query, options = {}) {
    const memoryMCP = this.getServer("memory");
    if (!memoryMCP) {
      return { memories: [], mistakes: [], examples: [] };
    }

    try {
      const {
        limit = 10,
        minSimilarity = 0.7,
        filters = {}
      } = options;

      // mcp-memory uses 'memory_search' tool
      const config = require("./config/env");
      const maxPerMinute = Number(config.MCP_MEMORY_MAX_CALLS_PER_MINUTE || 120);

      const result = await secureCallTool("memory", memoryMCP, "memory_search", {
        query: query,
        limit: limit,
        threshold: minSimilarity,
        user_context: "mythicmobs-generator",
        include_relations: false
      }, { maxPerMinute });

      const text = result?.content?.[0]?.text || "[]";
      let memories;
      try {
        const parsed = JSON.parse(text);
        // mcp-memory returns array of memories directly
        memories = Array.isArray(parsed) ? parsed : (parsed.memories || []);
      } catch {
        // Fallback if not JSON
        return { memories: [], mistakes: [], examples: [] };
      }

      // Transform to match existing format
      // mcp-memory structure: { id, content: { text, ...metadata }, type, tags, ... }
      const mistakes = memories
        .filter(m => {
          const type = m.type || m.content?.type;
          return type === "error" || (m.content?.metadata?.type === "mistake");
        })
        .slice(0, 3);

      const examples = memories
        .filter(m => {
          const type = m.type || m.content?.type;
          return type === "insight" || (m.content?.metadata?.type === "example");
        })
        .slice(0, 3);

      return {
        memories,
        mistakes: mistakes.map(m => {
          const content = m.content || {};
          const meta = content.metadata || content;
          return meta.lesson || meta.comment || content.text || "";
        }),
        examples: examples.map(m => {
          const content = m.content || {};
          const meta = content.metadata || content;
          const pattern = meta.patternKey || "generic";
          const comment = meta.comment || "Good pattern";
          const skeleton = meta.yamlSkeleton || "";
          return `[Pattern:${pattern}] ${comment}${skeleton ? `\nSkeleton:\n${skeleton}` : ""}`;
        })
      };
    } catch (error) {
      console.error("[MCPManager] Search memories failed:", error);
      return { memories: [], mistakes: [], examples: [] };
    }
  }

  async getEmbedding(text) {
    // mcp-memory doesn't expose get_embedding tool directly
    // Embeddings are handled internally
    // We'll need to use local embedder as fallback
    return null;
  }

  async isAvailable() {
    return this.isInitialized && this.getServer("memory") !== null;
  }

  // Filesystem MCP methods for wiki caching
  async readFile(filePath) {
    const filesystemMCP = this.getServer("filesystem");
    if (!filesystemMCP) {
      // Fallback to Node.js fs
      try {
        return fssync.readFileSync(filePath, 'utf8');
      } catch {
        return null;
      }
    }

    try {
      // Try standard MCP Filesystem tool names
      const toolNames = ["read_file", "readFile", "fs_read_file"];
      let result = null;
      
      for (const toolName of toolNames) {
        try {
          result = await filesystemMCP.callTool(toolName, {
            path: filePath
          });
          break;
        } catch (e) {
          // Try next tool name
          continue;
        }
      }

      if (!result) {
        throw new Error("No valid tool found");
      }

      const text = result?.content?.[0]?.text || "";
      return text;
    } catch (error) {
      // Fallback to Node.js fs
      try {
        return fssync.readFileSync(filePath, 'utf8');
      } catch {
        console.error("[MCPManager] Read file failed:", error.message);
        return null;
      }
    }
  }

  async writeFile(filePath, content) {
    const filesystemMCP = this.getServer("filesystem");
    if (!filesystemMCP) {
      // Fallback to Node.js fs
      try {
        fssync.writeFileSync(filePath, content, 'utf8');
        return true;
      } catch {
        return false;
      }
    }

    try {
      // Try standard MCP Filesystem tool names
      const toolNames = ["write_file", "writeFile", "fs_write_file"];
      let result = null;
      
      for (const toolName of toolNames) {
        try {
          result = await filesystemMCP.callTool(toolName, {
            path: filePath,
            content: content
          });
          break;
        } catch (e) {
          // Try next tool name
          continue;
        }
      }

      if (!result) {
        throw new Error("No valid tool found");
      }

      const success = result?.content?.[0]?.text?.includes("success") || 
                     result?.isError === false ||
                     result?.success === true;
      return success;
    } catch (error) {
      // Fallback to Node.js fs
      try {
        fssync.writeFileSync(filePath, content, 'utf8');
        return true;
      } catch {
        console.error("[MCPManager] Write file failed:", error.message);
        return false;
      }
    }
  }

  async searchFiles(query, options = {}) {
    const filesystemMCP = this.getServer("filesystem");
    const {
      directory = path.join(__dirname, "data", "wiki-cache"),
      fileExtensions = [".md", ".txt", ".yml"],
      limit = 10
    } = options;

    // If no MCP, use simple file system search
    if (!filesystemMCP) {
      return this._localSearchFiles(query, directory, fileExtensions, limit);
    }

    try {
      // Try standard MCP Filesystem tool names
      const toolNames = ["search_files", "searchFiles", "fs_search"];
      let result = null;
      
      for (const toolName of toolNames) {
        try {
          result = await filesystemMCP.callTool(toolName, {
            query: query,
            directory: directory,
            fileExtensions: fileExtensions,
            limit: limit
          });
          break;
        } catch (e) {
          // Try next tool name
          continue;
        }
      }

      if (!result) {
        throw new Error("No valid tool found");
      }

      const text = result?.content?.[0]?.text || "[]";
      try {
        return JSON.parse(text);
      } catch {
        return [];
      }
    } catch (error) {
      // Fallback to local search
      return this._localSearchFiles(query, directory, fileExtensions, limit);
    }
  }

  _localSearchFiles(query, directory, fileExtensions, limit) {
    try {
      if (!fssync.existsSync(directory)) {
        return [];
      }

      const files = fssync.readdirSync(directory);
      const results = [];
      const queryLower = query.toLowerCase();

      for (const file of files.slice(0, limit * 2)) {
        const ext = path.extname(file);
        if (!fileExtensions.includes(ext)) continue;

        const filePath = path.join(directory, file);
        try {
          const content = fssync.readFileSync(filePath, 'utf8');
          if (content.toLowerCase().includes(queryLower)) {
            results.push({
              path: filePath,
              name: file,
              content: content.substring(0, 500) // First 500 chars
            });
            if (results.length >= limit) break;
          }
        } catch (e) {
          // Skip files that can't be read
        }
      }

      return results;
    } catch (error) {
      console.error("[MCPManager] Local search failed:", error.message);
      return [];
    }
  }

  async listFiles(directory) {
    const filesystemMCP = this.getServer("filesystem");
    const targetDir = directory || path.join(__dirname, "data", "wiki-cache");

    if (!filesystemMCP) {
      // Fallback to Node.js fs
      try {
        if (!fssync.existsSync(targetDir)) {
          return [];
        }
        return fssync.readdirSync(targetDir).map(f => ({
          name: f,
          path: path.join(targetDir, f)
        }));
      } catch {
        return [];
      }
    }

    try {
      // Try standard MCP Filesystem tool names
      const toolNames = ["list_directory", "listDirectory", "fs_list"];
      let result = null;
      
      for (const toolName of toolNames) {
        try {
          result = await filesystemMCP.callTool(toolName, {
            path: targetDir
          });
          break;
        } catch (e) {
          // Try next tool name
          continue;
        }
      }

      if (!result) {
        throw new Error("No valid tool found");
      }

      const text = result?.content?.[0]?.text || "[]";
      try {
        return JSON.parse(text);
      } catch {
        return [];
      }
    } catch (error) {
      // Fallback to Node.js fs
      try {
        if (!fssync.existsSync(targetDir)) {
          return [];
        }
        return fssync.readdirSync(targetDir).map(f => ({
          name: f,
          path: path.join(targetDir, f)
        }));
      } catch {
        console.error("[MCPManager] List files failed:", error.message);
        return [];
      }
    }
  }

  // GitHub MCP methods for accessing MythicMobs examples
  async searchGitHubRepos(query, options = {}) {
    const githubMCP = this.getServer("github");
    if (!githubMCP) {
      return [];
    }

    try {
      const {
        limit = 10,
        sort = "stars",
        order = "desc"
      } = options;

      const result = await githubMCP.callTool("search_repositories", {
        query: query,
        limit: limit,
        sort: sort,
        order: order
      });

      const text = result?.content?.[0]?.text || "[]";
      try {
        return JSON.parse(text);
      } catch {
        return [];
      }
    } catch (error) {
      console.error("[MCPManager] Search GitHub repos failed:", error.message);
      return [];
    }
  }

  async getGitHubFileContent(owner, repo, path, ref = "main") {
    const githubMCP = this.getServer("github");
    if (!githubMCP) {
      return null;
    }

    try {
      const result = await githubMCP.callTool("get_file_contents", {
        owner: owner,
        repo: repo,
        path: path,
        ref: ref
      });

      const text = result?.content?.[0]?.text || "";
      return text;
    } catch (error) {
      console.error("[MCPManager] Get GitHub file failed:", error.message);
      return null;
    }
  }

  async listGitHubDirectory(owner, repo, path = "", ref = "main") {
    const githubMCP = this.getServer("github");
    if (!githubMCP) {
      return [];
    }

    try {
      // GitHub MCP doesn't have list_directory, use search_code to find files
      const pathQuery = path ? `path:${path}` : "";
      const repoQuery = `repo:${owner}/${repo}`;
      const query = `${repoQuery} ${pathQuery}`.trim();
      
      const result = await githubMCP.callTool("search_code", {
        query: query,
        limit: 100
      });

      const text = result?.content?.[0]?.text || "[]";
      try {
        const results = JSON.parse(text);
        // Transform search results to directory-like format
        return (results.items || results || []).map(item => ({
          name: item.name || item.path?.split('/').pop() || "",
          path: item.path || "",
          type: item.type || "file"
        }));
      } catch {
        return [];
      }
    } catch (error) {
      console.error("[MCPManager] List GitHub directory failed:", error.message);
      return [];
    }
  }

  async searchGitHubCode(query, options = {}) {
    const githubMCP = this.getServer("github");
    if (!githubMCP) {
      return [];
    }

    try {
      const {
        owner,
        repo,
        limit = 10
      } = options;

      // Build query string - GitHub search_code expects query to include repo:owner/repo
      let searchQuery = query;
      if (owner && repo && !query.includes(`repo:${owner}/${repo}`)) {
        searchQuery = `repo:${owner}/${repo} ${query}`.trim();
      }

      const result = await githubMCP.callTool("search_code", {
        query: searchQuery,
        limit: limit
      });

      const text = result?.content?.[0]?.text || "[]";
      try {
        const parsed = JSON.parse(text);
        // Handle different response formats
        if (Array.isArray(parsed)) {
          return { items: parsed };
        }
        if (parsed.items) {
          return parsed;
        }
        return { items: [] };
      } catch {
        return { items: [] };
      }
    } catch (error) {
      console.error("[MCPManager] Search GitHub code failed:", error.message);
      return { items: [] };
    }
  }
}

module.exports = new MCPManager();

