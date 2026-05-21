// @vitest-environment jsdom

import React, { type ChangeEvent, type ReactNode } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SavedSearchesClient } from "@/app/saved-searches/SavedSearchesClient";
import type { ResumeRecord, SavedSearch } from "@/lib/types";

const refreshMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    refresh: refreshMock,
  }),
}));

vi.mock("@/components/custom/ChipInput", () => ({
  ChipInput: ({ value, onChange, placeholder }: { value: string[]; onChange: (value: string[]) => void; placeholder?: string }) => (
    <input
      aria-label={placeholder ?? "chip-input"}
      value={value.join(", ")}
      onChange={(event: ChangeEvent<HTMLInputElement>) =>
        onChange(
          event.target.value
            .split(",")
            .map((item) => item.trim())
            .filter(Boolean)
        )
      }
    />
  ),
}));

vi.mock("@/components/custom/Icon", () => ({
  Icon: ({ name }: { name: string }) => <span>{name}</span>,
}));

vi.mock("@/components/custom/RelativeTime", () => ({
  RelativeTime: ({ isoDate, emptyLabel }: { isoDate?: string | null; emptyLabel: string }) => <span>{isoDate ?? emptyLabel}</span>,
}));

vi.mock("@/components/ui/badge", () => ({
  Badge: ({ children, className }: { children: ReactNode; className?: string }) => <span className={className}>{children}</span>,
}));

vi.mock("@/components/ui/button", () => ({
  Button: ({ children, onClick, disabled, className, variant }: { children: ReactNode; onClick?: () => void; disabled?: boolean; className?: string; variant?: string }) => (
    <button type="button" onClick={onClick} disabled={disabled} className={className} data-variant={variant}>
      {children}
    </button>
  ),
}));

vi.mock("@/components/ui/dialog", () => ({
  Dialog: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  DialogContent: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  DialogHeader: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  DialogTitle: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  DialogTrigger: ({ children, className }: { children: ReactNode; className?: string }) => (
    <button type="button" className={className}>
      {children}
    </button>
  ),
}));

vi.mock("@/components/ui/input", () => ({
  Input: ({ value, onChange, placeholder, type }: { value?: string | number; onChange?: (event: ChangeEvent<HTMLInputElement>) => void; placeholder?: string; type?: string }) => (
    <input value={value} onChange={onChange} placeholder={placeholder} type={type} />
  ),
}));

vi.mock("@/components/ui/switch", () => ({
  Switch: ({ checked, onCheckedChange, "aria-label": ariaLabel }: { checked: boolean; onCheckedChange: (checked: boolean) => void; "aria-label"?: string }) => (
    <button type="button" role="switch" aria-label={ariaLabel} aria-checked={checked} onClick={() => onCheckedChange(!checked)}>
      {checked ? "on" : "off"}
    </button>
  ),
}));

function buildSearch(overrides: Partial<SavedSearch> = {}): SavedSearch {
  return {
    id: "search-1",
    title: "Intern",
    filters: {
      keywords: ["Intern"],
      locations: ["Remote"],
      workplaceTypes: ["remote"],
      salaryRange: { min: 40000, max: 100000 },
      industries: [],
      excludedCompanies: [],
    },
    tags: ["Intern"],
    enabled: true,
    lastRun: null,
    nextRun: null,
    syncFrequency: "Every 8 hours",
    scheduleHours: 8,
    relatedJobsCount: 2,
    rankedJobsCount: 2,
    recommendedJobsCount: 1,
    newMatchesCount: 2,
    relevanceScore: 82,
    status: "stable",
    sources: ["ashby"],
    latestRunStatus: "succeeded",
    latestRunId: "run-1",
    resumeId: null,
    resumeName: null,
    resumeStatus: null,
    ...overrides,
  };
}

describe("SavedSearchesClient mutation refresh behavior", () => {
  beforeEach(() => {
    refreshMock.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("removes a deleted alert locally and refreshes the router", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).includes("/api/saved-searches/search-1")) {
        return new Response(JSON.stringify({ deleted: true }), { status: 200 });
      }
      throw new Error(`Unexpected fetch: ${String(input)}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <SavedSearchesClient
        initialSearches={[buildSearch(), buildSearch({ id: "search-2", title: "Product" })]}
        initialResumes={[]}
      />
    );

    await userEvent.click(screen.getAllByRole("button", { name: "Delete" })[0]);

    await waitFor(() => {
      expect(screen.queryByRole("switch", { name: "Toggle Intern" })).toBeNull();
    });
    expect(refreshMock).toHaveBeenCalledTimes(1);
  });

  it("refreshes the router after toggling an alert", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).includes("/api/saved-searches/search-1")) {
        return new Response(JSON.stringify(buildSearch({ enabled: false })), { status: 200 });
      }
      throw new Error(`Unexpected fetch: ${String(input)}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<SavedSearchesClient initialSearches={[buildSearch()]} initialResumes={[]} />);

    await userEvent.click(screen.getByRole("switch", { name: "Toggle Intern" }));

    await waitFor(() => {
      expect(refreshMock).toHaveBeenCalledTimes(1);
    });
  });

  it("refreshes the router after running an alert", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/run?trigger=manual")) {
        return new Response(JSON.stringify({ queued: true }), { status: 202 });
      }
      if (url.endsWith("/api/saved-searches")) {
        return new Response(JSON.stringify([buildSearch({ latestRunStatus: "succeeded" })]), { status: 200 });
      }
      if (url.endsWith("/api/resumes")) {
        return new Response(JSON.stringify([] satisfies ResumeRecord[]), { status: 200 });
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<SavedSearchesClient initialSearches={[buildSearch({ latestRunStatus: "pending" })]} initialResumes={[]} />);

    await userEvent.click(screen.getByRole("button", { name: "Run Now" }));

    await waitFor(
      () => {
        expect(refreshMock).toHaveBeenCalledTimes(1);
      },
      { timeout: 3000 }
    );
  });
});
