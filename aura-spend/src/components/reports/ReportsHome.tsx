"use client";

import { useState, useEffect, useRef } from "react";
import dynamic from "next/dynamic";
import { ChevronLeft, ChevronRight, Download } from "lucide-react";
import { useAppStore, hydrateViewPrefs, type ReportsTab } from "@/stores/useAppStore";
import { shiftYearMonth } from "@/utils/projection";
import { openPrintReport } from "@/services/export/printReport";
import { cn } from "@/lib/cn";

/**
 * Reports shell (S05-T01 · PRD §5 journey J3 · Screen 10 layout).
 *
 * Sub-tab switching contract (invariants I14/I21):
 *  - Each section module is a SEPARATE lazy chunk loaded on first activation.
 *  - Once loaded a section STAYS MOUNTED — switching sub-tabs only toggles
 *    the `hidden` attribute, so the shell never remounts, live queries never
 *    refetch unchanged month data, and per-tab UI state survives round-trips.
 *  - Supports both click/tap and horizontal swipe navigation (sliding between tabs).
 */
const OverviewSection = dynamic(
  () => import("./OverviewSection").then((m) => m.OverviewSection),
  { ssr: false, loading: () => <SectionSkeleton label="Overview" /> }
);
const CategoriesSection = dynamic(
  () => import("./CategoriesSection").then((m) => m.CategoriesSection),
  { ssr: false, loading: () => <SectionSkeleton label="Categories" /> }
);
const TrendsSection = dynamic(
  () => import("./TrendsSection").then((m) => m.TrendsSection),
  { ssr: false, loading: () => <SectionSkeleton label="Trends" /> }
);

const TABS: ReadonlyArray<{ id: ReportsTab; label: string }> = [
  { id: "overview", label: "Overview" },
  { id: "categories", label: "Categories" },
  { id: "trends", label: "Trends" },
];

/** "2026-08" -> "August 2026" (client-only render — I07). */
export function formatMonthLabel(yearMonth: string, locale = "en-US"): string {
  const year = Number(yearMonth.slice(0, 4));
  const month = Number(yearMonth.slice(5, 7));
  return new Date(year, month - 1, 1).toLocaleString(locale, {
    month: "long",
    year: "numeric",
  });
}

function SectionSkeleton({ label }: { label: string }) {
  return (
    <div
      role="status"
      aria-label={`Loading ${label}`}
      aria-busy="true"
      className="mt-stack-gap h-64 animate-pulse rounded-card border border-hairline bg-card"
    />
  );
}

export function ReportsHome() {
  const activeMonth = useAppStore((s) => s.activeMonth);
  const setActiveMonth = useAppStore((s) => s.setActiveMonth);
  const activeTab = useAppStore((s) => s.reportsTab);
  const setReportsTab = useAppStore((s) => s.setReportsTab);

  // Lazy section mounting: a section renders on FIRST activation, then stays
  // alive for the rest of the session (mount-once, keep-alive switching).
  const [openedTabs, setOpenedTabs] = useState<ReadonlySet<ReportsTab>>(() => {
    return new Set<ReportsTab>([useAppStore.getState().reportsTab]);
  });

  // Horizontal swipe gestures between tabs (Overview <-> Categories <-> Trends)
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const onTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1) return;
    touchStartRef.current = {
      x: e.touches[0]!.clientX,
      y: e.touches[0]!.clientY,
    };
  };

  const onTouchEnd = (e: React.TouchEvent) => {
    if (!touchStartRef.current || e.changedTouches.length !== 1) return;
    const deltaX = e.changedTouches[0]!.clientX - touchStartRef.current.x;
    const deltaY = e.changedTouches[0]!.clientY - touchStartRef.current.y;
    touchStartRef.current = null;

    // Must be predominantly horizontal swipe and exceed 45px threshold
    if (Math.abs(deltaX) > Math.abs(deltaY) && Math.abs(deltaX) > 45) {
      const currentIndex = TABS.findIndex((t) => t.id === activeTab);
      if (deltaX < 0 && currentIndex < TABS.length - 1) {
        // Swipe Left: Next tab
        openTab(TABS[currentIndex + 1]!.id);
      } else if (deltaX > 0 && currentIndex > 0) {
        // Swipe Right: Previous tab
        openTab(TABS[currentIndex - 1]!.id);
      }
    }
  };

  // Ensure activeMonth is hydrated on direct navigation/refresh
  useEffect(() => {
    if (!activeMonth) {
      const now = new Date().toISOString().slice(0, 10);
      hydrateViewPrefs(now);
    }
  }, [activeMonth]);

  // Ensure openedTabs updates whenever activeTab changes (e.g. "See All ->" click)
  useEffect(() => {
    setOpenedTabs((prev) => (prev.has(activeTab) ? prev : new Set(prev).add(activeTab)));
  }, [activeTab]);

  const openTab = (tab: ReportsTab): void => {
    setReportsTab(tab);
    setOpenedTabs((prev) => (prev.has(tab) ? prev : new Set(prev).add(tab)));
  };

  const onTablistKeyDown = (event: React.KeyboardEvent<HTMLDivElement>): void => {
    const currentIndex = TABS.findIndex((t) => t.id === activeTab);
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight") nextIndex = (currentIndex + 1) % TABS.length;
    else if (event.key === "ArrowLeft")
      nextIndex = (currentIndex - 1 + TABS.length) % TABS.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = TABS.length - 1;
    if (nextIndex === null) return;
    event.preventDefault();
    openTab(TABS[nextIndex]!.id);
    document.getElementById(`reports-tab-${TABS[nextIndex]!.id}`)?.focus();
  };

  const stepMonth = (delta: number): void => {
    if (activeMonth === null) return;
    setActiveMonth(shiftYearMonth(activeMonth, delta));
  };

  return (
    <div
      className="p-container-margin max-w-lg mx-auto pb-44"
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
    >
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-headline text-text-primary">Reports</h1>
        <div className="flex items-center justify-between gap-2 sm:justify-end">
          <div className="flex items-center rounded-full border border-hairline bg-card">
            <button
              type="button"
              onClick={() => stepMonth(-1)}
              aria-label="Previous month"
              className="flex min-h-10 min-w-10 items-center justify-center rounded-full text-text-secondary hover:text-text-primary"
            >
              <ChevronLeft size={18} strokeWidth={1.5} aria-hidden="true" />
            </button>
            <span
              data-testid="reports-month-label"
              className="min-w-24 text-center text-body text-text-primary tabular"
            >
              {activeMonth === null ? "…" : formatMonthLabel(activeMonth)}
            </span>
            <button
              type="button"
              onClick={() => stepMonth(1)}
              aria-label="Next month"
              className="flex min-h-10 min-w-10 items-center justify-center rounded-full text-text-secondary hover:text-text-primary"
            >
              <ChevronRight size={18} strokeWidth={1.5} aria-hidden="true" />
            </button>
          </div>
          <button
            type="button"
            data-testid="reports-export-button"
            onClick={() => {
              const targetMonth =
                activeMonth || new Date().toISOString().slice(0, 7);
              openPrintReport(targetMonth);
            }}
            className="flex min-h-10 items-center gap-1.5 rounded-full border border-hairline bg-card px-3.5 text-body font-medium text-accent hover:bg-hairline/40 transition-colors"
          >
            <Download size={15} strokeWidth={1.5} aria-hidden="true" />
            Export
          </button>
        </div>
      </header>

      <div
        role="tablist"
        aria-label="Report sections"
        onKeyDown={onTablistKeyDown}
        className="mt-stack-gap flex rounded-full border border-hairline bg-card p-1 shadow-sm"
      >
        {TABS.map((tab) => (
          <button
            key={tab.id}
            id={`reports-tab-${tab.id}`}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            aria-controls={`reports-panel-${tab.id}`}
            tabIndex={activeTab === tab.id ? 0 : -1}
            data-testid={`reports-tab-${tab.id}`}
            onClick={() => openTab(tab.id)}
            className={cn(
              "flex-1 rounded-full py-2 text-body font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
              activeTab === tab.id
                ? "bg-accent text-white shadow-sm"
                : "text-text-secondary hover:text-text-primary"
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="mt-stack-gap">
        {openedTabs.has("overview") && (
          <div
            id="reports-panel-overview"
            role="tabpanel"
            aria-labelledby="reports-tab-overview"
            hidden={activeTab !== "overview"}
            className="transition-opacity duration-150"
          >
            <OverviewSection />
          </div>
        )}

        {openedTabs.has("categories") && (
          <div
            id="reports-panel-categories"
            role="tabpanel"
            aria-labelledby="reports-tab-categories"
            hidden={activeTab !== "categories"}
            className="transition-opacity duration-150"
          >
            <CategoriesSection />
          </div>
        )}

        {openedTabs.has("trends") && (
          <div
            id="reports-panel-trends"
            role="tabpanel"
            aria-labelledby="reports-tab-trends"
            hidden={activeTab !== "trends"}
            className="transition-opacity duration-150"
          >
            <TrendsSection />
          </div>
        )}
      </div>
    </div>
  );
}
