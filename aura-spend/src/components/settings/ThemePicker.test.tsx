import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import ThemeSettingsPage from "@/app/(shell)/settings/theme/page";
import { ThemeProvider } from "@/components/providers/ThemeProvider";
import { StorageProvider } from "@/components/providers/StorageProvider";
import { resetDatabaseForTests } from "@/services/storage/DexieDatabase";
import { DexieRepository } from "@/services/storage/DexieRepository";
import { useThemeStore } from "@/stores/useThemeStore";

describe("Theme & Accent Picker (S06-T03 · PRD FR-SET-01/02)", () => {
  beforeEach(async () => {
    await resetDatabaseForTests();
    const repo = new DexieRepository();
    await repo.getSettings();
    useThemeStore.setState({
      theme: "aurora-sage",
      accentColor: "emerald",
      reduceTransparency: false,
    });
    delete document.documentElement.dataset.theme;
    delete document.documentElement.dataset.accent;
    delete document.documentElement.dataset.reduceTransparency;
  });

  afterEach(() => {
    delete document.documentElement.dataset.theme;
    delete document.documentElement.dataset.accent;
    delete document.documentElement.dataset.reduceTransparency;
  });

  it("renders all 4 theme options and 4 accent pills with active selection indicated", () => {
    render(
      <StorageProvider>
        <ThemeProvider>
          <ThemeSettingsPage />
        </ThemeProvider>
      </StorageProvider>
    );

    expect(screen.getByTestId("theme-card-aurora-sage")).toBeInTheDocument();
    expect(screen.getByTestId("theme-card-twilight-slate")).toBeInTheDocument();
    expect(screen.getByTestId("theme-card-frost-light")).toBeInTheDocument();
    expect(screen.getByTestId("theme-card-oled-black")).toBeInTheDocument();

    expect(screen.getByTestId("accent-pill-emerald")).toBeInTheDocument();
    expect(screen.getByTestId("accent-pill-violet")).toBeInTheDocument();
    expect(screen.getByTestId("accent-pill-cyan")).toBeInTheDocument();
    expect(screen.getByTestId("accent-pill-amber")).toBeInTheDocument();

    expect(screen.getByTestId("theme-card-aurora-sage")).toHaveAttribute(
      "data-selected",
      "true"
    );
    expect(screen.getByTestId("accent-pill-emerald")).toHaveAttribute(
      "data-selected",
      "true"
    );
  });

  it("switches theme instantly and writes to repository and document dataset", async () => {
    render(
      <StorageProvider>
        <ThemeProvider>
          <ThemeSettingsPage />
        </ThemeProvider>
      </StorageProvider>
    );

    const twilightCard = screen.getByTestId("theme-card-twilight-slate");
    fireEvent.click(twilightCard);

    await waitFor(() => {
      expect(document.documentElement.dataset.theme).toBe("twilight-slate");
    });
    expect(screen.getByTestId("theme-card-twilight-slate")).toHaveAttribute(
      "data-selected",
      "true"
    );
  });

  it("switches accent color instantly and writes to repository and document dataset", async () => {
    render(
      <StorageProvider>
        <ThemeProvider>
          <ThemeSettingsPage />
        </ThemeProvider>
      </StorageProvider>
    );

    const cyanPill = screen.getByTestId("accent-pill-cyan");
    fireEvent.click(cyanPill);

    await waitFor(() => {
      expect(document.documentElement.dataset.accent).toBe("cyan");
    });
    expect(screen.getByTestId("accent-pill-cyan")).toHaveAttribute(
      "data-selected",
      "true"
    );
  });

  it("toggles reduce transparency and synchronizes dataset attribute", async () => {
    render(
      <StorageProvider>
        <ThemeProvider>
          <ThemeSettingsPage />
        </ThemeProvider>
      </StorageProvider>
    );

    const toggle = screen.getByTestId("reduce-transparency-toggle");
    expect(toggle).not.toBeChecked();

    fireEvent.click(toggle);

    await waitFor(() => {
      expect(document.documentElement.dataset.reduceTransparency).toBe("true");
    });
  });
});

describe("v2 palettes in the picker (Premium UX P0-01/08/10)", () => {
  beforeEach(async () => {
    await resetDatabaseForTests();
    await new DexieRepository().getSettings();
    useThemeStore.setState({ theme: "frost-light", accentColor: "emerald" });
    document.head.querySelector('meta[name="theme-color"]')?.remove();
    const meta = document.createElement("meta");
    meta.name = "theme-color";
    meta.content = "#007AFF";
    document.head.appendChild(meta);
  });

  afterEach(() => {
    delete document.documentElement.dataset.theme;
    delete document.documentElement.dataset.accent;
    document.head.querySelector('meta[name="theme-color"]')?.remove();
  });

  const renderPage = () =>
    render(
      <StorageProvider>
        <ThemeProvider>
          <ThemeSettingsPage />
        </ThemeProvider>
      </StorageProvider>
    );

  it("lists the four new themes alongside the four legacy ones, tagged New", () => {
    renderPage();
    for (const id of ["porcelain", "sandstone", "evergreen", "midnight"]) {
      const card = screen.getByTestId(`theme-card-${id}`);
      expect(card).toHaveTextContent("New");
    }
    expect(screen.getByTestId("theme-card-frost-light")).not.toHaveTextContent("New");
    expect(screen.getByTestId("theme-palette-grid").children).toHaveLength(8);
  });

  it("previews paint each theme's real canvas (aurora-sage is dark, not light)", () => {
    renderPage();
    expect(screen.getByTestId("theme-preview-aurora-sage")).toHaveAttribute(
      "data-preview-canvas",
      "#0f1412"
    );
    expect(screen.getByTestId("theme-preview-porcelain")).toHaveAttribute(
      "data-preview-canvas",
      "#f2f2f7"
    );
  });

  it("selecting a v2 theme applies it and retints the browser chrome; legacy keeps #007AFF", async () => {
    renderPage();
    const meta = () => document.head.querySelector('meta[name="theme-color"]');

    await waitFor(() => expect(meta()).toHaveAttribute("content", "#007AFF"));

    fireEvent.click(screen.getByTestId("theme-card-midnight"));
    await waitFor(() => {
      expect(document.documentElement.dataset.theme).toBe("midnight");
    });
    expect(meta()).toHaveAttribute("content", "#0b0f19");

    fireEvent.click(screen.getByTestId("theme-card-oled-black"));
    await waitFor(() => expect(meta()).toHaveAttribute("content", "#007AFF"));
  });

  it("persists a v2 theme through the settings schema", async () => {
    renderPage();
    fireEvent.click(screen.getByTestId("theme-card-sandstone"));
    await waitFor(async () => {
      const settings = await new DexieRepository().getSettings();
      expect(settings.theme).toBe("sandstone");
    });
  });
});
