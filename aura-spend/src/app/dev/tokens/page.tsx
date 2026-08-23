"use client";

import { useTheme } from "@/components/providers/ThemeProvider";
import { THEMES } from "@/components/providers/ThemeProvider";

const THEME_LABELS: Record<string, string> = {
  "aurora-sage": "Aurora Sage (default)",
  "twilight-slate": "Twilight Slate",
  "frost-light": "Frost Light",
  "oled-black": "OLED Black",
};

/**
 * S01-T02 visual fixture (kept permanently): manual theme switching,
 * tabular-numerals alignment scratch, and glass material preview.
 * Also the evidence target for theme E2E captures.
 */
export default function DevTokensPage() {
  const { theme, setTheme } = useTheme();

  return (
    <main
      data-testid="dev-tokens"
      className="min-h-screen p-container-margin pb-24"
    >
      <h1 className="text-headline text-text-primary">Design Tokens Fixture</h1>
      <p className="mt-stack-gap max-w-md text-body text-text-secondary">
        S01-T02 fixture: toggle all four palettes via{" "}
        <code className="text-accent">data-theme</code>; verify tabular numeral
        alignment and Liquid Glass material variables.
      </p>

      <section aria-label="Theme switcher" className="mt-section-margin">
        <h2 className="text-label uppercase text-text-secondary">Themes</h2>
        <div className="mt-stack-gap flex flex-wrap gap-3">
          {THEMES.map((name) => (
            <button
              key={name}
              type="button"
              data-testid={`theme-toggle-${name}`}
              data-active={theme === name || undefined}
              onClick={() => setTheme(name)}
              className="min-h-11 rounded-card border border-hairline px-4 py-2 text-body text-text-primary transition-colors data-[active]:border-accent data-[active]:text-accent"
            >
              {THEME_LABELS[name]}
            </button>
          ))}
        </div>
        <p className="mt-stack-gap text-body text-text-secondary">
          Active: <span data-testid="active-theme">{theme}</span>
        </p>
      </section>

      <section aria-label="Tabular numerals scratch" className="mt-section-margin">
        <h2 className="text-label uppercase text-text-secondary">
          .tabular alignment scratch
        </h2>
        <div className="mt-stack-gap w-full max-w-sm rounded-card bg-card p-card-padding">
          {[
            ["Coffee", 650],
            ["Groceries", 12499],
            ["Rent", 185000],
            ["Transit", 275],
          ].map(([label, cents]) => (
            <div key={label} className="flex justify-between py-1">
              <span className="text-body text-text-primary">{label}</span>
              <span
                data-testid={`tabular-amount-${String(label).toLowerCase()}`}
                className="tabular text-currency text-text-primary"
              >
                {(Number(cents) / 100).toFixed(2)}
              </span>
            </div>
          ))}
          <div className="border-t border-hairline pt-1 flex justify-between">
            <span className="text-title">Aligned decimals ↑</span>
            <span className="tabular text-currency text-accent">198424</span>
          </div>
        </div>
      </section>

      <section aria-label="Material preview" className="mt-section-margin">
        <h2 className="text-label uppercase text-text-secondary">Materials</h2>
        <div
          data-testid="glass-preview"
          className="glass-material specular-top relative mt-stack-gap w-full max-w-sm rounded-sheet p-card-padding"
        >
          <p className="text-title text-text-primary">Liquid Glass surface</p>
          <p className="text-body text-text-secondary">
            backdrop blur + saturation from tokens
          </p>
        </div>
        <div className="mt-stack-gap w-full max-w-sm rounded-card border border-hairline bg-card p-card-padding">
          <p className="text-title">Flat content surface</p>
          <p className="text-body text-text-secondary">
            solid fill + 1px hairline, zero blur
          </p>
        </div>
      </section>
    </main>
  );
}

