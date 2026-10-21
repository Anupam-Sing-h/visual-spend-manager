import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  GAUGE_CONSTANTS,
  GaugeArc,
  gaugeGeometry,
  gaugePoint,
  gaugeStatus,
} from "./GaugeArc";

/**
 * S05-T03 — golden arc endpoints at 0/75/100/150%, geometric tick
 * verification, shared-ladder status classes, clamp honesty (arc at 100%,
 * label true), and the reduced-motion stance (static paint, no animation).
 */

const { CX, CY, RADIUS, TICK_INNER, TICK_OUTER, START_DEG, SWEEP_DEG } =
  GAUGE_CONSTANTS;

function angleAt(ratio: number): number {
  return START_DEG + ratio * SWEEP_DEG;
}

describe("gaugeGeometry golden endpoints (S05-T03)", () => {
  it("0% → empty value arc", () => {
    expect(gaugeGeometry(0).valuePath).toBe("");
  });

  it("75% → endpoint at 337.5°, largeArc=1 (202.5° sweep)", () => {
    const d = gaugeGeometry(0.75).valuePath;
    const end = gaugePoint(angleAt(0.75), RADIUS);
    expect(end.x).toBeCloseTo(CX + RADIUS * Math.cos((337.5 * Math.PI) / 180), 6);
    expect(end.y).toBeCloseTo(CY + RADIUS * Math.sin((337.5 * Math.PI) / 180), 6);
    expect(d).toContain("A 70 70 0 1 1");
    const nums = d.match(/-?\d+(?:\.\d+)?/g)!.map(Number);
    expect(nums[0]).toBeCloseTo(CX - RADIUS * Math.SQRT1_2, 6);
    expect(nums[1]).toBeCloseTo(CY + RADIUS * Math.SQRT1_2, 6);
  });

  it("100% → endpoint at 45° (full 270° sweep)", () => {
    const end = gaugePoint(angleAt(1), RADIUS);
    expect(end.x).toBeCloseTo(CX + RADIUS * Math.SQRT1_2, 6);
    expect(end.y).toBeCloseTo(CY + RADIUS * Math.SQRT1_2, 6);
    expect(gaugeGeometry(1).valuePath).toContain("A 70 70 0 1 1");
  });

  it("150% clamps the arc to the exact 100% path", () => {
    expect(gaugeGeometry(1.5).valuePath).toBe(gaugeGeometry(1).valuePath);
    expect(gaugeGeometry(1.5).clampedRatio).toBe(1);
  });
});

describe("gauge ticks (S05-T03)", () => {
  it("75%/100% ticks sit at 337.5° and 45° spanning inner→outer radius", () => {
    const geo = gaugeGeometry(0.5);
    for (const [tick, ratio] of [
      [geo.tick75, 0.75],
      [geo.tick100, 1],
    ] as const) {
      const angle = angleAt(ratio);
      expect(tick.from.x).toBeCloseTo(CX + TICK_INNER * Math.cos((angle * Math.PI) / 180), 6);
      expect(tick.from.y).toBeCloseTo(CY + TICK_INNER * Math.sin((angle * Math.PI) / 180), 6);
      expect(tick.to.x).toBeCloseTo(CX + TICK_OUTER * Math.cos((angle * Math.PI) / 180), 6);
      expect(tick.to.y).toBeCloseTo(CY + TICK_OUTER * Math.sin((angle * Math.PI) / 180), 6);
    }
  });
});

describe("gaugeStatus (S05-T03)", () => {
  it("crossings match the shared KPI ladder (label-rounded boundary)", () => {
    // ratio → round(ratio·100) feeds the shared ladder; 0.74 rounds to 74 (ok),
    // 0.75 is the exact amber boundary, 1.0 the coral one.
    expect(gaugeStatus(0.74)).toBe("ok");
    expect(gaugeStatus(0.75)).toBe("warn");
    expect(gaugeStatus(0.99)).toBe("warn"); // 0.999 rounds to the coral boundary
    expect(gaugeStatus(1)).toBe("limit");
    expect(gaugeStatus(1.00001)).toBe("over");
    expect(gaugeStatus(0.99999)).toBe("warn");
    expect(gaugeStatus(1.5)).toBe("over");
  });
});

describe("GaugeArc component (S05-T03)", () => {
  it("renders track, value arc and both threshold ticks with token colors", () => {
    render(<GaugeArc ratio={0.8} label="80%" ariaLabel="Burn gauge" />);
    expect(screen.getByTestId("gauge-arc-track")).toHaveAttribute(
      "d",
      gaugeGeometry(0.8).trackPath
    );
    expect(screen.getByTestId("gauge-arc-value")).toHaveAttribute(
      "d",
      gaugeGeometry(0.8).valuePath
    );
    const tick75 = screen.getByTestId("gauge-arc-tick-75");
    expect(tick75.getAttribute("stroke")).toBe("var(--tint-amber-fg)");
    expect(Number(tick75.getAttribute("x1"))).toBeCloseTo(
      gaugeGeometry(0.5).tick75.from.x,
      6
    );
    expect(screen.getByTestId("gauge-arc-tick-100").getAttribute("stroke")).toBe(
      "var(--tint-coral-fg)"
    );
  });

  it("over-budget: arc clamps visually while label keeps the TRUE value", () => {
    render(<GaugeArc ratio={1.5} label="150%" ariaLabel="Burn gauge" />);
    expect(screen.getByTestId("gauge-arc-value")).toHaveAttribute(
      "d",
      gaugeGeometry(1).valuePath
    );
    expect(screen.getByTestId("gauge-arc-label")).toHaveTextContent("150%");
  });

  it("status classes apply at the crossings (amber ≥75%, coral ≥100%)", () => {
    const { container: c50, unmount: u50 } = render(
      <GaugeArc ratio={0.5} label="50%" ariaLabel="g" />
    );
    expect(screen.getByTestId("gauge-arc-value").getAttribute("class")).toContain(
      "text-text-primary"
    );
    u50();

    const { container: c80, unmount: u80 } = render(
      <GaugeArc ratio={0.8} label="80%" ariaLabel="g" />
    );
    expect(screen.getByTestId("gauge-arc-value").getAttribute("class")).toContain("text-amber");
    u80();

    render(<GaugeArc ratio={1.2} label="120%" ariaLabel="g" />);
    expect(screen.getByTestId("gauge-arc-value").getAttribute("class")).toContain("text-coral");
    expect(c50).toBeDefined();
    expect(c80).toBeDefined();
  });

  it("0% renders track + ticks only (no value arc element)", () => {
    render(<GaugeArc ratio={0} label="0%" ariaLabel="g" />);
    expect(screen.queryByTestId("gauge-arc-value")).not.toBeInTheDocument();
    expect(screen.getByTestId("gauge-arc-track")).toBeInTheDocument();
  });

  it("static paint: no animation/transition attributes (reduced-motion safe)", () => {
    render(<GaugeArc ratio={0.6} label="60%" ariaLabel="g" />);
    for (const id of ["gauge-arc", "gauge-arc-value", "gauge-arc-track"]) {
      const el = screen.getByTestId(id);
      expect(el.getAttribute("style") ?? "").not.toMatch(/animation/);
      expect(el.getAttribute("class") ?? "").not.toMatch(/animate-/);
    }
  });

  it("exposes role=img + accessible name", () => {
    render(<GaugeArc ratio={0.4} label="40%" ariaLabel="Projected burn vs cap" />);
    const svg = screen.getByTestId("gauge-arc");
    expect(svg).toHaveAttribute("role", "img");
    expect(svg).toHaveAttribute("aria-label", "Projected burn vs cap");
  });
});
