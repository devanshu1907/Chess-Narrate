import { describe, expect, it } from 'vitest';
import { factsOf, saysTheSame } from './check';
import { commentate } from './commentary';
import { GAME_NAMES, loadGame } from './fixtures/load';

const written = [...new Set(GAME_NAMES.flatMap((name) => [null, 'white', 'black'].flatMap((side) =>
  commentate(loadGame(name), side as 'white' | 'black' | null).flatMap(({ caller, analyst }) => [caller, analyst]))))];

it('has plenty of real lines to work with', () => expect(written.length).toBeGreaterThan(100));

it.each([
  ['Knight takes f7. That is a blunder!', 'Oh, look at this! Knight takes f7, and that is a blunder!'],
  ['Knight takes f7. That is a blunder!', 'Knight captures f7. Friends, a blunder!'],
  ['The bishop on g5 attacks the knight on f6.', "Watch closely, everyone: the bishop on g5 hits the knight on f6."],
  ['The knight on f7 has no defender, and the king on e8 can take it.', "Here's the knight on f7 with no defender, and the king on e8 can capture it!"],
  ["White's winning chances drop from 77% to 68%.", "Hear that, friends? White's winning chances fall from 77% to 68%."],
  ["White's winning chances drop from 77% to 68%.", "Hear that, friends! White's winning chances fall from 77 percent to 68 percent."],
  ['The engine gives White a 68% chance here.', 'And the meter gives White 68%.'],
  ['The engine gives White a 68% chance here.', 'Well, folks, the numbers say White has a 68% chance.'],
  ['That is 68% for White, and 32% for Black.', "It's 68% for White and 32% for Black, everybody."],
  ['They fall from 77% to 68%. Music to my ears!', 'Listen to that crowd! They tumble from 77% to 68%!'],
  ['Our bishop pins the knight on c6 to the king. Lovely.', 'Beautiful! Our bishop pins the knight on c6 to the king.'],
  ['Bishop to b5. Check!', 'What a moment! Bishop to b5, check!'],
])('%s -> %s', (line, polished) => {
  // A question mark is only for lines that had one
  expect(saysTheSame(polished, line)).toBe(!polished.includes('?'));
});

describe('a line that states something else', () => {
  it.each([
    ['another piece', 'Knight takes f7. That is a blunder!', 'Bishop takes f7. That is a blunder!'],
    ['another square', 'Knight takes f7. That is a blunder!', 'Knight takes f6. That is a blunder!'],
    ['a move that was not played', 'Knight takes f7. That is a blunder!', 'Knight takes f7. That is a blunder! Queen to h5 was better.'],
    ['a move in short', 'Knight takes f7. That is a blunder!', 'Nxf7! Knight takes f7. That is a blunder!'],
    ['who attacks whom', 'The bishop on g5 attacks the knight on f6.', 'The knight on f6 attacks the bishop on g5.'],
    ['a passive', 'The bishop on g5 attacks the knight on f6.', 'The bishop on g5 is attacked by the knight on f6.'],
    ['a passive without "by"', 'The bishop on g5 attacks the knight on f6.', 'The bishop on g5 is attacked, the knight on f6 has it.'],
    ['another colour', 'White wins with 3 points less on the board.', 'Black wins with 3 points less on the board.'],
    ['a lost "not"', 'It is not a mistake, sadly.', 'It is a mistake, sadly.'],
    ['a hidden "not"', 'That is a blunder!', "That isn't a blunder!"],
    ['a threat that does not exist', 'Knight takes f7.', 'Knight takes f7, with a fork!'],
    ['the wrong result', 'Bishop to b5. Check!', 'Bishop to b5. Checkmate!'],
    ['the wrong number', 'White is on 68%.', 'White is on 86%.'],
    ['numbers in the wrong order', 'White falls from 77% to 68%.', 'White falls from 68% to 77%.'],
    ['numbers for the wrong side', 'That is 68% for White, and 32% for Black.', "It is 68%. White has 32%, and that's for Black."],
    ['up for down', 'White falls from 77% to 68%.', 'White climbs from 77% to 68%.'],
    ['a number in words', 'White is on 68%.', 'White is on 68%, up three.'],
    ['praise for a blunder', 'Knight takes f7. That is a blunder!', 'Brilliant! Knight takes f7. That is a blunder!'],
    ['almost', 'Knight takes f7. Checkmate!', 'Knight takes f7. Almost checkmate!'],
    ['a player', 'Knight takes f7.', 'Morphy! Knight takes f7.'],
    ['a prediction', 'White is on 68%.', 'White will win. White is on 68%.'],
    ['doubt', 'Knight takes f7. Checkmate!', 'Knight takes f7. Checkmate?'],
    ['another alphabet', 'Knight takes f7.', 'Knight takes f7. Шах!'],
    ['code', 'Knight takes f7.', '<b>Knight takes f7.</b>'],
    ['nothing', 'Knight takes f7.', ''],
    ['a speech', 'Knight takes f7.', `Knight takes f7. ${'Wow, look at that, friends! '.repeat(5)}`],
  ])('is refused: %s', (_, line, polished) => {
    expect(saysTheSame(line, line)).toBe(true);
    expect(saysTheSame(polished, line)).toBe(false);
  });
});

// Every real line, damaged in every way a careless AI might
it('refuses every real line with one fact changed, added, lost or swapped', () => {
  const swaps: [RegExp, string][] = [
    [/\bWhite\b/, 'Black'], [/\bBlack\b/, 'White'], [/\bour\b/i, 'their'], [/\btheir\b/i, 'our'],
    [/\bknight\b/i, 'bishop'], [/\bbishop\b/i, 'knight'], [/\brook\b/i, 'queen'], [/\bqueen\b/i, 'rook'], [/\bpawn\b/i, 'rook'],
    [/\b([a-h])([1-8])\b/, 'a0'], [/\d+%/, '100%'], [/\b(not|nobody|nothing|no(, no)*)\b/i, ''], [/\battacks\b/, 'guards'],
    [/$/, ' The queen is lost.'], [/$/, ' It is a draw.'], [/^/, 'Not true! '],
  ];
  let tried = 0;
  const missed: string[] = [];
  for (const line of written) {
    expect(saysTheSame(line, line)).toBe(true);
    const damaged = swaps.flatMap(([from, to]) => (from.test(line) ? [line.replace(from, to)] : []));
    const facts = factsOf(line);
    // Two different facts the other way round
    facts.slice(1).forEach((_, i) => {
      const swapped = [...facts];
      [swapped[i], swapped[i + 1]] = [swapped[i + 1], swapped[i]];
      damaged.push(swapped.join(' '));
    });
    tried += damaged.length;
    missed.push(...damaged.filter((bad) => saysTheSame(bad, line)));
  }
  expect(missed).toEqual([]);
  expect(tried).toBeGreaterThan(1000);
});
