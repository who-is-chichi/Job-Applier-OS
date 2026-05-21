"use client";

import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { Application } from "@/lib/types";
import { cn, applicationStageLabel } from "@/lib/utils";
import { Icon } from "./Icon";
import { RelativeTime } from "./RelativeTime";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface KanbanCardProps {
  application: Application;
  onMove?: (id: string, direction: "left" | "right") => void;
}

const TAG_COLORS: Record<string, string> = {
  FinTech: "bg-primary/10 text-primary",
  DevTools: "bg-secondary-container text-on-secondary-container",
  Commerce: "bg-tertiary-container/30 text-on-tertiary-container",
  DevOps: "bg-secondary-container text-on-secondary-container",
  Consulting: "bg-surface-container-high text-on-surface-variant",
  Enterprise: "bg-primary/10 text-primary",
  Media: "bg-secondary-container text-on-secondary-container",
  Productivity: "bg-tertiary-container/30 text-on-tertiary-container",
  Travel: "bg-secondary-container text-on-secondary-container",
};

export function KanbanCard({ application, onMove }: KanbanCardProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: application.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const tagColor = TAG_COLORS[application.companyTag] ?? "bg-surface-container-high text-on-surface-variant";

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      className={cn(
        "bg-surface-container-lowest rounded-xl p-3.5 shadow-sm border border-outline-variant/10 group cursor-grab active:cursor-grabbing transition-all duration-150",
        isDragging && "opacity-50 shadow-lg scale-105"
      )}
    >
      <div className="flex items-center justify-between mb-2">
        <span className={cn("text-[9px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full", tagColor)}>
          {application.companyTag}
        </span>
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label="Card options"
            className="opacity-0 group-hover:opacity-100 p-1 rounded-lg text-on-surface-variant hover:bg-surface-container transition-all"
            onClick={(e) => e.stopPropagation()}
          >
            <Icon name="more_vert" size={14} />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="text-sm">
            <DropdownMenuItem onClick={() => onMove?.(application.id, "left")}>
              <Icon name="chevron_left" size={14} className="mr-2" /> Move left
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => onMove?.(application.id, "right")}>
              <Icon name="chevron_right" size={14} className="mr-2" /> Move right
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <p className="text-xs font-black text-on-surface leading-tight">{application.title}</p>
      <p className="text-[10px] text-on-surface-variant mt-0.5">{application.company} - {application.location}</p>

      <div className="mt-2 flex flex-wrap gap-1">
        <span className="text-[9px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full bg-primary/10 text-primary">
          {applicationStageLabel(application.status)}
        </span>
        <span className="text-[9px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full bg-surface-container text-on-surface-variant">
          {application.tailoringStatus.replaceAll("_", " ")}
        </span>
      </div>

      {application.package?.artifacts.some((artifact) => artifact.type === "resume_pdf") ? (
        <div className="mt-1.5 flex items-center gap-1">
          <Icon name="check_circle" size={12} className="text-on-tertiary-container" />
          <span className="text-[9px] font-bold uppercase tracking-wide text-on-tertiary-container">Review package ready</span>
        </div>
      ) : null}

      <p className="text-[9px] text-on-surface-variant/60 mt-2 uppercase tracking-wide font-bold">
        <RelativeTime isoDate={application.createdAt} emptyLabel="Just now" />
      </p>
    </div>
  );
}
