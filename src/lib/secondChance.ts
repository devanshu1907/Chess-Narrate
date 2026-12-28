// A second chance: back to the move where a game went wrong, to finish it against somebody of the same strength
import { gradeMove, isWhiteToMove, type GradedGame } from './grade';
import type { GameDetails, Side } from './pgn';

// The ratings there is a Maia for
const LOWEST = 1100;
const HIGHEST = 1900;
const UNKNOWN = 1500;

// The Maia closest to a rating
export function maiaFor(rating: string | number | undefined): number {
  const value = Number(rating);
  if (!value) return UNKNOWN;
  return Math.min(HIGHEST, Math.max(LOWEST, Math.round(value / 100) * 100));
}

const RESULT_OF: Record<string, Side | undefined> = { '1-0': 'white', '0-1': 'black' };

// Who gets the second chance: the visitor if we know who they were, or else whoever lost. Null if they won.
export function whoTriesAgain(visitor: Side | null, details: GameDetails | null): Side | null {
  const winner = RESULT_OF[details?.result ?? ''];
  if (visitor) return visitor === winner ? null : visitor;
  return winner ? (winner === 'white' ? 'black' : 'white') : null;
}

// The half-move of theirs that cost the most, and their last one if nothing cost anything.
// Forced moves don't count, because there's nothing to do better.
export function whereItWentWrong(game: GradedGame, side: Side): number | null {
  let worst: { index: number; lost: number } | null = null;
  game.moves.forEach((move, index) => {
    const before = index === 0 ? game.startFen : game.moves[index - 1].fen;
    if (isWhiteToMove(before) !== (side === 'white') || move.isOnlyMove) return;
    const lost = gradeMove(index, game)?.lost ?? 0;
    if (!worst || lost > worst.lost || (lost === 0 && worst.lost === 0)) worst = { index, lost };
  });
  return (worst as { index: number } | null)?.index ?? null;
}
