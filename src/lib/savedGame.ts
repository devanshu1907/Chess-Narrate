// Opens a game whose scores were worked out beforehand, so it needs no engine
import { Chess } from 'chess.js';
import type { BeatGame } from './beats';
import { playMove } from './moves';

// One entry per position in each list, starting with the one before the first move
export interface SavedGame {
  name: string;
  pgn: string; // only the moves, without numbers
  scores: number[]; // centipawns, positive when White is better
  best: string[]; // the engine's best move, like "e2e4"
  gaps: (number | null)[]; // null where the second-best move wasn't looked at
}

export function openSaved({ pgn, scores, best, gaps }: SavedGame): BeatGame {
  const chess = new Chess();
  const startFen = chess.fen();
  const moves = pgn.split(' ').map((san) => playMove(chess, san));
  const positions = [startFen, ...moves.map((move) => move.fen)];
  const byFen = <T,>(list: (T | null)[]) =>
    Object.fromEntries(list.flatMap((value, i) => (value === null ? [] : [[positions[i], value]]))) as Record<string, T>;
  return { moves, startFen, evalCache: byFen(scores), bestMovesCache: byFen(best), gapCache: byFen<number>(gaps) };
}
