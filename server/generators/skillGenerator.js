/**
 * Skill generator module with retry loop, validation, and AutoFix
 * 
 * @module generators/skillGenerator
 */

const { DEFAULT_VALUES } = require("../constants/defaults");
const { sanitizeYamlCandidate } = require("../utils/yamlSanitizer");
const { separateDomains, mergeMobYaml } = require("../utils/domainSeparator");
const { normalizeEvaluatorErrors } = require("../utils/validatorUtils");
const { truncateForDebug } = require("../utils/debugUtils");
const logger = require("../utils/logger");

/**
 * Skill generator class
 */
class SkillGenerator {
  /**
   * @param {Object} openaiClient - OpenAI client instance
   * @param {Object} prompts - Prompts module
   * @param {Function} callChat - Function to call LLM
   * @param {Object} modelRouter - Model router instance
   * @param {Object} mcpEvaluator - MCP evaluator instance
   * @param {Object} autoFixEngine - AutoFix engine instance
   * @param {Function} detectAssumptions - Function to detect assumptions
   */
  constructor(openaiClient, prompts, callChat, modelRouter, mcpEvaluator, autoFixEngine, detectAssumptions) {
    this.client = openaiClient;
    this.prompts = prompts;
    this.callChat = callChat;
    this.modelRouter = modelRouter;
    this.mcpEvaluator = mcpEvaluator;
    this.autoFixEngine = autoFixEngine;
    this.detectAssumptions = detectAssumptions;
  }

  /**
   * Generate skill YAML with retry loop and validation
   * @param {Object} params - Generation parameters
   * @param {Object} params.input - Normalized input
   * @param {Object} params.plan - Plan from planner
   * @param {string} params.refinedPrompt - Refined prompt from refiner
   * @param {string} params.wikiContext - Wiki context from RAG
   * @param {Object} params.learningBlocks - Learning blocks from memory
   * @param {number} params.complexity - Complexity score
   * @param {string} params.qualityMode - Quality mode
   * @param {Object} params.tracer - Execution tracer
   * @param {Object} params.debug_info - Debug info object
   * @param {Array} params.warnings - Warnings array
   * @param {Object} params.outputs - Outputs object
   * @returns {Promise<Object>} Generation result with skillYaml, mobYaml, fixReport, etc.
   */
  async generate({
    input,
    plan,
    refinedPrompt,
    wikiContext,
    learningBlocks,
    complexity,
    qualityMode,
    tracer,
    debug_info,
    warnings,
    outputs
  }) {
    const skillModel = await this.modelRouter.choose("skill", complexity, qualityMode);
    const MAX_RETRIES = DEFAULT_VALUES.MAX_RETRIES;
    let attempt = 0;
    let generatedSkillYaml = "";
    let validationErrors = [];

    // Skill system prompt: base + runtime domain policy + memory hard constraints
    const skillSystemPrompt = this.prompts.SYSTEM_SKILL + learningBlocks.systemAppendix;

    // Retry loop
    while (attempt < MAX_RETRIES) {
      attempt++;

      tracer.start(`skill_attempt_${attempt}`, `Generating Skill (Attempt ${attempt})`, "llm", "llm_input.skill");

      const retryBlock =
        validationErrors.length > 0
          ? `\n\n[RETRY DIRECTIVES — MUST FIX]\n` +
            validationErrors.map((e) => `- ${e}`).join("\n") +
            `\n`
          : "";

      const skillUserPrompt =
        `You are implementing a MythicMobs skill YAML.\n\n` +
        `[ARCHITECTURE PROMPT]\n${refinedPrompt}\n\n` +
        retryBlock +
        learningBlocks.userAppendix +
        `\n[WIKI_CONTEXT]\n${wikiContext}\n\n` +
        `Output YAML only.`;

      debug_info.llm_input.skill = {
        model: skillModel,
        system_prompt: truncateForDebug(skillSystemPrompt),
        user_prompt: truncateForDebug(skillUserPrompt),
      };

      logger.debug(`Attempt ${attempt}/${MAX_RETRIES} for skill generation`);
      const draft = await this.callChat({
        model: skillModel,
        system: skillSystemPrompt,
        user: skillUserPrompt,
        temperature: attempt > 1 ? DEFAULT_VALUES.TEMPERATURE.RETRY : DEFAULT_VALUES.TEMPERATURE.DEFAULT,
        max_tokens: DEFAULT_VALUES.MAX_TOKENS,
      });

      tracer.complete(`skill_attempt_${attempt}`);

      // Sanitize + split domains
      const cleaned = sanitizeYamlCandidate(draft);
      const domains = separateDomains(cleaned);

      generatedSkillYaml = (domains.skillYaml || "").trim();

      // If the model tried to sneak in mob YAML, capture it (best-effort)
      if (domains.mobYaml) {
        outputs.mobYaml = mergeMobYaml(outputs.mobYaml, domains.mobYaml);
        logger.debug("Extracted mixed-in Mob YAML from skill output");
      }

      // Validate cleaned skill candidate
      if (this.mcpEvaluator.isConnected) {
        tracer.start(`mcp_eval_${attempt}`, "Validating Skill with MCP Evaluator", "mcp", "mcp_context.evaluator");
        try {
          const result = await this.mcpEvaluator.callTool("evaluate_yaml", {
            yaml: generatedSkillYaml,
            context: wikiContext ? wikiContext.slice(0, 2000) : "",
          });

          const text = result?.content?.[0]?.text || "";
          let audit = null;
          try {
            audit = text ? JSON.parse(text) : null;
          } catch {
            audit = null;
          }

          const isValid = audit?.isValid !== false; // default true if unknown
          const errs = normalizeEvaluatorErrors(audit?.errors);

          debug_info.mcp_context.evaluator.issues = audit?.errors || [];

          if (!isValid && errs.length > 0) {
            validationErrors = errs;
            tracer.complete(`mcp_eval_${attempt}`, "warning");

            if (attempt < MAX_RETRIES) {
              logger.warn(`Attempt ${attempt} failed validation`, { errors: errs });
              continue;
            }
          } else {
            tracer.complete(`mcp_eval_${attempt}`, "success");
            validationErrors = [];
          }
        } catch (e) {
          logger.warn("MCP Evaluator crashed", { error: e?.message || String(e) });
          tracer.complete(`mcp_eval_${attempt}`, "error");
          // If evaluator fails, accept current generated YAML (best effort)
          validationErrors = [];
        }
      } else {
        logger.warn("MCP Evaluator not connected; skipping validation");
        validationErrors = [];
      }

      // If we reached here, either valid or last attempt
      break;
    }

    if (attempt >= MAX_RETRIES && validationErrors.length > 0) {
      warnings.push(
        `[Generator] Failed to generate perfectly valid skill after ${MAX_RETRIES} attempts. Returning best-effort output.`
      );
    }

    // AutoFixEngine (Skill)
    tracer.start("autofix_engine", "Applying MM5 AutoFixEngine", "engine", "outputs.fixReport");
    try {
      const fixResult = this.autoFixEngine.apply(generatedSkillYaml);

      outputs.yamlOriginal = String(fixResult.yaml_original || generatedSkillYaml || "").trim();
      outputs.yamlFixed = String(fixResult.yaml_fixed || generatedSkillYaml || "").trim();

      outputs.fixReport = fixResult.fix_report || null;
      outputs.evaluation = fixResult.evaluation || null;

      outputs.assumptions = this.detectAssumptions(outputs.yamlFixed) || [];

      // Warning notes for UI
      if (outputs.fixReport?.applied?.length) {
        warnings.push(...outputs.fixReport.applied.map((f) => `[AutoFix] ${f.message}`));
        tracer.complete("autofix_engine", "warning");
      } else {
        tracer.complete("autofix_engine", "success");
      }

      if (outputs.evaluation?.issues?.length) {
        warnings.push(
          ...outputs.evaluation.issues.map(
            (i) => `[Issue] ${i.message || i.code || "Unknown issue"} (Line ${i.lineId || "?"})`
          )
        );
      }

      // Set final (pre-brand) skill
      outputs.skillYaml = outputs.yamlFixed;
    } catch (e) {
      logger.error("AutoFixEngine crash", { error: e?.message || String(e), stack: e?.stack });
      tracer.complete("autofix_engine", "error");

      outputs.yamlOriginal = generatedSkillYaml;
      outputs.yamlFixed = generatedSkillYaml;
      outputs.skillYaml = generatedSkillYaml;
      outputs.fixReport = null;
      outputs.evaluation = null;
      outputs.assumptions = this.detectAssumptions(generatedSkillYaml) || [];
    }

    return {
      skillYaml: outputs.skillYaml,
      mobYaml: outputs.mobYaml,
      yamlOriginal: outputs.yamlOriginal,
      yamlFixed: outputs.yamlFixed,
      fixReport: outputs.fixReport,
      evaluation: outputs.evaluation,
      assumptions: outputs.assumptions,
      model: skillModel
    };
  }
}

module.exports = SkillGenerator;




