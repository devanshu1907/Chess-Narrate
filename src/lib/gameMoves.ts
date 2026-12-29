// Who made each move of a game, its number, and how many moves of each kind both sides played
import { gradeMove, isWhiteToMove, type GradedGame } from './grade';

interface Line {
  startFen: string; // it can start from a set position, with Black to move
  moves: { san: string; fen: string }[];
}

// Who played a move, and its number, come from the position before it: a game can start with
// Black to move, or at any move number, so counting moves from the start gets both wrong.
const fenBefore = ({ startFen, moves }: Line, index: number) => (index <= 0 ? startFen : moves[index - 1].fen);

export const isWhiteMoveIn = (line: Line, index: number) => isWhiteToMove(fenBefore(line, index));

export const moveNumberIn = (line: Line, index: number) => parseInt(fenBefore(line, index).split(' ')[5]) || 1;

// "12.Nf3" for White, "12...Nf6" for Black
export const labelIn = (line: Line, index: number) =>
  `${moveNumberIn(line, index)}${isWhiteMoveIn(line, index) ? '.' : '...'}${line.moves[index].san}`;

export function countQualities(game: GradedGame) {
  const whiteStats = { brilliant: 0, best: 0, excellent: 0, good: 0, book: 0, interesting: 0, dubious: 0, mistake: 0, blunder: 0, only_move: 0, unclear: 0 };
  const blackStats = { brilliant: 0, best: 0, excellent: 0, good: 0, book: 0, interesting: 0, dubious: 0, mistake: 0, blunder: 0, only_move: 0, unclear: 0 };
  
  game.moves.forEach((_, idx) => {
    const isWhite = isWhiteMoveIn(game, idx);
    const stats = isWhite ? whiteStats : blackStats;
    
    const qualityInfo = gradeMove(idx, game);
    if (qualityInfo) {
      const q = qualityInfo.quality;
      if (q in stats) {
        stats[q as keyof typeof stats]++;
      } else {
        stats.good++;
      }
    } else {
      stats.good++;
    }
  });
  
  return { whiteStats, blackStats };
}
