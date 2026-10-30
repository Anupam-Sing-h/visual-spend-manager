import { beforeEach, describe, expect, it } from "vitest";
import {
  CurrencyConversionError,
  DexieRepository,
} from "@/services/storage/DexieRepository";
import {
  AuraSpendDatabase,
  getDatabase,
  resetDatabaseForTests,
} from "@/services/storage/DexieDatabase";
import type { BudgetSuggestionClaim } from "@/services/storage/IExpenseRepository";
import type { BackupSnapshotData } from "@/types/models";
import { parseCurrencyRate } from "@/utils/money";
import { parseSnapshot } from "@/utils/validation";

const TODAY = "2026-03-15";
const TARGET_MONTH = "2026-03";
const STARTED_ON = "2026-03-01";

let repo: DexieRepository;
let categoryId: string;

async function addCategory(name: string) {
  return repo.addCategoryNode({
    name,
    icon: "cart",
    colorHex: "#10b981",
    parentId: null,
    orderIndex: 0,
  });
}

async function addExpense(
  date: string,
  amountCents = 1000,
  type: "expense" | "income" = "expense"
) {
  return repo.addTransaction({
    amountCents,
    type,
    date,
    categoryId,
    isRecurring: false,
  });
}

async function seedSampleSpend(): Promise<void> {
  await addExpense("2026-03-03", 1000);
  await addExpense("2026-03-10", 2000);
}

async function seedObserving(): Promise<void> {
  await repo.updateSettings({
    budgetSuggestion: { status: "observing", startedOn: STARTED_ON },
  });
}

async function claimSeededOffer(): Promise<BudgetSuggestionClaim> {
  await seedSampleSpend();
  await seedObserving();
  const claim = await repo.claimBudgetSuggestion({
    todayIso: TODAY,
    targetMonth: TARGET_MONTH,
  });
  expect(claim).not.toBeNull();
  return claim!;
}

beforeEach(async () => {
  await resetDatabaseForTests();
  repo = new DexieRepository();
  await repo.getSettings();
  await repo.updateSettings({ currencyConfirmedAt: new Date().toISOString() });
  categoryId = (await addCategory("Groceries")).id;
});

describe("one-time month-budget suggestion (issue #18)", () => {
  it("observes once, only after a live expense dated today or earlier", async () => {
    await addExpense("2026-03-10", 5000, "income");
    await addExpense("2026-03-20", 1000);
    const tombstoned = await addExpense("2026-03-05", 1500);
    await repo.deleteTransaction(tombstoned.id);

    await expect(repo.observeBudgetSuggestion(TODAY)).resolves.toBe(false);
    expect((await repo.getSettings()).budgetSuggestion).toBeUndefined();

    await addExpense("2026-03-06", 1200);
    await expect(repo.observeBudgetSuggestion(TODAY)).resolves.toBe(true);
    expect((await repo.getSettings()).budgetSuggestion).toEqual({
      status: "observing",
      startedOn: TODAY,
    });

    await expect(
      repo.observeBudgetSuggestion("2026-03-16")
    ).resolves.toBe(false);
    expect((await repo.getSettings()).budgetSuggestion).toEqual({
      status: "observing",
      startedOn: TODAY,
    });
  });

  it("starts observing on an absent-state claim and claims in the current month once the window is complete", async () => {
    await seedSampleSpend();

    await expect(
      repo.claimBudgetSuggestion({ todayIso: TODAY, targetMonth: TARGET_MONTH })
    ).resolves.toBeNull();
    expect((await repo.getSettings()).budgetSuggestion).toEqual({
      status: "observing",
      startedOn: TODAY,
    });

    await seedObserving();
    const claim = await repo.claimBudgetSuggestion({
      todayIso: TODAY,
      targetMonth: TARGET_MONTH,
    });

    expect(claim).not.toBeNull();
    expect(claim!.targetMonth).toBe(TARGET_MONTH);
    expect(claim!.evidence.suggestedCents).toBe(6700);
    expect((await repo.getSettings()).budgetSuggestion).toMatchObject({
      status: "offered",
      offerId: claim!.offerId,
    });
  });

  it("lets exactly one of two concurrent tabs win the claim", async () => {
    await seedSampleSpend();
    await seedObserving();

    const otherDb = new AuraSpendDatabase();
    await otherDb.open();
    const otherRepo = new DexieRepository(otherDb);
    let claims: Array<BudgetSuggestionClaim | null> = [];
    try {
      claims = await Promise.all([
        repo.claimBudgetSuggestion({
          todayIso: TODAY,
          targetMonth: TARGET_MONTH,
        }),
        otherRepo.claimBudgetSuggestion({
          todayIso: TODAY,
          targetMonth: TARGET_MONTH,
        }),
      ]);
    } finally {
      otherDb.close();
    }

    const winners = claims.filter(
      (claim): claim is BudgetSuggestionClaim => claim !== null
    );
    expect(winners).toHaveLength(1);
    expect(claims.filter((claim) => claim === null)).toHaveLength(1);
    expect((await repo.getSettings()).budgetSuggestion).toMatchObject({
      status: "offered",
      offerId: winners[0]!.offerId,
    });
  });

  it("replays a claim as a null result without changing the offer", async () => {
    const claim = await claimSeededOffer();

    await expect(
      repo.claimBudgetSuggestion({ todayIso: TODAY, targetMonth: TARGET_MONTH })
    ).resolves.toBeNull();
    expect((await repo.getSettings()).budgetSuggestion).toMatchObject({
      status: "offered",
      offerId: claim.offerId,
    });
  });

  it("blocks a claim while a positive budget row exists, retained tombstones included", async () => {
    await seedSampleSpend();
    await seedObserving();
    await repo.setMonthlyBudget({
      monthYear: TARGET_MONTH,
      totalBudgetCapCents: 5000,
    });
    expect((await repo.getSettings()).budgetSuggestion).toMatchObject({
      status: "resolved",
      outcome: "suppressed",
    });

    await seedObserving();
    await expect(
      repo.claimBudgetSuggestion({ todayIso: TODAY, targetMonth: TARGET_MONTH })
    ).resolves.toBeNull();
    expect((await repo.getSettings()).budgetSuggestion).toMatchObject({
      status: "observing",
    });

    const [budgetRow] = await getDatabase().budgets.toArray();
    expect(budgetRow).toBeDefined();
    await getDatabase().budgets.put({ ...budgetRow!, isDeleted: true });

    await expect(
      repo.claimBudgetSuggestion({ todayIso: TODAY, targetMonth: TARGET_MONTH })
    ).resolves.toBeNull();
  });

  it("saves the accepted amount and resolves the offer as accepted", async () => {
    const claim = await claimSeededOffer();

    const result = await repo.saveSuggestedMonthlyBudget({
      offerId: claim.offerId,
      targetMonth: claim.targetMonth,
      todayIso: TODAY,
      amountCents: claim.evidence.suggestedCents,
      expectedEvidenceToken: claim.evidence.evidenceToken,
    });

    expect(result.status).toBe("saved");
    if (result.status !== "saved") return;
    expect(result.budget.totalBudgetCapCents).toBe(
      claim.evidence.suggestedCents
    );
    expect((await repo.getSettings()).budgetSuggestion).toMatchObject({
      status: "resolved",
      outcome: "accepted",
    });
  });

  it("preserves daily burn and payday settings on an existing target-month row", async () => {
    await repo.setMonthlyBudget({
      monthYear: TARGET_MONTH,
      totalBudgetCapCents: 0,
      dailyBurnCapCents: 8500,
      paydayStartDay: 5,
    });
    const claim = await claimSeededOffer();

    const result = await repo.saveSuggestedMonthlyBudget({
      offerId: claim.offerId,
      targetMonth: claim.targetMonth,
      todayIso: TODAY,
      amountCents: claim.evidence.suggestedCents,
      expectedEvidenceToken: claim.evidence.evidenceToken,
    });

    expect(result.status).toBe("saved");
    if (result.status !== "saved") return;
    expect(result.budget).toMatchObject({
      totalBudgetCapCents: claim.evidence.suggestedCents,
      dailyBurnCapCents: 8500,
      paydayStartDay: 5,
    });
    expect(
      await getDatabase().budgets.where("monthYear").equals(TARGET_MONTH).count()
    ).toBe(1);
  });

  it("rejects stale evidence, refreshes the token and then saves", async () => {
    const claim = await claimSeededOffer();
    await addExpense("2026-03-12", 500);

    const stale = await repo.saveSuggestedMonthlyBudget({
      offerId: claim.offerId,
      targetMonth: claim.targetMonth,
      todayIso: TODAY,
      amountCents: claim.evidence.suggestedCents,
      expectedEvidenceToken: claim.evidence.evidenceToken,
    });
    expect(stale).toEqual({ status: "stale", reason: "expenses" });

    const refreshed = await repo.refreshBudgetSuggestion({
      offerId: claim.offerId,
      todayIso: TODAY,
    });
    expect(refreshed.status).toBe("refreshed");
    if (refreshed.status !== "refreshed") return;
    expect(refreshed.claim.evidence.evidenceToken).not.toBe(
      claim.evidence.evidenceToken
    );

    const saved = await repo.saveSuggestedMonthlyBudget({
      offerId: claim.offerId,
      targetMonth: claim.targetMonth,
      todayIso: TODAY,
      amountCents: refreshed.claim.evidence.suggestedCents,
      expectedEvidenceToken: refreshed.claim.evidence.evidenceToken,
    });
    expect(saved.status).toBe("saved");
  });

  it("retires an offer when its supporting expenses are deleted without creating a budget", async () => {
    const claim = await claimSeededOffer();
    const expenses = await repo.getTransactionsByMonth(TARGET_MONTH);
    expect(expenses).toHaveLength(2);
    for (const expense of expenses) {
      await repo.deleteTransaction(expense.id);
    }

    await expect(repo.refreshBudgetSuggestion({
      offerId: claim.offerId,
      todayIso: TODAY,
    })).resolves.toEqual({ status: "gone", outcome: "retired" });

    expect((await repo.getSettings()).budgetSuggestion).toMatchObject({
      status: "resolved",
      outcome: "retired",
    });
    await expect(repo.getBudgetForMonth(TARGET_MONTH)).resolves.toBeNull();
  });

  it("suppresses on a competing manual budget and refuses the stale offer", async () => {
    const claim = await claimSeededOffer();

    await repo.setMonthlyBudget({
      monthYear: TARGET_MONTH,
      totalBudgetCapCents: 5000,
    });
    expect((await repo.getSettings()).budgetSuggestion).toMatchObject({
      status: "resolved",
      outcome: "suppressed",
    });

    await repo.updateSettings({
      budgetSuggestion: {
        status: "offered",
        offerId: claim.offerId,
        offeredAt: claim.offeredAt,
        targetMonth: claim.targetMonth,
      },
    });

    const result = await repo.saveSuggestedMonthlyBudget({
      offerId: claim.offerId,
      targetMonth: claim.targetMonth,
      todayIso: TODAY,
      amountCents: claim.evidence.suggestedCents,
      expectedEvidenceToken: claim.evidence.evidenceToken,
    });

    expect(result).toEqual({ status: "stale", reason: "budget" });
    expect(
      await getDatabase().budgets.where("monthYear").equals(TARGET_MONTH).count()
    ).toBe(1);
    const [row] = await getDatabase().budgets.toArray();
    expect(row!.totalBudgetCapCents).toBe(5000);
  });

  it("suppresses observation when a manual positive budget is saved", async () => {
    await seedObserving();

    await repo.setMonthlyBudget({
      monthYear: TARGET_MONTH,
      totalBudgetCapCents: 5000,
    });

    expect((await repo.getSettings()).budgetSuggestion).toMatchObject({
      status: "resolved",
      outcome: "suppressed",
    });
  });

  it("suppresses a budget saved before observation and keeps it suppressed after clearing", async () => {
    expect((await repo.getSettings()).budgetSuggestion).toBeUndefined();

    await repo.setMonthlyBudget({
      monthYear: TARGET_MONTH,
      totalBudgetCapCents: 5000,
    });
    expect((await repo.getSettings()).budgetSuggestion).toMatchObject({
      status: "resolved",
      outcome: "suppressed",
    });

    await repo.setMonthlyBudget({
      monthYear: TARGET_MONTH,
      totalBudgetCapCents: 0,
    });
    await seedSampleSpend();

    await expect(repo.observeBudgetSuggestion(TODAY)).resolves.toBe(false);
    await expect(
      repo.claimBudgetSuggestion({ todayIso: TODAY, targetMonth: TARGET_MONTH })
    ).resolves.toBeNull();
    expect((await repo.getSettings()).budgetSuggestion).toMatchObject({
      status: "resolved",
      outcome: "suppressed",
    });
  });

  it("refuses a wrong offer id and a save for another month", async () => {
    const claim = await claimSeededOffer();

    const wrongOffer = await repo.saveSuggestedMonthlyBudget({
      offerId: crypto.randomUUID(),
      targetMonth: claim.targetMonth,
      todayIso: TODAY,
      amountCents: claim.evidence.suggestedCents,
      expectedEvidenceToken: claim.evidence.evidenceToken,
    });
    expect(wrongOffer).toEqual({ status: "stale", reason: "offer" });

    const wrongMonth = await repo.saveSuggestedMonthlyBudget({
      offerId: claim.offerId,
      targetMonth: "2026-04",
      todayIso: TODAY,
      amountCents: claim.evidence.suggestedCents,
      expectedEvidenceToken: claim.evidence.evidenceToken,
    });
    expect(wrongMonth).toEqual({ status: "stale", reason: "month" });
  });

  it("invalidates a claim when the vault is re-denominated before save", async () => {
    const claim = await claimSeededOffer();
    const writer = repo.withCurrencyGuard({
      currencyCode: claim.currencyCode,
      currencyRevision: claim.currencyRevision,
    });

    const conversion = {
      from: (await repo.getSettings()).currencyCode,
      to: "USD" as const,
      rate: parseCurrencyRate("1.25")!,
    };
    const preview = await repo.previewCurrencyConversion(conversion);
    await repo.convertVaultCurrency({
      ...conversion,
      expectedSnapshot: preview.snapshot,
    });

    await expect(
      writer.saveSuggestedMonthlyBudget({
        offerId: claim.offerId,
        targetMonth: claim.targetMonth,
        todayIso: TODAY,
        amountCents: claim.evidence.suggestedCents,
        expectedEvidenceToken: claim.evidence.evidenceToken,
      })
    ).rejects.toBeInstanceOf(CurrencyConversionError);

    expect((await repo.getSettings()).budgetSuggestion).toMatchObject({
      status: "offered",
      offerId: claim.offerId,
    });
    await expect(repo.getBudgetForMonth(TARGET_MONTH)).resolves.toBeNull();
  });

  it("preserves a consumed suppression when the incoming snapshot lacks it", async () => {
    const resolved = {
      status: "resolved" as const,
      outcome: "skipped" as const,
      resolvedAt: "2026-03-15T09:00:00.000Z",
    };
    await repo.updateSettings({ budgetSuggestion: resolved });

    const snapshot = await repo.createBackupSnapshot();
    const incoming = JSON.parse(JSON.stringify(snapshot)) as BackupSnapshotData;
    delete incoming.settings.budgetSuggestion;

    expect(parseSnapshot(incoming).kind).toBe("v4");
    await repo.restoreFromSnapshot(incoming);

    expect((await repo.getSettings()).budgetSuggestion).toEqual(resolved);
  });

  it("keeps an incoming consumed marker when the current vault lacks one", async () => {
    const snapshot = await repo.createBackupSnapshot();
    const incoming = JSON.parse(JSON.stringify(snapshot)) as BackupSnapshotData;
    const resolved = {
      status: "resolved" as const,
      outcome: "accepted" as const,
      resolvedAt: "2026-03-15T09:30:00.000Z",
    };
    incoming.settings.budgetSuggestion = resolved;

    expect(parseSnapshot(incoming).kind).toBe("v4");
    await repo.restoreFromSnapshot(incoming);

    expect((await repo.getSettings()).budgetSuggestion).toEqual(resolved);
  });

  it("round-trips offered and resolved markers through snapshot parse and restore", async () => {
    const claim = await claimSeededOffer();

    const offeredSnapshot = await repo.createBackupSnapshot();
    const parsedOffered = parseSnapshot(offeredSnapshot);
    expect(parsedOffered.kind).toBe("v4");
    if (parsedOffered.kind !== "v4") return;
    expect(parsedOffered.data.settings.budgetSuggestion).toMatchObject({
      status: "offered",
      offerId: claim.offerId,
    });

    await seedObserving();
    await repo.restoreFromSnapshot(offeredSnapshot);
    expect((await repo.getSettings()).budgetSuggestion).toMatchObject({
      status: "offered",
      offerId: claim.offerId,
    });

    await repo.resolveBudgetSuggestion(claim.offerId, "skipped");
    const resolvedSnapshot = await repo.createBackupSnapshot();
    const parsedResolved = parseSnapshot(resolvedSnapshot);
    expect(parsedResolved.kind).toBe("v4");
    if (parsedResolved.kind !== "v4") return;
    expect(parsedResolved.data.settings.budgetSuggestion).toMatchObject({
      status: "resolved",
      outcome: "skipped",
    });

    await seedObserving();
    await repo.restoreFromSnapshot(resolvedSnapshot);
    expect((await repo.getSettings()).budgetSuggestion).toMatchObject({
      status: "resolved",
      outcome: "skipped",
    });
  });
});
