import { describe, expect, it } from 'vitest';
import { gameAccuracy } from './accuracy';

// Only the side to move matters here, so these stand in for full positions
function accuracy(scores: number[], first: 'w' | 'b' = 'w') {
  const positions = scores.map((_, i) => `${i} ${(i % 2 === 0) === (first === 'w') ? 'w' : 'b'}`);
  return gameAccuracy(positions, Object.fromEntries(positions.map((fen, i) => [fen, scores[i]])));
}

// Real games with Lichess's own scores (centipawns, starting position first) and the accuracy it shows for them.
// Lichess counts the starting position as 15.
const LICHESS_GAMES = [
  { id: '5zIaBIgj', white: 38, black: 50, scores: [15, 30, 28, 0, 0, 0, 39, 31, 85, 50, 51, 21, 160, 166, 444, -333, 624, -350, -323, -316, -306, -355, -353, -431, -400, -415, -405, -631, -646, -818, -470, -745, -466, -460, -232, -592, -609] },
  { id: 'WAusZyZu', white: 42, black: 64, scores: [15, 18, 44, 21, 60, 68, 51, 16, 28, 10, 121, -145, 142, 93, 195, 186, 398, 195, 203, 190, 197, 182, 206, 161, 517, 103, 96, 107, 420, 110, 87, 83, 83, 101, 1000, -602, -608, -622, -626, -769, -761, -744, -727, -901] },
  { id: 'ybBKrXIa', white: 68, black: 79, scores: [15, 18, 22, 8, 3, -21, 48, 62, 57, 52, 97, 98, 160, 89, 154, -40, 116, 104, 274, 63, 71, 0, 38, -32, 365, -179, -189, -320, -241, -248, -191, -374, -350, -478, -498, -498, -493, -488, -488, -489, -469, -507, -430, -383, -321, -726, -718, -712, -710, -735, -729, -734, -730, -715] },
];

describe('gameAccuracy', () => {
  it.each(LICHESS_GAMES)("gives Lichess's numbers for game $id", ({ scores, white, black }) => {
    expect(accuracy(scores)).toEqual({ white, black });
  });

  it('swaps sides when Black moves first', () => {
    const { scores, white, black } = LICHESS_GAMES[0];
    expect(accuracy(scores.map((s) => -s), 'b')).toEqual({ white: black, black: white });
  });

  it('is 100 when nobody gives anything away, and does not punish a slower mate', () => {
    expect(accuracy([0, 0, 0])).toEqual({ white: 100, black: 100 });
    expect(accuracy([9900, 9500, 9800, 9400])).toEqual({ white: 100, black: 100 });
  });

  it('has no number for a side that never moved, or while a score is missing', () => {
    expect(accuracy([0, 0])).toEqual({ white: 100, black: null });
    expect(accuracy([0])).toEqual({ white: null, black: null });
    expect(gameAccuracy(['0 w', '1 b'], { '0 w': 0 })).toEqual({ white: null, black: null });
  });
});
