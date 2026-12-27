// For the tests: the sample game and the six stories, scored by the site's engine at depth 14
import { Chess } from 'chess.js';
import type { BeatGame } from '../beats';
import { playMove } from '../moves';
import GAMES from './game-scores.json';

export const GAME_NAMES = GAMES.map(({ name }) => name);

export function loadGame(name: string): BeatGame {
  const saved = GAMES.find((game) => game.name === name)!;
  const chess = new Chess();
  const startFen = chess.fen();
  const moves = saved.pgn.split(' ').map((san) => playMove(chess, san));
  const positions = [startFen, ...moves.map((move) => move.fen)];
  const byFen = <T,>(list: (T | null)[]) =>
    Object.fromEntries(list.flatMap((value, i) => (value === null ? [] : [[positions[i], value]]))) as Record<string, T>;
  return {
    moves, startFen, evalCache: byFen(saved.scores), bestMovesCache: byFen(saved.best), gapCache: byFen<number>(saved.gaps),
  };
}
