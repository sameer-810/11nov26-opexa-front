import { useState } from 'react';
import { api, ApiError } from './apiClient';

// The most rows the server gives in one page.
const SIZE = 200;
type Answer<T> = T[] | { items: T[]; total: number };

// The newest rows of a long list. asked: how many pages the screen asked for; more: older rows are not here yet.
export type Pages<T> = { items: T[]; total: number; asked: number; more: boolean; problem?: string };
export const noRows = <T,>(asked = 1): Pages<T> => ({ items: [], total: 0, asked, more: false });

/**
 * Pages 1 to `asked` of a list, newest first, each row once. first: how many pages to read to begin with (2 where the
 * list used to show 300 rows). A server that does not know pages yet answers the plain list: that is then all there is.
 * When older pages fail, the newer ones are still shown.
 */
export async function listPages<T extends { id: string }>(path: string, asked = 1, first = 1): Promise<Pages<T>> {
  const page = (n: number) => api<Answer<T>>(`${path}${path.includes('?') ? '&' : '?'}page=${n}&limit=${SIZE}`);
  const newest = await page(1);
  if (Array.isArray(newest)) return { items: newest, total: newest.length, asked, more: false };
  const all = Math.ceil(newest.total / SIZE);
  const last = Math.min(asked + first - 1, all);
  const items = new Map(newest.items.map((r) => [r.id, r]));
  const older = await Promise.allSettled(Array.from({ length: Math.max(0, last - 1) }, (_, i) => page(i + 2)));
  for (const r of older) {
    // Nothing after a missing page: the list has no hole in it.
    if (r.status === 'rejected') return { items: [...items.values()], total: newest.total, asked, more: true, problem: r.reason instanceof ApiError ? r.reason.message : 'Something went wrong' };
    for (const row of Array.isArray(r.value) ? r.value : r.value.items) if (!items.has(row.id)) items.set(row.id, row);
  }
  return { items: [...items.values()], total: newest.total, asked, more: last < all };
}

// How many records there are, without reading them. keep: the same filter, for a server that answers the plain list.
export async function countOf<T>(path: string, keep: (r: T) => boolean): Promise<number> {
  const r = await api<Answer<T>>(`${path}${path.includes('?') ? '&' : '?'}page=1&limit=1`);
  return Array.isArray(r) ? r.filter(keep).length : r.total;
}

// The number of pages a screen asks for, and "See More". Another list (key: its filter) starts from the first again.
export function useMorePages(key = ''): [number, () => void] {
  const [want, setWant] = useState({ key, pages: 1 });
  const pages = want.key === key ? want.pages : 1;
  return [pages, () => setWant({ key, pages: pages + 1 })];
}
