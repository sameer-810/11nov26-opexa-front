type Nav = { push?: unknown; goBack: () => void; canGoBack: () => boolean; setParams: unknown };

// A row of a sheet opens the record's own page: the same screen, pushed with the record's id in `open`, so the browser's
// Back button, a refresh and a link all work. show(id) opens it; hide() goes back to the sheet.
export function useRowPage(navigation: object, route: { name: string; params?: object }) {
  const nav = navigation as Nav;
  const params = route.params as { open?: string } | undefined;
  return {
    open: params?.open ?? '',
    show: (id: string) => (nav.push as (name: string, p: object) => void)(route.name, { ...params, open: id }),
    hide: () => (nav.canGoBack() ? nav.goBack() : (nav.setParams as (p: object) => void)({ open: undefined })),
  };
}
