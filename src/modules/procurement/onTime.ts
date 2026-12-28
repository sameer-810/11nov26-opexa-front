import { useEffect, useState } from 'react';
import { vendorApi } from '../vendor/api/vendorApi';

export type OnTime = { good: number; of: number; pct: number };

// How many past deliveries of each supplier came on time. Empty when nothing is known, so pages work without it.
export function useOnTime(): Record<string, OnTime | undefined> {
  const [known, setKnown] = useState<Record<string, OnTime>>({});
  useEffect(() => {
    vendorApi.ranking().then((r) => setKnown(Object.fromEntries(r.vendors.filter((v) => v.onTimeChecked > 0 && v.onTimePct !== null)
      .map((v) => [v.vendorId, { good: Math.round(((v.onTimePct ?? 0) * v.onTimeChecked) / 100), of: v.onTimeChecked, pct: v.onTimePct ?? 0 }])))).catch(() => undefined);
  }, []);
  return known;
}
