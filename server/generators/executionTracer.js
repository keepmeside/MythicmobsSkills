/**
 * Execution tracer for tracking generation pipeline steps
 * 
 * @module generators/executionTracer
 */

/**
 * Execution tracer class for tracking pipeline steps
 */
class ExecutionTracer {
  constructor() {
    this.steps = [];
  }

  /**
   * Start tracking a step
   * @param {string} id - Step identifier
   * @param {string} label - Human-readable label
   * @param {string} type - Step type (mcp, system, engine, llm)
   * @param {string} outputRef - Optional output reference
   */
  start(id, label, type, output_ref = null) {
    const step = {
      id,
      label,
      type, // "mcp" | "system" | "engine" | "llm"
      status: "running",
      started_at: Date.now(),
      ended_at: null,
      duration_ms: 0,
      output_ref,
    };
    this.steps.push(step);
    return step;
  }

  /**
   * Complete a step
   * @param {string} id - Step identifier
   * @param {string} status - Completion status (success, error, warning)
   */
  complete(id, status = "success") {
    const step = this.steps.find((s) => s.id === id);
    if (!step) return;
    step.status = status;
    step.ended_at = Date.now();
    step.duration_ms = step.ended_at - step.started_at;
  }

  /**
   * Get all steps
   * @returns {Array} Array of step objects
   */
  getSteps() {
    return this.steps;
  }

  /**
   * Get steps summary
   * @returns {Object} Summary with total steps and durations
   */
  getSummary() {
    const completed = this.steps.filter((s) => s.ended_at);
    const totalDuration = completed.reduce((sum, s) => sum + s.duration_ms, 0);
    return {
      totalSteps: this.steps.length,
      completedSteps: completed.length,
      totalDurationMs: totalDuration,
      steps: this.steps
    };
  }
}

module.exports = ExecutionTracer;




