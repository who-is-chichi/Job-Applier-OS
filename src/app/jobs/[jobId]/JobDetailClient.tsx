"use client";

import { useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import type { JobDetail } from "@/lib/types";
import { FitScoreDisplay } from "@/components/custom/FitScoreDisplay";
import { Icon } from "@/components/custom/Icon";
import { Badge } from "@/components/ui/badge";
import { cn, formatDate, formatSalaryRange, applicationStageLabel } from "@/lib/utils";

interface JobDetailClientProps {
  job: JobDetail;
}

const STATUS_LABEL: Record<JobDetail["matchStatus"], string> = {
  ready: "AI ranked",
  pending: "Ranking...",
  skipped: "Skipped",
  failed: "Rank failed",
  resume_needed: "Resume needed",
  parse_failed: "Resume parse failed",
};

export function JobDetailClient({ job }: JobDetailClientProps) {
  const router = useRouter();
  const [tracking, setTracking] = useState(false);

  const complexityColor = {
    low: "bg-tertiary-container/30 text-on-tertiary-container",
    medium: "bg-secondary-container text-on-secondary-container",
    high: "bg-error-container text-on-error-container",
  }[job.complexity];

  async function handleShortlistJob() {
    if (job.applicationId) {
      router.push("/tracker");
      return;
    }

    setTracking(true);
    try {
      await fetch("/api/applications/shortlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jobId: job.id }),
      });
      router.push("/tracker");
      router.refresh();
    } finally {
      setTracking(false);
    }
  }

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <button
        onClick={() => router.back()}
        className="flex items-center gap-2 text-on-surface-variant hover:text-on-surface text-sm font-medium mb-6 transition-colors"
      >
        <Icon name="arrow_back" size={18} />
        Back to Job Feed
      </button>

      <div className="bg-surface-container-lowest rounded-xl p-6 shadow-sm border border-outline-variant/10 mb-6">
        <div className="flex items-start gap-5">
          <div className="w-16 h-16 rounded-xl bg-surface-container flex items-center justify-center overflow-hidden flex-shrink-0">
            <Image src={job.companyLogo} alt={`${job.company} logo`} width={64} height={64} className="object-contain" />
          </div>

          <div className="flex-1">
            <h1 className="text-2xl font-black text-on-surface leading-tight">{job.title}</h1>
            <p className="text-on-surface-variant mt-1">
              {job.company} - {job.location}
            </p>
            <div className="flex flex-wrap gap-2 mt-3">
              <Badge variant="outline" className="border-outline-variant/30 text-on-surface-variant text-xs">
                {job.workplaceType}
              </Badge>
              <Badge className={cn("text-xs border-0", complexityColor)}>{job.complexity} complexity</Badge>
              <Badge variant="outline" className="border-primary/20 text-primary text-xs">
                {STATUS_LABEL[job.matchStatus]}
              </Badge>
              {job.recommended ? <Badge className="text-xs border-0 bg-primary text-white">Recommended</Badge> : null}
              {job.applicationStage ? (
                <Badge className="text-xs border-0 bg-surface-container text-on-surface">{applicationStageLabel(job.applicationStage)}</Badge>
              ) : null}
              {job.salaryRange ? (
                <Badge variant="outline" className="border-outline-variant/30 text-on-surface-variant text-xs">
                  {formatSalaryRange(job.salaryRange.min, job.salaryRange.max)}
                </Badge>
              ) : null}
            </div>
          </div>

          <div className="flex flex-col items-end gap-3 flex-shrink-0">
            <div className="w-16 h-16 bg-tertiary-container/20 rounded-xl flex items-center justify-center">
              <FitScoreDisplay score={job.aiMatchScore ?? 0} size="md" />
            </div>
            <button
              onClick={handleShortlistJob}
              disabled={tracking}
              className="flex items-center gap-2 px-5 py-2.5 cta-gradient text-white font-bold rounded-xl hover:opacity-90 transition-opacity disabled:opacity-60"
            >
              <Icon name="playlist_add_check" size={16} />
              {tracking ? "Shortlisting..." : job.applicationId ? "Open Tracker" : "Shortlist"}
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-12 gap-6">
        <div className="col-span-12 lg:col-span-7 space-y-6">
          <div className="bg-surface-container-lowest rounded-xl p-6 shadow-sm border border-outline-variant/10">
            <p className="text-[10px] font-black uppercase tracking-widest text-primary mb-4">Job Description</p>
            <div className="prose prose-sm max-w-none text-on-surface-variant leading-relaxed whitespace-pre-line text-sm">{job.description}</div>
          </div>

          {job.responsibilities.length > 0 ? (
            <div className="bg-surface-container-lowest rounded-xl p-6 shadow-sm border border-outline-variant/10">
              <p className="text-[10px] font-black uppercase tracking-widest text-primary mb-4">Responsibilities</p>
              <ul className="space-y-2">
                {job.responsibilities.map((responsibility, index) => (
                  <li key={index} className="flex items-start gap-2 text-sm text-on-surface-variant">
                    <Icon name="check_circle" size={16} className="text-on-tertiary-container flex-shrink-0 mt-0.5" />
                    {responsibility}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="bg-surface-container-lowest rounded-xl p-6 shadow-sm border border-outline-variant/10">
            <p className="text-[10px] font-black uppercase tracking-widest text-primary mb-4">Required Qualifications</p>
            <ul className="space-y-2">
              {job.requirements.map((requirement, index) => (
                <li key={index} className="flex items-start gap-2 text-sm text-on-surface-variant">
                  <Icon name="check_circle" size={16} className="text-on-tertiary-container flex-shrink-0 mt-0.5" />
                  {requirement}
                </li>
              ))}
            </ul>
          </div>

          {job.preferredQualifications.length > 0 ? (
            <div className="bg-surface-container-lowest rounded-xl p-6 shadow-sm border border-outline-variant/10">
              <p className="text-[10px] font-black uppercase tracking-widest text-primary mb-4">Preferred Qualifications</p>
              <ul className="space-y-2">
                {job.preferredQualifications.map((requirement, index) => (
                  <li key={index} className="flex items-start gap-2 text-sm text-on-surface-variant">
                    <Icon name="star" size={16} className="text-primary flex-shrink-0 mt-0.5" />
                    {requirement}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {job.benefits.length > 0 ? (
            <div className="bg-surface-container-lowest rounded-xl p-6 shadow-sm border border-outline-variant/10">
              <p className="text-[10px] font-black uppercase tracking-widest text-primary mb-4">Benefits & Perks</p>
              <ul className="space-y-2">
                {job.benefits.map((benefit, index) => (
                  <li key={index} className="flex items-start gap-2 text-sm text-on-surface-variant">
                    <Icon name="check_circle" size={16} className="text-on-tertiary-container flex-shrink-0 mt-0.5" />
                    {benefit}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>

        <div className="col-span-12 lg:col-span-5 space-y-4">
          <div className="bg-surface-container-lowest rounded-xl p-5 shadow-sm border border-outline-variant/10">
            <p className="text-[10px] font-black uppercase tracking-widest text-primary mb-4">Retrieval</p>
            <p className="text-sm text-on-surface-variant leading-relaxed">{job.retrievalReason}</p>
            {job.keywordHits.length > 0 ? <p className="text-xs text-primary mt-3">Keywords: {job.keywordHits.join(", ")}</p> : null}
          </div>

          <div className="bg-surface-container-lowest rounded-xl p-5 shadow-sm border border-outline-variant/10">
            <p className="text-[10px] font-black uppercase tracking-widest text-primary mb-4">AI Match</p>
            {job.aiMatchScore !== null ? (
              <div className="space-y-3 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-on-surface-variant">AI score</span>
                  <span className="font-black text-primary">{job.aiMatchScore}%</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-on-surface-variant">Confidence</span>
                  <span className="font-black text-on-surface">{Math.round((job.confidence ?? 0) * 100)}%</span>
                </div>
                {job.summary ? <p className="text-on-surface-variant leading-relaxed">{job.summary}</p> : null}
              </div>
            ) : (
              <p className="text-sm text-on-surface-variant">{STATUS_LABEL[job.matchStatus]}. Upload or fix a parsed resume to get AI scoring.</p>
            )}
          </div>

          {job.strengths.length > 0 ? (
            <div className="bg-surface-container-lowest rounded-xl p-5 shadow-sm border border-outline-variant/10">
              <p className="text-[10px] font-black uppercase tracking-widest text-primary mb-3">Strengths</p>
              <ul className="space-y-2">
                {job.strengths.map((reason, index) => (
                  <li key={index} className="text-sm text-on-surface-variant">- {reason}</li>
                ))}
              </ul>
            </div>
          ) : null}

          {job.gaps.length > 0 ? (
            <div className="bg-surface-container-lowest rounded-xl p-5 shadow-sm border border-outline-variant/10">
              <p className="text-[10px] font-black uppercase tracking-widest text-primary mb-3">Gaps</p>
              <ul className="space-y-2">
                {job.gaps.map((reason, index) => (
                  <li key={index} className="text-sm text-on-surface-variant">- {reason}</li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="bg-surface-container-lowest rounded-xl p-5 shadow-sm border border-outline-variant/10">
            <p className="text-[10px] font-black uppercase tracking-widest text-primary mb-3">Job Metadata</p>
            <div className="space-y-2 text-sm">
              <div className="flex items-center justify-between"><span className="text-on-surface-variant">Alert</span><span className="font-bold text-on-surface">{job.alertTitle}</span></div>
              <div className="flex items-center justify-between"><span className="text-on-surface-variant">Resume</span><span className="font-bold text-on-surface">{job.alertResumeName ?? "None"}</span></div>
              <div className="flex items-center justify-between"><span className="text-on-surface-variant">Posted</span><span className="font-bold text-on-surface">{job.postedDate ? formatDate(job.postedDate) : "Unknown"}</span></div>
              <div className="flex items-center justify-between"><span className="text-on-surface-variant">Canonical source</span><span className="font-bold text-on-surface">{job.sourceType}</span></div>
              <div className="flex items-center justify-between"><span className="text-on-surface-variant">Department</span><span className="font-bold text-on-surface">{job.department ?? "Unknown"}</span></div>
              <div className="flex items-center justify-between"><span className="text-on-surface-variant">Team</span><span className="font-bold text-on-surface">{job.team ?? "Unknown"}</span></div>
            </div>
            {job.techStack.length > 0 ? <p className="text-xs text-on-surface-variant mt-4">Tech stack: {job.techStack.join(", ")}</p> : null}
            <a href={job.applyUrl} target="_blank" rel="noreferrer" className="mt-4 w-full inline-flex items-center justify-center gap-2 py-2 border border-primary/30 text-primary hover:bg-primary/5 rounded-lg text-xs font-bold transition-colors">
              <Icon name="open_in_new" size={14} />
              Open Source Application
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
