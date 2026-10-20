import Papa from "papaparse";
import type { Transaction, CategoryNode } from "@/types/models";
import type { SupportedCurrency } from "@/utils/money";
import { format } from "date-fns";

/**
 * CSV Export Engine (TECH_STACK.md §14.1 · PRD FR-RPT-01 · Invariant I12).
 * - Formats transactions using Papa.unparse with strict RFC-4180 quoting.
 * - Prepends UTF-8 Byte Order Mark (\uFEFF) so Microsoft Excel opens currency symbols (₹, €, £, $) losslessly.
 * - Filename pattern: aura-spend-export-YYYYMMDD-HHmm.csv.
 */

export interface CsvRow {
  Date: string;
  Time: string;
  Type: string;
  Category: string;
  Note: string;
  Tags: string;
  Amount: string;
  /** Vault denomination at export time; amounts carry no other marker. */
  Currency: string;
}

export function buildCategoryPathMap(
  categories: CategoryNode[]
): Map<string, string> {
  const byId = new Map<string, CategoryNode>();
  for (const cat of categories) {
    byId.set(cat.id, cat);
  }

  const pathMap = new Map<string, string>();
  for (const cat of categories) {
    if (cat.parentId && byId.has(cat.parentId)) {
      const parent = byId.get(cat.parentId)!;
      pathMap.set(cat.id, `${parent.name} > ${cat.name}`);
    } else {
      pathMap.set(cat.id, cat.name);
    }
  }
  return pathMap;
}

/**
 * Convert transactions and categories into RFC-4180 compliant CSV string with prepended UTF-8 BOM.
 */
export function generateCsvContent(
  transactions: Transaction[],
  categories: CategoryNode[],
  currencyCode: SupportedCurrency = "USD"
): string {
  const categoryPaths = buildCategoryPathMap(categories);

  const rows: CsvRow[] = transactions
    .filter((tx) => !tx.isDeleted)
    .map((tx) => {
      const categoryName = categoryPaths.get(tx.categoryId) ?? "Uncategorized";
      const majorAmount = (tx.amountCents / 100).toFixed(2);

      return {
        Date: tx.date,
        Time: tx.time ?? "",
        Type: tx.type,
        Category: categoryName,
        Note: tx.note ?? "",
        Tags: tx.tags ? tx.tags.join("; ") : "",
        Amount: majorAmount,
        Currency: currencyCode,
      };
    });

  const unparsed = Papa.unparse(rows, {
    header: true,
    quotes: false, // Papa auto-quotes fields containing commas, quotes, or newlines
    quoteChar: '"',
    escapeChar: '"',
    delimiter: ",",
  });

  // Prepend UTF-8 BOM (\uFEFF) for Excel compatibility (TECH §14.1)
  return "\uFEFF" + unparsed;
}

export function generateCsvFilename(date = new Date()): string {
  const timestamp = format(date, "yyyyMMdd-HHmm");
  return `aura-spend-export-${timestamp}.csv`;
}

/**
 * Trigger client-side browser download of CSV file.
 */
export function exportTransactionsToCsv(
  transactions: Transaction[],
  categories: CategoryNode[],
  currencyCode: SupportedCurrency = "USD",
  customFilename?: string
): string {
  const csvContent = generateCsvContent(transactions, categories, currencyCode);
  const filename = customFilename || generateCsvFilename();

  if (typeof window !== "undefined" && typeof document !== "undefined") {
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  return filename;
}
