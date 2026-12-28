// Stockfish 19 lite, hosted on this site. It loads the .wasm file next to it.
import { report } from './events';
import { DEEP_DEPTH } from './passes';

const ENGINE_URL = '/stockfish/stockfish-19-lite-single.js';

const LONGEST_SEARCH = 3000; // then it answers with the best it has
export const NO_ANSWER = 15_000; // long enough to download the engine first
const NO_START = 60_000; // a slow connection is no failure

// Starts an engine. If that fails, it is counted and onFail is called.
export function openEngine(onFail?: () => void): Worker {
  const worker = new Worker(ENGINE_URL);
  const fail = () => {
    report('engine');
    onFail?.();
  };
  const tooLong = setTimeout(fail, NO_START);
  worker.addEventListener('message', () => clearTimeout(tooLong), { once: true }); // it introduces itself once it runs
  worker.addEventListener('error', fail);
  const stop = worker.terminate.bind(worker);
  worker.terminate = () => {
    clearTimeout(tooLong);
    stop();
  };
  return worker;
}

// Scores one position at a time, for judging a move somebody just tried.
// The analysis board has its own engine, which works through a whole game.
export function createJudge() {
  const worker = openEngine();
  worker.postMessage('uci');

  return {
    // In centipawns, positive when White is better. Rejects if the engine doesn't answer.
    score: (fen: string) =>
      new Promise<number>((resolve, reject) => {
        let score = 0; // from the side to move, as the engine reports it
        let searchTimer: ReturnType<typeof setTimeout> | undefined;
        const finish = () => {
          clearTimeout(searchTimer);
          clearTimeout(giveUp);
          worker.removeEventListener('message', onMessage);
          worker.removeEventListener('error', onError);
        };
        const onError = () => {
          finish();
          report('engine');
          reject(new Error("The engine didn't answer."));
        };
        const giveUp = setTimeout(onError, NO_ANSWER);
        const onMessage = ({ data }: MessageEvent<string>) => {
          if (data === 'readyok') {
            worker.postMessage(`position fen ${fen}`);
            worker.postMessage(`go depth ${DEEP_DEPTH}`);
            searchTimer = setTimeout(() => worker.postMessage('stop'), LONGEST_SEARCH);
          }
          const pawns = data.match(/score cp (-?\d+)/);
          const mate = data.match(/score mate (-?\d+)/);
          if (pawns) score = Number(pawns[1]);
          else if (mate) score = Number(mate[1]) > 0 ? 10000 - Number(mate[1]) * 100 : -10000 - Number(mate[1]) * 100;
          if (data.startsWith('bestmove')) {
            finish();
            resolve(fen.split(' ')[1] === 'b' ? -score : score);
          }
        };
        worker.addEventListener('message', onMessage);
        worker.addEventListener('error', onError);
        worker.postMessage('isready');
      }),
    stop: () => worker.terminate(),
  };
}

export type Judge = ReturnType<typeof createJudge>;
