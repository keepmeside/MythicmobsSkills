/**
 * API Types - Express Routes and Responses
 */

import { Request, Response, NextFunction } from 'express';

/** Extended Express Request with validated body */
export interface ValidatedRequest<T = unknown> extends Request {
  validatedBody: T;
  id: string;
}

/** API Error response */
export interface APIError {
  error: string;
  message: string;
  code?: string;
  details?: unknown;
}

/** Health check response */
export interface HealthResponse {
  ok: boolean;
  postgres: {
    enabled: boolean;
    db: string;
  };
  cache: {
    redisReady: boolean;
  };
  queue: {
    enabled: boolean;
    redisUrl: string;
    workerInProcess?: boolean;
  };
  timestamp: number;
}

/** Analytics stats response */
export interface AnalyticsStatsResponse {
  timeRange: string;
  totalGenerations: number;
  successRate: {
    total: number;
    successful: number;
    percentage: string | number;
  } | null;
  avgGenerationTime: number | null;
  avgUserScore: number | null;
  topModels: Array<{ model: string; count: number }>;
  topSkills: Array<{ name: string; count: number }>;
  commonErrors: Array<{ error: string; count: number }>;
}

/** Generations list response */
export interface GenerationsResponse {
  total: number;
  limit: number;
  offset: number;
  data: Array<{
    id: number;
    timestamp: string;
    skill_name: string;
    model_used: string;
    success: boolean;
    validation_passed: boolean;
    generation_time_ms: number;
  }>;
}

/** Popular skills response */
export interface PopularSkillsResponse {
  data: Array<{
    skill_name: string;
    generation_count: number;
    avg_user_score: number;
    last_generated: string;
    first_generated: string;
  }>;
}

/** Errors response */
export interface ErrorsResponse {
  timeRange: string;
  data: Array<{
    error_type: string;
    error_message: string;
    occurrence_count: number;
    skill_name: string;
    context: string;
    timestamp: string;
  }>;
}

/** Models performance response */
export interface ModelsResponse {
  timeRange: string;
  data: Array<{
    model: string;
    requestCount: number;
    avgGenerationTime: number | null;
    successRate: number | null;
  }>;
}

/** Feedback request body */
export interface FeedbackRequest {
  generationId: number | string;
  userScore: number;
  feedbackText?: string;
  wasEdited?: boolean;
}

/** Feedback response */
export interface FeedbackResponse {
  success: boolean;
  message: string;
}

/** Review request body */
export interface ReviewRequest {
  skillName: string;
  userFeedback: string;
  query: string;
  generatedYaml: string;
  score?: number;
}

/** Review response */
export interface ReviewResponse {
  success: boolean;
  message: string;
}

/** Job status response */
export interface JobStatusResponse {
  id: string;
  state: string;
  progress: unknown;
  attemptsMade: number;
  timestamp: number;
  processedOn?: number;
  finishedOn?: number;
  result?: unknown;
  failedReason?: string;
}

/** Async generation response (202) */
export interface AsyncGenerationResponse {
  ok: boolean;
  jobId: string;
  statusUrl: string;
}

/** Rate limit middleware options */
export interface RateLimitOptions {
  keyPrefix: string;
  windowMs?: number;
  max?: number;
}

/** Error handler middleware */
export type ErrorHandler = (
  err: Error,
  req: Request,
  res: Response,
  next: NextFunction
) => void;

