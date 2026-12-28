// Draws the pieces and letters for link previews into src/data/preview-art.bin (see src/lib/previewImage.ts).
// It is only needed again to change how they look. The font and its reader aren't part of the project, so install
// them in an empty folder and pass that folder:
//   npm i @fontsource/inter fontkit
//   node scripts/build-preview-art.mjs <folder>
// The letters are Inter (https://rsms.me/inter/, SIL Open Font License). The pieces are react-chessboard's (MIT).
import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { defaultPieces } from 'react-chessboard';
import sharp from 'sharp'; // comes with Astro

const folder = resolve(process.argv[2] ?? '.');
const fontkit = createRequire(join(folder, 'package.json'))('fontkit');

const SQUARE = 46;
const BACKGROUND = [10, 10, 10];
const INKS = { white: [237, 237, 237], grey: [163, 163, 163], blue: [0, 112, 243] };
const SQUARES = [[148, 163, 184], [71, 85, 105], [108, 163, 219], [48, 105, 166]]; // light, dark, and both for the last move
const SHADES = 24; // of a piece on a square: 0-7 its see-through black edge, 8-23 black to white

const mix = (from, to, share) => from.map((value, i) => Math.round(value + (to[i] - value) * share));
const palette = [BACKGROUND];
const ink = {}; // a colour's faintest step, just after the background. The 15th is the colour itself.
for (const [name, color] of Object.entries(INKS)) {
  ink[name] = palette.length - 1;
  for (let step = 1; step <= 15; step++) palette.push(mix(BACKGROUND, color, step / 15));
}
const squares = SQUARES.map((square) => {
  const start = palette.length;
  for (let shade = 0; shade < SHADES; shade++) {
    palette.push(shade < 8 ? mix(square, [0, 0, 0], shade / 7) : Array(3).fill((shade - 8) * 17));
  }
  return start;
});

const chunks = [];
let size = 0;
const add = (pixels) => {
  chunks.push(pixels);
  size += pixels.length;
  return size - pixels.length;
};
const rasterize = async (svg) => (await sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer());

const pieces = {};
for (const [name, draw] of Object.entries(defaultPieces)) {
  const data = await rasterize(renderToStaticMarkup(draw()).replace('width="100%" height="100%"', `width="${SQUARE}" height="${SQUARE}"`));
  const shades = Buffer.alloc(SQUARE * SQUARE);
  for (let i = 0; i < shades.length; i++) {
    const alpha = data[i * 4 + 3] / 255; // a see-through pixel is always the black outline
    shades[i] = alpha > 0.94 ? 8 + Math.round(data[i * 4] / 17) : Math.round(alpha * 7);
  }
  const starts = squares.map((start) => add(shades.map((shade) => start + shade)));
  pieces[name[0] === 'w' ? name[1] : name[1].toLowerCase()] = starts[0];
}

const openFonts = (weight) => Promise.all(['latin', 'latin-ext'].map(async (subset) =>
  fontkit.create(await readFile(join(folder, `node_modules/@fontsource/inter/files/inter-${subset}-${weight}-normal.woff2`)))));

// Text as SVG paths. Letters are placed one by one, as the function does with names.
function outline(fonts, text, pixels) {
  let x = 0;
  const paths = [...text].map((char) => {
    const font = fonts.find((option) => option.hasGlyphForCodePoint(char.codePointAt(0)));
    if (!font) return null;
    const glyph = font.glyphForCodePoint(char.codePointAt(0));
    const scale = pixels / font.unitsPerEm;
    const { minX, minY, maxX, maxY } = glyph.bbox; // y goes up here, and down in the picture
    const d = glyph.path.toSVG();
    const path = d && `<path transform="translate(${x}) scale(${scale} ${-scale})" d="${d}"/>`;
    const box = [Math.floor(x + minX * scale), Math.floor(-maxY * scale), Math.ceil(x + maxX * scale), Math.ceil(-minY * scale)];
    x += glyph.advanceWidth * scale;
    return { path, box };
  });
  return { paths, advance: x };
}

async function drawStrip(paths, [left, top, width, height], color) {
  const data = await rasterize(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${left} ${top} ${width} ${height}">${paths.join('')}</svg>`);
  const strip = Buffer.alloc(width * height);
  for (let i = 0; i < strip.length; i++) {
    const step = Math.round(data[i * 4 + 3] / 17);
    strip[i] = step && color(i % width) + step;
  }
  return [width, height, add(strip)];
}

const between = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => String.fromCodePoint(from + i));
const bold = await openFonts(600);
const glyphs = {};
for (const char of [...between(0x20, 0x7e), ...between(0xa1, 0x17f), '…', '’', '–']) {
  const { paths: [glyph], advance } = outline(bold, char, 30);
  if (!glyph) continue;
  const [left, top, right, bottom] = glyph.box;
  const strip = glyph.path ? await drawStrip([glyph.path], [left, top, right - left, bottom - top], () => ink.white) : [0, 0, 0];
  glyphs[char] = [Number(advance.toFixed(2)), left, -top, ...strip];
}

// The words that never change, each line 27 pixels high
const medium = await openFonts(500);
async function drawLabel(lines, color) {
  const drawn = lines.map((line) => outline(medium, line, 20));
  const width = Math.ceil(Math.max(...drawn.map(({ advance }) => advance)));
  const paths = drawn.map(({ paths }, i) => `<g transform="translate(0 ${i * 27})">${paths.map(({ path }) => path).join('')}</g>`);
  return drawStrip(paths, [0, -20, width, lines.length * 27], color);
}
const dot = outline(medium, 'ChessNarrate', 20).advance;
const labels = {
  brand: await drawLabel(['ChessNarrate.'], (x) => (x < dot ? ink.white : ink.blue)),
  v: await drawLabel(['v'], () => ink.grey),
  white: await drawLabel(['White to move.', 'What would you play?'], () => ink.grey),
  black: await drawLabel(['Black to move.', 'What would you play?'], () => ink.grey),
};

const index = Buffer.from(JSON.stringify({ palette: palette.flat(), square: SQUARE, squares, pieces, labels, glyphs }));
const length = Buffer.alloc(4);
length.writeUInt32LE(index.length);
const file = Buffer.concat([length, index, ...chunks]);
await writeFile(new URL('../src/data/preview-art.bin', import.meta.url), file);
console.log(`${Object.keys(glyphs).length} letters, ${Object.keys(pieces).length} pieces, ${palette.length} colours, ${Math.round(file.length / 1024)} KB`);
