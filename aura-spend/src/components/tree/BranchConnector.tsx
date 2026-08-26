"use client";

import type { Connector } from "./layout";
import { connectorPath } from "./layout";

interface BranchConnectorProps {
  connector: Connector;
  /** Selected node or an ancestor-of-selected edge lights up accent. */
  active?: boolean;
}

/**
 * SVG bezier branch (stitch screen-8): 1.5px hairline spline, switching to
 * the 2px accent stroke when it belongs to the active lineage. Purely
 * presentational — pointer-events none so taps pass through to nodes.
 */
export function BranchConnector({ connector, active = false }: BranchConnectorProps) {
  return (
    <path
      d={connectorPath(connector.from, connector.to)}
      fill="none"
      stroke={active ? "var(--accent-primary)" : "var(--hairline)"}
      strokeWidth={active ? 2 : 1.5}
      pointerEvents="none"
      data-testid={`branch-${connector.id}`}
    />
  );
}
