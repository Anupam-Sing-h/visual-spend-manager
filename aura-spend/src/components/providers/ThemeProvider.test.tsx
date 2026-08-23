import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { useThemeStore } from "@/stores/useThemeStore";
import { DEFAULT_THEME } from "@/lib/theme-config";
import { ThemeProvider, useTheme } from "./ThemeProvider";

beforeEach(() => {
  window.localStorage.clear();
  delete document.documentElement.dataset.theme;
  // Reset the module-level zustand cache so every spec starts clean.
  useThemeStore.setState({ theme: DEFAULT_THEME });
});

function ThemeProbe() {
  const { theme, setTheme } = useTheme();
  return (
    <div>
      <span data-testid="probe-theme">{theme}</span>
      <button
        type="button"
        onClick={() => setTheme("oled-black")}
      >
        to-oled
      </button>
    </div>
  );
}

describe("ThemeProvider (S01-T02)", () => {
  it("renders children and defaults to aurora-sage", () => {
    render(
      <ThemeProvider>
        <ThemeProbe />
      </ThemeProvider>
    );
    expect(screen.getByTestId("probe-theme")).toHaveTextContent("aurora-sage");
  });

  it("setTheme applies data-theme to <html> and persists", async () => {
    const user = userEvent.setup();
    render(
      <ThemeProvider>
        <ThemeProbe />
      </ThemeProvider>
    );

    await user.click(screen.getByText("to-oled"));

    expect(document.documentElement.dataset.theme).toBe("oled-black");
    expect(window.localStorage.getItem("auraspend-theme")).toBe("oled-black");
  });

  it("restores a persisted valid theme on mount", () => {
    window.localStorage.setItem("auraspend-theme", "frost-light");
    document.documentElement.dataset.theme = "frost-light";

    render(
      <ThemeProvider>
        <ThemeProbe />
      </ThemeProvider>
    );

    expect(screen.getByTestId("probe-theme")).toHaveTextContent("frost-light");
  });

  it("ignores corrupted persisted values", () => {
    window.localStorage.setItem("auraspend-theme", "rainbow-mode");

    render(
      <ThemeProvider>
        <ThemeProbe />
      </ThemeProvider>
    );

    expect(screen.getByTestId("probe-theme")).toHaveTextContent("aurora-sage");
  });
});
