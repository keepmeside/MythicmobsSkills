/**
 * Validator utility functions
 *
 * @module utils/validatorUtils
 */

/** Error object from evaluator */
interface EvaluatorError {
  message?: string;
  msg?: string;
  error?: string;
}

/**
 * Normalize evaluator errors to array of strings.
 * Handles strings, objects with message/msg/error, or other formats.
 */
export function normalizeEvaluatorErrors(errs: unknown): string[] {
  if (!Array.isArray(errs)) return [];

  return errs
    .map((e: unknown) => {
      if (typeof e === 'string') return e;
      if (!e || typeof e !== 'object') return '';
      const err = e as EvaluatorError;
      return err.message || err.msg || err.error || JSON.stringify(e);
    })
    .filter(Boolean)
    .slice(0, 10); // Limit to 10 errors
}

// CommonJS compatibility
module.exports = {
  normalizeEvaluatorErrors,
};

