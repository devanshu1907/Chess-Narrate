// Finished analyses, kept in the visitor's own browser (IndexedDB) so opening a game again is instant.
import { DEEP_DEPTH, QUICK_DEPTH } from './passes';

export interface Analysis {
  evalCache: Record<string, number>;
  bestMovesCache: Record<string, string>;
  gapCache: Record<string, number>;
}

// Part of every key. Change the engine or a depth, and old results are no longer used.
const VERSION = `stockfish-19-lite/${QUICK_DEPTH}-${DEEP_DEPTH}`;
const MAX_GAMES = 200;

export const gameKey = (startFen: string, moves: { san: string }[]) =>
  [VERSION, startFen, moves.map((m) => m.san).join(' ')].join('|');

const done = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

let database: Promise<IDBDatabase> | null = null;

function open() {
  if (!database) {
    const request = indexedDB.open('chess-narrate', 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('analyses').createIndex('savedAt', 'savedAt');
    };
    database = done(request);
    database.catch(() => { database = null; });
  }
  return database;
}

// Null if there is nothing saved, or the browser won't say within half a second. The game is then analysed as usual.
export async function loadAnalysis(key: string): Promise<Analysis | null> {
  const read = async () => {
    const db = await open();
    return (await done(db.transaction('analyses').objectStore('analyses').get(key))) ?? null;
  };
  const tooSlow = new Promise<null>((resolve) => setTimeout(() => resolve(null), 500));
  try {
    return await Promise.race([read(), tooSlow]);
  } catch {
    return null; // private browsing can block storage
  }
}

// Saves a finished analysis, and drops the oldest ones past the limit
export async function saveAnalysis(key: string, analysis: Analysis) {
  try {
    const db = await open();
    const store = db.transaction('analyses', 'readwrite').objectStore('analyses');
    await done(store.put({ ...analysis, savedAt: Date.now() }, key));
    const extra = (await done(store.count())) - MAX_GAMES;
    if (extra <= 0) return;
    const oldest = await done(store.index('savedAt').getAllKeys(null, extra));
    for (const old of oldest) store.delete(old);
  } catch (error) {
    console.warn('Could not save the analysis:', error);
  }
}
