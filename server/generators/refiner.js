/**
 * Refiner module for refining skill architecture
 * 
 * @module generators/refiner
 */

const { DEFAULT_VALUES } = require("../constants/defaults");
const { truncateForDebug } = require("../utils/debugUtils");

/**
 * Refiner class for refining skill architecture
 */
class Refiner {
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
   * Refine skill architecture
   * @param {Object} input - Normalized input
   * @param {Object} plan - Plan from planner
   * @param {string} wikiContext - Wiki context from RAG
   * @param {Object} learningBlocks - Learning blocks from memory
   * @param {number} complexity - Complexity score
   * @param {string} qualityMode - Quality mode
   * @returns {Promise<string>} Refined prompt
   */
  async refine(input, plan, wikiContext, learningBlocks, complexity, qualityMode) {
    const refinerModel = await this.modelRouter.choose("refiner", complexity, qualityMode);

    const advancedContext =
      `\n\n[System Constraints from User UI]\n` +
      `- MythicMobs Version: ${input.mythic_version}\n` +
      `- Target Type: ${input.target_type}\n` +
      `- Mandatory Mechanics: ${(input.mechanics_checklist || []).join(", ")}\n` +
      `- Mode: ${input.generation_mode}\n`;

    const refinerUserPrompt =
      this.prompts.buildRefinerUserPrompt(input, plan, wikiContext) +
      learningBlocks.refinerAppendix +
      advancedContext;

    const refinedPrompt = await this.callChat({
      model: refinerModel,
      system: this.prompts.SYSTEM_REFINER,
      user: refinerUserPrompt,
      temperature: 0.1,
      max_tokens: 2000,
    });

    return refinedPrompt;
  }
}

module.exports = Refiner;




