import { readdirSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { candidates, moveIndex, pickMove, planesFor, readNet } from './maiaNet';

const START = new Chess().fen();
const load = (file: string) => readNet(new Uint8Array(gunzipSync(readFileSync(`public/maia/${file}`))));
const net = load('maia-1500.pb.gz');
const top = (...fens: string[]) => candidates(net, fens)[0].move;

it('has every rating, and each one opens', () => {
  const files = readdirSync('public/maia').filter((file) => file.endsWith('.gz'));
  expect(files).toEqual([11, 12, 13, 14, 15, 16, 17, 18, 19].map((rating) => `maia-${rating}00.pb.gz`));
  for (const file of files) expect(load(file).blocks).toHaveLength(6);
}, 20_000);

describe('it plays like a person', () => {
  it('opens with a pawn to the centre, and gives chances for the legal moves only', () => {
    const moves = candidates(net, [START]);
    expect(moves).toHaveLength(20);
    expect(moves.slice(0, 2).map(({ move }) => move)).toEqual(['e2e4', 'd2d4']);
    expect(moves.reduce((sum, { chance }) => sum + chance, 0)).toBeCloseTo(1);
  });

  it('sees a mate in one, as either colour', () => {
    expect(top('r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4')).toBe('h5f7');
    expect(top('rnb1k1nr/pppp1ppp/8/2b1p3/4P2q/2N5/PPPP1PPP/R1BQKBNR b KQkq - 4 4'.replace('2N5', '2NP4').replace('PPPP1PPP', 'PPP2PPP'))).toBe('h4f2');
  });

  it('promotes to a queen, and can castle', () => {
    expect(top('4k3/P7/8/8/8/8/8/4K3 w - - 0 1')).toBe('a7a8q');
    const castles = candidates(net, ['r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 6 5']).find(({ move }) => move === 'e1g1')!;
    expect(castles.chance).toBeGreaterThan(0.1);
  });
});

it('gives every move its own place', () => {
  const places = new Set<number>();
  let moves = 0;
  for (const x of 'abcdefgh') for (const y of '12345678') for (const toX of 'abcdefgh') for (const toY of '12345678') {
    const [dx, dy] = [Math.abs(x.charCodeAt(0) - toX.charCodeAt(0)), Math.abs(Number(y) - Number(toY))];
    if (dx + dy === 0 || !(dx === 0 || dy === 0 || dx === dy || (dx + dy === 3))) continue;
    for (const promotion of y === '7' && toY === '8' && dx < 2 ? ['', 'q', 'r', 'b'] : ['']) {
      const place = moveIndex(x + y + toX + toY + promotion);
      expect(place).toBeGreaterThanOrEqual(0);
      expect(place).toBeLessThan(80 * 64);
      places.add(place);
      moves++;
    }
  }
  expect(moves).toBe(1858); // as many as Leela Chess Zero has
  expect(places.size).toBe(moves);
});

it('shows the board from the side to move', () => {
  const square = (planes: Float32Array, plane: number, name: string) => planes[plane * 64 + (Number(name[1]) - 1) * 8 + name.charCodeAt(0) - 97];
  const planes = planesFor([START, 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1']);
  expect(square(planes, 0, 'a2')).toBe(1); // Black's own pawns, on the second row as Black sees it
  expect(square(planes, 6, 'e5')).toBe(1); // White's e4
  expect(square(planes, 13 + 6, 'e7')).toBe(1); // where it stood a move earlier
  expect(planes[108 * 64]).toBe(1);
});

it('picks among the likely moves, by chance', () => {
  const moves = [{ move: 'a', chance: 0.6 }, { move: 'b', chance: 0.35 }, { move: 'c', chance: 0.05 }];
  expect([0, 0.6, 0.7, 0.999].map((random) => pickMove(moves, random))).toEqual(['a', 'a', 'b', 'b']);
});
