"use client";

import { useDroppable } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import type { Application, ApplicationStage } from "@/lib/types";
import { cn, applicationStageLabel } from "@/lib/utils";
import { KanbanCard } from "./KanbanCard";
import { Icon } from "./Icon";

interface KanbanColumnProps {
  stage: ApplicationStage;
  applications: Application[];
  onMove?: (id: string, direction: "left" | "right") => void;
}

const STAGE_COLORS: Record<ApplicationStage, string> = {
  shortlisted: "text-primary",
  tailored: "text-secondary",
  ready_to_apply: "text-on-tertiary-container",
  applied: "text-on-surface-variant/60",
};

export function KanbanColumn({ stage, applications, onMove }: KanbanColumnProps) {
  const { setNodeRef, isOver } = useDroppable({ id: stage });

  return (
    <div className="flex flex-col w-[280px] flex-shrink-0">
      <div className="flex items-center justify-between mb-3 px-1">
        <div className="flex items-center gap-2">
          <span className={cn("text-[11px] font-black uppercase tracking-widest", STAGE_COLORS[stage])}>
            {applicationStageLabel(stage)}
          </span>
          <span className="text-[10px] font-black bg-surface-container-high text-on-surface-variant px-1.5 py-0.5 rounded-full">
            {applications.length}
          </span>
        </div>
        {stage === "applied" ? (
          <span className="text-[9px] font-bold uppercase tracking-wide text-on-surface-variant/70">
            Next phase
          </span>
        ) : (
          <Icon name="drag_indicator" size={16} className="text-on-surface-variant/70" />
        )}
      </div>

      <div
        ref={setNodeRef}
        className={cn(
          "flex-1 flex flex-col gap-2 min-h-32 p-2 rounded-xl transition-colors",
          isOver ? "bg-primary/5 border border-dashed border-primary/30" : "bg-surface-container/40"
        )}
      >
        <SortableContext items={applications.map((a) => a.id)} strategy={verticalListSortingStrategy}>
          {applications.map((app) => (
            <KanbanCard key={app.id} application={app} onMove={onMove} />
          ))}
        </SortableContext>

        {applications.length === 0 && (
          <div className="flex flex-col items-center justify-center py-6 text-on-surface-variant/40">
            <Icon name="inbox" size={24} className="mb-1.5" />
            <p className="text-[10px] font-medium">Drop here</p>
          </div>
        )}
      </div>
    </div>
  );
}
