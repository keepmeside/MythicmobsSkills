/**
 * Standalone worker process for BullMQ.
 *
 * Run:
 *   node server/queue/worker.js
 *
 * Make sure Redis is reachable (REDIS_URL) and set:
 *   QUEUE_RUN_WORKER_IN_PROCESS=false
 * in the API process to avoid running 2 workers.
 */

const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });

// Validate environment variables
try {
  require("../config/env");
} catch (error) {
  // eslint-disable-next-line no-console
  console.error("[Worker] Configuration error:", error.message);
  process.exit(1);
}

const logger = require("../utils/logger");
const jobQueue = require("./index");
const { generateMythic } = require("../generator");

async function main() {
  const ok = await jobQueue.init(async (job) => {
    if (job.name === "generate") {
      // Pass job context for progress reporting
      const jobContext = {
        updateProgress: job.updateProgress ? job.updateProgress.bind(job) : async () => {},
      };
      return generateMythic(job.data, jobContext);
    }
    throw new Error(`Unknown job: ${job.name}`);
  }, { runWorkerInProcess: true });

  if (!ok) {
    logger.error("[Worker] Queue not available. Is Redis running?", { redisUrl: process.env.REDIS_URL });
    process.exit(1);
  }

  logger.info("[Worker] Started and waiting for jobs", { queue: jobQueue.status });
}

main().catch((err) => {
  logger.error("[Worker] Fatal error", { error: err?.message, stack: err?.stack });
  process.exit(1);
});


