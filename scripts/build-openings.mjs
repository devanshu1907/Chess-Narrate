// Builds public/openings.json from Lichess's opening names (public domain, CC0):
// https://github.com/lichess-org/chess-openings
// Run it again to pick up new names: node scripts/build-openings.mjs
import { writeFile } from 'node:fs/promises';
import { Chess } from 'chess.js';
import { openingKey } from '../src/lib/openings.ts';

const files = await Promise.all(
  ['a', 'b', 'c', 'd', 'e'].map(async (letter) => {
    const url = `https://raw.githubusercontent.com/lichess-org/chess-openings/master/${letter}.tsv`;
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${url}: ${response.status}`);
    return response.text();
  })
);

const names = {};
for (const line of files.flatMap((file) => file.trim().split('\n').slice(1))) {
  const [, name, pgn] = line.trim().split('\t');
  const chess = new Chess();
  chess.loadPgn(pgn);
  names[openingKey(chess.fen())] = name;
}

const sorted = Object.fromEntries(Object.entries(names).sort(([a], [b]) => (a < b ? -1 : 1)));
await writeFile(new URL('../public/openings.json', import.meta.url), JSON.stringify(sorted));
console.log(`${Object.keys(sorted).length} openings saved`);
