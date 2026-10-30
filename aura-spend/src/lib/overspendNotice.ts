import { format, parseISO } from "date-fns";
import type { Transaction } from "@/types/models";
import type { CurrencyWriteContext, IExpenseRepository } from "@/services/storage/IExpenseRepository";
import { findNewOverspendCrossings } from "@/utils/overspendProjection";
import { formatCents } from "@/utils/money";

let latestNotice = 0;

export async function savedOverspendNotice(
  repository: IExpenseRepository,
  saved: Transaction,
  currency: CurrencyWriteContext,
  original?: Transaction
): Promise<string | undefined> {
  const notice = ++latestNotice;
  if (saved.type !== "expense") return undefined;
  try {
    const month = saved.date.slice(0, 7);
    const [nodes, transactions, budget, settings] = await Promise.all([
      repository.getAllCategoryNodes(),
      repository.getTransactionsByMonth(month),
      repository.getBudgetForMonth(month),
      repository.getSettings(),
    ]);
    const current = transactions.find((row) => row.id === saved.id && !row.isDeleted);
    if (
      notice !== latestNotice ||
      settings.currencyCode !== currency.currencyCode ||
      settings.currencyRevision !== currency.currencyRevision ||
      !current ||
      current.version !== saved.version ||
      current.amountCents !== saved.amountCents ||
      current.categoryId !== saved.categoryId ||
      current.date !== saved.date ||
      current.type !== saved.type
    ) return undefined;
    const crossings = findNewOverspendCrossings({
      nodes,
      monthTransactions: transactions.filter((row) => row.id !== saved.id),
      monthBudgetCents: budget && !budget.isDeleted ? budget.totalBudgetCapCents : 0,
      proposal: saved,
      original,
    });
    const crossing = crossings.find((item) => item.kind === "month") ?? crossings.at(-1);
    if (!crossing) return undefined;
    const amount = formatCents(crossing.overageCents, currency.currencyCode);
    return crossing.kind === "month"
      ? `${format(parseISO(`${crossing.month}-01`), "MMMM")} is now ${amount} over budget.`
      : `${crossing.name} is now ${amount} over its category target.`;
  } catch {
    return undefined;
  }
}
