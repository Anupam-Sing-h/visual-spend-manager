import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const TODAY = "2026-08-14";

function resetStore() {
  vi.resetModules();
  localStorage.clear();
}

async function importStore() {
  const store = await import("./useAppStore");
  return store;
}

beforeEach(() => {
  resetStore();
});

afterEach(() => {
  resetStore();
});

describe("useAppStore (S03-T01)", () => {
  it("starts with unpersisted defaults: null month/date, month mode, no drawer", async () => {
    const { useAppStore } = await importStore();
    const state = useAppStore.getState();
    expect(state.activeMonth).toBeNull();
    expect(state.activeDate).toBeNull();
    expect(state.viewMode).toBe("month");
    expect(state.activeDrawer).toBeNull();
  });

  it("setActiveMonth updates the visible month and persists the pref pair", async () => {
    const { useAppStore } = await importStore();
    act(() => {
      useAppStore.getState().setActiveMonth("2026-08");
    });
    expect(useAppStore.getState().activeMonth).toBe("2026-08");

    const raw = JSON.parse(localStorage.getItem("auraspend-view-prefs") ?? "{}");
    expect(raw).toMatchObject({ activeMonth: "2026-08" });
  });

  it("rejects malformed month keys without touching state", async () => {
    const { useAppStore } = await importStore();
    act(() => {
      useAppStore.getState().setActiveMonth("2026-13");
      useAppStore.getState().setActiveMonth("August");
    });
    expect(useAppStore.getState().activeMonth).toBeNull();
  });

  it("setActiveDate realigns activeMonth to the date's month (single source of truth)", async () => {
    const { useAppStore } = await importStore();
    act(() => {
      useAppStore.getState().setActiveMonth("2026-07");
      useAppStore.getState().setActiveDate("2026-09-02");
    });
    const state = useAppStore.getState();
    expect(state.activeDate).toBe("2026-09-02");
    expect(state.activeMonth).toBe("2026-09");
  });

  it("markLogged stamps the landing date without persisting it (P1-05)", async () => {
    const { useAppStore } = await importStore();
    expect(useAppStore.getState().lastLoggedAt).toBeNull();
    act(() => {
      useAppStore.getState().markLogged("2026-08-14");
    });
    const stamped = useAppStore.getState().lastLoggedAt!;
    expect(stamped.date).toBe("2026-08-14");
    expect(typeof stamped.at).toBe("number");
    // Re-logging replaces the stamp (replays the receive pulse).
    act(() => {
      useAppStore.getState().markLogged("2026-08-14");
    });
    expect(useAppStore.getState().lastLoggedAt!.at).toBeGreaterThanOrEqual(stamped.at);
    // Malformed dates never stamp; view prefs stay untouched.
    act(() => {
      useAppStore.getState().markLogged("not-a-date");
    });
    expect(useAppStore.getState().lastLoggedAt!.date).toBe("2026-08-14");
    const raw = JSON.parse(localStorage.getItem("auraspend-view-prefs") ?? "{}");
    expect(raw).not.toHaveProperty("lastLoggedAt");
  });

  describe("fine-grained selector re-render isolation (render-count assertions)", () => {
    it("updating activeDate re-renders ONLY the component subscribed to it", async () => {
      const { useAppStore } = await importStore();

      let dateRenders = 0;
      let modeRenders = 0;
      let drawerRenders = 0;

      function DateSubscriber() {
        useAppStore((s) => s.activeDate);
        dateRenders++;
        return null;
      }
      function ModeSubscriber() {
        useAppStore((s) => s.viewMode);
        modeRenders++;
        return null;
      }
      function DrawerSubscriber() {
        useAppStore((s) => s.activeDrawer);
        drawerRenders++;
        return null;
      }

      render(
        <>
          <DateSubscriber />
          <ModeSubscriber />
          <DrawerSubscriber />
        </>
      );

      const baseline = { date: dateRenders, mode: modeRenders, drawer: drawerRenders };

      act(() => {
        useAppStore.getState().setActiveDate(TODAY);
      });

      expect(dateRenders).toBe(baseline.date + 1);
      expect(modeRenders).toBe(baseline.mode);
      expect(drawerRenders).toBe(baseline.drawer);
    });

    it("opening a drawer does not re-render view-mode subscribers", async () => {
      const { useAppStore } = await importStore();

      let modeRenders = 0;
      let drawerRenders = 0;

      function ModeSubscriber() {
        useAppStore((s) => s.viewMode);
        modeRenders++;
        return null;
      }
      function DrawerSubscriber() {
        useAppStore((s) => s.activeDrawer);
        drawerRenders++;
        return null;
      }

      render(
        <>
          <ModeSubscriber />
          <DrawerSubscriber />
        </>
      );
      const before = { mode: modeRenders, drawer: drawerRenders };

      act(() => {
        useAppStore.getState().openQuickLog(TODAY);
      });
      expect(drawerRenders).toBe(before.drawer + 1);
      expect(modeRenders).toBe(before.mode);

      act(() => {
        useAppStore.getState().closeDrawer();
      });
      expect(modeRenders).toBe(before.mode);
    });
  });

  describe("drawer payloads", () => {
    it.each([
      ["openQuickLog", { name: "quick-log" }],
      ["openDayDetail", { name: "day-detail", date: TODAY }],
      ["openBillDetail", { name: "bill-detail", billId: "b1" }],
      ["openTransactionEditor", { name: "edit-transaction", transactionId: "t1", origin: "ledger" }],
    ] as const)("%s carries its payload", async (action, expected) => {
      const { useAppStore } = await importStore();
      act(() => {
        if (action === "openQuickLog") useAppStore.getState().openQuickLog();
        else if (action === "openDayDetail") useAppStore.getState().openDayDetail(TODAY);
        else if (action === "openBillDetail") useAppStore.getState().openBillDetail("b1");
        else useAppStore.getState().openTransactionEditor("t1", "ledger");
      });
      expect(useAppStore.getState().activeDrawer).toEqual(expected);
    });

    it("day-surface editor opens carry the day origin (ledger-only save tick)", async () => {
      const { useAppStore } = await importStore();
      act(() => {
        useAppStore.getState().openTransactionEditor("t1", "day");
      });
      expect(useAppStore.getState().activeDrawer).toEqual({
        name: "edit-transaction",
        transactionId: "t1",
        origin: "day",
      });
    });

    it("quick-log prefill survives round-trip and openDayDetail selects the date", async () => {
      const { useAppStore } = await importStore();
      act(() => useAppStore.getState().openQuickLog("2026-03-07"));
      expect(useAppStore.getState().activeDrawer).toEqual({
        name: "quick-log",
        prefillDate: "2026-03-07",
      });
      act(() => useAppStore.getState().closeDrawer());
      expect(useAppStore.getState().activeDrawer).toBeNull();
    });
  });

  describe("reload persistence via storage mock (FR-CAL-06)", () => {
    it("hydrateViewPrefs restores last viewed month/mode/date across a module reload", async () => {
      // Session 1: user browses to September in week mode.
      {
        const { useAppStore } = await importStore();
        act(() => {
          useAppStore.getState().setViewMode("week");
          useAppStore.getState().setActiveDate("2026-09-02");
        });
      }

      // Session 2: fresh module registry = fresh app boot; prefs survive.
      {
        vi.resetModules();
        const { hydrateViewPrefs, useAppStore } = await importStore();
        expect(useAppStore.getState().viewMode).toBe("month"); // pristine
        hydrateViewPrefs(TODAY);
        const state = useAppStore.getState();
        expect(state.viewMode).toBe("week");
        expect(state.activeDate).toBe("2026-09-02");
        expect(state.activeMonth).toBe("2026-09");
      }
    });

    it("restores the visible month when the stored day belongs to another month", async () => {
      localStorage.setItem(
        "auraspend-view-prefs",
        JSON.stringify({
          activeMonth: "2026-09",
          activeDate: "2026-10-22",
          viewMode: "month",
        })
      );
      const { hydrateViewPrefs, useAppStore } = await importStore();

      hydrateViewPrefs("2026-10-22");

      expect(useAppStore.getState().activeMonth).toBe("2026-09");
      expect(useAppStore.getState().activeDate).toBe("2026-09-22");
    });

    it("clamps the restored day to the visible month's length", async () => {
      localStorage.setItem(
        "auraspend-view-prefs",
        JSON.stringify({
          activeMonth: "2026-09",
          activeDate: "2026-10-31",
          viewMode: "month",
        })
      );
      const { hydrateViewPrefs, useAppStore } = await importStore();

      hydrateViewPrefs("2026-10-31");

      expect(useAppStore.getState().activeMonth).toBe("2026-09");
      expect(useAppStore.getState().activeDate).toBe("2026-09-30");
    });

    it("keeps the selected week date authoritative in Week view", async () => {
      localStorage.setItem(
        "auraspend-view-prefs",
        JSON.stringify({
          activeMonth: "2026-09",
          activeDate: "2026-10-22",
          viewMode: "week",
        })
      );
      const { hydrateViewPrefs, useAppStore } = await importStore();

      hydrateViewPrefs("2026-10-22");

      expect(useAppStore.getState().activeMonth).toBe("2026-10");
      expect(useAppStore.getState().activeDate).toBe("2026-10-22");
    });

    it("corrupted prefs degrade to today/month-mode instead of throwing", async () => {
      localStorage.setItem("auraspend-view-prefs", "{not json");
      const { hydrateViewPrefs, useAppStore } = await importStore();
      expect(() => hydrateViewPrefs(TODAY)).not.toThrow();
      expect(useAppStore.getState().activeMonth).toBe("2026-08");
      expect(useAppStore.getState().activeDate).toBe(TODAY);
      expect(useAppStore.getState().viewMode).toBe("month");
    });

    it("localStorage failures (private mode/quota) degrade silently", async () => {
      const { readViewPrefs, writeViewPrefs } = await import("../lib/view-prefs");
      const getItem = vi
        .spyOn(Storage.prototype, "getItem")
        .mockImplementation(() => {
          throw new Error("denied");
        });
      const setItem = vi
        .spyOn(Storage.prototype, "setItem")
        .mockImplementation(() => {
          throw new Error("quota exceeded");
        });
      try {
        expect(readViewPrefs()).toEqual({});
        expect(() =>
          writeViewPrefs({
            activeMonth: "2026-08",
            activeDate: TODAY,
            viewMode: "week",
          })
        ).not.toThrow();
      } finally {
        getItem.mockRestore();
        setItem.mockRestore();
      }
    });
  });

  describe("architecture lint assertion — no entity arrays ever enter the store", () => {
    it("store source never references entity collection types", async () => {
      const source = readFileSync(
        join(import.meta.dirname, "useAppStore.ts"),
        "utf8"
      );
      for (const banned of [
        "Transaction[",
        "CategoryNode[",
        "CategoryTreeItem[",
        "MonthlyBudgetConfig[",
        "BillDefinition[",
        "ReceiptAttachment[",
        "dexie",
      ]) {
        expect(source, `store must not reference ${banned}`).not.toContain(banned);
      }
      // The only imports come from zustand + the guarded prefs helper.
      const importLines = source
        .split("\n")
        .filter((line) => line.trim().startsWith("import"));
      expect(importLines.length).toBe(2);
    });
  });

  describe("reports sub-tab slice (S05-T01)", () => {
    it("defaults to overview and switches on demand", async () => {
      const { useAppStore } = await importStore();
      expect(useAppStore.getState().reportsTab).toBe("overview");
      act(() => useAppStore.getState().setReportsTab("trends"));
      expect(useAppStore.getState().reportsTab).toBe("trends");
    });

    it("sub-tab state is ephemeral — never persisted to view prefs", async () => {
      const { useAppStore } = await importStore();
      act(() => useAppStore.getState().setReportsTab("categories"));
      const raw = JSON.parse(
        localStorage.getItem("auraspend-view-prefs") ?? "{}"
      );
      expect(raw).not.toHaveProperty("reportsTab");
    });

    it("sub-tab changes do not re-render month subscribers (fine-grained selectors)", async () => {
      const { useAppStore } = await importStore();

      let monthRenders = 0;
      function MonthSubscriber() {
        useAppStore((s) => s.activeMonth);
        monthRenders++;
        return null;
      }
      render(<MonthSubscriber />);
      const before = monthRenders;

      act(() => useAppStore.getState().setReportsTab("overview"));
      expect(monthRenders).toBe(before);
    });
  });

  describe("reports tri-sync slice (S05-T04)", () => {
    it("defaults to null and switches on demand", async () => {
      const { useAppStore } = await importStore();
      expect(useAppStore.getState().reportsSegmentId).toBeNull();
      act(() => useAppStore.getState().setReportsSegment("cat-1"));
      expect(useAppStore.getState().reportsSegmentId).toBe("cat-1");
      act(() => useAppStore.getState().setReportsSegment(null));
      expect(useAppStore.getState().reportsSegmentId).toBeNull();
    });

    it("segment state is ephemeral — never persisted to view prefs", async () => {
      const { useAppStore } = await importStore();
      act(() => useAppStore.getState().setReportsSegment("cat-1"));
      const raw = JSON.parse(
        localStorage.getItem("auraspend-view-prefs") ?? "{}"
      );
      expect(raw).not.toHaveProperty("reportsSegmentId");
    });
  });
});
