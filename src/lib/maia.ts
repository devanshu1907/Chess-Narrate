import { report } from './events';

// Asks Maia for a move. It plays like a human of the chosen rating, mistakes included.
const NO_NEWS = 30_000; // without a move, or another piece of the network's file (about 1 MB)

export interface MaiaQuestion {
  id: number;
  rating: number;
  fens?: string[]; // the game so far, oldest first. Maia moves in the last one. Left out to only load the network.
}
export type MaiaAnswer =
  | { isArriving: true } // a piece of a network's file
  | { id: number; move?: string; failed?: boolean };

let worker: Worker | null = null;
let lastId = 0;

function ask(rating: number, fens?: string[]): Promise<string | undefined> {
  const id = ++lastId;
  const asked = (worker ??= new Worker(new URL('./maia.worker.ts', import.meta.url), { type: 'module' }));
  return new Promise((resolve, reject) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const finish = () => {
      clearTimeout(timer);
      asked.removeEventListener('message', onMessage);
      asked.removeEventListener('error', fail);
    };
    const fail = () => {
      finish();
      if (worker === asked) stopMaia(); // the next try starts afresh
      report('maia');
      reject(new Error("Maia didn't answer."));
    };
    // Nobody waits for a network that is only being fetched early, so that never runs out of time
    const waitForNews = () => {
      clearTimeout(timer);
      if (fens) timer = setTimeout(fail, NO_NEWS);
    };
    const onMessage = ({ data }: MessageEvent<MaiaAnswer>) => {
      if ('isArriving' in data) return waitForNews();
      if (data.id !== id) return;
      if (data.failed) return fail();
      finish();
      resolve(data.move);
    };
    asked.addEventListener('message', onMessage);
    asked.addEventListener('error', fail);
    asked.postMessage({ id, rating, fens } satisfies MaiaQuestion);
    waitForNews();
  });
}

// Fetches the network, so the first move doesn't have to wait for it
export const loadMaia = async (rating: number): Promise<void> => { await ask(rating); };

// Resolves to a move like "e2e4". Rejects if the network can't be loaded.
export const askMaia = async (rating: number, fens: string[]): Promise<string> => (await ask(rating, fens))!;

export function stopMaia() {
  worker?.terminate();
  worker = null;
}
