/**
 * Complexity estimation utilities
 * 
 * @module utils/complexityEstimator
 */

/**
 * Estimate complexity score based on input object
 * @param {Object} obj - Input object to estimate complexity for
 * @returns {number} Complexity score (based on JSON string length)
 */
function estimateComplexityScore(obj) {
  const s = JSON.stringify(obj || {});
  return s.length;
}

module.exports = {
  estimateComplexityScore
};




