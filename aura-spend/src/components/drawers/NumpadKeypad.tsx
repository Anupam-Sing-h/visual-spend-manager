"use client";

import { Delete } from "lucide-react";
import { cn } from "@/lib/cn";
import { useHapticFeedback } from "@/hooks/useHapticFeedback";
import { applyKeypadPress, type KeypadKey } from "./keypadInput";

const KEY_ROWS: KeypadKey[][] = [
  ["1", "2", "3"],
  ["4", "5", "6"],
  ["7", "8", "9"],
  [".", "0", "backspace"],
];

interface NumpadKeypadProps {
  display: string;
  onDisplayChange: (next: string) => void;
  /** Fired on rejected presses (constraint hit) so parents can shake. */
  onInvalidKey?: () => void;
  compact?: boolean;
}

/**
 * Flat 12-key numeric keypad (PRD FR-LOG-01 · stitch screen 4).
 *
 * Keys are ≥48pt tall (64px here — exceeds the 44pt floor). Every press
 * fires the Tier-1 tap pattern where the platform supports it (Android);
 * spring press feedback comes from the motion-driven button styles
 * (Tier 2 — always present). The display string is owned by the parent and
 * transformed ONLY through the pure input machine.
 */
export function NumpadKeypad({ display, onDisplayChange, onInvalidKey, compact = false }: NumpadKeypadProps) {
  const haptics = useHapticFeedback();

  function handleKey(key: KeypadKey) {
    const next = applyKeypadPress(display, key);
    if (next === display && key !== "backspace") {
      // Rejected press (constraint hit) → error pattern instead of silence.
      haptics.error();
      onInvalidKey?.();
      return;
    }
    haptics.tap();
    onDisplayChange(next);
  }

  return (
    <div
      role="group"
      aria-label="Amount keypad"
      data-testid="numpad"
      className={cn(
        "mx-auto grid w-full grid-cols-3",
        compact ? "max-w-[20rem] gap-1.5" : "max-w-sm gap-2"
      )}
    >
      {KEY_ROWS.flatMap((row) =>
        row.map((key) => {
          const isBackspace = key === "backspace";
          return (
            <button
              key={key}
              type="button"
              aria-label={isBackspace ? "Delete last digit" : key}
              data-testid={`key-${key}`}
              onClick={() => handleKey(key)}
              className={cn(
                "flex items-center justify-center rounded-xl border border-hairline bg-card text-currency font-medium tabular text-text-primary transition-colors active:bg-hairline",
                compact ? "h-14" : "h-16",
                isBackspace && "text-text-secondary"
              )}
            >
              {isBackspace ? (
                <Delete size={22} strokeWidth={1.5} aria-hidden="true" />
              ) : (
                key
              )}
            </button>
          );
        })
      )}
    </div>
  );
}
