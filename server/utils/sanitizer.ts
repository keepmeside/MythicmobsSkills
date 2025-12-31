/**
 * Input sanitization utilities
 *
 * @module utils/sanitizer
 */

/** Options for string sanitization */
interface SanitizeOptions {
  /** Maximum length of string (default: 10000) */
  maxLength?: number;
  /** Allow newline characters (default: true) */
  allowNewlines?: boolean;
  /** Allow special characters (default: true) */
  allowSpecialChars?: boolean;
}

/**
 * Sanitize string input by removing potentially dangerous characters.
 * Returns original value for non-string inputs.
 */
export function sanitizeString(input: unknown, options: SanitizeOptions = {}): unknown {
  if (typeof input !== 'string') {
    return input;
  }

  const { maxLength = 10000, allowNewlines = true } = options;

  let sanitized = input.trim();

  // Remove null bytes
  sanitized = sanitized.replace(/\0/g, '');

  // Remove control characters except newlines and tabs (if allowed)
  if (allowNewlines) {
    sanitized = sanitized.replace(/[\x00-\x08\x0B-\x0C\x0E-\x1F\x7F]/g, '');
  } else {
    sanitized = sanitized.replace(/[\x00-\x1F\x7F]/g, '');
  }

  // Limit length
  if (sanitized.length > maxLength) {
    sanitized = sanitized.substring(0, maxLength);
  }

  return sanitized;
}

/**
 * Sanitize object recursively.
 */
export function sanitizeObject(obj: unknown, options: SanitizeOptions = {}): unknown {
  if (obj === null || obj === undefined) {
    return obj;
  }

  if (typeof obj === 'string') {
    return sanitizeString(obj, options);
  }

  if (Array.isArray(obj)) {
    return obj.map((item) => sanitizeObject(item, options));
  }

  if (typeof obj === 'object') {
    const sanitized: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(obj)) {
      // Sanitize key
      const sanitizedKey = sanitizeString(String(key), { maxLength: 100, allowNewlines: false }) as string;
      // Sanitize value
      sanitized[sanitizedKey] = sanitizeObject(value, options);
    }
    return sanitized;
  }

  return obj;
}

/**
 * Sanitize YAML content.
 * Returns original value for non-string inputs.
 */
export function sanitizeYaml(yaml: unknown): unknown {
  if (typeof yaml !== 'string') {
    return yaml;
  }

  let sanitized = yaml;

  // Remove null bytes
  sanitized = sanitized.replace(/\0/g, '');

  // Remove control characters except newlines and tabs
  sanitized = sanitized.replace(/[\x00-\x08\x0B-\x0C\x0E-\x1F\x7F]/g, '');

  // Remove potential script injections
  sanitized = sanitized.replace(/<script[^>]*>.*?<\/script>/gi, '');
  sanitized = sanitized.replace(/javascript:/gi, '');

  return sanitized;
}

/**
 * Sanitize filename.
 */
export function sanitizeFilename(filename: unknown): string {
  if (typeof filename !== 'string') {
    return '';
  }

  // Remove path traversal attempts
  let sanitized = filename.replace(/\.\./g, '');
  sanitized = sanitized.replace(/[\/\\]/g, '_');

  // Remove dangerous characters
  sanitized = sanitized.replace(/[<>:"|?*\x00-\x1F]/g, '');

  // Limit length
  if (sanitized.length > 255) {
    sanitized = sanitized.substring(0, 255);
  }

  return sanitized.trim();
}

// CommonJS compatibility
module.exports = {
  sanitizeString,
  sanitizeObject,
  sanitizeYaml,
  sanitizeFilename,
};
