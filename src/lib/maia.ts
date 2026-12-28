// Asks Maia for a move. It plays like a human of the chosen rating, mistakes included.
const NO_ANSWER = 30_000; // long enough to download the network first, about 1 MB

export interface MaiaQuestion {
  id: number;
  rating: number;
  fens: string[]; // the game so far, oldest first. Maia moves in the last one.
}
export type MaiaAnswer = { id: number; move?: string };

let worker: Worker | null = null;
let lastId = 0;

// Resolves to a move like "e2e4". Rejects if the network can't be loaded.
export function askMaia(rating: number, fens: string[]): Promise<string> {
  const id = ++lastId;
  const asked = (worker ??= new Worker(new URL('./maia.worker.ts', import.meta.url), { type: 'module' }));
  return new Promise((resolve, reject) => {
    const finish = () => {
      clearTimeout(timer);
      asked.removeEventListener('message', onMessage);
      asked.removeEventListener('error', fail);
    };
    const fail = () => {
      finish();
      if (worker === asked) stopMaia(); // the next try starts afresh
      reject(new Error("Maia didn't answer."));
    };
    const timer = setTimeout(fail, NO_ANSWER);
    const onMessage = ({ data }: MessageEvent<MaiaAnswer>) => {
      if (data.id !== id) return;
      if (!data.move) return fail();
      finish();
      resolve(data.move);
    };
    asked.addEventListener('message', onMessage);
    asked.addEventListener('error', fail);
    asked.postMessage({ id, rating, fens } satisfies MaiaQuestion);
  });
}

export function stopMaia() {
  worker?.terminate();
  worker = null;
}
