import { useEffect, useState } from 'react';
import { useSearchText } from '../../../shared/hooks/useDebouncedValue';
import { inventoryApi } from '../../inventory/api/inventoryApi';
import type { Material } from '../../inventory/types';

// The material master for the rows that pick from it. The server gives the first 500, so typed text is also
// searched there and what comes back is added to the list.
export function useMasterMaterials(needed: boolean, search: string): { materials: Material[]; add: (m: Material) => void } {
  const [known, setKnown] = useState<Record<string, Material>>({});
  const text = useSearchText(search);
  const q = text.length > 1 ? text : '';
  useEffect(() => {
    if (!needed) return;
    inventoryApi.materials(q ? { q } : {}).then((found) => setKnown((k) => ({ ...k, ...Object.fromEntries(found.map((m) => [m.id, m])) }))).catch(() => undefined);
  }, [needed, q]);
  const materials = Object.values(known).filter((m) => m.isActive && !m.mergedInto).sort((a, b) => a.name.localeCompare(b.name));
  return { materials, add: (m) => setKnown((k) => ({ ...k, [m.id]: m })) };
}
