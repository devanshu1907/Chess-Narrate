// Builds public/openings.json (names) and public/opening-moves.json (what is played next) from Lichess's opening names (public domain, CC0):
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
const lines = {}; // openingKey(FEN) -> how many of the named lines go through it
const fens = {};
for (const line of files.flatMap((file) => file.trim().split('\n').slice(1))) {
  const [, name, pgn] = line.trim().split('\t');
  const chess = new Chess();
  chess.loadPgn(pgn);
  names[openingKey(chess.fen())] = name;
  const path = [new Chess().fen(), ...chess.history({ verbose: true }).map((move) => move.after)];
  for (const [key, fen] of new Map(path.map((fen) => [openingKey(fen), fen]))) {
    lines[key] = (lines[key] ?? 0) + 1;
    fens[key] = fen;
  }
}

// Every move that stays in a known line, also by another move order, as "e5 963 c5 512". Most lines first.
const nextMoves = {};
for (const [key, fen] of Object.entries(fens)) {
  const next = new Chess(fen)
    .moves({ verbose: true })
    .map((move) => [move.san, lines[openingKey(move.after)] ?? 0])
    .filter(([, count]) => count > 0)
    .sort(([a, m], [b, n]) => n - m || (a < b ? -1 : 1));
  if (next.length > 0) nextMoves[key] = next.flat().join(' ');
}

const save = (file, values) => {
  const sorted = Object.fromEntries(Object.entries(values).sort(([a], [b]) => (a < b ? -1 : 1)));
  return writeFile(new URL(`../public/${file}`, import.meta.url), JSON.stringify(sorted));
};
await save('openings.json', names);
await save('opening-moves.json', nextMoves);
console.log(`${Object.keys(names).length} openings and ${Object.keys(nextMoves).length} positions saved`);
