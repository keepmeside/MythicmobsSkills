/**
 * Learning System Types
 */

/** Memory record type */
export type MemoryType = 'mistake' | 'example';

/** Memory record for learning system */
export interface MemoryRecord {
  id: string;
  type: MemoryType;
  prompt: string;
  comment: string;
  userScore: number;
  createdAt: number;
  source: string;
  useForPrompt: boolean;
  ruleIds: string[];
  fixActions: string[];
  packKeys: string[];
  lessons: string[];
  patternKey: string;
  features: YamlFeatures;
  yamlSkeleton: string;
  yamlHash: string;
  yamlRaw?: string;
  embedding: number[];
  dedupeKey: string;
}

/** YAML features extracted from generated code */
export interface YamlFeatures {
  mechanics: string[];
  targeters: string[];
  triggers: string[];
  mobRefs: string[];
  flags: {
    hasProjectile: boolean;
    hasAura: boolean;
    hasTotem: boolean;
    hasPotion: boolean;
    hasSkillCall: boolean;
  };
}

/** Learning manager options */
export interface LearningManagerOptions {
  maxRecords?: number;
  maxLessonChars?: number;
  maxSkeletonChars?: number;
  maxMistakes?: number;
  maxExamples?: number;
  topK?: number;
  minSimilarity?: number;
  diversifyEmbThreshold?: number;
  diversifyByPack?: boolean;
  diversifyByPattern?: boolean;
  halfLifeDays?: number;
  maxEmbedChars?: number;
  storeRawYaml?: boolean;
  useMCP?: boolean;
}

/** Store review input */
export interface StoreReviewInput {
  prompt: string;
  generatedYaml: string;
  score: number;
  comment?: string;
  evaluation?: {
    issues?: Array<{ code?: string; id?: string; rule?: string; message?: string }>;
    errors?: string[];
  } | null;
  fixReport?: {
    applied?: Array<{ ruleId?: string; code?: string; rule?: string; actionId?: string; action?: string; fixActionId?: string }>;
  } | null;
  source?: string;
  useForPrompt?: boolean;
  skipValidation?: boolean;
}

/** Retrieved context from learning system */
export interface RetrievedContext {
  mistakes: string[];
  examples: string[];
}

/** Feedback validation result */
export interface FeedbackValidation {
  valid: boolean;
  reason?: string;
}

/** Rule specification */
export interface RuleSpec {
  id: string;
  pack: string;
  version?: string;
  severity: 'error' | 'warning' | 'info';
  priority: number;
  fix?: {
    actionId: string;
    confidence: 'low' | 'medium' | 'high';
  } | null;
  message: string;
}

