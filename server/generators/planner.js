/**
 * Planner module for generating generation plans
 * 
 * @module generators/planner
 */

const { safeJsonExtract, normNone } = require("../utils/jsonUtils");
const { DEFAULT_VALUES } = require("../constants/defaults");
const logger = require("../utils/logger");

/**
 * Planner class for generating generation plans
 */
class Planner {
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
   * Generate a plan for the generation
   * @param {Object} input - Normalized input
   * @param {number} complexity - Complexity score
   * @param {string} qualityMode - Quality mode (fast, balanced, quality)
   * @returns {Promise<Object>} Plan object with intent, rag_queries, skill_name, mob_name
   */
  async plan(input, complexity, qualityMode) {
    const plannerModel = await this.modelRouter.choose("planner", complexity, qualityMode);

    const planRaw = await this.callChat({
      model: plannerModel,
      system: this.prompts.SYSTEM_PLANNER,
      user: this.prompts.buildPlannerUserPrompt(input),
      temperature: DEFAULT_VALUES.TEMPERATURE.DEFAULT,
      max_tokens: 900,
    });

    const plan = safeJsonExtract(planRaw) || {};

    // Determine intent
    let intent = "skill";
    if (input.mode === "auto") {
      intent = ["skill", "mob", "both"].includes(plan.intent) ? plan.intent : "skill";
    } else {
      intent = input.mode;
    }

    // Extract RAG queries
    const ragQueries = Array.isArray(plan.rag_queries) ? plan.rag_queries : [];

    // Update input with plan suggestions
    if (!input.skill_name && plan.skill_name) {
      input.skill_name = String(plan.skill_name);
    }
    if (!input.mob_name && plan.mob_name) {
      input.mob_name = String(plan.mob_name);
    }

    return {
      intent,
      ragQueries,
      plan,
      model: plannerModel
    };
  }
}

module.exports = Planner;

