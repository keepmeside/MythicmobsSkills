/**
 * Generator Types - MythicMobs YAML Generation
 */

/** Quality modes for generation */
export type QualityMode = 'fast' | 'balanced' | 'quality';

/** Generation modes */
export type GenerationMode = 'auto' | 'skill' | 'mob' | 'both';

/** Intent determined by planner */
export type GenerationIntent = 'skill' | 'mob' | 'both';

/** RAG configuration */
export interface RAGConfig {
  topK: number;
  maxCharsPerDoc: number;
  maxTotalChars: number;
  refreshWiki?: boolean;
}

/** Skill input fields */
export interface SkillInput {
  skill_name?: string;
  conditions_input?: string;
  mechanic_input?: string;
  effect_input?: string;
  damage_input?: string;
  cooldown?: string | number;
  range?: string | number;
  target?: string;
  repeat?: string;
}

/** Mob input fields */
export interface MobInput {
  mob_name?: string;
  mob_type?: string;
  mob_display?: string;
  mob_health?: string;
  mob_damage?: string;
  mob_ai?: string;
  mob_options?: string;
}

/** Full generation input payload */
export interface GenerationPayload extends SkillInput, MobInput {
  mode?: GenerationMode;
  freeform?: string;
  qualityMode?: QualityMode;
  rag?: Partial<RAGConfig>;
  mythic_version?: string;
  target_type?: string;
  mechanics_checklist?: string[];
  generation_mode?: string;
}

/** Normalized generation input */
export interface NormalizedInput extends Required<SkillInput>, Required<MobInput> {
  mode: GenerationMode;
  freeform: string;
  qualityMode: QualityMode;
  rag: RAGConfig;
  mythic_version: string;
  target_type: string;
  mechanics_checklist: string[];
  generation_mode: string;
}

/** Wiki source from RAG */
export interface WikiSource {
  title: string;
  path: string;
  score?: number;
}

/** AutoFix report */
export interface FixReport {
  applied: Array<{
    code: string;
    message: string;
    severity: string;
    lineId?: string | number;
  }>;
}

/** Evaluation result */
export interface Evaluation {
  issues: Array<{
    code: string;
    message: string;
    severity: 'error' | 'warning' | 'info';
    lineId?: string | number;
  }>;
}

/** Assumption detected in generated YAML */
export interface Assumption {
  type: string;
  message: string;
  line?: number;
}

/** Generation outputs */
export interface GenerationOutputs {
  skillYaml: string;
  mobYaml: string;
  yamlOriginal: string;
  yamlFixed: string;
  fixReport: FixReport | null;
  evaluation: Evaluation | null;
  assumptions: Assumption[];
}

/** Debug info for generation */
export interface DebugInfo {
  llm_input: Record<string, {
    model: string;
    system_prompt: string;
    user_prompt: string;
  }>;
  mcp_context: {
    knowledge: {
      server: string;
      results: WikiSource[];
    };
    evaluator: {
      server: string;
      issues: unknown[];
    };
  };
  derived_memory: {
    memory_matches: number;
    github_examples?: number;
  };
  execution_steps: ExecutionStep[];
  cache?: {
    hit: boolean;
    key: string;
  };
}

/** Execution step trace */
export interface ExecutionStep {
  id: string;
  label: string;
  type: 'mcp' | 'system' | 'engine' | 'llm';
  status: 'running' | 'success' | 'warning' | 'error';
  started_at: number;
  ended_at: number | null;
  duration_ms: number;
  output_ref?: string | null;
}

/** Analytics info in response */
export interface AnalyticsInfo {
  generation_id: string | number | null;
  generation_time_ms: number;
}

/** Full generation result */
export interface GenerationResult {
  intent: GenerationIntent;
  models: Record<string, string>;
  wikiSources: WikiSource[];
  outputs: GenerationOutputs;
  warnings: string[];
  assumptions: Assumption[];
  debug_info: DebugInfo;
  analytics: AnalyticsInfo;
}

/** Planner result */
export interface PlanResult {
  intent: GenerationIntent;
  ragQueries: string[];
  plan: Record<string, unknown>;
  model: string;
}

/** Learning blocks for prompt injection */
export interface LearningBlocks {
  systemAppendix: string;
  userAppendix: string;
  refinerAppendix: string;
}

/** Job context for BullMQ progress reporting */
export interface JobContext {
  updateProgress?: (data: { percent: number; step: string }) => Promise<void>;
}

/** Model router task types */
export type ModelTask = 'planner' | 'refiner' | 'skill' | 'mob' | 'validate' | 'effects';

/** LLM call parameters */
export interface LLMCallParams {
  model: string;
  system: string;
  user: string;
  temperature?: number;
  max_tokens?: number;
}

