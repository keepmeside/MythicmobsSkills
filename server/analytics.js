/**
 * Analytics Module for MythicMobs AI Generator
 * Tracks usage statistics, skill generation metrics, and performance data
 */

const sqlite3 = require("sqlite3").verbose();
const path = require("path");
const fs = require("fs");
const logger = require("./utils/logger");
const { hasPool, query: pgQuery } = require("./db/postgres");

const DB_PATH = path.join(__dirname, "data", "analytics.db");

class Analytics {
  constructor() {
    this.db = null;
    this.isInitialized = false;
    this.usePostgres = hasPool;
  }

  async init() {
    if (this.isInitialized) return;

    try {
      if (this.usePostgres) {
        await this._createTablesPostgres();
        this.isInitialized = true;
        logger.info("[Analytics] Initialized using PostgreSQL (shared with MCP memory)");
        return;
      }

      // SQLite fallback (development / no Postgres configured)
      const dataDir = path.dirname(DB_PATH);
      if (!fs.existsSync(dataDir)) {
        fs.mkdirSync(dataDir, { recursive: true });
      }

      this.db = new sqlite3.Database(DB_PATH, (err) => {
        if (err) {
          logger.error("[Analytics] SQLite initialization failed", { error: err.message });
          return;
        }
        logger.info("[Analytics] Connected to SQLite database");
      });

      await this._createTablesSqlite();
      this.isInitialized = true;
      logger.info("[Analytics] Initialized successfully (SQLite)");
    } catch (error) {
      logger.error("[Analytics] Initialization failed", { error: error.message });
      this.isInitialized = false;
    }
  }

  _createTablesSqlite() {
    return new Promise((resolve, reject) => {
      const queries = [
        // Skill generation events
        `CREATE TABLE IF NOT EXISTS skill_generations (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
          skill_name TEXT,
          user_input TEXT,
          model_used TEXT,
          success BOOLEAN,
          validation_passed BOOLEAN,
          generation_time_ms INTEGER,
          retry_count INTEGER DEFAULT 0,
          error_message TEXT,
          skill_yaml TEXT
        )`,
        
        // User feedback
        `CREATE TABLE IF NOT EXISTS user_feedback (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
          generation_id INTEGER,
          user_score INTEGER,
          feedback_text TEXT,
          was_edited BOOLEAN,
          FOREIGN KEY (generation_id) REFERENCES skill_generations(id)
        )`,
        
        // Model performance
        `CREATE TABLE IF NOT EXISTS model_performance (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
          model_name TEXT,
          request_count INTEGER DEFAULT 1,
          avg_generation_time_ms REAL,
          success_rate REAL,
          avg_user_score REAL
        )`,
        
        // Common errors
        `CREATE TABLE IF NOT EXISTS common_errors (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
          error_type TEXT,
          error_message TEXT,
          occurrence_count INTEGER DEFAULT 1,
          skill_name TEXT,
          context TEXT
        )`,
        
        // Popular skills
        `CREATE TABLE IF NOT EXISTS popular_skills (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          skill_name TEXT UNIQUE,
          generation_count INTEGER DEFAULT 1,
          avg_user_score REAL,
          last_generated DATETIME,
          first_generated DATETIME DEFAULT CURRENT_TIMESTAMP
        )`
      ];

      let completed = 0;
      queries.forEach((query) => {
        this.db.run(query, (err) => {
          if (err) {
            logger.error("[Analytics] SQLite table creation error", { error: err.message });
            reject(err);
            return;
          }
          completed++;
          if (completed === queries.length) {
            resolve();
          }
        });
      });
    });
  }

  /**
   * Create tables in PostgreSQL (shared DB with MCP memory)
   */
  async _createTablesPostgres() {
    const queries = [
      // Skill generation events
      `CREATE TABLE IF NOT EXISTS skill_generations (
        id SERIAL PRIMARY KEY,
        timestamp TIMESTAMPTZ DEFAULT NOW(),
        skill_name TEXT,
        user_input TEXT,
        model_used TEXT,
        success BOOLEAN,
        validation_passed BOOLEAN,
        generation_time_ms INTEGER,
        retry_count INTEGER DEFAULT 0,
        error_message TEXT,
        skill_yaml TEXT
      )`,

      // User feedback
      `CREATE TABLE IF NOT EXISTS user_feedback (
        id SERIAL PRIMARY KEY,
        timestamp TIMESTAMPTZ DEFAULT NOW(),
        generation_id INTEGER REFERENCES skill_generations(id),
        user_score INTEGER,
        feedback_text TEXT,
        was_edited BOOLEAN
      )`,

      // Model performance
      `CREATE TABLE IF NOT EXISTS model_performance (
        id SERIAL PRIMARY KEY,
        timestamp TIMESTAMPTZ DEFAULT NOW(),
        model_name TEXT,
        request_count INTEGER DEFAULT 1,
        avg_generation_time_ms REAL,
        success_rate REAL,
        avg_user_score REAL
      )`,

      // Common errors
      `CREATE TABLE IF NOT EXISTS common_errors (
        id SERIAL PRIMARY KEY,
        timestamp TIMESTAMPTZ DEFAULT NOW(),
        error_type TEXT,
        error_message TEXT,
        occurrence_count INTEGER DEFAULT 1,
        skill_name TEXT,
        context TEXT
      )`,

      // Popular skills
      `CREATE TABLE IF NOT EXISTS popular_skills (
        id SERIAL PRIMARY KEY,
        skill_name TEXT UNIQUE,
        generation_count INTEGER DEFAULT 1,
        avg_user_score REAL,
        last_generated TIMESTAMPTZ,
        first_generated TIMESTAMPTZ DEFAULT NOW()
      )`,
    ];

    for (const q of queries) {
      await pgQuery(q);
    }
  }

  /**
   * Track a skill generation event
   */
  async trackGeneration(data) {
    if (!this.isInitialized) await this.init();
    if (this.usePostgres) {
      const {
        skill_name,
        user_input,
        model_used,
        success,
        validation_passed,
        generation_time_ms,
        retry_count = 0,
        error_message = null,
        skill_yaml = null,
      } = data;

      const text = `
        INSERT INTO skill_generations 
        (skill_name, user_input, model_used, success, validation_passed, 
         generation_time_ms, retry_count, error_message, skill_yaml)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
        RETURNING id
      `;
      const params = [
        skill_name,
        user_input,
        model_used,
        !!success,
        !!validation_passed,
        generation_time_ms,
        retry_count,
        error_message,
        skill_yaml,
      ];
      const res = await pgQuery(text, params);
      return res.rows[0]?.id || null;
    }

    if (!this.db) return;

    return new Promise((resolve, reject) => {
      const {
        skill_name,
        user_input,
        model_used,
        success,
        validation_passed,
        generation_time_ms,
        retry_count = 0,
        error_message = null,
        skill_yaml = null,
      } = data;

      const query = `
        INSERT INTO skill_generations 
        (skill_name, user_input, model_used, success, validation_passed, 
         generation_time_ms, retry_count, error_message, skill_yaml)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `;

      this.db.run(
        query,
        [
          skill_name,
          user_input,
          model_used,
          success ? 1 : 0,
          validation_passed ? 1 : 0,
          generation_time_ms,
          retry_count,
          error_message,
          skill_yaml,
        ],
        function (err) {
          if (err) {
            logger.error("[Analytics] SQLite trackGeneration failed", { error: err.message });
            reject(err);
          } else {
            resolve(this.lastID);
          }
        }
      );
    });
  }

  /**
   * Track user feedback
   */
  async trackFeedback(generationId, userScore, feedbackText = null, wasEdited = false) {
    if (!this.isInitialized) await this.init();
    if (this.usePostgres) {
      const text = `
        INSERT INTO user_feedback 
        (generation_id, user_score, feedback_text, was_edited)
        VALUES ($1, $2, $3, $4)
      `;
      await pgQuery(text, [generationId, userScore, feedbackText, !!wasEdited]);
      return;
    }

    if (!this.db) return;

    return new Promise((resolve, reject) => {
      const query = `
        INSERT INTO user_feedback 
        (generation_id, user_score, feedback_text, was_edited)
        VALUES (?, ?, ?, ?)
      `;

      this.db.run(query, [generationId, userScore, feedbackText, wasEdited ? 1 : 0], (err) => {
        if (err) {
          logger.error("[Analytics] SQLite trackFeedback failed", { error: err.message });
          reject(err);
        } else {
          resolve();
        }
      });
    });
  }

  /**
   * Track error
   */
  async trackError(errorType, errorMessage, skillName = null, context = null) {
    if (!this.isInitialized) await this.init();
    if (this.usePostgres) {
      // Check if error already exists (by type + message)
      const selectText = `
        SELECT id, occurrence_count 
        FROM common_errors 
        WHERE error_type = $1 AND error_message = $2
        ORDER BY timestamp DESC
        LIMIT 1
      `;
      const res = await pgQuery(selectText, [errorType, errorMessage]);
      const row = res.rows[0];

      if (row) {
        const updateText = `
          UPDATE common_errors
          SET occurrence_count = occurrence_count + 1,
              timestamp = NOW()
          WHERE id = $1
        `;
        await pgQuery(updateText, [row.id]);
      } else {
        const insertText = `
          INSERT INTO common_errors
          (error_type, error_message, skill_name, context)
          VALUES ($1, $2, $3, $4)
        `;
        await pgQuery(insertText, [errorType, errorMessage, skillName, context]);
      }
      return;
    }

    if (!this.db) return;

    return new Promise((resolve, reject) => {
      const checkQuery = `
        SELECT id, occurrence_count FROM common_errors 
        WHERE error_type = ? AND error_message = ?
        ORDER BY timestamp DESC LIMIT 1
      `;

      this.db.get(checkQuery, [errorType, errorMessage], (err, row) => {
        if (err) {
          reject(err);
          return;
        }

        if (row) {
          const updateQuery = `
            UPDATE common_errors 
            SET occurrence_count = occurrence_count + 1,
                timestamp = CURRENT_TIMESTAMP
            WHERE id = ?
          `;
          this.db.run(updateQuery, [row.id], (err) => {
            if (err) reject(err);
            else resolve();
          });
        } else {
          const insertQuery = `
            INSERT INTO common_errors 
            (error_type, error_message, skill_name, context)
            VALUES (?, ?, ?, ?)
          `;
          this.db.run(insertQuery, [errorType, errorMessage, skillName, context], (err) => {
            if (err) reject(err);
            else resolve();
          });
        }
      });
    });
  }

  /**
   * Update popular skills
   */
  async updatePopularSkills(skillName, userScore = null) {
    if (!this.isInitialized) await this.init();
    if (this.usePostgres) {
      const selectText = `SELECT * FROM popular_skills WHERE skill_name = $1`;
      const res = await pgQuery(selectText, [skillName]);
      const row = res.rows[0];

      if (row) {
        let updateText = `
          UPDATE popular_skills
          SET generation_count = generation_count + 1,
              last_generated = NOW()
        `;
        const params = [];

        if (userScore !== null && row.avg_user_score !== null) {
          const newAvg =
            (row.avg_user_score * row.generation_count + userScore) /
            (row.generation_count + 1);
          updateText += `, avg_user_score = $1`;
          params.push(newAvg);
        } else if (userScore !== null && row.avg_user_score === null) {
          updateText += `, avg_user_score = $1`;
          params.push(userScore);
        }

        params.push(skillName);
        const paramIndexes = params.map((_, i) => `$${i + 1}`);
        // Rebuild query with correct indexes
        // Base text already has $1 for avg_user_score if present; last param is skill_name
        await pgQuery(updateText + " WHERE skill_name = $" + params.length, params);
      } else {
        const insertText = `
          INSERT INTO popular_skills (skill_name, avg_user_score)
          VALUES ($1, $2)
        `;
        await pgQuery(insertText, [skillName, userScore]);
      }
      return;
    }

    if (!this.db) return;

    return new Promise((resolve, reject) => {
      const checkQuery = `SELECT * FROM popular_skills WHERE skill_name = ?`;

      this.db.get(checkQuery, [skillName], (err, row) => {
        if (err) {
          reject(err);
          return;
        }

        if (row) {
          let updateQuery = `
            UPDATE popular_skills 
            SET generation_count = generation_count + 1,
                last_generated = CURRENT_TIMESTAMP
          `;
          const params = [];

          if (userScore !== null) {
            const newAvg =
              (row.avg_user_score * row.generation_count + userScore) /
              (row.generation_count + 1);
            updateQuery += `, avg_user_score = ?`;
            params.push(newAvg);
          }

          updateQuery += ` WHERE skill_name = ?`;
          params.push(skillName);

          this.db.run(updateQuery, params, (err) => {
            if (err) reject(err);
            else resolve();
          });
        } else {
          const insertQuery = `
            INSERT INTO popular_skills (skill_name, avg_user_score)
            VALUES (?, ?)
          `;
          this.db.run(insertQuery, [skillName, userScore], (err) => {
            if (err) reject(err);
            else resolve();
          });
        }
      });
    });
  }

  /**
   * Get statistics
   */
  async getStats(timeRange = '7d') {
    if (!this.isInitialized) await this.init();
    if (this.usePostgres) {
      const days = timeRange === "7d" ? 7 : timeRange === "30d" ? 30 : 1;
      const interval = `${days} days`;

      const queries = {
        totalGenerations: `
          SELECT COUNT(*)::int as count
          FROM skill_generations
          WHERE timestamp >= NOW() - INTERVAL '${interval}'
        `,
        successRate: `
          SELECT 
            COUNT(*)::int as total,
            SUM(CASE WHEN success = TRUE THEN 1 ELSE 0 END)::int as successful
          FROM skill_generations
          WHERE timestamp >= NOW() - INTERVAL '${interval}'
        `,
        avgGenerationTime: `
          SELECT AVG(generation_time_ms)::float as avg
          FROM skill_generations
          WHERE timestamp >= NOW() - INTERVAL '${interval}' AND success = TRUE
        `,
        topModels: `
          SELECT model_used, COUNT(*)::int as count
          FROM skill_generations
          WHERE timestamp >= NOW() - INTERVAL '${interval}'
          GROUP BY model_used
          ORDER BY count DESC
          LIMIT 5
        `,
        topSkills: `
          SELECT skill_name, generation_count, avg_user_score
          FROM popular_skills
          ORDER BY generation_count DESC
          LIMIT 10
        `,
        commonErrors: `
          SELECT error_type, error_message, occurrence_count
          FROM common_errors
          WHERE timestamp >= NOW() - INTERVAL '${interval}'
          ORDER BY occurrence_count DESC
          LIMIT 10
        `,
        avgUserScore: `
          SELECT AVG(user_score)::float as avg
          FROM user_feedback
          WHERE timestamp >= NOW() - INTERVAL '${interval}'
        `,
      };

      const results = {};
      for (const [key, text] of Object.entries(queries)) {
        try {
          const res = await pgQuery(text);
          results[key] = res.rows[0] || null;
        } catch (err) {
          logger.warn(`[Analytics] PostgreSQL stats query ${key} failed`, {
            error: err.message,
          });
          results[key] = null;
        }
      }
      return results;
    }

    if (!this.db) return null;

    return new Promise((resolve) => {
      const days = timeRange === "7d" ? 7 : timeRange === "30d" ? 30 : 1;
      const dateFilter = `timestamp >= datetime('now', '-${days} days')`;

      const queries = {
        totalGenerations: `SELECT COUNT(*) as count FROM skill_generations WHERE ${dateFilter}`,
        successRate: `SELECT 
          COUNT(*) as total,
          SUM(CASE WHEN success = 1 THEN 1 ELSE 0 END) as successful
          FROM skill_generations WHERE ${dateFilter}`,
        avgGenerationTime: `SELECT AVG(generation_time_ms) as avg FROM skill_generations WHERE ${dateFilter} AND success = 1`,
        topModels: `SELECT model_used, COUNT(*) as count 
          FROM skill_generations WHERE ${dateFilter}
          GROUP BY model_used ORDER BY count DESC LIMIT 5`,
        topSkills: `SELECT skill_name, generation_count, avg_user_score 
          FROM popular_skills 
          ORDER BY generation_count DESC LIMIT 10`,
        commonErrors: `SELECT error_type, error_message, occurrence_count 
          FROM common_errors 
          WHERE ${dateFilter}
          ORDER BY occurrence_count DESC LIMIT 10`,
        avgUserScore: `SELECT AVG(user_score) as avg FROM user_feedback WHERE ${dateFilter}`,
      };

      const results = {};
      let completed = 0;
      const total = Object.keys(queries).length;

      Object.entries(queries).forEach(([key, query]) => {
        this.db.get(query, (err, row) => {
          if (err) {
            logger.warn(`[Analytics] SQLite stats query ${key} failed`, { error: err.message });
            results[key] = null;
          } else {
            results[key] = row;
          }
          completed++;
          if (completed === total) {
            resolve(results);
          }
        });
      });
    });
  }

  /**
   * Get generation history with pagination
   * @param {Object} options
   * @param {number} options.limit
   * @param {number} options.offset
   * @param {string} options.timeRange
   * @returns {Promise<{ total: number, rows: Array }>}
   */
  async getGenerations({ limit = 50, offset = 0, timeRange = "7d" } = {}) {
    if (!this.isInitialized) await this.init();

    const days = timeRange === "7d" ? 7 : timeRange === "30d" ? 30 : 1;

    if (this.usePostgres) {
      const interval = `${days} days`;
      const countText = `
        SELECT COUNT(*)::int as total
        FROM skill_generations
        WHERE timestamp >= NOW() - INTERVAL '${interval}'
      `;
      const listText = `
        SELECT 
          id, timestamp, skill_name, model_used, success,
          validation_passed, generation_time_ms, retry_count, error_message
        FROM skill_generations
        WHERE timestamp >= NOW() - INTERVAL '${interval}'
        ORDER BY timestamp DESC
        LIMIT $1 OFFSET $2
      `;

      const countRes = await pgQuery(countText);
      const total = countRes.rows[0]?.total || 0;
      const listRes = await pgQuery(listText, [limit, offset]);

      return { total, rows: listRes.rows || [] };
    }

    if (!this.db) {
      return { total: 0, rows: [] };
    }

    const dateFilter = `timestamp >= datetime('now', '-${days} days')`;
    const countQuery = `SELECT COUNT(*) as total FROM skill_generations WHERE ${dateFilter}`;
    const query = `
      SELECT 
        id, timestamp, skill_name, model_used, success, 
        validation_passed, generation_time_ms, retry_count, error_message
      FROM skill_generations 
      WHERE ${dateFilter}
      ORDER BY timestamp DESC
      LIMIT ? OFFSET ?
    `;

    const total = await new Promise((resolve, reject) => {
      this.db.get(countQuery, (err, row) => {
        if (err) reject(err);
        else resolve(row?.total || 0);
      });
    });

    const rows = await this.query(query, [limit, offset]);

    return { total, rows };
  }

  /**
   * Get database instance (for direct queries if needed)
   */
  getDb() {
    return this.db;
  }

  /**
   * Execute a query and return results
   */
  async query(sql, params = []) {
    if (!this.isInitialized) await this.init();
    if (this.usePostgres) {
      const res = await pgQuery(sql, params);
      return res.rows || [];
    }

    if (!this.db) return [];

    return new Promise((resolve, reject) => {
      this.db.all(sql, params, (err, rows) => {
        if (err) reject(err);
        else resolve(rows || []);
      });
    });
  }

  /**
   * Execute a query and return single row
   */
  async queryOne(sql, params = []) {
    if (!this.isInitialized) await this.init();
    if (this.usePostgres) {
      const res = await pgQuery(sql, params);
      return res.rows[0] || null;
    }

    if (!this.db) return null;

    return new Promise((resolve, reject) => {
      this.db.get(sql, params, (err, row) => {
        if (err) reject(err);
        else resolve(row || null);
      });
    });
  }

  /**
   * Close database connection
   */
  close() {
    if (this.db) {
      this.db.close((err) => {
        if (err) {
          console.error('[Analytics] Error closing database:', err.message);
        } else {
          console.log('[Analytics] Database connection closed');
        }
      });
    }
  }
}

module.exports = new Analytics();

