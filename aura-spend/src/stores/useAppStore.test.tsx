import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { useAppStore } from "./useAppStore";

function DatePane() {
  const activeDate = useAppStore((s) => s.activeDate);
  renderCounts.date += 1;
  return <p data-testid="pane-date">{activeDate ?? "none"}</p>;
}

function DrawerPane() {
  const drawer = useAppStore((s) => s.drawer);
  renderCounts.drawer += 1;
  return <p data-testid="pane-drawer">{drawer ?? "closed"}</p>;
}

const renderCounts = { date: 0, drawer: 0 };

describe("useAppStore selector isolation (S01-T06)", () => {
  it("only re-renders components subscribed to the changed slice", async () => {
    const user = userEvent.setup();
    renderCounts.date = 0;
    renderCounts.drawer = 0;

    function Reset() {
      const setActiveDate = useAppStore((s) => s.setActiveDate);
      const openDrawer = useAppStore((s) => s.openDrawer);
      return (
        <>
          <button type="button" onClick={() => setActiveDate("2026-08-24")}>
            set-date
          </button>
          <button type="button" onClick={() => openDrawer("quick-log")}>
            open-drawer
          </button>
        </>
      );
    }

    render(
      <>
        <Reset />
        <DatePane />
        <DrawerPane />
      </>
    );

    expect(renderCounts).toEqual({ date: 1, drawer: 1 });

    await user.click(screen.getByText("set-date"));
    expect(renderCounts.date).toBe(2); // subscribed slice changed
    expect(renderCounts.drawer).toBe(1); // untouched slice: NO re-render

    await user.click(screen.getByText("open-drawer"));
    expect(renderCounts.drawer).toBe(2);
    expect(renderCounts.date).toBe(2);

    expect(screen.getByTestId("pane-date")).toHaveTextContent("2026-08-24");
    expect(screen.getByTestId("pane-drawer")).toHaveTextContent("quick-log");
  });
});
