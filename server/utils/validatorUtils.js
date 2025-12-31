/**
 * Validator utility functions
 * 
 * @module utils/validatorUtils
 */

/**
 * Normalize evaluator errors to array of strings
 * @param {Array|Object} errs - Errors from evaluator
 * @returns {Array<string>} Normalized error messages
 */
function normalizeEvaluatorErrors(errs) {
  if (!Array.isArray(errs)) return [];
  return errs
    .map((e) => {
      if (typeof e === "string") return e;
      if (!e || typeof e !== "object") return "";
      return e.message || e.msg || e.error || JSON.stringify(e);
    })
    .filter(Boolean)
    .slice(0, 10); // Limit to 10 errors
}

module.exports = {
  normalizeEvaluatorErrors
};




