/**
 * Complexity estimation utilities
 *
 * @module utils/complexityEstimator
 */

/**
 * Estimate complexity score based on input object.
 * Simple heuristic using JSON string length.
 */
export function estimateComplexityScore(obj: unknown): number {
  const s = JSON.stringify(obj || {});
  return s.length;
}

// CommonJS compatibility
module.exports = {
  estimateComplexityScore,
};

