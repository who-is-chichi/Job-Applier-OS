"use client";

import { useState } from "react";
import type { SavedSearch } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Icon } from "./Icon";
import { RelativeTime } from "./RelativeTime";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

interface SearchCardProps {
  search: SavedSearch;
  onToggle: (id: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

export function SearchCard({ search, onToggle, onDelete }: SearchCardProps) {
  const [enabled, setEnabled] = useState(search.enabled);
  const [loading, setLoading] = useState(false);

  async function handleToggle() {
    setLoading(true);
    setEnabled(!enabled);
    await onToggle(search.id);
    setLoading(false);
  }

  const statusColor = {
    stable: "bg-tertiary-container/30 text-on-tertiary-container",
    learning: "bg-secondary-container text-on-secondary-container",
    paused: "bg-surface-container-high text-on-surface-variant",
    running: "bg-primary/10 text-primary",
    failed: "bg-error-container text-on-error-container",
  }[search.status];

  return (
    <div
      className={cn(
        "bg-surface-container-lowest rounded-xl p-5 shadow-sm flex flex-col gap-3 border transition-all",
        enabled ? "border-outline-variant/10" : "border-dashed border-outline-variant/30 opacity-70"
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 bg-primary/10 rounded-lg flex items-center justify-center">
            <Icon name="saved_search" size={16} className="text-primary" />
          </div>
          <div>
            <p className="text-sm font-black text-on-surface leading-tight">{search.title}</p>
            <p className="text-[10px] text-on-surface-variant mt-0.5">
              {search.relatedJobsCount} matches · <RelativeTime isoDate={search.lastRun} emptyLabel="Never run" />
            </p>
          </div>
        </div>
        <Switch
          checked={enabled}
          onCheckedChange={handleToggle}
          disabled={loading}
          aria-label={`${enabled ? "Disable" : "Enable"} ${search.title} search`}
        />
      </div>

      <div className="flex flex-wrap gap-1.5">
        {search.tags.map((tag) => (
          <Badge
            key={tag}
            variant="outline"
            className="text-[10px] font-bold uppercase tracking-wide border-outline-variant/30 text-on-surface-variant"
          >
            {tag}
          </Badge>
        ))}
      </div>

      <div className="flex items-center justify-between pt-2 border-t border-outline-variant/10">
        <Badge className={cn("text-[10px] font-bold uppercase tracking-wide border-0", statusColor)}>
          {search.status}
        </Badge>
        <div className="flex items-center gap-1">
          <span className="text-[10px] text-on-surface-variant mr-1">{search.syncFrequency}</span>
          <AlertDialog>
            <AlertDialogTrigger
              aria-label={`Delete ${search.title}`}
              className="p-1.5 rounded-lg text-on-surface-variant hover:text-error hover:bg-error-container/30 transition-colors"
            >
              <Icon name="delete" size={16} />
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Delete saved search?</AlertDialogTitle>
                <AlertDialogDescription>
                  &quot;{search.title}&quot; will be permanently deleted. This action cannot be undone.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  onClick={() => onDelete(search.id)}
                  className="bg-error text-on-error hover:bg-error/90"
                >
                  Delete
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>
    </div>
  );
}

