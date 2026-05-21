"use client";

import { useRouter } from "next/navigation";
import Image from "next/image";
import type { MouseEvent } from "react";
import type { Job } from "@/lib/types";
import { cn, applicationStageLabel } from "@/lib/utils";
import { FitScoreDisplay } from "./FitScoreDisplay";
import { Icon } from "./Icon";
import { Badge } from "@/components/ui/badge";

interface JobCardProps {
  job: Job;
  onSave?: (id: string) => void;
  onDismiss?: (id: string) => void;
  onShortlist?: (id: string) => void;
}

const STATUS_LABEL: Record<Job["matchStatus"], string> = {
  ready: "AI ranked",
  pending: "Ranking...",
  skipped: "Skipped",
  failed: "Rank failed",
  resume_needed: "Resume needed",
  parse_failed: "Resume parse failed",
};

export function JobCard({ job, onSave, onDismiss, onShortlist }: JobCardProps) {
  const router = useRouter();

  const complexityColor = {
    low: "bg-tertiary-container/30 text-on-tertiary-container",
    medium: "bg-secondary-container text-on-secondary-container",
    high: "bg-error-container text-on-error-container",
  }[job.complexity];

  const workplaceLabel = {
    remote: "Remote",
    hybrid: "Hybrid",
    onsite: "On-site",
  }[job.workplaceType];

  function handleSave(event: MouseEvent<HTMLButtonElement>) {
    event.stopPropagation();
    onSave?.(job.id);
  }

  function handleDismiss(event: MouseEvent<HTMLButtonElement>) {
    event.stopPropagation();
    onDismiss?.(job.id);
  }

  function handleShortlist(event: MouseEvent<HTMLButtonElement>) {
    event.stopPropagation();
    if (job.applicationId) {
      router.push("/tracker");
      return;
    }
    onShortlist?.(job.id);
  }

  return (
    <article
      className="bg-surface-container-lowest p-5 rounded-xl shadow-sm hover:shadow-md transition-all duration-200 cursor-pointer border border-outline-variant/10"
      onClick={() => router.push(`/jobs/${job.id}`)}
      role="article"
      aria-label={`${job.title} at ${job.company}`}
    >
      <div className="flex gap-4">
        <div className="flex-shrink-0 w-12 h-12 rounded-xl bg-surface-container flex items-center justify-center overflow-hidden">
          <Image src={job.companyLogo} alt={`${job.company} logo`} width={48} height={48} className="object-contain" />
        </div>

        <div className="flex-shrink-0 w-14 h-14 bg-tertiary-container/20 rounded-xl flex items-center justify-center">
          <FitScoreDisplay score={job.aiMatchScore ?? 0} size="sm" />
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="font-black text-on-surface text-sm leading-tight">{job.title}</h3>
              <p className="text-xs text-on-surface-variant mt-0.5">
                {job.company} - {job.location}
              </p>
            </div>
            <div className="flex items-center gap-1 flex-shrink-0">
              <button
                onClick={handleSave}
                aria-label={job.saved ? "Unsave job" : "Save job"}
                className={cn(
                  "p-1.5 rounded-lg transition-colors",
                  job.saved ? "text-primary" : "text-on-surface-variant hover:text-primary hover:bg-surface-container"
                )}
              >
                <Icon name={job.saved ? "bookmark" : "bookmark_border"} size={18} filled={job.saved} />
              </button>
              <button
                onClick={handleDismiss}
                aria-label="Dismiss job"
                className="p-1.5 rounded-lg text-on-surface-variant hover:text-error hover:bg-error-container/30 transition-colors"
              >
                <Icon name="close" size={18} />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5 mt-2">
            <Badge
              variant="outline"
              className="text-[10px] font-bold uppercase tracking-wide border-outline-variant/30 text-on-surface-variant"
            >
              {workplaceLabel}
            </Badge>
            <Badge className={cn("text-[10px] font-bold uppercase tracking-wide border-0", complexityColor)}>
              {job.complexity} complexity
            </Badge>
            <Badge variant="outline" className="text-[10px] font-bold uppercase tracking-wide border-primary/30 text-primary">
              {STATUS_LABEL[job.matchStatus]}
            </Badge>
            {job.recommended ? (
              <Badge className="text-[10px] font-bold uppercase tracking-wide border-0 bg-primary text-white">Recommended</Badge>
            ) : null}
            {job.applicationStage ? (
              <Badge className="text-[10px] font-bold uppercase tracking-wide border-0 bg-surface-container-high text-on-surface">
                {applicationStageLabel(job.applicationStage)}
              </Badge>
            ) : null}
          </div>

          <p className="text-xs text-on-surface-variant mt-2 leading-relaxed line-clamp-2">{job.matchReason}</p>
          {job.keywordHits.length > 0 ? <p className="text-[11px] text-primary mt-2">Keywords: {job.keywordHits.join(", ")}</p> : null}
        </div>
      </div>

      <div className="flex items-center gap-2 mt-4 pt-3 border-t border-outline-variant/10">
        <button
          onClick={(event) => {
            event.stopPropagation();
            router.push(`/jobs/${job.id}`);
          }}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-primary hover:bg-surface-container rounded-lg transition-colors"
          aria-label="View job detail"
        >
          <Icon name="visibility" size={14} />
          Open Detail
        </button>
        <button
          onClick={handleShortlist}
          className={cn(
            "flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg transition-colors",
            job.applicationId
              ? "bg-surface-container text-on-surface hover:bg-surface-container-high"
              : "cta-gradient text-white hover:opacity-90"
          )}
        >
          <Icon name="playlist_add_check" size={14} />
          {job.applicationId ? "Open Tracker" : "Shortlist"}
        </button>
        <div className="ml-auto text-[11px] text-on-surface-variant">{job.alertTitle}</div>
      </div>
    </article>
  );
}
