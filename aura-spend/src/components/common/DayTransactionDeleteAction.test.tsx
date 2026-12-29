import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Transaction } from "@/types/models";
import { DayTransactionDeleteAction } from "./DayTransactionDeleteAction";

const mocks = vi.hoisted(() => ({
  getRepository: vi.fn(), deleteTransaction: vi.fn(), updateTransaction: vi.fn(),
  toast: vi.fn(), warning: vi.fn(), deleted: vi.fn(),
}));
vi.mock("@/components/providers/StorageProvider", () => ({ useRepository: () => mocks.getRepository }));
vi.mock("@/hooks/useHapticFeedback", () => ({ useHapticFeedback: () => ({ error: mocks.warning }) }));
vi.mock("@/lib/toast", () => ({ toast: mocks.toast }));

const transaction: Transaction = {
  id: "tx-1", createdAt: "2026-08-14T08:00:00.000Z", updatedAt: "2026-08-14T08:00:00.000Z",
  isDeleted: false, syncStatus: "local_only", version: 1,
  amountCents: 650, type: "expense", date: "2026-08-14", categoryId: "food",
  note: "Coffee", tags: ["morning"], receiptId: "receipt-1", isRecurring: true, billId: "bill-1",
};
const repository = { deleteTransaction: mocks.deleteTransaction, updateTransaction: mocks.updateTransaction };

function Harness({
  tx = transaction,
  onUndoReady,
}: {
  tx?: Transaction;
  onUndoReady?: (undo: () => void) => void;
}) {
  const [confirming, setConfirming] = useState(false);
  return <ul><li className="flex flex-wrap">
    <button>Edit transaction</button>
    <DayTransactionDeleteAction transaction={tx} label="Coffee" testId="delete-row"
      confirming={confirming} onConfirmChange={setConfirming} onDeleted={mocks.deleted}
      onUndoReady={onUndoReady} />
  </li></ul>;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getRepository.mockResolvedValue(repository);
  mocks.deleteTransaction.mockResolvedValue(undefined);
  mocks.updateTransaction.mockResolvedValue(transaction);
});

describe("confirmed day-row deletion (#9)", () => {
  it("is named and keyboard reachable; Escape cancels without a write", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.tab();
    await user.tab();
    expect(screen.getByRole("button", { name: "Delete Coffee" })).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(screen.getByRole("button", { name: "Keep it" })).toHaveFocus();
    expect(mocks.getRepository).not.toHaveBeenCalled();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("button", { name: "Confirm delete" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Delete Coffee" })).toHaveFocus();
    expect(mocks.deleteTransaction).not.toHaveBeenCalled();
    expect(mocks.warning).not.toHaveBeenCalled();
  });

  it.each(["expense", "income"] as const)("confirms only the selected %s and offers full-snapshot Undo", async (type) => {
    const user = userEvent.setup();
    const tx = { ...transaction, type };
    render(<Harness tx={tx} />);
    await user.click(screen.getByTestId("delete-row"));
    expect(mocks.deleteTransaction).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Confirm delete" }));
    await waitFor(() => expect(mocks.deleteTransaction).toHaveBeenCalledExactlyOnceWith(tx.id));
    expect(mocks.warning).toHaveBeenCalledOnce();
    expect(mocks.deleted).toHaveBeenCalledOnce();
    const options = mocks.toast.mock.calls[0]![1];
    expect(options.duration).toBe(5000);
    expect(options.action.label).toBe("Undo");
    options.action.onClick();
    expect(mocks.updateTransaction).toHaveBeenCalledWith(tx.id, tx);
  });

  it("uses only the modal inline Undo when onUndoReady is supplied", async () => {
    const onUndoReady = vi.fn();
    const user = userEvent.setup();
    render(<Harness onUndoReady={onUndoReady} />);
    await user.click(screen.getByTestId("delete-row"));
    await user.click(screen.getByRole("button", { name: "Confirm delete" }));
    await waitFor(() => expect(onUndoReady).toHaveBeenCalledOnce());
    expect(mocks.toast).not.toHaveBeenCalled();
    const undo = onUndoReady.mock.calls[0]![0] as () => void;
    undo();
    expect(mocks.updateTransaction).toHaveBeenCalledWith(transaction.id, transaction);
  });

  it("does not mutate when repository preparation fails and allows retry", async () => {
    mocks.getRepository.mockRejectedValueOnce(new Error("unavailable"));
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByTestId("delete-row"));
    await user.click(screen.getByRole("button", { name: "Confirm delete" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not prepare deletion");
    expect(mocks.deleteTransaction).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Confirm delete" }));
    await waitFor(() => expect(mocks.deleteTransaction).toHaveBeenCalledOnce());
  });

  it("suppresses repeated confirmation while preparing deletion", async () => {
    let resolve!: (value: typeof repository) => void;
    mocks.getRepository.mockReturnValueOnce(new Promise((done) => { resolve = done; }));
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByTestId("delete-row"));
    await user.dblClick(screen.getByRole("button", { name: "Confirm delete" }));
    await waitFor(() => expect(mocks.getRepository).toHaveBeenCalledOnce());
    expect(mocks.deleteTransaction).not.toHaveBeenCalled();
    await act(async () => { resolve(repository); });
    expect(mocks.deleteTransaction).toHaveBeenCalledOnce();
  });

  it("cancelling pending preparation prevents a late deletion", async () => {
    let resolve!: (value: typeof repository) => void;
    mocks.getRepository.mockReturnValueOnce(new Promise((done) => { resolve = done; }));
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByTestId("delete-row"));
    await user.click(screen.getByRole("button", { name: "Confirm delete" }));
    await waitFor(() => expect(mocks.getRepository).toHaveBeenCalledOnce());
    await user.click(screen.getByRole("button", { name: "Keep it" }));
    expect(screen.getByTestId("delete-row")).toHaveFocus();
    await act(async () => { resolve(repository); });
    expect(mocks.deleteTransaction).not.toHaveBeenCalled();
    await user.click(screen.getByTestId("delete-row"));
    expect(screen.getByRole("button", { name: "Confirm delete" })).toBeEnabled();
  });

  it("unmounting during preparation prevents deletion after navigation", async () => {
    let resolve!: (value: typeof repository) => void;
    mocks.getRepository.mockReturnValueOnce(new Promise((done) => { resolve = done; }));
    const user = userEvent.setup();
    const view = render(<Harness />);
    await user.click(screen.getByTestId("delete-row"));
    await user.click(screen.getByRole("button", { name: "Confirm delete" }));
    await waitFor(() => expect(mocks.getRepository).toHaveBeenCalledOnce());
    view.unmount();
    await act(async () => { resolve(repository); });
    expect(mocks.deleteTransaction).not.toHaveBeenCalled();
  });
});
