import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { unpackGame } from '../lib/share';

const [, script] = readFileSync('src/layouts/Layout.astro', 'utf8').match(/<script is:inline>(\s*window\.dataLayer[\s\S]*?)<\/script>/)!;

// The address that Google Analytics gets for a page. Undefined means that it reads the real one.
function sentFor(address: string): string | undefined {
  const window: { dataLayer?: ArrayLike<any>[] } = {};
  const layer: ArrayLike<any>[] = [];
  window.dataLayer = layer;
  new Function('window', 'dataLayer', 'location', script)(window, layer, new URL(address, 'https://chessnarrate.com'));
  return Array.from(layer.find((call) => call[0] === 'config')!)[2].page_location;
}

const GAME = '/g/?m=BAN&w=Anna&b=Ben&p=abc.e2e4.w';

it('never sends a shared game, a player or a recording', () => {
  for (const address of [GAME, `${GAME}#open`, '/g?m=BAN&w=Anna']) expect(sentFor(address)).toBe('https://chessnarrate.com/g/');
  expect(sentFor('/v/?id=secret')).toBe('https://chessnarrate.com/v/');
});

it('keeps where the link was posted', () => {
  expect(sentFor(`${GAME}&utm_source=reddit&utm_medium=post`)).toBe('https://chessnarrate.com/g/?utm_source=reddit&utm_medium=post');
  expect(sentFor(`${GAME}&utm_source=discord`)).toBe('https://chessnarrate.com/g/?utm_source=discord');
});

it('drops any other word, because it could be a name', () => {
  expect(sentFor(`${GAME}&utm_source=Anna&utm_medium=post`)).toBe('https://chessnarrate.com/g/?utm_medium=post');
  expect(sentFor(`${GAME}&utm_source=reddit%26w%3DAnna&utm_campaign=Anna`)).toBe('https://chessnarrate.com/g/');
});

it('leaves the other pages alone', () => {
  expect(sentFor('/?utm_source=reddit')).toBeUndefined();
  expect(sentFor('/season/')).toBeUndefined();
});

it('still opens the game', () => {
  const { moves, details } = unpackGame('?m=BAN&w=Anna&b=Ben&utm_source=reddit&utm_medium=post');
  expect(moves.map(({ san }) => san)).toEqual(['e4', 'e5', 'Nf3']);
  expect(details!.white.name).toBe('Anna');
});
