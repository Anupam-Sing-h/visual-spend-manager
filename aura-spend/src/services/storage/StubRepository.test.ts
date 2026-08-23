import { describe, expect, it } from "vitest";
import { StubRepository, DEFAULT_APP_SETTINGS } from "./StubRepository";

describe("StubRepository (S01-T06)", () => {
  it("returns empty fixtures on a fresh instance", async () => {
    const repo = new StubRepository();

    expect(await repo.getTransactionsByDate("2026-08-24")).toEqual([]);
    expect(await repo.getAllCategoryNodes()).toEqual([]);
    expect(await repo.getBudgetForMonth("2026-08")).toBeNull();
  });

  it("exposes the settings singleton with defaults", async () => {
    const repo = new StubRepository();
    const settings = await repo.getSettings();

    expect(settings.id).toBe("app-settings");
    expect(settings).toMatchObject({
      theme: "aurora-sage",
      currencyCode: "USD",
      hapticFeedbackEnabled: true,
    });
  });

  it("merges settings patches while keeping the singleton id", async () => {
    const repo = new StubRepository();
    const updated = await repo.updateSettings({ currencyCode: "INR" });

    expect(updated.id).toBe("app-settings");
    expect(updated.currencyCode).toBe("INR");
    expect(updated.theme).toBe(DEFAULT_APP_SETTINGS.theme);
  });

  it("round-trips a transaction through add/update/soft-delete", async () => {
    const repo = new StubRepository();
    const added = await repo.addTransaction({
      amountCents: 2450,
      type: "expense",
      date: "2026-08-24",
      categoryId: crypto.randomUUID(),
      isRecurring: false,
    });

    // I02 — native UUIDv4 keys.
    expect(added.id).toMatch(/^[0-9a-f-]{36}$/);

    const updated = await repo.updateTransaction(added.id, { note: "coffee" });
    expect(updated.note).toBe("coffee");
    expect(updated.version).toBe(added.version + 1);

    await repo.deleteTransaction(added.id); // soft tombstone default
    expect(await repo.getTransactionById(added.id)).not.toBeNull();
    expect(await repo.getTransactionsByDate("2026-08-24")).toEqual([]);
  });

  it("aggregates daily spend from expense transactions only", async () => {
    const repo = new StubRepository();
    const category = crypto.randomUUID();
    await repo.addTransaction({
      amountCents: 650,
      type: "expense",
      date: "2026-08-01",
      categoryId: category,
      isRecurring: false,
    });
    await repo.addTransaction({
      amountCents: 1800,
      type: "expense",
      date: "2026-08-01",
      categoryId: category,
      isRecurring: false,
    });
    await repo.addTransaction({
      amountCents: 520000,
      type: "income",
      date: "2026-08-01",
      categoryId: category,
      isRecurring: false,
    });

    expect(await repo.getDailySpendSummary("2026-08")).toEqual({
      "2026-08-01": 2450,
    });
  });

  it("clearAllData resets every store to empty fixtures", async () => {
    const repo = new StubRepository();
    await repo.addTransaction({
      amountCents: 100,
      type: "expense",
      date: "2026-08-24",
      categoryId: crypto.randomUUID(),
      isRecurring: false,
    });
    await repo.clearAllData();

    expect(await repo.getTransactionsByMonth("2026-08")).toEqual([]);
    expect((await repo.getSettings()).currencyCode).toBe("USD");
  });
});
