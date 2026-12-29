import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { findOpening, mainLine, predictMoves, writeLine, type OpeningBook, type OpeningNames } from './openings';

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

describe('predictions', () => {
  const book: OpeningBook = { names, next: JSON.parse(readFileSync('public/opening-moves.json', 'utf8')) };
  const after = (...moves: string[]) => {
    const chess = new Chess();
    moves.forEach((move) => chess.move(move));
    return chess.fen();
  };

  it('puts the best-known replies first and says where they lead', () => {
    const [first, second] = predictMoves(after('e4', 'e5', 'Nf3', 'Nc6'), book);
    expect(first).toMatchObject({ san: 'Bb5', leadsTo: 'Ruy Lopez' });
    expect(second).toMatchObject({ san: 'Bc4', leadsTo: 'Italian Game' });
    expect(first.share).toBeGreaterThan(second.share);
  });

  it('works by another move order', () => {
    expect(predictMoves(after('Nf3', 'Nc6', 'e4', 'e5'), book)).toEqual(predictMoves(after('e4', 'e5', 'Nf3', 'Nc6'), book));
  });

  it('stops when the game leaves the openings', () => {
    const fen = after('a3', 'h5', 'h4', 'a6', 'Rh3');
    expect(predictMoves(fen, book)).toEqual([]);
    expect(mainLine(fen, book)).toEqual({ moves: [], name: null });
  });

  it('leaves out an en passant capture that is not possible in this game', () => {
    const fen = after('e4', 'e6', 'e5', 'd5');
    const forced = { names, next: { [fen.split(' ').slice(0, 3).join(' ')]: 'exd6 5 d4 3' } };
    expect(predictMoves(fen, forced).map(({ san }) => san)).toEqual(['exd6', 'd4']);
    expect(predictMoves(fen.replace(/ d6 /, ' - '), forced)).toMatchObject([{ san: 'd4', share: 100 }]);
  });

  it('writes a line from either side', () => {
    expect(writeLine(after('e4', 'e5'), ['Nf3', 'Nc6', 'Bb5'])).toBe('2.Nf3 Nc6 3.Bb5');
    expect(writeLine(after('e4'), ['e5', 'Nf3'])).toBe('1...e5 2.Nf3');
  });

  it('only predicts legal moves, everywhere in the list', () => {
    for (const [key, line] of Object.entries(book.next)) {
      const legal = new Set(new Chess(`${key} - 0 1`).moves());
      const illegal = line.split(' ').filter((san, i) => i % 2 === 0 && !legal.has(san));
      // En passant isn't part of the key, so those captures are the one exception
      expect(illegal.filter((san) => !/^[a-h]x[a-h][36]$/.test(san)), key).toEqual([]);
    }
  });
});
