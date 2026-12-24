export type Rect = { x: number; y: number; width: number; height: number };
export type Size = { width: number; height: number };
export type Placement = { left: number; top: number; side: 'below' | 'above' };

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(v, Math.max(lo, hi)));

// Where a floating popup goes: right-aligned under the icon it belongs to, on the side (below or above) that has room,
// and never outside the screen. All numbers are in window coordinates, so it works the same on a phone and on the web.
export function placePopup(anchor: Rect, popup: Size, screen: Size, margin = 8, gap = 4): Placement {
  const spaceBelow = screen.height - (anchor.y + anchor.height) - gap - margin;
  const spaceAbove = anchor.y - gap - margin;
  const side: 'below' | 'above' = popup.height <= spaceBelow ? 'below' : popup.height <= spaceAbove ? 'above' : spaceBelow >= spaceAbove ? 'below' : 'above';
  const wanted = side === 'below' ? anchor.y + anchor.height + gap : anchor.y - gap - popup.height;
  return {
    side,
    top: clamp(wanted, margin, screen.height - popup.height - margin),
    left: clamp(anchor.x + anchor.width - popup.width, margin, screen.width - popup.width - margin),
  };
}
