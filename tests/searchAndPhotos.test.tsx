import { act, fireEvent, render, renderHook, screen } from '@testing-library/react-native';
import { useCallback } from 'react';
import { ClientBox } from '../src/modules/client/ClientBox';
import { clientApi, type Client } from '../src/modules/client/clientApi';
import { useData } from '../src/modules/inventory/ui';
import { useSearchText } from '../src/shared/hooks/useDebouncedValue';
import { shrinkPhoto } from '../src/shared/shrinkPhoto';

const wait = (ms: number) => act(async () => { await jest.advanceTimersByTimeAsync(ms); });
beforeEach(() => jest.useFakeTimers());
afterEach(() => { jest.useRealTimers(); jest.restoreAllMocks(); });

test('a search box asks once typing has stopped; an emptied box counts at once and never brings the old search back', async () => {
  const h = await renderHook(({ q }: { q: string }) => useSearchText(q), { initialProps: { q: '' } });
  for (const q of ['c', 'ce', 'cement ']) { await h.rerender({ q }); await wait(80); expect(h.result.current).toBe(''); }
  await wait(300);
  expect(h.result.current).toBe('cement');
  await h.rerender({ q: '' });
  expect(h.result.current).toBe('');
  await h.rerender({ q: 'p' });
  expect(h.result.current).toBe('');
  await wait(300);
  expect(h.result.current).toBe('p');
});

test('the client box: typing "cement" makes one request', async () => {
  const list = jest.spyOn(clientApi, 'list').mockResolvedValue([]);
  const box = (name: string) => <ClientBox client={null} name={name} onChoose={jest.fn()} onType={jest.fn()} />;
  const v = await render(box(''));
  await wait(0);
  list.mockClear();
  for (const name of ['c', 'ce', 'cem', 'ceme', 'cemen', 'cement']) { await v.rerender(box(name)); await wait(80); }
  await wait(300); await wait(400);
  expect(list.mock.calls).toEqual([['cement']]);
});

test('the client box: a late answer to an earlier search is dropped', async () => {
  const c = (name: string) => ({ id: name, name, companyName: '' }) as unknown as Client;
  jest.spyOn(clientApi, 'list').mockImplementation((q) => new Promise((ok) => { setTimeout(() => ok([c(`found-${q}`)]), q === 'ab' ? 2000 : 50); }));
  const box = (name: string) => <ClientBox client={null} name={name} onChoose={jest.fn()} onType={jest.fn()} />;
  const v = await render(box(''));
  await fireEvent.press(screen.getByTestId('pf-client-clear'));
  await v.rerender(box('ab')); await wait(300); await wait(100);
  await v.rerender(box('abc')); await wait(300); await wait(100);
  expect(screen.getByTestId('pf-client-found-abc')).toBeTruthy();
  await wait(3000);
  expect(screen.getByTestId('pf-client-found-abc')).toBeTruthy();
  expect(screen.queryByTestId('pf-client-found-ab')).toBeNull();
});

test('useData keeps the newest answer, whatever order they arrive in, and ignores a late failure', async () => {
  const ask = (q: string) => new Promise<string>((ok, no) => { setTimeout(() => (q === 'bad' ? no(new Error('x')) : ok(q)), q === 'new' ? 50 : 2000); });
  const h = await renderHook(({ q }: { q: string }) => useData(useCallback(() => ask(q), [q])), { initialProps: { q: 'old' } });
  await h.rerender({ q: 'bad' });
  await h.rerender({ q: 'new' });
  await wait(100);
  expect(h.result.current.data).toBe('new');
  await wait(3000);
  expect(h.result.current).toMatchObject({ data: 'new', error: '' });
});

describe('a photo is made smaller before it is sent', () => {
  const g = globalThis as unknown as Record<string, unknown>;
  const saved = { document: g.document, createImageBitmap: g.createImageBitmap };
  afterEach(() => { Object.assign(g, saved); if (!saved.document) delete g.document; if (!saved.createImageBitmap) delete g.createImageBitmap; });
  // Stands in for the browser's drawing; what the real browser makes of a camera photo was measured apart.
  const browser = (outBytes: number) => {
    const canvas = { width: 0, height: 0, getContext: () => ({ fillRect: jest.fn(), drawImage: jest.fn() }), toBlob: (done: (b: unknown) => void) => done(new Blob([new Uint8Array(outBytes)])) };
    g.document = { createElement: () => canvas };
    g.createImageBitmap = async () => ({ width: 4000, height: 3000, close: jest.fn() });
    return canvas;
  };
  const file = (size: number, type: string) => { const b = new Blob([]); Object.defineProperty(b, 'size', { value: size }); Object.defineProperty(b, 'type', { value: type }); return b; };

  test('a big camera photo becomes a JPEG of at most 2048 px', async () => {
    const canvas = browser(400_000);
    const sent = await shrinkPhoto({ name: 'IMG 1.png', file: file(4_000_000, 'image/png') });
    expect([canvas.width, canvas.height]).toEqual([2048, 1536]);
    expect(sent.name).toBe('IMG 1.jpg');
    expect(sent.file).toMatchObject({ name: 'IMG 1.jpg', size: 400_000, type: 'image/jpeg' }); // the server checks the file's own name
  });
  test('small photos, PDFs, phone-app files, and a photo that would not get smaller go as chosen', async () => {
    browser(5_000_000);
    for (const f of [file(100_000, 'image/jpeg'), file(4_000_000, 'application/pdf'), { uri: 'x', name: 'a.jpg', type: 'image/jpeg' }, file(4_000_000, 'image/jpeg')]) {
      const picked = { name: 'a', file: f as Blob };
      expect(await shrinkPhoto(picked)).toBe(picked);
    }
  });
  test('a photo the browser cannot open goes as chosen', async () => {
    browser(1);
    g.createImageBitmap = async () => { throw new Error('cannot decode'); };
    const picked = { name: 'a.jpg', file: file(4_000_000, 'image/jpeg') };
    expect(await shrinkPhoto(picked)).toBe(picked);
  });
});
