// How each move rating looks. The board, the lists, the stories and the learn page all read it from here.
import type { MoveQuality } from './grade';

export type Rating = Exclude<MoveQuality, 'unclear'> | 'book';

interface Look {
  label: string;
  symbol: string; // how chess books write it, for screen readers and tooltips. Empty if they have no sign for it.
  color: string;
}

// Best first. Three families: cool colours for the finds, greens for sound moves, and yellow to red for errors.
export const RATINGS: Record<Rating, Look> = {
  brilliant: { label: 'Brilliant', symbol: '!!', color: '#0d9f9f' },
  only_move: { label: 'Only Move', symbol: '□', color: '#4a7fc1' },
  best: { label: 'Best Move', symbol: '', color: '#2e9e4f' },
  excellent: { label: 'Excellent', symbol: '', color: '#6f9f36' },
  good: { label: 'Good Move', symbol: '', color: '#7a917f' },
  book: { label: 'Book Move', symbol: '', color: '#a07850' },
  interesting: { label: 'Interesting', symbol: '!?', color: '#c9579b' },
  dubious: { label: 'Inaccuracy', symbol: '?!', color: '#eab308' },
  mistake: { label: 'Mistake', symbol: '?', color: '#e8701a' },
  blunder: { label: 'Blunder', symbol: '??', color: '#d93636' },
};

// "Unclear" is a near-best move in a level game. The narrator has its own lines for it, but to a reader it is an excellent move.
export const ratingOf = (quality: MoveQuality | 'book'): Rating => (quality === 'unclear' ? 'excellent' : quality);

export const lookOf = (quality: MoveQuality | 'book') => RATINGS[ratingOf(quality)];

// The moves worth a mark in a list of moves. Marking the sound ones too would hide these.
const NOTABLE: Rating[] = ['brilliant', 'only_move', 'interesting', 'dubious', 'mistake', 'blunder'];
export const isNotable = (quality: MoveQuality | 'book') => NOTABLE.includes(ratingOf(quality));

// The squares of the last move, in the colour of its rating, or blue while it has none
export function moveSquares({ from, to }: { from: string; to: string }, quality?: MoveQuality | 'book') {
  const color = quality ? lookOf(quality).color : '#0070f3';
  return {
    [from]: { backgroundColor: `${color}38` },
    [to]: { backgroundColor: `${color}70` },
  };
}
