import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { CalendarDays } from "lucide-react";
import { EmptyState } from "./EmptyState";

/** Premium UX P1-09: one calm composition, at most one onward action. */
describe("EmptyState", () => {
  it("renders the icon composition, title and guidance", () => {
    render(
      <EmptyState
        icon={CalendarDays}
        title="Nothing here yet"
        body="Do the thing to get started."
        testId="empty"
      />
    );
    expect(screen.getByTestId("empty")).toBeInTheDocument();
    expect(screen.getByText("Nothing here yet")).toBeInTheDocument();
    expect(screen.getByText("Do the thing to get started.")).toBeInTheDocument();
  });

  it("fires the single discovery action", async () => {
    const user = userEvent.setup();
    const onAction = vi.fn();
    render(
      <EmptyState
        icon={CalendarDays}
        title="Title"
        body="Body."
        actionLabel="Go"
        onAction={onAction}
        actionTestId="empty-go"
      />
    );
    await user.click(screen.getByTestId("empty-go"));
    expect(onAction).toHaveBeenCalledTimes(1);
  });

  it("renders no button without an action", () => {
    render(
      <EmptyState icon={CalendarDays} title="Title" body="Body." testId="empty" />
    );
    expect(screen.getByTestId("empty").querySelector("button")).toBeNull();
  });
});
