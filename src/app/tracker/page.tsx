import { getTrackerMetrics, listApplications } from "@/lib/job-finder/service";
import { TrackerClient } from "./TrackerClient";

export const dynamic = "force-dynamic";

export default async function TrackerPage() {
  const [applications, metrics] = await Promise.all([
    listApplications(),
    getTrackerMetrics(),
  ]);

  return (
    <TrackerClient
      initialApplications={applications}
      initialMetrics={metrics}
    />
  );
}
