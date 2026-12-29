import { createContext, useContext, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';

// Excel and PDF sit with the page's other buttons beside its title. The list on the page knows the rows, so it hands
// its two actions to the page; a page with several lists keeps the buttons at each list.
export type HeaderTool = { id: string; testID?: string; excel: () => void; print: () => void };
type Tools = { count: number; add: (t: HeaderTool) => void; remove: (id: string) => void };
export const HeaderToolsContext = createContext<Tools | null>(null);

export function useHeaderToolsHost() {
  const [tools, setTools] = useState<HeaderTool[]>([]);
  const [actions] = useState(() => ({
    add: (t: HeaderTool) => setTools((all) => [...all.filter((x) => x.id !== t.id), t]),
    remove: (id: string) => setTools((all) => all.filter((x) => x.id !== id)),
  }));
  return { tools, context: { count: tools.length, ...actions } };
}

// Returns true when the page shows the buttons, so the list does not repeat them.
export function useHeaderTools(on: boolean, testID: string | undefined, excel: () => void, print: () => void) {
  const host = useContext(HeaderToolsContext);
  const id = useId();
  const now = useRef({ excel, print });
  useEffect(() => { now.current = { excel, print }; });
  const add = host?.add;
  const remove = host?.remove;
  // Before the page is drawn: the buttons never show at the list first and then jump beside the title.
  useLayoutEffect(() => {
    if (!on || !add || !remove) return undefined;
    add({ id, testID, excel: () => now.current.excel(), print: () => now.current.print() });
    return () => remove(id);
  }, [on, id, testID, add, remove]);
  return Boolean(host) && host?.count === 1;
}
