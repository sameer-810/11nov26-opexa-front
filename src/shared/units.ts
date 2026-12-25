import { useEffect, useState } from 'react';
import { api, cached } from './api/apiClient';

export type Unit = {
  id: string; code: string; name: string; dimension: string; description: string; isSystem: boolean; isActive: boolean;
  factorToBase: number | null; conversionConfigured: boolean; baseUnit: string; conversionFactor: number | null;
};

// The company's unit catalogue, shared by every screen that asks for a unit. Loaded once, refreshed after a change
// in Unit management and whenever it is older than a minute, so a new unit shows up without touching any screen.
let cache: Unit[] = [];
let at = 0;
let pending: Promise<Unit[]> | null = null;
const listeners = new Set<(u: Unit[]) => void>();

export function loadUnits(force = false): Promise<Unit[]> {
  if (!force && at && Date.now() - at < 60_000) return Promise.resolve(cache);
  // The catalogue last seen on this device is used at once; the server's copy replaces it when it arrives.
  pending ??= cached(() => api<Unit[]>('/units'), (u) => { cache = u; listeners.forEach((f) => f(u)); })
    .then((u) => { at = Date.now(); return u; })
    .finally(() => { pending = null; });
  return pending;
}
export const refreshUnits = () => loadUnits(true).catch(() => cache);

// Active units only: what a new record may use.
export function useUnits(): Unit[] {
  const [units, setUnits] = useState(cache);
  useEffect(() => {
    listeners.add(setUnits);
    loadUnits().then(setUnits).catch(() => undefined);
    return () => { listeners.delete(setUnits); };
  }, []);
  return units;
}

export const sameUnit = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
export const findUnit = (units: Unit[], text: string) => units.find((u) => sameUnit(u.code, text));
// Two units the catalogue can convert between: both set up, in one category. The server does the arithmetic.
export function convertsTo(units: Unit[], from: string, to: string) {
  const a = findUnit(units, from); const b = findUnit(units, to);
  return !!a && !!b && a !== b && a.dimension === b.dimension && a.factorToBase != null && b.factorToBase != null;
}
export const titleCase = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
// Codes to offer, plus the one a saved record already carries (it may be switched off or older than the catalogue).
export const unitCodes = (units: Unit[], current = '') => (current && !findUnit(units, current) ? [...units.map((u) => u.code), current] : units.map((u) => u.code));
