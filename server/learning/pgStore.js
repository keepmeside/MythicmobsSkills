/**
 * PostgreSQL-backed storage for LearningManager (shared DB with MCP memory)
 * Stores compact records + embedding JSON for similarity search fallback.
 */

const { hasPool, query } = require("../db/postgres");
const logger = require("../utils/logger");

const TABLE = "learning_memories";

async function init() {
  if (!hasPool) return false;

  await query(`
    CREATE TABLE IF NOT EXISTS ${TABLE} (
      id TEXT PRIMARY KEY,
      type TEXT NOT NULL,
      prompt TEXT,
      comment TEXT,
      user_score INTEGER,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      source TEXT,
      use_for_prompt BOOLEAN DEFAULT TRUE,

      rule_ids TEXT[],
      fix_actions TEXT[],
      pack_keys TEXT[],
      lessons TEXT[],

      pattern_key TEXT,
      features JSONB,
      yaml_skeleton TEXT,
      yaml_hash TEXT,
      yaml_raw TEXT,

      embedding JSONB NOT NULL,
      dedupe_key TEXT UNIQUE
    )
  `);

  await query(`CREATE INDEX IF NOT EXISTS ${TABLE}_created_at_idx ON ${TABLE}(created_at DESC)`);
  await query(`CREATE INDEX IF NOT EXISTS ${TABLE}_type_idx ON ${TABLE}(type)`);
  await query(`CREATE INDEX IF NOT EXISTS ${TABLE}_use_for_prompt_idx ON ${TABLE}(use_for_prompt)`);

  return true;
}

/**
 * Insert a memory record (id + dedupe_key protected)
 * @param {object} record
 */
async function insert(record) {
  if (!hasPool) return false;
  await init();

  const text = `
    INSERT INTO ${TABLE} (
      id, type, prompt, comment, user_score, created_at, source, use_for_prompt,
      rule_ids, fix_actions, pack_keys, lessons,
      pattern_key, features, yaml_skeleton, yaml_hash, yaml_raw,
      embedding, dedupe_key
    ) VALUES (
      $1,$2,$3,$4,$5, to_timestamp($6 / 1000.0), $7,$8,
      $9,$10,$11,$12,
      $13,$14,$15,$16,$17,
      $18,$19
    )
    ON CONFLICT (dedupe_key) DO NOTHING
  `;

  const params = [
    String(record.id),
    String(record.type),
    record.prompt ?? "",
    record.comment ?? "",
    Number(record.userScore ?? 0),
    Number(record.createdAt ?? Date.now()),
    record.source ?? "unknown",
    !!record.useForPrompt,

    Array.isArray(record.ruleIds) ? record.ruleIds.map(String) : [],
    Array.isArray(record.fixActions) ? record.fixActions.map(String) : [],
    Array.isArray(record.packKeys) ? record.packKeys.map(String) : [],
    Array.isArray(record.lessons) ? record.lessons.map(String) : [],

    record.patternKey ?? "generic",
    record.features ?? {},
    record.yamlSkeleton ?? "",
    record.yamlHash ?? "",
    record.yamlRaw ?? null,

    record.embedding ?? [],
    record.dedupeKey ?? null,
  ];

  await query(text, params);
  return true;
}

/**
 * Load most recent memories (for local fallback similarity search)
 * @param {number} limit
 * @returns {Promise<Array<object>>}
 */
async function loadRecent(limit = 1200) {
  if (!hasPool) return [];
  await init();

  const res = await query(
    `
    SELECT
      id, type, prompt, comment, user_score, source, use_for_prompt,
      EXTRACT(EPOCH FROM created_at) * 1000 as created_at_ms,
      rule_ids, fix_actions, pack_keys, lessons,
      pattern_key, features, yaml_skeleton, yaml_hash, yaml_raw,
      embedding, dedupe_key
    FROM ${TABLE}
    ORDER BY created_at DESC
    LIMIT $1
    `,
    [limit]
  );

  return (res.rows || []).map((r) => ({
    id: String(r.id),
    type: r.type === "mistake" ? "mistake" : "example",
    prompt: String(r.prompt || ""),
    comment: String(r.comment || ""),
    userScore: Number(r.user_score ?? 0),
    createdAt: Number(r.created_at_ms ?? Date.now()),
    source: String(r.source || "unknown"),
    useForPrompt: r.use_for_prompt !== false,
    ruleIds: Array.isArray(r.rule_ids) ? r.rule_ids.map(String) : [],
    fixActions: Array.isArray(r.fix_actions) ? r.fix_actions.map(String) : [],
    packKeys: Array.isArray(r.pack_keys) ? r.pack_keys.map(String) : [],
    lessons: Array.isArray(r.lessons) ? r.lessons.map(String) : [],
    patternKey: String(r.pattern_key || "generic"),
    features: r.features || {},
    yamlSkeleton: String(r.yaml_skeleton || ""),
    yamlHash: String(r.yaml_hash || ""),
    yamlRaw: r.yaml_raw || undefined,
    embedding: Array.isArray(r.embedding) ? r.embedding : r.embedding?.data || r.embedding || [],
    dedupeKey: String(r.dedupe_key || ""),
  }));
}

module.exports = {
  available: hasPool,
  init,
  insert,
  loadRecent,
};




