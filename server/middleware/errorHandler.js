/**
 * Error handling middleware
 */

const logger = require('../utils/logger');
const { GeneratorError } = require('../errors/GeneratorError');

function errorHandler(err, req, res, next) {
  const requestId = req.id || req.headers['x-request-id'] || 'unknown';
  const context = { requestId, path: req.path, method: req.method };
  
  // Log error
  logger.withContext(context).error('Request failed', {
    error: {
      message: err.message,
      stack: err.stack,
      code: err.code,
      details: err.details
    }
  });
  
  // Handle known errors
  if (err instanceof GeneratorError) {
    return res.status(err.statusCode).json({
      error: err.code,
      message: err.message,
      details: err.details,
      requestId
    });
  }
  
  // Handle validation errors from Joi
  if (err.isJoi) {
    return res.status(400).json({
      error: 'VALIDATION_ERROR',
      message: 'Invalid input data',
      details: err.details.map(d => ({
        field: d.path.join('.'),
        message: d.message
      })),
      requestId
    });
  }
  
  // Handle unknown errors
  const isDevelopment = process.env.NODE_ENV === 'development';
  
  // Sanitize error message for production
  const sanitizedMessage = isDevelopment ? err.message : 'An internal error occurred';
  
  const response = {
    error: 'INTERNAL_SERVER_ERROR',
    message: sanitizedMessage,
    requestId
  };
  
  // Only include stack and details in development
  if (isDevelopment) {
    if (err.stack) {
      response.stack = err.stack;
    }
    if (err.details) {
      response.details = err.details;
    }
  }
  
  res.status(500).json(response);
}

module.exports = errorHandler;

