/**
 * GitHub Examples Fetcher for MythicMobs
 * Fetches official examples from MythicMobs GitHub repository
 */

const mcpManager = require("./mcp/mcpManager");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const cache = require("./cache");

// MythicMobs official repository
const MYTHICMOBS_OWNER = "MythicCraft";
const MYTHICMOBS_REPO = "MythicMobs";
const MYTHICMOBS_BRANCH = "master"; // or "main" depending on repo

// Cache directory for GitHub examples
const CACHE_DIR = path.join(__dirname, "data", "github-examples");
const CACHE_TTL = 24 * 60 * 60 * 1000; // 24 hours

class GitHubExamples {
  constructor() {
    this.cacheDir = CACHE_DIR;
    this.isInitialized = false;
    
    // Ensure cache directory exists
    if (!fs.existsSync(this.cacheDir)) {
      fs.mkdirSync(this.cacheDir, { recursive: true });
    }
  }

  async init() {
    if (this.isInitialized) return;
    
    try {
      await mcpManager.initialize();
      this.isInitialized = true;
    } catch (error) {
      console.warn("[GitHubExamples] Initialization failed:", error.message);
    }
  }

  _getCacheKey(filePath) {
    return crypto.createHash('md5').update(filePath).digest('hex') + '.yml';
  }

  _getCachePath(filePath) {
    return path.join(this.cacheDir, this._getCacheKey(filePath));
  }

  _isCacheValid(cachePath) {
    if (!fs.existsSync(cachePath)) return false;
    
    const stats = fs.statSync(cachePath);
    const age = Date.now() - stats.mtimeMs;
    return age < CACHE_TTL;
  }

  async _getCachedFile(filePath) {
    const cachePath = this._getCachePath(filePath);
    if (this._isCacheValid(cachePath)) {
      try {
        return fs.readFileSync(cachePath, 'utf8');
      } catch (e) {
        return null;
      }
    }
    return null;
  }

  async _cacheFile(filePath, content) {
    const cachePath = this._getCachePath(filePath);
    try {
      fs.writeFileSync(cachePath, content, 'utf8');
    } catch (e) {
      console.warn("[GitHubExamples] Failed to cache file:", e.message);
    }
  }

  /**
   * Fetch a file from GitHub repository
   */
  async fetchFile(filePath, useCache = true) {
    await this.init();

    // Try cache first
    if (useCache) {
      const cached = await this._getCachedFile(filePath);
      if (cached) {
        return cached;
      }
    }

    // Fetch from GitHub
    const content = await mcpManager.getGitHubFileContent(
      MYTHICMOBS_OWNER,
      MYTHICMOBS_REPO,
      filePath,
      MYTHICMOBS_BRANCH
    );

    if (content && useCache) {
      await this._cacheFile(filePath, content);
    }

    return content;
  }

  /**
   * List files in a directory using search_code
   */
  async listDirectory(dirPath = "") {
    await this.init();

    try {
      // Use search_code to find files in directory
      const pathQuery = dirPath ? `path:${dirPath}` : "";
      const repoQuery = `repo:${MYTHICMOBS_OWNER}/${MYTHICMOBS_REPO}`;
      const query = `${repoQuery} ${pathQuery} extension:yml extension:yaml`.trim();
      
      const results = await mcpManager.searchGitHubCode(query, {
        owner: MYTHICMOBS_OWNER,
        repo: MYTHICMOBS_REPO,
        limit: 50
      });

      // Transform to directory-like format
      const files = (results.items || results || []).map(item => ({
        name: item.name || item.path?.split('/').pop() || "",
        path: item.path || "",
        type: "file"
      }));

      return files;
    } catch (error) {
      console.error("[GitHubExamples] List directory failed:", error.message);
      return [];
    }
  }

  /**
   * Search for skill examples in the repository using search_code
   * Results are cached in Redis/memory for faster repeated lookups.
   */
  async searchSkillExamples(query, options = {}) {
    await this.init();

    const {
      limit = 10,
      fileExtensions = [".yml", ".yaml"]
    } = options;

    // Phase 3: cache search results
    const cacheKey = `github:search:${crypto.createHash('md5').update(`${query}:${limit}:${fileExtensions.join(",")}`).digest('hex')}`;
    await cache.init().catch(() => {});
    const cached = await cache.get(cacheKey);
    if (cached) {
      console.log(`[GitHubExamples] Cache hit for: ${query.substring(0, 40)}...`);
      return cached;
    }

    try {
      // Use search_code to find files matching query
      const repoQuery = `repo:${MYTHICMOBS_OWNER}/${MYTHICMOBS_REPO}`;
      const extensionQuery = "extension:yml extension:yaml";
      const queryLower = query.toLowerCase();
      
      // Build search query
      const searchQuery = `${repoQuery} ${extensionQuery} ${queryLower}`.trim();
      
      const codeResults = await mcpManager.searchGitHubCode(searchQuery, {
        owner: MYTHICMOBS_OWNER,
        repo: MYTHICMOBS_REPO,
        limit: limit * 2 // Get more results to filter
      });

      const results = [];
      const items = codeResults.items || codeResults || [];

      for (const item of items) {
        if (results.length >= limit) break;

        const filePath = item.path || item.name || "";
        if (!filePath) continue;

        // Filter by file extensions
        const ext = path.extname(filePath).toLowerCase();
        if (!fileExtensions.includes(ext)) continue;

        // Prioritize files in Examples directories
        const isExample = filePath.toLowerCase().includes("example");
        if (!isExample && results.length >= limit / 2) continue; // Prefer examples

        try {
          const content = await this.fetchFile(filePath);
          if (content && content.length > 50) { // Only substantial files
            results.push({
              name: path.basename(filePath),
              path: filePath,
              content: content,
              relevance: this._calculateRelevance(content, query) + (isExample ? 10 : 0)
            });
          }
        } catch (e) {
          // Skip files that can't be read
          continue;
        }
      }

      // Sort by relevance
      results.sort((a, b) => b.relevance - a.relevance);

      const finalResults = results.slice(0, limit);

      // Cache for 30 minutes
      await cache.set(cacheKey, finalResults, 30 * 60 * 1000);

      return finalResults;
    } catch (error) {
      console.error("[GitHubExamples] Search failed:", error.message);
      return [];
    }
  }

  _calculateRelevance(content, query) {
    if (!content || !query) return 0;

    const contentLower = content.toLowerCase();
    const queryLower = query.toLowerCase();
    const queryTerms = queryLower.split(/\s+/);

    let score = 0;

    // Exact phrase match
    if (contentLower.includes(queryLower)) {
      score += 10;
    }

    // Individual term matches
    for (const term of queryTerms) {
      if (term.length < 2) continue;
      const matches = (contentLower.match(new RegExp(term, 'g')) || []).length;
      score += matches * 2;
    }

    // Skill-specific keywords boost
    const skillKeywords = ['skill:', 'skills:', 'cooldown:', 'conditions:', 'mechanics:'];
    for (const keyword of skillKeywords) {
      if (contentLower.includes(keyword)) {
        score += 1;
      }
    }

    return score;
  }

  /**
   * Get random examples from the repository using search_code
   */
  async getRandomExamples(count = 5) {
    await this.init();

    try {
      // Use search_code to find example files
      const repoQuery = `repo:${MYTHICMOBS_OWNER}/${MYTHICMOBS_REPO}`;
      const query = `${repoQuery} extension:yml extension:yaml example`.trim();
      
      const codeResults = await mcpManager.searchGitHubCode(query, {
        owner: MYTHICMOBS_OWNER,
        repo: MYTHICMOBS_REPO,
        limit: count * 3 // Get more to shuffle
      });

      const items = codeResults.items || codeResults || [];
      
      // Shuffle and pick random files
      const shuffled = [...items].sort(() => Math.random() - 0.5);
      const selected = shuffled.slice(0, count);

      const examples = [];
      for (const item of selected) {
        const filePath = item.path || item.name || "";
        if (!filePath) continue;

        try {
          const content = await this.fetchFile(filePath);
          if (content && content.length > 50) {
            examples.push({
              path: filePath,
              content: content
            });
          }
        } catch (e) {
          // Skip files that can't be read
          continue;
        }
      }

      return examples;
    } catch (error) {
      console.error("[GitHubExamples] Get random examples failed:", error.message);
      return [];
    }
  }

  /**
   * Extract skill blocks from YAML content
   */
  extractSkills(yamlContent) {
    if (!yamlContent) return [];

    const skills = [];
    const lines = yamlContent.split('\n');
    let currentSkill = [];
    let inSkill = false;

    for (const line of lines) {
      // Detect skill block start
      if (/^[A-Za-z0-9_-]+:\s*$/.test(line.trim()) && !line.startsWith(' ')) {
        if (inSkill && currentSkill.length > 0) {
          skills.push(currentSkill.join('\n'));
        }
        currentSkill = [line];
        inSkill = true;
      } else if (inSkill) {
        currentSkill.push(line);
      }
    }

    if (inSkill && currentSkill.length > 0) {
      skills.push(currentSkill.join('\n'));
    }

    return skills;
  }
}

module.exports = new GitHubExamples();

