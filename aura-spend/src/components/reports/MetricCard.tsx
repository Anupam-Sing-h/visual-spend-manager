import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

interface MetricCardProps {
  /** Small caps label above the value. */
  label: string;
  /** Pre-formatted value (callers own currency/percent formatting + I16). */
  value: string;
  /** Optional status/accent class for the value (KPI_STATUS_CLASS family). */
  valueClass?: string;
  /** Secondary line under the value. */
  detail?: ReactNode;
  /** Accessible name when a testid isn't enough. */
  ariaLabel?: string;
  testId?: string;
}

/**
 * Flat metric tile (Screen 10 KPI pair · material rules §2.1: solid card,
 * hairline border, zero blur). Values render tabular (I16).
 */
export function MetricCard({
  label,
  value,
  valueClass,
  detail,
  ariaLabel,
  testId,
}: MetricCardProps) {
  return (
    <section
      aria-label={ariaLabel ?? label}
      data-testid={testId}
      className="min-w-0 flex-1 rounded-card border border-hairline bg-card p-card-padding"
    >
      <h3 className="text-label uppercase text-text-secondary truncate">{label}</h3>
      <p
        data-testid={testId ? `${testId}-value` : undefined}
        className={cn("mt-1 text-[17px] sm:text-currency font-semibold tabular currency-sensitive truncate text-text-primary", valueClass)}
      >
        {value}
      </p>
      {detail !== undefined ? (
        <div className="mt-1 text-[12px] sm:text-body text-text-secondary" data-testid={testId ? `${testId}-detail` : undefined}>
          {detail}
        </div>
      ) : null}
    </section>
  );
}
