/**
 * Default values and configuration constants
 *
 * @module constants/defaults
 */

import type { DefaultValues } from '../types/config';

/** Default temperature settings */
interface TemperatureConfig {
  DEFAULT: number;
  RETRY: number;
}

/** Default RAG settings */
interface RAGDefaults {
  TOP_K: number;
  MAX_CHARS_PER_DOC: number;
  MAX_TOTAL_CHARS: number;
}

/** Quality mode enum values */
interface QualityModeConfig {
  FAST: 'fast';
  BALANCED: 'balanced';
  QUALITY: 'quality';
}

/** Generation mode enum values */
interface ModeConfig {
  AUTO: 'auto';
  SKILL: 'skill';
  MOB: 'mob';
  BOTH: 'both';
}

export const DEFAULT_VALUES: DefaultValues = {
  // Retry configuration
  MAX_RETRIES: 3,

  // Debug and truncation
  TRUNCATE_DEBUG_CHARS: 4500,

  // LLM configuration
  MAX_TOKENS: 4096,
  TEMPERATURE: {
    DEFAULT: 0.0,
    RETRY: 0.2,
  } as TemperatureConfig,

  // RAG configuration
  RAG: {
    TOP_K: 8,
    MAX_CHARS_PER_DOC: 1100,
    MAX_TOTAL_CHARS: 7000,
  } as RAGDefaults,

  // Quality modes
  QUALITY_MODE: {
    FAST: 'fast',
    BALANCED: 'balanced',
    QUALITY: 'quality',
  } as QualityModeConfig,

  // Generation modes
  MODE: {
    AUTO: 'auto',
    SKILL: 'skill',
    MOB: 'mob',
    BOTH: 'both',
  } as ModeConfig,
} as const;

// CommonJS compatibility
module.exports = {
  DEFAULT_VALUES,
};

