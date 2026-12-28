import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { COMMENTS, DRAW, fileOf, linesOf, PERSONALITIES, type CommentQuality } from '../data/narratorLines';
import { commentOn } from './narrator';
import { splitIntoLines } from './recordings';

const QUALITIES = Object.keys(COMMENTS.sarcastic) as CommentQuality[];

describe.each(PERSONALITIES)('%s', (who) => {
  it('has a recording of everything it can say', () => {
    for (const quality of QUALITIES) {
      for (const piece of 'pnbrqk') {
        for (const end of ['f1', 'f2', 'xf3', 'f4+', 'xf5+', 'f6', 'xf7#', 'f8#']) {
          const text = commentOn({ san: piece.toUpperCase() + end, piece }, quality, who);
          expect(text).not.toMatch(/[{}]|undefined/);
          expect(splitIntoLines(who, text), text).not.toBeNull();
          expect(splitIntoLines(who, `${text} ${DRAW[who]}`)!.at(-1)).toBe(DRAW[who]);
        }
      }
    }
  });

  // If this fails, run scripts/record-narrator.mjs
  it('has a file for every line, and no others', () => {
    const files = linesOf(who).map((line) => fileOf(who, line));
    expect(new Set(files).size).toBe(files.length);
    expect(files.filter((file) => !existsSync(`public/${file}`))).toEqual([]);
    expect(readdirSync(`public/voices/${who}`).filter((name) => name.endsWith('.mp3'))).toHaveLength(files.length);
    // 48,000 bits a second, so a file that is far too short for its words was cut off
    for (const line of linesOf(who)) {
      const seconds = readFileSync(`public/${fileOf(who, line)}`).length / 6000;
      expect(line.length / seconds, line).toBeLessThan(26);
      expect(line.length / seconds, line).toBeGreaterThan(6);
    }
  });
});

it('does not try to say anything else', () => {
  expect(splitIntoLines('pirate', 'Gemini wrote this.')).toBeNull();
  expect(splitIntoLines('pirate', `${linesOf('pirate')[0]} And this is new.`)).toBeNull();
  expect(splitIntoLines('pirate', '')).toBeNull();
});
