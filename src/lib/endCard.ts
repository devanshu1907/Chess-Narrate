// What the card at the end of a broadcast says
import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';
import type { LESSONS } from '../data/lines';
import type { Beat, BeatGame } from './beats';
import { findLoose } from './commentary';
import { moveFacts } from './facts';
import { isEngineChoice } from './yourMove';
import { isWhiteToMove, winChance } from './grade';
import type { GameDetails } from './pgn';
import { CLASSIC, type Style } from './style';
import { fill } from './words';

export interface Star {
  color: Color;
  type: PieceSymbol; // what it was at the start, so a pawn that promoted is still a pawn
  from: Square;
  captures: number;
  checks: number;
  squares: number;
}

export interface EndCardFacts {
  headline: string | null; // how it ended, if we know
  turningPoint: { move: string; mover: 'White' | 'Black'; before: number; after: number } | null;
  star: Star;
  lesson: string;
}

const PER_CAPTURE = 3;
const PER_CHECK = 3;
const PER_SQUARE = 0.5;

const worth = ({ captures, checks, squares }: Star) => captures * PER_CAPTURE + checks * PER_CHECK + squares * PER_SQUARE;

// The piece that did the most. Every piece is followed from where it started.
export function starPiece(game: BeatGame): Star {
  const chess = new Chess(game.startFen);
  const pieces = new Map<Square, Star>(chess.board().flat().filter((piece) => piece !== null)
    .map(({ square, color, type }) => [square, { color, type, from: square, captures: 0, checks: 0, squares: 0 }]));
  const everyone = [...pieces.values()];

  const travel = (from: Square, to: Square) => {
    const piece = pieces.get(from)!;
    pieces.delete(from);
    pieces.set(to, piece);
    piece.squares += Math.max(Math.abs(from.charCodeAt(0) - to.charCodeAt(0)), Math.abs(Number(from[1]) - Number(to[1])));
    return piece;
  };

  for (const { san } of game.moves) {
    const move = chess.move(san);
    if (move.isEnPassant()) pieces.delete((move.to[0] + move.from[1]) as Square);
    const piece = travel(move.from, move.to);
    const rank = move.from[1];
    if (move.isKingsideCastle()) travel(`h${rank}` as Square, `f${rank}` as Square);
    if (move.isQueensideCastle()) travel(`a${rank}` as Square, `d${rank}` as Square);
    if (move.captured) piece.captures++;
    if (/[+#]/.test(san)) piece.checks++;
  }
  return everyone.reduce((best, piece) => (worth(piece) > worth(best) ? piece : best));
}

function headline(game: BeatGame, details: GameDetails | null, { result, words }: Style): string | null {
  const last = game.moves.at(-1)!;
  const white = details?.white.name ?? words.white;
  const black = details?.black.name ?? words.black;
  if (last.san.endsWith('#')) return fill(result.checkmate, { name: isWhiteToMove(last.fen) ? black : white });
  if (details?.result === '1-0') return fill(result.win, { name: white });
  if (details?.result === '0-1') return fill(result.win, { name: black });
  if (details?.result === '1/2-1/2' || new Chess(last.fen).isDraw()) return result.draw;
  return null;
}

// The best move that wasn't played, as text like "Qxf7#"
function missedMove(fen: string, best: string | undefined): string {
  try {
    return best ? new Chess(fen).move({ from: best.slice(0, 2), to: best.slice(2, 4), promotion: best[4] }).san : '';
  } catch {
    return '';
  }
}

function lessonFrom(game: BeatGame, turning: Beat | undefined): keyof typeof LESSONS {
  if (!turning) return 'clean';
  const fen = turning.index === 0 ? game.startFen : game.moves[turning.index - 1].fen;
  // Nothing was missed if the engine would have played the same
  const played = game.moves[turning.index];
  const missed = isEngineChoice(game, turning.index, played) ? '' : missedMove(fen, game.bestMovesCache[fen]);
  if (missed.endsWith('#')) return 'missedMate';
  if (findLoose(moveFacts(fen, played.san))) return 'hanging';
  if (turning.reasons.includes('time_trouble')) return 'time';
  if (missed.includes('+')) return 'missedCheck';
  if (missed.includes('x')) return 'missedCapture';
  return 'general';
}

export function endCard(game: BeatGame, beats: Beat[], details: GameDetails | null, style: Style = CLASSIC): EndCardFacts {
  const turning = beats.find(({ reasons }) => reasons.includes('turning_point'));
  let turningPoint: EndCardFacts['turningPoint'] = null;
  if (turning) {
    const { san, fen } = game.moves[turning.index];
    const fenBefore = turning.index === 0 ? game.startFen : game.moves[turning.index - 1].fen;
    const isWhite = isWhiteToMove(fenBefore);
    const chance = (position: string) => {
      const white = winChance(game.evalCache[position]);
      return Math.min(99, Math.max(1, Math.round(isWhite ? white : 100 - white)));
    };
    turningPoint = {
      move: moveLabel(fenBefore, san),
      mover: isWhite ? 'White' : 'Black',
      before: chance(fenBefore),
      after: chance(fen),
    };
  }
  return { headline: headline(game, details, style), turningPoint, star: starPiece(game), lesson: style.lessons[lessonFrom(game, turning)] };
}

// "12. Nf3" for White, "12... Nf6" for Black
export const moveLabel = (fenBefore: string, san: string) =>
  `${fenBefore.split(' ')[5] ?? 1}${isWhiteToMove(fenBefore) ? '.' : '...'} ${san}`;
