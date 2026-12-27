// Lichess's published accuracy formula, so the number means the same here as it does there.
// Source: https://github.com/lichess-org/lila/blob/master/modules/analyse/src/main/AccuracyPercent.scala
import { isWhiteToMove, winChance } from './grade';

const clamp = (x: number, min: number, max: number) => Math.min(max, Math.max(min, x));
const sum = (list: number[]) => list.reduce((total, x) => total + x, 0);

// Lichess treats anything past 10 pawns, checkmate included, as 10 pawns
const chance = (centipawns: number) => winChance(clamp(centipawns, -1000, 1000));

// 100 for a move that gives nothing away, falling quickly as it costs more winning chance
const moveAccuracy = (lost: number) =>
  lost <= 0 ? 100 : clamp(103.1668100711649 * Math.exp(-0.04354415386753951 * lost) - 2.166924740191411, 0, 100);

function spread(list: number[]) {
  const mean = sum(list) / list.length;
  return Math.sqrt(sum(list.map((x) => (x - mean) ** 2)) / list.length);
}

// Moves in sharp parts of the game count for more. The harmonic mean then pulls the result down for bad moves.
function combine(moves: { accuracy: number; weight: number }[]) {
  if (moves.length === 0) return null;
  const weighted = sum(moves.map((m) => m.accuracy * m.weight)) / sum(moves.map((m) => m.weight));
  const harmonic = moves.length / sum(moves.map((m) => 1 / Math.max(1, m.accuracy)));
  return Math.round((weighted + harmonic) / 2);
}

// Takes every position of the game in order, the starting one included. A side is null if it made no move,
// and both are null while a score is missing.
export function gameAccuracy(positions: string[], evalCache: Record<string, number>) {
  const scores = positions.map((fen) => evalCache[fen]);
  if (scores.some((score) => score === undefined)) return { white: null, black: null };

  const chances = scores.map(chance);
  const size = clamp(Math.floor((chances.length - 1) / 10), 2, 8);
  const white: { accuracy: number; weight: number }[] = [];
  const black: typeof white = [];

  for (let i = 0; i < chances.length - 1; i++) {
    const isWhite = isWhiteToMove(positions[i]);
    const lost = isWhite ? chances[i] - chances[i + 1] : chances[i + 1] - chances[i];
    // The window ends just after this move. The first few moves share the first full one.
    const start = Math.max(0, i + 2 - size);
    const weight = clamp(spread(chances.slice(start, start + size)), 0.5, 12);
    (isWhite ? white : black).push({ accuracy: moveAccuracy(lost), weight });
  }
  return { white: combine(white), black: combine(black) };
}
