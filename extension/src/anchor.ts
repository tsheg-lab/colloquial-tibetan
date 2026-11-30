/**
 * Choosing where a popover should point: pure geometry, no DOM, unit-tested.
 *
 * A selection can have thousands of client rects, most of them outside the viewport (a long
 * paragraph triple-clicked half way down the page, Ctrl+A on a long page). The popover must
 * anchor to a part of the selection that is actually visible.
 */
export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface Size {
  width: number;
  height: number;
}

/** `box` cut to the viewport, or null if nothing of it is visible (or it is empty). */
export function clipToViewport(box: Box, vp: Size): Box | null {
  const left = Math.max(0, box.left);
  const top = Math.max(0, box.top);
  const right = Math.min(vp.width, box.right);
  const bottom = Math.min(vp.height, box.bottom);
  if (right < left || bottom < top) return null;
  if (box.bottom - box.top <= 0 && box.right - box.left <= 0) return null;
  // A box that only touches the edge (zero visible area) does not count as visible.
  if (right - left <= 0 && box.right - box.left > 0) return null;
  if (bottom - top <= 0 && box.bottom - box.top > 0) return null;
  return { left, top, right, bottom };
}

/**
 * The visible rect to anchor to. Rects much taller than half the viewport are element boxes
 * (a whole table cell, say) rather than lines of text, so line-sized rects are preferred.
 * With a pointer position (`point`, from the mouse-up) the visible rect nearest to it wins;
 * without one (keyboard selection) the first visible rect in reading order wins.
 * Returns null when no part of the selection is visible.
 */
export function pickAnchor(
  rects: ArrayLike<Box>,
  vp: Size,
  point?: { x: number; y: number },
): Box | null {
  let best: Box | null = null;
  let bestScore = Infinity;
  let any: Box | null = null;
  for (let i = 0; i < rects.length; i++) {
    const r = rects[i] as Box;
    const c = clipToViewport(r, vp);
    if (!c) continue;
    any ??= c;
    if (r.bottom - r.top > vp.height * 0.5) continue;
    if (!point) return c; // first line-sized visible rect
    const dy = point.y < c.top ? c.top - point.y : point.y > c.bottom ? point.y - c.bottom : 0;
    const dx = point.x < c.left ? c.left - point.x : point.x > c.right ? point.x - c.right : 0;
    const score = dy * 1000 + dx;
    if (score < bestScore) {
      bestScore = score;
      best = c;
    }
  }
  return best ?? any;
}
