"use client";

import { useEffect, useState } from "react";
import { formatDate, formatRelativeTime } from "@/lib/utils";

interface RelativeTimeProps {
  isoDate?: string | null;
  emptyLabel?: string;
}

export function RelativeTime({
  isoDate,
  emptyLabel = "Never",
}: RelativeTimeProps) {
  const [label, setLabel] = useState(() => (
    isoDate ? formatDate(isoDate) : emptyLabel
  ));

  useEffect(() => {
    if (!isoDate) {
      setLabel(emptyLabel);
      return;
    }

    const updateLabel = () => {
      setLabel(formatRelativeTime(isoDate));
    };

    updateLabel();
    const intervalId = window.setInterval(updateLabel, 60_000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [emptyLabel, isoDate]);

  return <span>{label}</span>;
}
