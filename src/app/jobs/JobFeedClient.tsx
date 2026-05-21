"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { Job, JobListSort } from "@/lib/types";
import { JobCard } from "@/components/custom/JobCard";
import { Icon } from "@/components/custom/Icon";

interface JobFeedClientProps {
  initialJobs: Job[];
}

export function JobFeedClient({ initialJobs }: JobFeedClientProps) {
  const router = useRouter();
  const [jobs, setJobs] = useState<Job[]>(initialJobs);
  const [sortBy, setSortBy] = useState<JobListSort>("ai_match");

  async function handleSave(id: string) {
    const response = await fetch(`/api/jobs/${id}/save`, { method: "POST" });
    const updated = await response.json() as { id: string; saved: boolean };
    setJobs((prev) => prev.map((job) => (job.id === id ? { ...job, saved: updated.saved } : job)));
  }

  async function handleDismiss(id: string) {
    await fetch(`/api/jobs/${id}/dismiss`, { method: "POST" });
    setJobs((prev) => prev.filter((job) => job.id !== id));
  }

  async function handleShortlist(id: string) {
    const response = await fetch("/api/applications/shortlist", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jobId: id }),
    });
    if (!response.ok) return;
    const application = await response.json() as { id: string; status: Job["applicationStage"]; tailoringStatus: Job["tailoringStatus"] };
    setJobs((prev) => prev.map((job) => (
      job.id === id
        ? {
            ...job,
            applicationId: application.id,
            applicationStage: application.status,
            tailoringStatus: application.tailoringStatus,
          }
        : job
    )));
    router.refresh();
  }

  const displayedJobs = useMemo(() => {
    return [...jobs].sort((left, right) => {
      if (sortBy === "recent") {
        return new Date(right.postedDate ?? 0).getTime() - new Date(left.postedDate ?? 0).getTime();
      }
      return (right.aiMatchScore ?? -1) - (left.aiMatchScore ?? -1) || new Date(right.postedDate ?? 0).getTime() - new Date(left.postedDate ?? 0).getTime();
    });
  }, [jobs, sortBy]);

  const rankedJobs = displayedJobs.filter((job) => job.aiMatchScore !== null).length;
  const recommendedJobs = displayedJobs.filter((job) => job.recommended).length;
  const shortlistedJobs = displayedJobs.filter((job) => job.applicationId).length;
  const averageScore = rankedJobs > 0
    ? Math.round(displayedJobs.filter((job) => job.aiMatchScore !== null).reduce((sum, job) => sum + (job.aiMatchScore ?? 0), 0) / rankedJobs)
    : 0;

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <div className="flex items-center justify-between mb-6 gap-4">
        <div>
          <h1 className="text-3xl font-black text-on-surface">Job Feed</h1>
          <p className="text-on-surface-variant mt-1 text-sm">{displayedJobs.length} related jobs from your saved alerts</p>
        </div>
        <button onClick={() => setSortBy(sortBy === "ai_match" ? "recent" : "ai_match")} className="flex items-center gap-2 px-3 py-2 bg-surface-container rounded-xl text-sm font-medium text-on-surface-variant hover:text-on-surface transition-colors">
          <Icon name="sort" size={16} />
          {sortBy === "ai_match" ? "AI Match" : "Most Recent"}
        </button>
      </div>

      <div className="grid grid-cols-12 gap-6">
        <div className="col-span-12 lg:col-span-8 flex flex-col gap-4">
          {displayedJobs.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-on-surface-variant bg-surface-container-lowest rounded-xl border border-dashed border-outline-variant/30">
              <Icon name="work_off" size={40} className="mb-3 opacity-40" />
              <p className="font-bold">No related jobs yet</p>
              <p className="text-sm mt-1">Create or rerun an alert to populate the feed.</p>
            </div>
          ) : (
            displayedJobs.map((job) => (
              <JobCard key={job.id} job={job} onSave={handleSave} onDismiss={handleDismiss} onShortlist={handleShortlist} />
            ))
          )}
        </div>

        <aside className="col-span-12 lg:col-span-4 space-y-4">
          <div className="bg-surface-container-lowest rounded-xl p-5 shadow-sm border border-outline-variant/10">
            <p className="text-[10px] font-black uppercase tracking-widest text-primary mb-4">Feed Summary</p>
            <div className="space-y-3 text-sm">
              <div className="flex items-center justify-between"><span className="text-on-surface-variant">Related jobs</span><span className="font-black text-on-surface">{displayedJobs.length}</span></div>
              <div className="flex items-center justify-between"><span className="text-on-surface-variant">AI-ranked jobs</span><span className="font-black text-on-surface">{rankedJobs}</span></div>
              <div className="flex items-center justify-between"><span className="text-on-surface-variant">Recommended</span><span className="font-black text-on-surface">{recommendedJobs}</span></div>
              <div className="flex items-center justify-between"><span className="text-on-surface-variant">Shortlisted</span><span className="font-black text-on-surface">{shortlistedJobs}</span></div>
              <div className="flex items-center justify-between"><span className="text-on-surface-variant">Average AI score</span><span className="font-black text-on-tertiary-container">{averageScore}%</span></div>
            </div>
          </div>

          <div className="bg-primary text-on-primary rounded-xl p-5 shadow-sm">
            <div className="flex items-center gap-2 mb-3">
              <Icon name="insights" size={20} className="text-on-primary/80" />
              <p className="text-[10px] font-black uppercase tracking-widest text-on-primary/80">Workflow</p>
            </div>
            <p className="text-sm font-bold leading-relaxed">Shortlisting creates the tracker item immediately, then the tailoring worker prepares a resume and cover letter package for review.</p>
          </div>
        </aside>
      </div>
    </div>
  );
}
