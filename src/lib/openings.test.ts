import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { findOpening, type OpeningNames } from './openings';

const names: OpeningNames = JSON.parse(readFileSync('public/openings.json', 'utf8'));

const open = (pgn: string) => {
  const chess = new Chess();
  chess.loadPgn(pgn);
  return findOpening(chess.history({ verbose: true }).map((m) => ({ fen: m.after })), names);
};

it.each([
  ['1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. Ng5 d5 5. exd5 Nxd5 6. Nxf7 Kxf7 7. Qf3+ Ke6', 'Italian Game: Two Knights Defense, Fried Liver Attack', 11],
  ['1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6', 'Sicilian Defense: Najdorf Variation', 10],
  ['1. e4 e5 2. Nf3 Nc6 3. Bb5 Nf6', 'Ruy Lopez: Berlin Defense', 6],
])('names %s', (pgn, name, moves) => {
  expect(open(pgn)).toEqual({ name, moves });
});

it('finds an opening reached by another move order', () => {
  expect(open('1. Nf3 Nc6 2. e4 e5 3. Bc4')?.name).toBe('Italian Game');
});

it('has no name for a game that has not started', () => {
  expect(findOpening([], names)).toBeNull();
});
