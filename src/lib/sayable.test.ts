import { expect, it } from 'vitest';
import { sayable } from './sayable';

it('writes out every square', () => {
  expect(sayable('Knight takes f7. Checkmate!')).toBe('Knight takes Eff seven. Checkmate!');
  expect(sayable('the pawn on a4 and the king on h8')).toBe('the pawn on Eigh four and the king on Aitch eight');
  const all = [...'abcdefgh'].flatMap((letter) => [...'12345678'].map((number) => sayable(letter + number)));
  expect(new Set(all).size).toBe(64);
  expect(all.join(' ')).not.toMatch(/\d|undefined/);
});

it('leaves everything else alone', () => {
  const line = 'White had a 72% chance before move 12. Black has a queen and 8 seconds.';
  expect(sayable(line)).toBe(line);
});
