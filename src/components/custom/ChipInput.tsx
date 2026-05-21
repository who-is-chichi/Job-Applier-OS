"use client";

import { useState, KeyboardEvent, useRef } from "react";
import { cn } from "@/lib/utils";
import { Icon } from "./Icon";

interface ChipInputProps {
  value: string[];
  onChange: (value: string[]) => void;
  placeholder?: string;
  className?: string;
}

export function ChipInput({ value, onChange, placeholder = "Type and press Enter...", className }: ChipInputProps) {
  const [inputValue, setInputValue] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  function addChip(chip: string) {
    const trimmed = chip.trim().replace(/,$/, "").trim();
    if (trimmed && !value.includes(trimmed)) {
      onChange([...value, trimmed]);
    }
    setInputValue("");
  }

  function handleKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      addChip(inputValue);
    } else if (e.key === "Backspace" && !inputValue && value.length > 0) {
      onChange(value.slice(0, -1));
    }
  }

  function removeChip(chip: string) {
    onChange(value.filter((c) => c !== chip));
  }

  return (
    <div
      className={cn(
        "flex flex-wrap gap-1.5 p-2 min-h-10 bg-surface-container rounded-xl border-0 focus-within:ring-1 focus-within:ring-primary/40 cursor-text",
        className
      )}
      onClick={() => inputRef.current?.focus()}
    >
      {value.map((chip) => (
        <span
          key={chip}
          className="inline-flex items-center gap-1 px-2.5 py-1 bg-primary text-on-primary text-xs font-medium rounded-full"
        >
          {chip}
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); removeChip(chip); }}
            className="hover:opacity-70 transition-opacity"
            aria-label={`Remove ${chip}`}
          >
            <Icon name="close" size={12} />
          </button>
        </span>
      ))}
      <input
        ref={inputRef}
        type="text"
        value={inputValue}
        onChange={(e) => setInputValue(e.target.value)}
        onKeyDown={handleKeyDown}
        onBlur={() => { if (inputValue) addChip(inputValue); }}
        placeholder={value.length === 0 ? placeholder : ""}
        className="flex-1 min-w-24 bg-transparent outline-none text-sm text-on-surface placeholder:text-on-surface-variant/60"
      />
    </div>
  );
}
