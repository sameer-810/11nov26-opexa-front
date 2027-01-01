import { useLayoutEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { colors, radius } from '../designSystem';
import type { CellMenuProps } from './CellMenu';

const WIDTH = 230;
const HEIGHT = 300;
type Place = { left: number; top?: number; bottom?: number; max: number };

// Web: the list is drawn on top of the page, next to its cell, so a scrolling table or a rounded card cannot cut
// it off. It goes under the cell, or above it when there is no room below, and follows the cell when the page moves.
export function CellMenu({ anchorRef, testID, children, height }: CellMenuProps) {
  const [at, setAt] = useState<Place | null>(null);
  useLayoutEffect(() => {
    const el = anchorRef.current as Element | null;
    if (!el) return undefined;
    const place = () => {
      const r = el.getBoundingClientRect();
      const left = Math.max(4, Math.min(r.left, window.innerWidth - WIDTH - 4));
      const tall = height ?? HEIGHT;
      const below = window.innerHeight - r.bottom - 4;
      const above = r.top - 4;
      // A list of known height takes the roomier side when neither fits it, and is cut to that room.
      const up = height ? below < tall && above > below : r.bottom + tall > window.innerHeight && r.top > tall;
      const max = height ? Math.min(tall, up ? above : below) : tall;
      setAt(up ? { left, bottom: window.innerHeight - r.top, max } : { left, top: r.bottom, max });
    };
    place();
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    return () => { window.removeEventListener('scroll', place, true); window.removeEventListener('resize', place); };
  }, [anchorRef, height]);
  if (!at) return null;
  const { max, ...spot } = at;
  return createPortal(
    // Pressing the mouse on the list does not take the focus from the cell, so the cell is still there for the click.
    <div data-testid={testID} onMouseDown={(e) => e.preventDefault()}
      style={{ position: 'fixed', ...spot, display: 'flex', flexDirection: 'column', alignItems: 'stretch', width: WIDTH, maxHeight: max, overflowX: 'hidden', overflowY: height ? 'auto' : 'hidden', zIndex: 1000, boxSizing: 'border-box', border: `1px solid ${colors.border}`, borderRadius: radius.sm, backgroundColor: colors.surface, boxShadow: '0px 6px 20px rgba(15, 23, 42, 0.18)' }}>
      {children}
    </div>,
    document.body,
  );
}
