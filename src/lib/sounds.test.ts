import { expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { playMove } from './moves';
import { soundFor } from './sounds';

const sound = (fen: string, san: string) => soundFor(playMove(new Chess(fen), san));

it('picks the sound that fits the move', () => {
  expect(sound(new Chess().fen(), 'e4')).toBe('move');
  expect(sound('4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1', 'exd5')).toBe('capture');
  expect(sound('4k3/3p4/8/8/8/8/8/3RK3 w - - 0 1', 'Rxd7')).toBe('capture');
  expect(sound('4k3/8/8/8/8/8/8/R3K3 w - - 0 1', 'Ra8+')).toBe('check');
});

it('ends the game on checkmate and on stalemate', () => {
  expect(sound('6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1', 'Ra8#')).toBe('end');
  expect(sound('7k/8/8/6Q1/8/8/8/K7 w - - 0 1', 'Qg6')).toBe('end');
});
