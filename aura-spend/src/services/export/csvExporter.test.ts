import { describe, it, expect } from "vitest";
import {
  generateCsvContent,
  generateCsvFilename,
  buildCategoryPathMap,
} from "./csvExporter";
import type { Transaction, CategoryNode } from "@/types/models";

describe("CSV Export Engine (S06-T09 · TECH §14.1 · PRD FR-RPT-01)", () => {
  const categories: CategoryNode[] = [
    {
      id: "cat-root",
      name: "Food & Dining",
      icon: "utensils",
      colorHex: "#10b981",
      parentId: null,
      orderIndex: 0,
      createdAt: "2026-08-01T00:00:00Z",
      updatedAt: "2026-08-01T00:00:00Z",
      isDeleted: false,
      syncStatus: "local_only",
      version: 1,
    },
    {
      id: "cat-child",
      name: "Coffee & Cafes",
      icon: "coffee",
      colorHex: "#10b981",
      parentId: "cat-root",
      orderIndex: 0,
      createdAt: "2026-08-01T00:00:00Z",
      updatedAt: "2026-08-01T00:00:00Z",
      isDeleted: false,
      syncStatus: "local_only",
      version: 1,
    },
  ];

  const transactions: Transaction[] = [
    {
      id: "tx-1",
      amountCents: 450,
      type: "expense",
      date: "2026-08-15",
      time: "09:30",
      categoryId: "cat-child",
      note: "Latte, croissant & tip",
      tags: ["breakfast", "cafe"],
      isRecurring: false,
      createdAt: "2026-08-15T09:30:00Z",
      updatedAt: "2026-08-15T09:30:00Z",
      isDeleted: false,
      syncStatus: "local_only",
      version: 1,
    },
    {
      id: "tx-2",
      amountCents: 150000,
      type: "income",
      date: "2026-08-01",
      categoryId: "cat-root",
      note: 'Salary payment with "bonus"',
      isRecurring: true,
      createdAt: "2026-08-01T00:00:00Z",
      updatedAt: "2026-08-01T00:00:00Z",
      isDeleted: false,
      syncStatus: "local_only",
      version: 1,
    },
    {
      id: "tx-deleted",
      amountCents: 9999,
      type: "expense",
      date: "2026-08-02",
      categoryId: "cat-root",
      isRecurring: false,
      createdAt: "2026-08-02T00:00:00Z",
      updatedAt: "2026-08-02T00:00:00Z",
      isDeleted: true, // Tombstoned row
      syncStatus: "local_only",
      version: 1,
    },
  ];

  it("builds correct category hierarchy path map", () => {
    const paths = buildCategoryPathMap(categories);
    expect(paths.get("cat-root")).toBe("Food & Dining");
    expect(paths.get("cat-child")).toBe("Food & Dining > Coffee & Cafes");
  });

  it("prepends UTF-8 Byte Order Mark (\uFEFF) for Excel compatibility", () => {
    const csv = generateCsvContent(transactions, categories);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
  });

  it("stamps the vault currency on every exported row (issue #28)", () => {
    const csv = generateCsvContent(transactions, categories, "INR");
    expect(csv).toContain("Amount,Currency");
    expect(csv).toContain("4.50,INR");
    expect(csv).toContain("1500.00,INR");
  });

  it("formats transactions with proper RFC-4180 escaping and skips deleted records", () => {
    const csv = generateCsvContent(transactions, categories);

    // Headers
    expect(csv).toContain("Date,Time,Type,Category,Note,Tags,Amount,Currency");

    // Row 1: quoted note with comma
    expect(csv).toContain('2026-08-15,09:30,expense,Food & Dining > Coffee & Cafes,"Latte, croissant & tip",breakfast; cafe,4.50,USD');

    // Row 2: escaped double quotes in note
    expect(csv).toContain('2026-08-01,,income,Food & Dining,"Salary payment with ""bonus""",,1500.00,USD');

    // Tombstoned tx should NOT be in the exported rows
    expect(csv).not.toContain("tx-deleted");
    expect(csv).not.toContain("99.99");
  });

  it("generates deterministic filename matching pattern", () => {
    const fixedDate = new Date(2026, 7, 27, 14, 30); // 2026-08-27 14:30
    const filename = generateCsvFilename(fixedDate);
    expect(filename).toBe("aura-spend-export-20260827-1430.csv");
    expect(/^aura-spend-export-\d{8}-\d{4}\.csv$/.test(filename)).toBe(true);
  });
});
