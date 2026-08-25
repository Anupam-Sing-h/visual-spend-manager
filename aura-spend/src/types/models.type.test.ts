import { describe, expect, expectTypeOf, it } from "vitest";
import type {
  AppSettingsRecord,
  BaseEntity,
  CategoryTreeItem,
  Cents,
  MonthlyBudgetConfig,
  ReceiptAttachment,
  SyncStatus,
  Transaction,
  UUID,
} from "@/types/models";

/**
 * S02-T01 type-level proofs (TECH §5).
 *
 * Negative cases use `@ts-expect-error`: if a forbidden assignment ever
 * becomes LEGAL, tsc flags the directive as unused and `npm run typecheck`
 * fails — making each block a permanent compile-time regression gate.
 * (`Cents` float rejection is intentionally NOT here — see the float-contract
 * note on the Cents alias: it is a runtime contract enforced by validation.)
 */
describe("models type contracts", () => {
  it("UUID/Cents remain transparent aliases of string/number", () => {
    expectTypeOf<UUID>().toEqualTypeOf<string>();
    expectTypeOf<Cents>().toEqualTypeOf<number>();
  });

  it("BaseEntity carries the full sync-ready base field set", () => {
    expectTypeOf<BaseEntity>()
      .toHaveProperty("syncStatus")
      .toEqualTypeOf<SyncStatus>();
    expectTypeOf<BaseEntity["version"]>().toEqualTypeOf<number>();
    expectTypeOf<BaseEntity["isDeleted"]>().toEqualTypeOf<boolean>();
  });

  it("SyncStatus is a closed literal union", () => {
    const status: SyncStatus = "pending_upload";
    expect(status).toBe("pending_upload");
    expectTypeOf<SyncStatus>().toEqualTypeOf<
      "local_only" | "pending_upload" | "synced" | "conflict"
    >();
    // @ts-expect-error arbitrary strings are not SyncStatus members
    const bad: SyncStatus = "uploaded";
    void bad;
  });

  it("AppSettingsRecord.id is the literal 'app-settings' only (ADR-15)", () => {
    expectTypeOf<AppSettingsRecord["id"]>().toEqualTypeOf<"app-settings">();
    const record = { id: "app-settings" } as AppSettingsRecord;
    expect(record.id).toBe("app-settings");
    // @ts-expect-error any other id value must never satisfy the singleton row
    const rogue: AppSettingsRecord["id"] = "user-123";
    void rogue;
  });

  it("entity inputs omit the base fields (Omit<Transaction, EntityBase> shape)", () => {
    type TxInput = Omit<Transaction, keyof BaseEntity>;
    expectTypeOf<TxInput>().not.toHaveProperty("id");
    expectTypeOf<TxInput>().not.toHaveProperty("createdAt");
    expectTypeOf<TxInput>().not.toHaveProperty("updatedAt");
    expectTypeOf<TxInput>().not.toHaveProperty("isDeleted");
    expectTypeOf<TxInput>().not.toHaveProperty("syncStatus");
    expectTypeOf<TxInput>().not.toHaveProperty("version");
    // @ts-expect-error base fields are not part of creation input
    const leak: TxInput["id"] = "should-not-exist";
    void leak;
  });

  it("CategoryTreeItem is recursively hydrated (computed, never persisted)", () => {
    expectTypeOf<CategoryTreeItem["children"]>().toEqualTypeOf<
      CategoryTreeItem[]
    >();
    expectTypeOf<CategoryTreeItem["id"]>().toEqualTypeOf<UUID>();
    expectTypeOf<CategoryTreeItem["depth"]>().toEqualTypeOf<number>();
  });

  it("optional money/date fields stay optional across entities", () => {
    expectTypeOf<MonthlyBudgetConfig["dailyBurnCapCents"]>().toEqualTypeOf<
      Cents | undefined
    >();
    expectTypeOf<Transaction["recurringFrequency"]>().toEqualTypeOf<
      "weekly" | "monthly" | "yearly" | undefined
    >();
    expectTypeOf<ReceiptAttachment["blob"]>().toEqualTypeOf<Blob>();
  });
});
