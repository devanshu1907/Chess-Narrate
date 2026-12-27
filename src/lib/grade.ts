// Move grading. No React and no engine in here, so every rule can be tested (see grade.test.ts).

export type MoveQuality =
  | 'only_move' | 'brilliant' | 'blunder' | 'mistake' | 'dubious'
  | 'interesting' | 'unclear' | 'excellent' | 'best' | 'good';

export interface GradedMove {
  san: string;
  from: string;
  to: string;
  fen: string; // the position after the move
  isOnlyMove?: boolean;
}

export interface GradedGame {
  moves: GradedMove[];
  startFen: string;
  evalCache: Record<string, number>; // FEN -> centipawns, positive when White is better
  bestMovesCache: Record<string, string>; // FEN -> the engine's best move, like "e2e4"
}

// Read the side from the position, not the move count: a game can start with Black to move.
export const isWhiteToMove = (fen: string) => fen.split(' ')[1] !== 'b';

// Lichess's published formula: a score in centipawns becomes a 0-100 chance that White wins.
// A pawn matters a lot in a level game and hardly at all in a won one.
export const winChance = (centipawns: number) =>
  50 + 50 * (2 / (1 + Math.exp(-0.00368208 * centipawns)) - 1);

// Points of winning chance a move has to lose to earn each verdict (the first three are Lichess's)
const BLUNDER = 15;
const MISTAKE = 10;
const INACCURACY = 5;
const SPECULATIVE = 3;
const TINY = 1.5;

// Openings are a fixed list of common moves for now, counted only in the first ten half-moves
export function isMoveBook(index: number, moves: { san: string }[]) {
  if (index < 0 || index >= moves.length) return false;
  const move = moves[index];
  const standardOpeningMoves = [
    'e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'd4', 'exd5', 'Nxd4', 'd5', 'exd5', 'Nxd5',
    'O-O', 'Be7', 'Nc3', 'Nxc3', 'bxc3', 'd6', 'Nf6', 'c5', 'c6', 'g6', 'Bg7', 'Bg2',
    'd4', 'd5', 'c4', 'e6', 'g3', 'Nf6', 'Bg2', 'Be7', 'Nf3', 'O-O', 'b3', 'Bb7',
    'c4', 'c5', 'Nc3', 'Nf6', 'g3', 'g6', 'Bg2', 'Bg7', 'e4', 'd6', 'd3', 'e5',
    'f4', 'exf4', 'Bxf4', 'Be7', 'Nf3', 'Nc6', 'Be2', 'Bg4', 'O-O', 'Bxf3', 'Bxf3',
    'e6', 'd4', 'd5', 'Nc3', 'Nf6', 'Bg5', 'Be7', 'e3', 'O-O', 'Nf3', 'h6', 'Bxf6', 'Bxf6'
  ];
  return index < 10 && standardOpeningMoves.includes(move.san);
}

// Returns null while the engine still owes a score for the position before or after the move
export function gradeMove(index: number, { moves, startFen, evalCache, bestMovesCache }: GradedGame) {
  if (index < 0 || index >= moves.length) return null;
  const move = moves[index];
  const fen_curr = move.fen;
  const fen_prev = index === 0 ? startFen : moves[index - 1].fen;

  const score_curr = evalCache[fen_curr];
  const score_prev = evalCache[fen_prev];
  const scored = score_curr !== undefined && score_prev !== undefined;

  const isWhite = isWhiteToMove(fen_prev);
  const change = !scored ? 0 : isWhite ? (score_curr - score_prev) : (score_prev - score_curr);
  // Points of winning chance the mover gave up; negative when their chances went up
  const lost = !scored ? 0 : (isWhite ? 1 : -1) * (winChance(score_prev) - winChance(score_curr));

  const bestMove = bestMovesCache[fen_prev];
  const isBestMove = bestMove === (move.from + move.to);
  // Even the engine's first choice can be an error: a quick search may only see the problem a move later
  const isError = lost >= INACCURACY;

  // A common opening move can still be a bad one, so a costly one gets its real verdict
  if (isMoveBook(index, moves) && !isError) {
    return {
      quality: 'book' as const,
      label: 'Book Move',
      colorClass: 'text-[#8b5a2b] font-semibold',
      badgeColor: 'bg-[#8b5a2b]',
      icon: '📖',
      change: 0,
      lost: 0
    };
  }

  if (!scored) return null;

  const isCapture = move.san.includes('x');
  const isCheck = move.san.includes('+') || move.san.includes('#');

  let quality: MoveQuality = 'good';
  let label = 'Good Move';
  let colorClass = 'text-emerald-600 font-medium';
  let badgeColor = 'bg-emerald-600/80';
  let icon = '!';

  if (move.isOnlyMove) {
    quality = 'only_move';
    label = 'Only Move';
    colorClass = 'text-slate-400 font-semibold';
    badgeColor = 'bg-slate-400';
    icon = '□';
  } else if (isBestMove && (change >= 100 || (isCapture && change >= 50))) {
    // Brilliant move: top recommendation + substantial improvement or capture sacrifice
    quality = 'brilliant';
    label = 'Brilliant';
    colorClass = 'text-[#26c6da] font-extrabold';
    badgeColor = 'bg-[#26c6da]';
    icon = '!!';
  } else if (isError && lost >= BLUNDER) {
    quality = 'blunder';
    label = 'Blunder';
    colorClass = 'text-red-500 font-semibold';
    badgeColor = 'bg-red-500';
    icon = '??';
  } else if (isError && lost >= MISTAKE) {
    quality = 'mistake';
    label = 'Mistake';
    colorClass = 'text-amber-500 font-semibold';
    badgeColor = 'bg-amber-500';
    icon = '?';
  } else if (isError) {
    quality = 'dubious';
    label = 'Inaccuracy';
    colorClass = 'text-[#ab47bc] font-semibold';
    badgeColor = 'bg-[#ab47bc]';
    icon = '?!';
  } else if (!isBestMove && (isCheck || isCapture) && lost >= SPECULATIVE) {
    // Interesting: speculative move (check or capture) with some drop but complex
    quality = 'interesting';
    label = 'Interesting';
    colorClass = 'text-[#ec407a] font-semibold';
    badgeColor = 'bg-[#ec407a]';
    icon = '!?';
  } else if (Math.abs(score_curr) <= 100 && !isBestMove && Math.abs(lost) <= TINY) {
    quality = 'unclear';
    label = 'Unclear Position';
    colorClass = 'text-[#78909c] font-semibold';
    badgeColor = 'bg-[#78909c]';
    icon = '∞';
  } else if (!isBestMove && lost > 0 && lost <= TINY) {
    quality = 'excellent';
    label = 'Excellent';
    colorClass = 'text-[#66bb6a] font-semibold';
    badgeColor = 'bg-[#66bb6a]';
    icon = '★';
  } else if (isBestMove || lost <= 0) {
    quality = 'best';
    label = 'Best Move';
    colorClass = 'text-emerald-500 font-semibold';
    badgeColor = 'bg-emerald-500';
    icon = '!';
  } else {
    // Good Move fallback: a small slip, too cheap to be an inaccuracy
    quality = 'good';
    label = 'Good Move';
    colorClass = 'text-emerald-600 font-medium';
    badgeColor = 'bg-emerald-600/80';
    icon = '!';
  }

  return { quality, label, colorClass, badgeColor, icon, change: change / 100, lost };
}
