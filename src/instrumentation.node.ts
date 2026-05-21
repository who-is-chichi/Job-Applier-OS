import { runDueSavedSearches, processDueWorkerJobs } from "@/lib/job-finder/service";
import { logger } from "@/lib/logger";

if (process.env.CRON_ENABLED === "true") {
  const intervalMs = Math.max(5000, Number(process.env.CRON_INTERVAL_SECONDS ?? 60) * 1000);
  logger.info(`[cron] Scheduler started — interval ${intervalMs / 1000}s`);

  setInterval(async () => {
    try {
      logger.info("[cron] Running due saved searches");
      await runDueSavedSearches();
      logger.info("[cron] Draining worker jobs");
      await processDueWorkerJobs();
    } catch (error) {
      logger.error("[cron] Scheduler tick failed", { error });
    }
  }, intervalMs);
}
