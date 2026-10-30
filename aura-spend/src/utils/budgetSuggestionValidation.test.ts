import { describe, expect, it } from "vitest";
import * as v from "valibot";
import type { AppSettings, BudgetSuggestionState } from "@/types/models";
import {
  AppSettingsSchema,
  BackupSnapshotSchema,
  BudgetSuggestionStateSchema,
  SnapshotValidationError,
  parseSnapshot,
} from "@/utils/validation";

const UUID = "3f2504e0-4f89-41d3-9a0c-0305e82c3301";
const TIMESTAMP = "2026-10-21T12:00:00.000Z";

const settingsBase: AppSettings = {
  theme: "aurora-sage",
  accentColor: "emerald",
  currencyCode: "USD",
  autoSnapshotEnabled: true,
  reduceTransparency: false,
  hapticFeedbackEnabled: true,
  privacyShieldEnabled: false,
};

const observing: BudgetSuggestionState = {
  status: "observing",
  startedOn: "2026-10-01",
};

const offered: BudgetSuggestionState = {
  status: "offered",
  offerId: UUID,
  offeredAt: TIMESTAMP,
  targetMonth: "2026-10",
};

const resolved: BudgetSuggestionState = {
  status: "resolved",
  outcome: "accepted",
  resolvedAt: TIMESTAMP,
};

function makeSnapshot(budgetSuggestion?: unknown) {
  return {
    format: "auraspend-vault",
    version: "4.0",
    exportedAt: TIMESTAMP,
    categories: [],
    transactions: [],
    budgets: [],
    settings: {
      ...settingsBase,
      ...(budgetSuggestion === undefined ? {} : { budgetSuggestion }),
    },
    receipts: [],
  };
}

describe("BudgetSuggestionStateSchema", () => {
  it("accepts observing, offered and resolved states with valid values", () => {
    for (const state of [observing, offered, resolved]) {
      expect(v.safeParse(BudgetSuggestionStateSchema, state).success).toBe(true);
    }
  });

  it("accepts every known resolution outcome", () => {
    for (const outcome of [
      "accepted",
      "skipped",
      "suppressed",
      "retired",
    ] as const) {
      expect(
        v.safeParse(BudgetSuggestionStateSchema, {
          status: "resolved",
          outcome,
          resolvedAt: TIMESTAMP,
        }).success
      ).toBe(true);
    }
  });

  it("rejects observing states with an invalid calendar date", () => {
    for (const startedOn of ["2026-02-30", "2026-13-01", "10-01-2026", ""]) {
      expect(
        v.safeParse(BudgetSuggestionStateSchema, {
          status: "observing",
          startedOn,
        }).success
      ).toBe(false);
    }
  });

  it("rejects offered states with a non-UUID id, bad timestamp or bad month", () => {
    const invalidStates = [
      { ...offered, offerId: "not-a-uuid" },
      { ...offered, offeredAt: "yesterday" },
      { ...offered, targetMonth: "2026-13" },
      { ...offered, targetMonth: "2026-1" },
    ];
    for (const state of invalidStates) {
      expect(v.safeParse(BudgetSuggestionStateSchema, state).success).toBe(
        false
      );
    }
  });

  it("rejects resolved states with an unknown outcome or bad timestamp", () => {
    const invalidStates = [
      { status: "resolved", outcome: "dismissed", resolvedAt: TIMESTAMP },
      { status: "resolved", outcome: "accepted", resolvedAt: "not-a-timestamp" },
    ];
    for (const state of invalidStates) {
      expect(v.safeParse(BudgetSuggestionStateSchema, state).success).toBe(
        false
      );
    }
  });

  it("rejects an unknown lifecycle status", () => {
    expect(
      v.safeParse(BudgetSuggestionStateSchema, { status: "pending" }).success
    ).toBe(false);
  });
});

describe("AppSettingsSchema budget suggestion field", () => {
  it("accepts settings without the optional field", () => {
    expect(v.safeParse(AppSettingsSchema, settingsBase).success).toBe(true);
  });

  it("accepts settings with each lifecycle state", () => {
    for (const budgetSuggestion of [observing, offered, resolved]) {
      expect(
        v.safeParse(AppSettingsSchema, {
          ...settingsBase,
          budgetSuggestion,
        }).success
      ).toBe(true);
    }
  });

  it("rejects settings carrying an invalid state", () => {
    expect(
      v.safeParse(AppSettingsSchema, {
        ...settingsBase,
        budgetSuggestion: { status: "observing", startedOn: "not-a-date" },
      }).success
    ).toBe(false);
  });
});

describe("snapshots carrying a budget suggestion state", () => {
  it("BackupSnapshotSchema accepts a minimal v4 snapshot with a state", () => {
    const parsed = v.parse(BackupSnapshotSchema, makeSnapshot(observing));
    expect(parsed.version).toBe("4.0");
    expect(parsed.format).toBe("auraspend-vault");
    expect(parsed.settings.budgetSuggestion).toEqual(observing);
  });

  it("parseSnapshot admits a minimal v4 snapshot with a state", () => {
    const parsed = parseSnapshot(makeSnapshot(resolved));
    expect(parsed.kind).toBe("v4");
    if (parsed.kind !== "v4") {
      throw new Error("expected a v4 snapshot");
    }
    expect(parsed.data.settings.budgetSuggestion?.status).toBe("resolved");
  });

  it("rejects a minimal v4 snapshot with an invalid state", () => {
    const invalid = makeSnapshot({
      status: "observing",
      startedOn: "2026-02-30",
    });
    expect(v.safeParse(BackupSnapshotSchema, invalid).success).toBe(false);

    try {
      parseSnapshot(invalid);
      expect.unreachable("should have thrown");
    } catch (error) {
      expect(error).toBeInstanceOf(SnapshotValidationError);
      const err = error as SnapshotValidationError;
      expect(err.code).toBe("invalid_snapshot");
      expect(err.detectedVersion).toBe("4.0");
    }
  });
});
