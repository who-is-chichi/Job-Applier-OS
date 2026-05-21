import { processDueWorkerJobs, runDueSavedSearches } from "@/lib/job-finder/service";

async function main() {
  const runs = await runDueSavedSearches();
  let workerPasses = 0;
  for (let index = 0; index < 5; index += 1) {
    const processed = await processDueWorkerJobs({ limit: 25 });
    workerPasses += processed;
    if (processed === 0) break;
  }

  console.log(JSON.stringify({ enqueuedRuns: runs.length, workerPasses }, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
