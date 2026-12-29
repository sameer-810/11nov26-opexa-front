import { useEffect, useState } from 'react';

// The value, once it has stopped changing for `ms` (e.g. search-as-you-type).
export function useDebouncedValue<T>(value: T, ms: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return settled;
}

// What a search box asks the server for: the typed text once typing has stopped (300 ms), trimmed. An emptied box
// counts at once, so the full list comes back without waiting.
export function useSearchText(typed: string): string {
  const text = typed.trim();
  const [settled, setSettled] = useState(text);
  useEffect(() => {
    if (!text) { setSettled(''); return undefined; }
    const t = setTimeout(() => setSettled(text), 300);
    return () => clearTimeout(t);
  }, [text]);
  return text ? settled : '';
}
