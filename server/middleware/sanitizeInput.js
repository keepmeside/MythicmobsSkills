/**
 * Input sanitization middleware
 */

const { sanitizeObject } = require('../utils/sanitizer');

/**
 * Middleware to sanitize request body
 */
function sanitizeInput(req, res, next) {
  if (req.body && typeof req.body === 'object') {
    req.body = sanitizeObject(req.body, {
      maxLength: 20000, // Allow longer strings for YAML content
      allowNewlines: true,
      allowSpecialChars: true
    });
  }

  if (req.query && typeof req.query === 'object') {
    req.query = sanitizeObject(req.query, {
      maxLength: 1000,
      allowNewlines: false,
      allowSpecialChars: true
    });
  }

  next();
}

module.exports = sanitizeInput;




