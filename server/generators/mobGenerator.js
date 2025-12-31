/**
 * Mob generator module
 * 
 * @module generators/mobGenerator
 */

const { DEFAULT_VALUES } = require("../constants/defaults");
const { sanitizeYamlCandidate } = require("../utils/yamlSanitizer");
const { separateDomains } = require("../utils/domainSeparator");
const { mergeMobYaml } = require("../utils/mobUtils");
const { truncateForDebug } = require("../utils/debugUtils");
const logger = require("../utils/logger");

/**
 * Mob generator class
 */
class MobGenerator {
  /**
   * @param {Object} openaiClient - OpenAI client instance
   * @param {Object} prompts - Prompts module
   * @param {Function} callChat - Function to call LLM
   * @param {Object} modelRouter - Model router instance
   */
  constructor(openaiClient, prompts, callChat, modelRouter) {
    this.client = openaiClient;
    this.prompts = prompts;
    this.callChat = callChat;
    this.modelRouter = modelRouter;
  }

  /**
   * Generate mob YAML
   * @param {Object} params - Generation parameters
   * @param {Object} params.input - Normalized input
   * @param {string} params.wikiContext - Wiki context from RAG
   * @param {number} params.complexity - Complexity score
   * @param {string} params.qualityMode - Quality mode
   * @param {Object} params.tracer - Execution tracer
   * @param {Object} params.debug_info - Debug info object
   * @param {string} params.existingMobYaml - Existing mob YAML (if any)
   * @returns {Promise<string>} Generated mob YAML
   */
  async generate({
    input,
    wikiContext,
    complexity,
    qualityMode,
    tracer,
    debug_info,
    existingMobYaml
  }) {
    // If mobYaml exists but does not contain the planned mob_name (when provided), generate one
    const needsMob =
      !existingMobYaml ||
      existingMobYaml.trim().length === 0 ||
      (input.mob_name && !new RegExp(`^${input.mob_name}:\\s*$`, "m").test(existingMobYaml));

    if (!needsMob) {
      logger.debug("Mob YAML already present (extracted or previously generated)");
      return existingMobYaml;
    }

    tracer.start("mob_generation", "Generating Mob YAML", "llm", "llm_input.mob");

    const mobModel = await this.modelRouter.choose("mob", complexity, qualityMode);

    const referencedSkillName = input.skill_name || "";
    const mobUserPrompt = this.prompts.buildMobUserPrompt(input, referencedSkillName, wikiContext);

    debug_info.llm_input.mob = {
      model: mobModel,
      system_prompt: truncateForDebug(this.prompts.SYSTEM_MOB),
      user_prompt: truncateForDebug(mobUserPrompt),
    };

    const mobDraft = await this.callChat({
      model: mobModel,
      system: this.prompts.SYSTEM_MOB,
      user: mobUserPrompt,
      temperature: DEFAULT_VALUES.TEMPERATURE.DEFAULT,
      max_tokens: DEFAULT_VALUES.MAX_TOKENS,
    });

    tracer.complete("mob_generation");

    // Sanitize + ensure we only keep mob blocks
    const mobClean = sanitizeYamlCandidate(mobDraft);
    const domains = separateDomains(mobClean);

    const mobOnly = (domains.mobYaml || mobClean || "").trim();
    const merged = mergeMobYaml(existingMobYaml, mobOnly);

    return merged;
  }

  /**
   * Filter mob YAML to only include referenced mobs from skill
   * @param {string} mobYaml - Mob YAML to filter
   * @param {string} skillYaml - Skill YAML to extract references from
   * @param {Function} filterMobYamlByRefs - Function to filter mob YAML
   * @param {Function} extractMobRefsFromSkill - Function to extract mob refs
   * @returns {string} Filtered mob YAML
   */
  filterBySkillRefs(mobYaml, skillYaml, filterMobYamlByRefs, extractMobRefsFromSkill) {
    if (!skillYaml || !mobYaml) return mobYaml;
    const refs = extractMobRefsFromSkill(skillYaml);
    return filterMobYamlByRefs(mobYaml, refs);
  }
}

module.exports = MobGenerator;




