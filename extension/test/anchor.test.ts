import { describe, expect, it } from "vitest";
import { clipToViewport, pickAnchor, type Box } from "../src/anchor";
import { maxCardHeight, placeCard } from "../src/popover";

const vp = { width: 900, height: 700 };
const box = (left: number, top: number, right: number, bottom: number): Box => ({
  left,
  top,
  right,
  bottom,
});
const line = (top: number, left = 100, right = 400): Box => box(left, top, right, top + 24);

describe("clipToViewport", () => {
  it("keeps a visible box and cuts a partly visible one", () => {
    expect(clipToViewport(line(100), vp)).toEqual(line(100));
    expect(clipToViewport(box(-50, -10, 300, 20), vp)).toEqual(box(0, 0, 300, 20));
    expect(clipToViewport(box(800, 680, 1200, 900), vp)).toEqual(box(800, 680, 900, 700));
  });
  it("drops boxes that are outside or only touch the edge", () => {
    expect(clipToViewport(line(900), vp)).toBeNull();
    expect(clipToViewport(line(-100), vp)).toBeNull();
    expect(clipToViewport(box(950, 10, 1000, 30), vp)).toBeNull();
    expect(clipToViewport(box(100, 700, 400, 724), vp)).toBeNull();
    expect(clipToViewport(box(10, 10, 10, 10), vp)).toBeNull();
  });
});

describe("pickAnchor", () => {
  it("returns the first visible line for a keyboard selection", () => {
    const rects = [line(-500), line(-40), line(300), line(324), line(900)];
    expect(pickAnchor(rects, vp)).toEqual(line(300));
  });
  it("returns the visible line nearest to the pointer", () => {
    const rects = [line(100), line(300), line(500), line(2000)];
    expect(pickAnchor(rects, vp, { x: 200, y: 520 })).toEqual(line(500));
    expect(pickAnchor(rects, vp, { x: 200, y: 90 })).toEqual(line(100));
  });
  it("ignores lines far below the fold even if the pointer ends there", () => {
    expect(pickAnchor([line(1180), line(1204)], vp, { x: 10, y: 690 })).toBeNull();
  });
  it("prefers lines to huge element boxes, but uses them when nothing else is visible", () => {
    const huge = box(0, 0, 900, 600);
    expect(pickAnchor([huge, line(200)], vp)).toEqual(line(200));
    expect(pickAnchor([huge], vp)).toEqual(huge);
  });
  it("returns null when nothing is visible, and handles empty lists", () => {
    expect(pickAnchor([line(-300), line(1500)], vp)).toBeNull();
    expect(pickAnchor([], vp)).toBeNull();
  });
});

describe("placeCard: always inside the viewport", () => {
  const card = { width: 360, height: 300 };
  const inside = (p: { top: number; left: number }, c = card): boolean =>
    p.top >= 0 && p.left >= 0 && p.top + c.height <= vp.height && p.left + c.width <= vp.width;

  it("goes below the text when there is room", () => {
    expect(placeCard(line(100), card, vp)).toEqual({ top: 132, left: 100 });
  });
  it("goes above the text when there is no room below", () => {
    const p = placeCard(line(600), card, vp);
    expect(p.top).toBe(600 - 8 - 300);
    expect(inside(p)).toBe(true);
  });
  it("is pinned to the bottom edge when there is room neither above nor below", () => {
    const p = placeCard(box(100, 20, 400, 680), card, vp);
    expect(p).toEqual({ top: 700 - 8 - 300, left: 100 });
  });
  it("is clamped horizontally on both sides", () => {
    expect(placeCard(line(100, -200, 50), card, vp).left).toBe(8);
    expect(placeCard(line(100, 880, 899), card, vp).left).toBe(900 - 8 - 360);
  });
  it("stays inside for anchors anywhere, including far outside the viewport", () => {
    for (const top of [-2000, -100, 0, 150, 340, 399, 400, 560, 690, 700, 1180, 5000]) {
      for (const left of [-500, 0, 100, 700, 899, 1200]) {
        const a = box(left, top, left + 200, top + 24);
        expect(inside(placeCard(a, card, vp)), `${top},${left}`).toBe(true);
      }
    }
  });
  it("stays inside in a small viewport when the card is capped at 70% of the height", () => {
    const small = { width: 320, height: 240 };
    const h = maxCardHeight(small.height);
    expect(h).toBeLessThanOrEqual(small.height * 0.7);
    const p = placeCard(line(100), { width: 300, height: h }, small);
    expect(p.top).toBeGreaterThanOrEqual(8);
    expect(p.top + h).toBeLessThanOrEqual(small.height - 8);
  });
});

describe("maxCardHeight", () => {
  it("is 70% of the viewport, at most 520px", () => {
    expect(maxCardHeight(700)).toBeCloseTo(490, 5);
    expect(maxCardHeight(2000)).toBe(520);
    expect(maxCardHeight(100)).toBeCloseTo(70, 5);
  });
});
