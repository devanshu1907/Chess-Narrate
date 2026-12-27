// Draws the picture for a shared game. A free Cloudflare function gets 10 milliseconds, too little for an image
// library or for working pixel by pixel. So scripts/build-preview-art.mjs draws and colours every part beforehand,
// and this only copies rows. The size is a compromise too: compressing 1200 x 630 alone would take most of the time.
import { readPreview } from './preview';

export const WIDTH = 800;
export const HEIGHT = 420;
const STRIDE = WIDTH + 1; // a PNG row starts with a byte that says how it is packed. 0 is "as it is".

const BOARD = { x: 406, y: 26 };
const TEXT = { x: 40, width: 345, line: 37 };

type Strip = [width: number, height: number, offset: number];
type Glyph = [advance: number, left: number, top: number, ...Strip];
interface Index {
  palette: number[]; // red, green, blue. Place 0 is the background.
  square: number; // the size of one
  squares: number[]; // where their colours are in the palette: light, dark, and both for the last move
  pieces: Record<string, number>; // each is drawn once for every kind of square, in that order
  labels: Record<'brand' | 'v' | 'white' | 'black', Strip>;
  glyphs: Record<string, Glyph>;
}
export type Art = Index & { pixels: Uint8Array }; // a byte per pixel, which is its place in the palette

// The file is the length of a JSON index, the index, then the pixels
export function openArt(file: ArrayBuffer): Art {
  const length = new DataView(file).getUint32(0, true);
  return { ...JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, length))), pixels: new Uint8Array(file, 4 + length) };
}

const place = (x: number, y: number) => y * STRIDE + 1 + x;

function copy(image: Uint8Array, art: Art, [width, height, offset]: Strip, x: number, y: number) {
  for (let row = 0; row < height; row++) {
    image.set(art.pixels.subarray(offset + row * width, offset + (row + 1) * width), place(x, y + row));
  }
}

const widthOf = (art: Art, text: string) => [...text].reduce((sum, char) => sum + art.glyphs[char][0], 0);

// At most two lines, cut short with "…" if it still doesn't fit
function wrapName(art: Art, name: string): string[] {
  const fits = (text: string) => widthOf(art, text) <= TEXT.width;
  const lines = [''];
  for (const word of name.split(/\s+/)) {
    const longer = `${lines.at(-1)} ${word}`.trim();
    if (lines.length === 2 || lines[0] === '' || fits(longer)) lines[lines.length - 1] = longer;
    else lines.push(word);
  }
  return lines.map((line) => {
    if (fits(line)) return line;
    const chars = [...line];
    while (!fits(`${chars.join('')}…`)) chars.pop();
    return `${chars.join('').trimEnd()}…`;
  });
}

function drawPixels(art: Art, query: URLSearchParams): Uint8Array<ArrayBuffer> | null {
  const { white, black, side, board } = readPreview(query);
  if (!board) return null;
  const image = new Uint8Array(STRIDE * HEIGHT);

  const size = art.square;
  for (let index = 0; index < 64; index++) {
    const seen = side === 'black' ? 63 - index : index;
    const [column, row] = [seen % 8, seen >> 3];
    const kind = ((column + row) % 2) + (board.lastMove.includes(index) ? 2 : 0);
    const [x, y] = [BOARD.x + column * size, BOARD.y + row * size];
    const piece = board.squares[index];
    if (piece) copy(image, art, [size, size, art.pieces[piece] + kind * size * size], x, y);
    else for (let line = 0; line < size; line++) image.fill(art.squares[kind], place(x, y + line), place(x + size, y + line));
  }

  // A name in letters we have no drawings for is still in the preview's title
  const drawable = (name: string | null, fallback: string) => {
    const text = name?.normalize();
    return text && [...text].every((char) => /\s/.test(char) || art.glyphs[char]) ? text : fallback;
  };
  const names = [wrapName(art, drawable(white, 'White')), wrapName(art, drawable(black, 'Black'))];

  copy(image, art, art.labels.brand, TEXT.x, 34);
  let baseline = 188 - ((names.flat().length - 2) * TEXT.line) / 2;
  names.forEach((lines, i) => {
    if (i) {
      copy(image, art, art.labels.v, TEXT.x, Math.round(baseline) - 25);
      baseline += TEXT.line - 3;
    }
    for (const line of lines) {
      let x = TEXT.x;
      for (const char of line) {
        const [advance, left, top, ...strip] = art.glyphs[char];
        copy(image, art, strip, Math.round(x) + left, Math.round(baseline) - top);
        x += advance;
      }
      baseline += TEXT.line;
    }
  });
  if (board.toMove) copy(image, art, art.labels[board.toMove], TEXT.x, 340);
  return image;
}

const CRC = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let bit = 0; bit < 8; bit++) n = n & 1 ? (n >>> 1) ^ 0xedb88320 : n >>> 1;
  return n;
});

function chunk(name: string, data: Uint8Array): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(data.length + 12);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, data.length);
  bytes.set(new TextEncoder().encode(name), 4);
  bytes.set(data, 8);
  let crc = -1;
  for (let i = 4; i < data.length + 8; i++) crc = CRC[(crc ^ bytes[i]) & 255] ^ (crc >>> 8);
  view.setUint32(data.length + 8, ~crc);
  return bytes;
}

// The picture as a PNG, or null if the address holds no position
export async function drawPreview(art: Art, query: URLSearchParams): Promise<Blob | null> {
  const image = drawPixels(art, query);
  if (!image) return null;
  const header = new Uint8Array(13);
  new DataView(header.buffer).setUint32(0, WIDTH);
  new DataView(header.buffer).setUint32(4, HEIGHT);
  header.set([8, 3], 8); // 8 bits per pixel, from a palette
  const packed = new Response(new Blob([image]).stream().pipeThrough(new CompressionStream('deflate')));
  return new Blob([
    Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10),
    chunk('IHDR', header),
    chunk('PLTE', Uint8Array.from(art.palette)),
    chunk('IDAT', new Uint8Array(await packed.arrayBuffer())),
    chunk('IEND', new Uint8Array()),
  ], { type: 'image/png' });
}
