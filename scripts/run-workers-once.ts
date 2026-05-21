import { processDueWorkerJobs } from "@/lib/job-finder/service";

async function main() {
  const processed = await processDueWorkerJobs({ limit: 50 });
  console.log(JSON.stringify({ processed }, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
