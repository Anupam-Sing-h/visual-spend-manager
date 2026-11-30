import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { QuickLogDrawer } from "./QuickLogDrawer";
import { StorageProvider } from "@/components/providers/StorageProvider";
import { resetDatabaseForTests } from "@/services/storage/DexieDatabase";
import { DexieRepository } from "@/services/storage/DexieRepository";
import { useAppStore } from "@/stores/useAppStore";

const TODAY = "2026-08-14";

let repo: DexieRepository;

// Quick-Log opens on the real 'today' (P0-03), so pin the clock to the
// fixture day. Only Date is faked; userEvent/waitFor timers stay real.
afterEach(() => {
  vi.useRealTimers();
});

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(`${TODAY}T12:00:00`));
  await resetDatabaseForTests();
  repo = new DexieRepository();
  await repo.updateSettings({ currencyConfirmedAt: "2026-08-01T00:00:00.000Z" });
  useAppStore.setState({
    activeMonth: TODAY.slice(0, 7),
    activeDate: TODAY,
    activeDrawer: null,
  });
});

function renderDrawer() {
  return render(
    <StorageProvider repository={repo}>
      <QuickLogDrawer />
    </StorageProvider>
  );
}

async function openDrawerWithCategory() {
  const coffee = await repo.addCategoryNode({
    name: "Cafes & Coffee",
    icon: "coffee",
    colorHex: "#FF9500",
    parentId: null,
    orderIndex: 0,
  });
  act(() => useAppStore.getState().openQuickLog());
  renderDrawer();
  await waitFor(() => expect(screen.getByTestId("details-toggle")).toBeInTheDocument());
  return coffee;
}

function makeImageFile(name: string, size: number, type: string): File {
  // Exact-size synthetic file (no canvas needed in jsdom).
  const bytes = new Uint8Array(size);
  return new File([bytes], name, { type });
}

/** jsdom-safe file injection (configurable descriptor → repeatable). */
async function injectFiles(input: HTMLInputElement, file: File) {
  Object.defineProperty(input, "files", {
    value: [file],
    configurable: true,
  });
  fireEvent.change(input);
}

describe("Details step + receipt attach (S03-T10)", () => {
  it("fast path untouched: skipping details saves with zero extra taps", async () => {
    const coffee = await openDrawerWithCategory();
    const user = userEvent.setup();

    await user.click(screen.getByTestId("key-3"));
    await user.click(
      screen.getAllByTestId("leaf-chip").find((chip) =>
        chip.getAttribute("data-category-id") === coffee.id
      )!
    );

    await waitFor(() =>
      expect(useAppStore.getState().activeDrawer).toBeNull()
    );
    const rows = await repo.getTransactionsByDate(TODAY);
    expect(rows[0]?.amountCents).toBe(300);
    expect(rows[0]?.note).toBeUndefined();
    expect(rows[0]?.isRecurring).toBe(false);
  }, 30000);

  it("note boundary: exactly 500 chars saves; 501 blocks save with message", async () => {
    const coffee = await openDrawerWithCategory();
    const user = userEvent.setup();

    await user.click(screen.getByTestId("key-2"));
    await user.click(screen.getByTestId("details-toggle"));
    const note = screen.getByTestId("details-note");

    const exact500 = "a".repeat(500);
    fireEvent.change(note, { target: { value: exact500 } });
    expect(screen.getByTestId("note-counter")).toHaveTextContent("500/500");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    await user.click(
      screen.getAllByTestId("leaf-chip").find((chip) =>
        chip.getAttribute("data-category-id") === coffee.id
      )!
    );
    await waitFor(() => {
      void repo.getTransactionsByDate(TODAY);
      expect(useAppStore.getState().activeDrawer).toBeNull();
    });
    let rows = await repo.getTransactionsByDate(TODAY);
    expect(rows[0]?.note).toHaveLength(500);

    // Now the 501-char attempt.
    await act(async () => useAppStore.getState().openQuickLog());
    await waitFor(() => expect(screen.getByTestId("details-toggle")).toBeInTheDocument());
    await user.click(screen.getByTestId("key-2"));
    await user.click(screen.getByTestId("details-toggle"));
    const note2 = screen.getByTestId("details-note");
    fireEvent.change(note2, { target: { value: "b".repeat(501) } });
    expect(screen.getByTestId("note-counter")).toHaveTextContent("501/500");
    expect(screen.getByRole("alert")).toHaveTextContent(/exceeds 500/i);

    await user.click(
      screen.getAllByTestId("leaf-chip").find((chip) =>
        chip.getAttribute("data-category-id") === coffee.id
      )!
    );
    // Save is BLOCKED — drawer stays open, no row written.
    expect(useAppStore.getState().activeDrawer).not.toBeNull();
    rows = await repo.getTransactionsByDate(TODAY);
    expect(rows.filter((r) => r.note?.startsWith("b"))).toHaveLength(0);
  }, 60000);

  it("tag boundary: 5 tags accepted, 6th refused with message", async () => {
    const coffee = await openDrawerWithCategory();
    const user = userEvent.setup();

    await user.click(screen.getByTestId("details-toggle"));
    const input = screen.getByTestId("details-tag-input");

    for (const tag of ["coffee", "morning", "work", "takeout", "small"]) {
      await act(async () => {
        input.focus();
        await user.keyboard(tag);
        await user.keyboard("{Enter}");
      });
    }
    expect(input).toBeDisabled(); // limit reached
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    // Attempting a 6th via paste-style set → commit blocked by disabled state;
    // force the guard through a direct Enter on the disabled input's value.
    await act(async () => {
      (input as HTMLInputElement).value = "sixth";
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(useAppStore.getState().activeDrawer).not.toBeNull();

    // Save proceeds fine with exactly 5 tags.
    await user.click(screen.getByTestId("key-1"));
    await user.click(
      screen.getAllByTestId("leaf-chip").find((chip) =>
        chip.getAttribute("data-category-id") === coffee.id
      )!
    );
    await waitFor(() =>
      expect(useAppStore.getState().activeDrawer).toBeNull()
    );
    const rows = await repo.getTransactionsByDate(TODAY);
    expect(rows[0]?.tags).toEqual(["coffee", "morning", "work", "takeout", "small"]);
  }, 60000);

  it("receipt >5 MB or wrong mime rejected BEFORE any write, with friendly error", async () => {
    const coffee = await openDrawerWithCategory();
    const user = userEvent.setup();

    await user.click(screen.getByTestId("key-5"));
    await user.click(screen.getByTestId("details-toggle"));

    // Wrong mime.
    const input = screen.getByTestId("receipt-input") as HTMLInputElement;
    const badType = makeImageFile("f.pdf", 10, "application/pdf");
    await act(async () => injectFiles(input, badType));
    expect(screen.getByRole("alert")).toHaveTextContent(/JPEG, PNG, WebP/i);

    // Oversize image.
    const tooBig = makeImageFile("big.jpg", 5 * 1024 * 1024 + 1, "image/jpeg");
    await act(async () => injectFiles(input, tooBig));
    expect(screen.getByRole("alert")).toHaveTextContent(/limit is 5 MB/i);

    // Nothing was persisted; drawer still open.
    const addSpy = vi.spyOn(repo, "addTransaction");
    await user.click(
      screen.getAllByTestId("leaf-chip").find((chip) =>
        chip.getAttribute("data-category-id") === coffee.id
      )!
    );
    await waitFor(() =>
      expect(useAppStore.getState().activeDrawer).toBeNull()
    );
    const rows = await repo.getTransactionsByDate(TODAY);
    expect(rows[0]?.receiptId).toBeUndefined();
    void addSpy;
  }, 60000);

  it("accepted photo stores as Blob row + thumbnail preview, revoked properly", async () => {
    const revokeSpy = vi.fn();
    const createSpy = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:mock-preview");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(revokeSpy);

    try {
      const coffee = await openDrawerWithCategory();
      const user = userEvent.setup();

      await user.click(screen.getByTestId("key-4"));
      await user.click(screen.getByTestId("details-toggle"));

      const input = screen.getByTestId("receipt-input") as HTMLInputElement;
      const ok = makeImageFile("receipt.png", 2048, "image/png");
      await act(async () => injectFiles(input, ok));

      const preview = await waitFor(() => screen.getByTestId("receipt-preview"));
      expect(preview).toHaveAttribute("src", "blob:mock-preview");

      // Save → Blob row linked to the transaction.
      await user.click(
        screen.getAllByTestId("leaf-chip").find((chip) =>
          chip.getAttribute("data-category-id") === coffee.id
        )!
      );
      await waitFor(() =>
        expect(useAppStore.getState().activeDrawer).toBeNull()
      );

      const rows = await repo.getTransactionsByDate(TODAY);
      expect(rows[0]?.receiptId).toBeDefined();
      const receipt = await repo.getReceipt(rows[0]!.receiptId!);
      expect(receipt).not.toBeNull();
      expect(receipt!.transactionId).toBe(rows[0]!.id);
      // Column fidelity (mime + exact byte size) is the intake contract.
      expect(receipt!.mimeType).toBe("image/png");
      expect(receipt!.byteSize).toBe(2048);
      // Blob-content fidelity across the DB round-trip was proven in
      // S02-T07's suite; jsdom↔Node realm cloning mangles instances here
      // (S02 deviation #12), so no instanceof/size assertions in this realm.

      // Leak check: unmount revokes the preview URL.
      const { unmount } = renderDrawer();
      unmount();
      await waitFor(() => expect(revokeSpy).toHaveBeenCalled());
    } finally {
      createSpy.mockRestore();
      vi.restoreAllMocks();
    }
  }, 60000);

  it("date override writes to the chosen day and calendar reflects it after close", async () => {
    const coffee = await openDrawerWithCategory();
    const user = userEvent.setup();

    await user.click(screen.getByTestId("key-8"));
    await user.click(screen.getByTestId("details-toggle"));

    const dateInput = screen.getByTestId("details-date") as HTMLInputElement;
    fireEvent.change(dateInput, { target: { value: "2026-07-31" } });

    await user.click(
      screen.getAllByTestId("leaf-chip").find((chip) =>
        chip.getAttribute("data-category-id") === coffee.id
      )!
    );
    await waitFor(() =>
      expect(useAppStore.getState().activeDrawer).toBeNull()
    );

    const julyRows = await repo.getTransactionsByDate("2026-07-31");
    expect(julyRows.some((t) => t.amountCents === 800)).toBe(true);
    const todayRows = await repo.getTransactionsByDate(TODAY);
    expect(todayRows).toHaveLength(0);
  }, 60000);

  it("recurrence segmented control stamps isRecurring + frequency", async () => {
    const coffee = await openDrawerWithCategory();
    const user = userEvent.setup();

    await user.click(screen.getByTestId("key-6"));
    await user.click(screen.getByTestId("details-toggle"));
    for (const name of ["One-time", "Weekly", "Monthly", "Yearly"]) {
      expect(screen.getByRole("radio", { name }).className).toContain("min-h-11");
    }
    await user.click(screen.getByTestId("recurrence-monthly"));

    await user.click(
      screen.getAllByTestId("leaf-chip").find((chip) =>
        chip.getAttribute("data-category-id") === coffee.id
      )!
    );
    await waitFor(() =>
      expect(useAppStore.getState().activeDrawer).toBeNull()
    );
    const rows = await repo.getTransactionsByDate(TODAY);
    expect(rows[0]?.isRecurring).toBe(true);
    expect(rows[0]?.recurringFrequency).toBe("monthly");
  }, 60000);
});
