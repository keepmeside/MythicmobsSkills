/**
 * Custom error classes for the generator
 * 
 * @module errors/GeneratorError
 */

/**
 * Base error class for all generator errors
 * @class GeneratorError
 * @extends Error
 */
class GeneratorError extends Error {
  constructor(message, code, statusCode = 500, details = {}) {
    super(message);
    this.name = 'GeneratorError';
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
    Error.captureStackTrace(this, this.constructor);
  }
}

/**
 * Error class for LLM API call failures
 * @class LLMError
 * @extends GeneratorError
 */
class LLMError extends GeneratorError {
  constructor(message, model, details = {}) {
    super(
      `LLM call failed: ${message}`,
      'LLM_ERROR',
      502,
      { model, ...details }
    );
    this.name = 'LLMError';
  }
}

/**
 * Error class for input validation failures
 * @class ValidationError
 * @extends GeneratorError
 */
class ValidationError extends GeneratorError {
  constructor(message, issues = []) {
    super(
      `Validation failed: ${message}`,
      'VALIDATION_ERROR',
      400,
      { issues }
    );
    this.name = 'ValidationError';
  }
}

/**
 * Error class for RAG retrieval failures
 * @class RAGError
 * @extends GeneratorError
 */
class RAGError extends GeneratorError {
  constructor(message, query, details = {}) {
    super(
      `RAG retrieval failed: ${message}`,
      'RAG_ERROR',
      503,
      { query, ...details }
    );
    this.name = 'RAGError';
  }
}

/**
 * Error class for configuration errors
 * @class ConfigurationError
 * @extends GeneratorError
 */
class ConfigurationError extends GeneratorError {
  constructor(message, details = {}) {
    super(
      `Configuration error: ${message}`,
      'CONFIGURATION_ERROR',
      500,
      details
    );
    this.name = 'ConfigurationError';
  }
}

module.exports = {
  GeneratorError,
  LLMError,
  ValidationError,
  RAGError,
  ConfigurationError
};

