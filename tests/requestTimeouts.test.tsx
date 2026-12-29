// A server that never answers: nothing waits for good, and a change that may have arrived is not called failed.
import { api, apiBlob, clearApiMemory, setTokenHandlers } from '../src/shared/api/apiClient';
import { netStore } from '../src/shared/offline/connectivity';

const hang = jest.fn((url: string, init: { signal: AbortSignal }) => new Promise((_, reject) => {
  init.signal.addEventListener('abort', () => reject(new Error('aborted')));
}));

beforeEach(() => {
  jest.useFakeTimers();
  clearApiMemory();
  hang.mockClear();
  globalThis.fetch = hang as unknown as typeof fetch;
  setTokenHandlers({ getAccessToken: () => 't', refreshAccessToken: async () => 't' });
  netStore.set({ online: true });
});
afterEach(() => jest.useRealTimers());

async function after(ms: number, p: Promise<unknown>) {
  const seen: { error?: unknown } = {};
  p.catch((e) => { seen.error = e; });
  await jest.advanceTimersByTimeAsync(ms - 1000);
  expect(seen.error).toBeUndefined();
  await jest.advanceTimersByTimeAsync(2000);
  expect(hang).toHaveBeenCalledTimes(1); // never sent a second time
  return seen.error;
}

test('a read gives up after 30 seconds', async () => {
  expect(await after(30000, api('/slow'))).toMatchObject({ code: 'TIMEOUT' });
});

test('a change waits two minutes, then says it may be saved, and stays fit for the outbox', async () => {
  expect(await after(120000, api('/x', { method: 'POST', body: {} }))).toMatchObject({ code: 'NETWORK_ERROR', message: expect.stringContaining('may already be saved') });
  expect(netStore.get().online).toBe(true);
});

test('an upload is given five minutes', async () => {
  expect(await after(310000, api('/x', { method: 'POST', body: new FormData() }))).toMatchObject({ code: 'NETWORK_ERROR' });
});

test('a download is given five minutes', async () => {
  expect(await after(310000, apiBlob('/x.xlsx'))).toMatchObject({ code: 'TIMEOUT' });
});
