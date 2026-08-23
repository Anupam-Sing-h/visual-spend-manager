import { render } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ClientOnly } from "./ClientOnly";

describe("ClientOnly (S01-T03)", () => {
  it("renders nothing during the SSR/prerender pass", () => {
    const html = renderToString(
      <ClientOnly>
        <span data-testid="client-child">mounted</span>
      </ClientOnly>
    );

    expect(html).not.toContain("client-child");
    expect(html).toBe("");
  });

  it("renders the fallback during SSR when provided", () => {
    const html = renderToString(
      <ClientOnly fallback={<p>loading</p>}>
        <span>mounted</span>
      </ClientOnly>
    );

    expect(html).toContain("loading");
  });

  it("mounts children after hydration", async () => {
    const { getByTestId } = render(
      <ClientOnly>
        <span data-testid="client-child">mounted</span>
      </ClientOnly>
    );

    await vi.waitFor(() => {
      expect(getByTestId("client-child")).toBeInTheDocument();
    });
  });
});
