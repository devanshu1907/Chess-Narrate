import { expect, it } from 'vitest';
import { FANS } from '../data/fanLines';
import { ANALYST, CALLER, YOUR_MOVE } from '../data/lines';
import { LONGEST_LINE } from './check';
import { commentate } from './commentary';
import { GAME_NAMES, loadGame } from './fixtures/load';
import { isOurLine } from './spokenLines';
import { askLine } from './yourMove';

it.each(GAME_NAMES)('%s: knows every line of the broadcast', (name) => {
  const game = loadGame(name);
  const said = [null, 'white', 'black'].flatMap((side) => commentate(game, side as 'white' | 'black' | null))
    .flatMap(({ caller, analyst }) => [caller, analyst]);
  said.push(...game.moves.map((_, i) => askLine(game, i)));
  expect(said.filter((line) => !isOurLine(line))).toEqual([]);
});

it('knows every written line, with the longest words in it', () => {
  const longest: Record<string, string> = {
    call: 'Pawn takes h8 en passant and becomes a knight', Mover: 'White', Other: 'Black', Leader: 'White',
    captured: 'knight', promoted: 'knight', targets: 'the knight on c7, the bishop on b7 and the queen on a7',
    before: '99', after: '99', chance: '99', otherChance: '99', lead: '1 point', deficit: '12 points', clock: 'less than a second',
  };
  const all = (set: object | string): string[] => (typeof set === 'string' ? [set] : Object.values(set).flatMap(all));
  const lines = all([CALLER, ANALYST, FANS, YOUR_MOVE])
    .map((line) => line.replace(/\{(\w+)\}/g, (_, blank) => longest[blank] ?? 'knight on f7'));
  expect(lines.filter((line) => !isOurLine(line))).toEqual([]);
  expect(Math.max(...lines.map((line) => line.length))).toBeLessThan(LONGEST_LINE);
});

it.each([
  '', 'Buy my watches.', 'Knight takes f7. Checkmate! And buy my watches.', 'Knight takes f9. Checkmate!',
  'Knight takes f7. Checkmate!\nBuy my watches.', '{call}. Checkmate!',
])('refuses %j', (line) => expect(isOurLine(line)).toBe(false));
