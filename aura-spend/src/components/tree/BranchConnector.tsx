"use client";

import type { Connector } from "./layout";
import { connectorPath } from "./layout";

interface BranchConnectorProps {
  connector: Connector;
  /** Selected node or an ancestor-of-selected edge lights up accent. */
  active?: boolean;
  /** Spotlight mode (P2-06): off-path edges rest dimmed. */
  dimmed?: boolean;
}

/**
 * SVG bezier branch (stitch screen-8): 1.5px hairline spline, switching to
 * the 2px accent stroke when it belongs to the active lineage. Purely
 * presentational — pointer-events none so taps pass through to nodes.
 * Mounts with a sympathy fade (P2-06 entrances); stillness under reduced
 * motion via the shared chart-fade kill-switch.
 */
export function BranchConnector({ connector, active = false, dimmed = false }: BranchConnectorProps) {
  return (
    <path
      d={connectorPath(connector.from, connector.to)}
      fill="none"
      stroke={active ? "var(--accent-primary)" : "var(--hairline)"}
      strokeWidth={active ? 2 : 1.5}
      opacity={dimmed ? 0.3 : 1}
      pointerEvents="none"
      data-testid={`branch-${connector.id}`}
      className="chart-fade-in transition-opacity duration-200 motion-reduce:transition-none"
    />
  );
}
