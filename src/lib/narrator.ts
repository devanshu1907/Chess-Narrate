// The Narrator Panel's comment on a move, when no AI writes it
import { CHECKMATE, COMMENTS, CONFUSED, NICE_CHECK, PIECES, type CommentQuality, type Personality } from '../data/narratorLines';

export function commentOn(move: { san: string; piece: string }, quality: CommentQuality, who: Personality): string {
  const isMate = move.san.includes('#');
  const list = isMate ? CHECKMATE[who] : COMMENTS[who][quality] ?? COMMENTS[who].good;
  // Varied, but the same move always gets the same comment
  const pick = move.san.charCodeAt(0) + move.san.charCodeAt(move.san.length - 1) + quality.length;
  const comment = list[pick % list.length].replace('{piece}', PIECES[move.piece as keyof typeof PIECES] ?? 'piece');
  if (isMate) return comment;

  if (quality === 'blunder' && move.san.includes('x')) return `${comment} ${CONFUSED}`;
  if (move.san.includes('+') && ['excellent', 'best', 'good'].includes(quality)) return `${comment} ${NICE_CHECK}`;
  return comment;
}
