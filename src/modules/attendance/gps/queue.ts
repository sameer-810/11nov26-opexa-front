// Location points waiting to be sent, kept in the browser's IndexedDB so they survive a reload or a lost connection.
// Where there is no IndexedDB (tests, some private windows) they are held in memory instead.
export type Point = {
  eventId: string;
  attendanceId: string;
  latitude: number;
  longitude: number;
  accuracy: number;
  capturedAt: string;
  speed: number | null;
  heading: number | null;
  sequence: number;
};
// One check-in this browser is recording for, or still has points to send for.
export type Track = { attendanceId: string; userId: string; sessionId?: string; startedAt: number; everySeconds?: number; ended?: boolean; pending?: boolean; clockOffset?: number };

type Rows = { points: Point; tracks: Track };
const KEY = { points: 'eventId', tracks: 'attendanceId' } as const;
const memory = { points: new Map<string, unknown>(), tracks: new Map<string, unknown>() };
let opening: Promise<IDBDatabase | null> | undefined;

function open() {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return (opening ??= new Promise<IDBDatabase | null>((resolve) => {
    const request = indexedDB.open('opexa-gps', 1);
    request.onupgradeneeded = () => { for (const [name, keyPath] of Object.entries(KEY)) request.result.createObjectStore(name, { keyPath }); };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
  }));
}

function run<T>(db: IDBDatabase, name: keyof Rows, mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest | void): Promise<T> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(name, mode);
    const request = work(tx.objectStore(name));
    tx.oncomplete = () => resolve((request ? request.result : undefined) as T);
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}

export const queue = {
  async put<N extends keyof Rows>(name: N, row: Rows[N]) {
    const db = await open();
    if (db) await run(db, name, 'readwrite', (s) => { s.put(row); });
    else memory[name].set((row as unknown as Record<string, string>)[KEY[name]], row);
  },
  async all<N extends keyof Rows>(name: N): Promise<Rows[N][]> {
    const db = await open();
    return db ? run<Rows[N][]>(db, name, 'readonly', (s) => s.getAll()) : ([...memory[name].values()] as Rows[N][]);
  },
  async remove(name: keyof Rows, keys: string[]) {
    const db = await open();
    if (db) await run(db, name, 'readwrite', (s) => { keys.forEach((k) => s.delete(k)); });
    else keys.forEach((k) => memory[name].delete(k));
  },
};
