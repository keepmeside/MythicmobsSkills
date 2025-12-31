/**
 * Queue System Types (BullMQ)
 */

/** Job state */
export type JobState = 'waiting' | 'active' | 'completed' | 'failed' | 'delayed' | 'paused';

/** Job progress data */
export interface JobProgress {
  percent: number;
  step: string;
}

/** Job info returned from getJob */
export interface JobInfo {
  id: string;
  name: string;
  state: JobState;
  progress: JobProgress | number;
  attemptsMade: number;
  timestamp: number;
  processedOn?: number;
  finishedOn?: number;
  returnvalue?: unknown;
  failedReason?: string;
  stacktrace?: string[];
}

/** Queue status */
export interface QueueStatus {
  enabled: boolean;
  redisUrl: string;
  workerInProcess?: boolean;
}

/** Enqueue options */
export interface EnqueueOptions {
  jobId?: string;
  removeOnComplete?: boolean;
  removeOnFail?: boolean;
  attempts?: number;
  backoff?: {
    type: 'fixed' | 'exponential';
    delay: number;
  };
  priority?: number;
}

/** Enqueue result */
export interface EnqueueResult {
  id: string;
  inline: boolean;
  result?: unknown;
}

/** Job processor function */
export type JobProcessor = (job: {
  name: string;
  data: unknown;
  id: string;
  progress: (data: JobProgress) => Promise<void>;
  updateProgress: (data: JobProgress) => Promise<void>;
}) => Promise<unknown>;

