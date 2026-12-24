import { useLayoutEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { colors, radius } from '../designSystem';
import type { CellMenuProps } from './CellMenu';

const WIDTH = 230;
const HEIGHT = 300;
type Place = { left: number; top?: number; bottom?: number };

// Web: the list is drawn on top of the page, next to its cell, so a scrolling table or a rounded card cannot cut
// it off. It goes under the cell, or above it when there is no room below, and follows the cell when the page moves.
export function CellMenu({ anchorRef, testID, children }: CellMenuProps) {
  const [at, setAt] = useState<Place | null>(null);
  useLayoutEffect(() => {
    const el = anchorRef.current as Element | null;
    if (!el) return undefined;
    const place = () => {
      const r = el.getBoundingClientRect();
      const left = Math.max(4, Math.min(r.left, window.innerWidth - WIDTH - 4));
      setAt(r.bottom + HEIGHT > window.innerHeight && r.top > HEIGHT ? { left, bottom: window.innerHeight - r.top } : { left, top: r.bottom });
    };
    place();
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    return () => { window.removeEventListener('scroll', place, true); window.removeEventListener('resize', place); };
  }, [anchorRef]);
  if (!at) return null;
  return createPortal(
    // Pressing the mouse on the list does not take the focus from the cell, so the cell is still there for the click.
    <div data-testid={testID} onMouseDown={(e) => e.preventDefault()}
      style={{ position: 'fixed', ...at, display: 'flex', flexDirection: 'column', alignItems: 'stretch', width: WIDTH, maxHeight: HEIGHT, overflow: 'hidden', zIndex: 1000, boxSizing: 'border-box', border: `1px solid ${colors.border}`, borderRadius: radius.sm, backgroundColor: colors.surface, boxShadow: '0px 6px 20px rgba(15, 23, 42, 0.18)' }}>
      {children}
    </div>,
    document.body,
  );
}
