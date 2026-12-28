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
  isSacrifice?: boolean;
}

export interface GradedGame {
  moves: GradedMove[];
  startFen: string;
  evalCache: Record<string, number>; // FEN -> centipawns, positive when White is better
  bestMovesCache: Record<string, string>; // FEN -> the engine's best move, like "e2e4" or "e7e8q"
  gapCache?: Record<string, number>; // FEN -> how many points of winning chance the second-best move is worse
  bookMoves?: number; // how many half-moves the game stayed in a known opening (see openings.ts)
}

export const ERRORS: string[] = ['dubious', 'mistake', 'blunder'];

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

// A sacrifice is brilliant only if it costs next to nothing, and the game was neither won before nor lost after
const NEARLY_BEST = 2;
const ALREADY_WON = 90;
export const STILL_IN_IT = 45;

// Returns null while the engine still owes a score for the position before or after the move
export function gradeMove(index: number, { moves, startFen, evalCache, bestMovesCache, gapCache = {}, bookMoves = 0 }: GradedGame) {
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
  const promotion = move.san.match(/=([QRBN])/)?.[1].toLowerCase() ?? '';
  const isBestMove = bestMove === move.from + move.to + promotion;
  // Even the engine's first choice can be an error: a quick search may only see the problem a move later
  const isError = lost >= INACCURACY;

  const moverChance = (score: number) => (isWhite ? winChance(score) : 100 - winChance(score));
  const isBrilliant = scored && !move.isOnlyMove && !!move.isSacrifice
    && (isBestMove ? !isError : lost <= NEARLY_BEST)
    && moverChance(score_prev) < ALREADY_WON
    && moverChance(score_curr) >= STILL_IN_IT;

  // A known opening can still hold a bad move or a brilliant one, so those get their real verdict
  if (index < bookMoves && !isError && !isBrilliant) {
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

  // Every other move would have been a blunder. Checkmate speaks for itself.
  const isOnlyGoodMove = isBestMove && !move.san.includes('#') && (gapCache[fen_prev] ?? 0) >= BLUNDER;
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
  } else if (isBrilliant) {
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
  } else if (isOnlyGoodMove) {
    quality = 'only_move';
    label = 'Only Move';
    colorClass = 'text-slate-400 font-semibold';
    badgeColor = 'bg-slate-400';
    icon = '□';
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

// The move to draw as an arrow after an error, or null if the move cost too little or was the engine's own choice.
// A wrong promotion gets none either: the arrow would only repeat the move that was played.
export function betterMove(index: number, game: GradedGame) {
  const graded = gradeMove(index, game);
  if (!graded || graded.lost < INACCURACY) return null;
  const best = game.bestMovesCache[index === 0 ? game.startFen : game.moves[index - 1].fen];
  if (!best) return null;
  const from = best.slice(0, 2);
  const to = best.slice(2, 4);
  const { from: playedFrom, to: playedTo } = game.moves[index];
  return from === playedFrom && to === playedTo ? null : { from, to };
}
