// Stockfish 19 lite, hosted on this site. It loads the .wasm file next to it.
import { DEEP_DEPTH } from './passes';

export const ENGINE_URL = '/stockfish/stockfish-19-lite-single.js';

const LONGEST_SEARCH = 3000; // then it answers with the best it has
const NO_ANSWER = 15_000; // long enough to download the engine first

// Scores one position at a time, for judging a move somebody just tried.
// The analysis board has its own engine, which works through a whole game.
export function createJudge() {
  const worker = new Worker(ENGINE_URL);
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
