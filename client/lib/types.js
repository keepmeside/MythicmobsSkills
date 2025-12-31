/**
 * Shared frontend types for MythicMobs generator (JSDoc only, no runtime).
 */

/**
 * @typedef {Object} RagConfig
 * @property {number} topK
 * @property {number} maxCharsPerDoc
 * @property {number} maxTotalChars
 * @property {boolean} [refreshWiki]
 */

/**
 * @typedef {Object} GenerationPayload
 * @property {'auto'|'skill'|'mob'|'both'} mode
 * @property {'fast'|'balanced'|'quality'} qualityMode
 * @property {string} freeform
 * @property {string} [skill_name]
 * @property {string} [conditions_input]
 * @property {string} [mechanic_input]
 * @property {string} [effect_input]
 * @property {string} [damage_input]
 * @property {string|number} [cooldown]
 * @property {string|number} [range]
 * @property {string} [target]
 * @property {string} [repeat]
 * @property {string} [mob_name]
 * @property {string} [mob_type]
 * @property {string} [mob_display]
 * @property {string} [mob_health]
 * @property {string} [mob_damage]
 * @property {string} [mob_ai]
 * @property {string} [mob_options]
 * @property {string} [mythic_version]
 * @property {string} [target_type]
 * @property {string[]} [mechanics_checklist]
 * @property {string} [generation_mode]
 * @property {RagConfig} [rag]
 */

/**
 * @typedef {Object} Assumption
 * @property {string} code
 * @property {string} label
 * @property {string} [value]
 * @property {boolean} [locked]
 */

/**
 * @typedef {Object} QualityScore
 * @property {number} score - Overall quality score 0-100
 * @property {number} syntax - Syntax correctness score
 * @property {number} mm5Compliance - MM5 rules compliance score
 * @property {number} bestPractices - Best practices score
 * @property {Object} issuesByCategory - Issues grouped by category
 * @property {Array} issuesByCategory.syntax - Syntax issues
 * @property {Array} issuesByCategory.mm5Compliance - MM5 compliance issues
 * @property {Array} issuesByCategory.bestPractices - Best practice issues
 * @property {number} fixedCount - Number of auto-fixed issues
 * @property {number} remainingCount - Number of remaining issues
 */

/**
 * @typedef {Object} StepMetadata
 * @property {string} [model] - LLM model name
 * @property {number} [inputTokens] - Input token count
 * @property {number} [outputTokens] - Output token count
 * @property {number} [totalTokens] - Total tokens
 * @property {number} [inputSize] - Input size in bytes
 * @property {number} [outputSize] - Output size in bytes
 * @property {number} [resultCount] - Number of results
 * @property {number} [fixCount] - Number of fixes
 */

/**
 * @typedef {Object} TraceStep
 * @property {string} id - Step identifier
 * @property {string} label - Human-readable label
 * @property {string} type - Step type (llm, system, engine, mcp)
 * @property {string} status - Status (running, success, error, warning)
 * @property {number} started_at - Start timestamp
 * @property {number} ended_at - End timestamp
 * @property {number} duration_ms - Duration in milliseconds
 * @property {string} [output_ref] - Output reference path
 * @property {StepMetadata} [metadata] - Additional metadata
 */

/**
 * @typedef {Object} TraceSummary
 * @property {number} totalSteps - Total number of steps
 * @property {number} completedSteps - Completed steps
 * @property {number} totalDurationMs - Total duration in ms
 * @property {number} totalTokens - Total tokens used
 * @property {number} maxStepDuration - Longest step duration
 * @property {TraceStep[]} steps - All steps
 */

/**
 * @typedef {Object} GenerationOutputs
 * @property {string} skillYaml
 * @property {string} [mobYaml]
 * @property {string} [yamlOriginal]
 * @property {string} [yamlFixed]
 * @property {Object} [fixReport]
 * @property {Object} [evaluation]
 * @property {QualityScore} [qualityScore]
 * @property {Assumption[]} [assumptions]
 */

/**
 * @typedef {Object} GenerationResult
 * @property {'skill'|'mob'|'both'} intent
 * @property {Object.<string,string>} models
 * @property {Array<{ title?: string, path?: string, score?: number }>} [wikiSources]
 * @property {GenerationOutputs} outputs
 * @property {string[]} [warnings]
 * @property {Assumption[]} [assumptions]
 * @property {Object} [debug_info]
 * @property {{ generation_id?: number|string|null, generation_time_ms?: number }} [analytics]
 */

/**
 * @typedef {Object} Diagnostics
 * @property {string} [intent]
 * @property {Object.<string,string>} [models]
 * @property {Array<{ title?: string, path?: string, score?: number }>} [wikiSources]
 * @property {string[]} [warnings]
 * @property {Object} [evaluation]
 * @property {Object} [fixReport]
 */

/**
 * @typedef {Object} HistoryItem
 * @property {number} timestamp
 * @property {GenerationPayload} inputs
 * @property {GenerationOutputs} outputs
 * @property {Diagnostics} diagnostics
 * @property {Assumption[]} assumptions
 */

// This file exports nothing at runtime; it is used only for JSDoc typedef imports.
export {};


