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

  if (isMoveBook(index, moves)) {
    return {
      quality: 'book' as const,
      label: 'Book Move',
      colorClass: 'text-[#8b5a2b] font-semibold',
      badgeColor: 'bg-[#8b5a2b]',
      icon: '📖',
      change: 0
    };
  }

  const score_curr = evalCache[fen_curr];
  const score_prev = evalCache[fen_prev];

  if (score_curr === undefined || score_prev === undefined) return null;

  const isWhite = isWhiteToMove(fen_prev);
  const change = isWhite ? (score_curr - score_prev) : (score_prev - score_curr);

  const bestMove = bestMovesCache[fen_prev];
  const isBestMove = bestMove === (move.from + move.to);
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
  } else if (change <= -200) {
    quality = 'blunder';
    label = 'Blunder';
    colorClass = 'text-red-500 font-semibold';
    badgeColor = 'bg-red-500';
    icon = '??';
  } else if (change <= -80) {
    quality = 'mistake';
    label = 'Mistake';
    colorClass = 'text-amber-500 font-semibold';
    badgeColor = 'bg-amber-500';
    icon = '?';
  } else if (change <= -50) {
    // Dubious: drop of 50-80 centipawns
    quality = 'dubious';
    label = 'Dubious';
    colorClass = 'text-[#ab47bc] font-semibold';
    badgeColor = 'bg-[#ab47bc]';
    icon = '?!';
  } else if (!isBestMove && (isCheck || isCapture) && change <= -35) {
    // Interesting: speculative move (check or capture) with some drop but complex
    quality = 'interesting';
    label = 'Interesting';
    colorClass = 'text-[#ec407a] font-semibold';
    badgeColor = 'bg-[#ec407a]';
    icon = '!?';
  } else if (Math.abs(score_curr) <= 100 && !isBestMove && change >= -15 && change <= 15) {
    quality = 'unclear';
    label = 'Unclear Position';
    colorClass = 'text-[#78909c] font-semibold';
    badgeColor = 'bg-[#78909c]';
    icon = '∞';
  } else if (!isBestMove && change >= -15 && change < 0) {
    quality = 'excellent';
    label = 'Excellent';
    colorClass = 'text-[#66bb6a] font-semibold';
    badgeColor = 'bg-[#66bb6a]';
    icon = '★';
  } else if (isBestMove || change >= 0) {
    quality = 'best';
    label = 'Best Move';
    colorClass = 'text-emerald-500 font-semibold';
    badgeColor = 'bg-emerald-500';
    icon = '!';
  } else {
    // Good Move fallback: not best move, evaluation change is between -35 and -15
    quality = 'good';
    label = 'Good Move';
    colorClass = 'text-emerald-600 font-medium';
    badgeColor = 'bg-emerald-600/80';
    icon = '!';
  }

  return { quality, label, colorClass, badgeColor, icon, change: change / 100 };
}
