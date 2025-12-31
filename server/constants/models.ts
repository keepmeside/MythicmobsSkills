/**
 * Model constants and configuration
 *
 * @module constants/models
 */

import type { ModelPriorities } from '../types/config';

/**
 * Default model to use when no specific model is selected
 */
export const DEFAULT_MODEL: string = process.env.DEFAULT_MODEL || 'claude-opus-4-5-20251101';

/**
 * Model priorities for different tasks and quality modes.
 * Earlier entries in arrays are preferred.
 */
export const MODEL_PRIORITIES: ModelPriorities = {
  planner: {
    fast: ['sonnet', 'gpt-4o', 'claude-sonnet'],
    balanced: ['opus', 'claude-opus', 'gpt-5', 'sonnet', 'gpt-4o'],
    quality: ['opus', 'claude-opus', 'gpt-5'],
  },
  skill: {
    fast: ['sonnet', 'gpt-4o', 'claude-sonnet'],
    balanced: ['opus', 'claude-opus', 'gpt-5', 'sonnet', 'gpt-4o'],
    quality: ['opus', 'claude-opus', 'gpt-5'],
  },
  mob: {
    default: ['sonnet', 'gpt-4o', 'claude-sonnet', 'opus'],
  },
  refiner: {
    default: ['sonnet', 'gpt-4o', 'claude-sonnet'],
  },
} as const;

/**
 * Model list cache TTL in milliseconds (5 minutes)
 */
export const MODEL_CACHE_TTL_MS: number = 5 * 60 * 1000;

// CommonJS compatibility
module.exports = {
  DEFAULT_MODEL,
  MODEL_PRIORITIES,
  MODEL_CACHE_TTL_MS,
};

