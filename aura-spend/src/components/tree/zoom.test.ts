import { describe, expect, it } from "vitest";
import {
  DEFAULT_ZOOM_INDEX,
  PINCH_MAX,
  PINCH_MIN,
  ZOOM_STEPS,
  clampRenderScale,
  nearestZoomStepIndex,
  zoomAtPoint,
} from "./zoom";

/**
 * P2-06 · D11 pinch-zoom math — pure focal-stable steps, clamp ownership,
 * and step parity. The component choreography (two-pointer Map, capture)
 * is covered in LinearTreeGraph.test.tsx; jsdom cannot do real gestures.
 */

describe("zoom steps (D11)", () => {
  it("steps span the clamp bounds with 0.75× reachable by button", () => {
    expect([...ZOOM_STEPS]).toEqual([0.5, 0.75, 1, 1.25, 1.5]);
    expect(ZOOM_STEPS[DEFAULT_ZOOM_INDEX]).toBe(0.75);
    expect(ZOOM_STEPS[0]).toBe(PINCH_MIN);
    expect(ZOOM_STEPS[ZOOM_STEPS.length - 1]).toBe(PINCH_MAX);
  });

  it("nearest-step snaps with ties-up", () => {
    expect(nearestZoomStepIndex(0.75)).toBe(1);
    expect(nearestZoomStepIndex(1.24)).toBe(3);
    expect(nearestZoomStepIndex(0.6)).toBe(0);
    expect(nearestZoomStepIndex(0.625)).toBe(1);
  });
});

describe("clampRenderScale — the product owns the clamp", () => {
  it("holds the D11 bounds on the final product", () => {
    // fit(0.5) × step(0.5) × pinch(0.5) must never void the hit-zone floor.
    expect(clampRenderScale(0.5 * 0.5 * 0.5)).toBe(0.5);
    expect(clampRenderScale(1 * 1.5 * 1.5)).toBe(1.5);
    expect(clampRenderScale(1)).toBe(1);
  });

  it("non-finite input falls back to 1×", () => {
    expect(clampRenderScale(NaN)).toBe(1);
    expect(clampRenderScale(Infinity)).toBe(1);
  });
});

describe("zoomAtPoint — focal stability (origin-top-left)", () => {
  it("keeps the content under the focal point fixed", () => {
    const pan = { x: -40, y: -20 };
    const focal = { x: 160, y: 200 };
    const next = zoomAtPoint({ scale: 1, pan, focal, factor: 2 });
    expect(next.scale).toBe(1.5); // clamped product
    // The content point under the fingers reprojects to the same screen px.
    const content = {
      x: (focal.x - pan.x) / 1,
      y: (focal.y - pan.y) / 1,
    };
    expect(next.pan.x + content.x * next.scale).toBeCloseTo(focal.x, 9);
    expect(next.pan.y + content.y * next.scale).toBeCloseTo(focal.y, 9);
  });

  it("applies the exact pan translation", () => {
    const next = zoomAtPoint({
      scale: 1,
      pan: { x: 0, y: 0 },
      focal: { x: 100, y: 50 },
      factor: 1.25,
    });
    expect(next.scale).toBe(1.25);
    expect(next.pan).toEqual({ x: 100 - 100 * 1.25, y: 50 - 50 * 1.25 });
  });

  it("non-positive and NaN factors are no-ops", () => {
    const args = {
      scale: 1,
      pan: { x: 5, y: 5 },
      focal: { x: 5, y: 5 },
    };
    expect(zoomAtPoint({ ...args, factor: 0 })).toEqual({
      scale: 1,
      pan: args.pan,
    });
    expect(zoomAtPoint({ ...args, factor: -2 })).toEqual({
      scale: 1,
      pan: args.pan,
    });
    expect(zoomAtPoint({ ...args, factor: NaN })).toEqual({
      scale: 1,
      pan: args.pan,
    });
  });

  it("repeated small factors stay bounded (no drift)", () => {
    let scale = 1;
    let pan = { x: 0, y: 0 };
    const focal = { x: 195, y: 422 };
    for (let i = 0; i < 100; i++) {
      const next = zoomAtPoint({ scale, pan, focal, factor: 1.02 });
      scale = next.scale;
      pan = next.pan;
    }
    expect(scale).toBe(PINCH_MAX);
    expect(pan.x).toBeCloseTo(focal.x - focal.x * PINCH_MAX, 6);
  });
});
