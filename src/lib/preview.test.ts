import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { turningPoint } from './beats';
import { GAME_NAMES, loadGame } from './fixtures/load';
import type { GameDetails } from './pgn';
import { previewTags, unpackBoard } from './preview';
import { drawPreview, HEIGHT, openArt, WIDTH } from './previewImage';
import { shareLink } from './share';

const file = readFileSync(new URL('../data/preview-art.bin', import.meta.url));
const art = openArt(file.buffer.slice(file.byteOffset, file.byteOffset + file.length) as ArrayBuffer);
const details: GameDetails = { white: { name: 'Paul Morphy' }, black: { name: 'Duke Karl & "Count" Isouard' }, result: '1-0' };
const opera = loadGame('opera-game');
const turning = turningPoint(opera)!.index;
const linkFor = (...rest: [side: 'white' | 'black' | null, turning?: number]) =>
  new URL(shareLink('https://chessnarrate.com', opera, details, ...rest));

const fenSquares = (fen: string) => new Chess(fen, { skipValidation: true }).board().flat()
  .map((piece) => (piece ? (piece.color === 'w' ? piece.type.toUpperCase() : piece.type) : ''));

it.each(GAME_NAMES)('%s: the link holds the position before its turning point', (name) => {
  const game = loadGame(name);
  const { index } = turningPoint(game)!;
  const board = unpackBoard(new URL(shareLink('https://x.com', game, null, null, index)).searchParams.get('p'))!;
  expect(board.squares).toEqual(fenSquares(game.moves[index - 1].fen));
  expect(board.toMove).toBe(new Chess(game.moves[index - 1].fen).turn() === 'w' ? 'white' : 'black');
  expect(board.lastMove).toHaveLength(2);
});

it('holds the final position if there is no turning point, and the first one if that is where it is', () => {
  const boardOf = (link: URL) => unpackBoard(link.searchParams.get('p'))!;
  expect(boardOf(linkFor(null))).toMatchObject({ squares: fenSquares(opera.moves.at(-1)!.fen), toMove: null });
  expect(boardOf(linkFor(null, 0))).toEqual({ squares: fenSquares(opera.startFen), lastMove: [], toMove: 'white' });
});

it.each([null, '', 'x', '8-8-8-8-8-8-8.e2e4.w', '9-8-8-8-8-8-8-8..', '8-8-8-8-8-8-8-8.e2e9.w', '8-8-8-8-8-8-8-88..'])('refuses the position %j', (packed) => {
  expect(unpackBoard(packed)).toBeNull();
});

it('puts names, side and picture in the tags', () => {
  const link = linkFor('black', turning);
  const tags = previewTags(link);
  expect(tags['og:url']).toBe(link.href);
  expect(tags['og:title']).toBe('Paul Morphy v Duke Karl & "Count" Isouard');
  expect(tags['og:description']).toContain('cheering for Duke Karl');
  expect(tags['twitter:image']).toBe(tags['og:image']);
  const image = new URL(tags['og:image']);
  expect(image.pathname).toBe('/og');
  expect(image.searchParams.get('p')).toBe(link.searchParams.get('p'));
  expect(image.searchParams.has('m')).toBe(false);
  expect([tags['og:image:width'], tags['og:image:height']]).toEqual([String(WIDTH), String(HEIGHT)]);
});

it('leaves the usual title and picture for a link without names or a position', () => {
  expect(previewTags(new URL('https://chessnarrate.com/g/?m=BAN'))).toEqual({ 'og:url': 'https://chessnarrate.com/g/?m=BAN' });
});

// Unpacks a PNG into one palette place per pixel, checking its shape on the way
async function pixelsOf(query: URLSearchParams) {
  const png = Buffer.from(await (await drawPreview(art, query))!.arrayBuffer());
  expect(png.readUInt32BE(16)).toBe(WIDTH);
  expect(png.readUInt32BE(20)).toBe(HEIGHT);
  const rows = inflateSync(png.subarray(png.indexOf('IDAT') + 4, png.length - 16));
  expect(rows).toHaveLength((WIDTH + 1) * HEIGHT);
  for (let y = 0; y < HEIGHT; y++) expect(rows[y * (WIDTH + 1)]).toBe(0);
  return (x: number, y: number) => rows[y * (WIDTH + 1) + 1 + x];
}

it('draws the board from the side in the link, whatever the names', async () => {
  const link = linkFor('white', turning);
  const white = await pixelsOf(link.searchParams);
  link.searchParams.set('s', 'b');
  link.searchParams.set('b', '李'.repeat(40));
  const black = await pixelsOf(link.searchParams);
  // The middle of each square tells which piece is on it. Upside down, the same pieces are on the opposite squares.
  const { squares } = unpackBoard(link.searchParams.get('p'))!;
  const middle = art.square * 30 + 23;
  squares.forEach((piece, i) => {
    const at = (place: number) => [406 + (place % 8) * 46 + 23, 26 + (place >> 3) * 46 + 30] as const;
    const shade = (color: number) => (color - art.squares[0]) % 24; // the same on every kind of square
    expect(shade(white(...at(i)))).toBe(piece ? shade(art.pixels[art.pieces[piece] + middle]) : 0);
    expect(shade(black(...at(63 - i)))).toBe(shade(white(...at(i))));
  });
});

it('survives names of any shape', async () => {
  for (const name of ['W'.repeat(40), 'a b c d e f g h i j k l m n o p q r s t', 'Zoë Ğ', '👑', '   ', '__proto__', 'constructor']) {
    const query = new URLSearchParams({ p: linkFor(null, turning).searchParams.get('p')!, w: name, b: name });
    await pixelsOf(query);
  }
});

it('has no picture without a position', async () => {
  expect(await drawPreview(art, new URLSearchParams({ w: 'Ann', b: 'Bo' }))).toBeNull();
});
