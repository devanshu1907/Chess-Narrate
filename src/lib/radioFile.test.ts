import { expect, it } from 'vitest';
import { joinClips, RATE } from './radioFile';

it('puts the clips one after the other, with their silences', () => {
  const { file, chapters } = joinClips([
    { sound: new Float32Array(RATE).fill(0.5), pause: 500, isChapter: true },
    { sound: new Float32Array(RATE / 2).fill(2), pause: 0 }, // too loud, so it's cut off and doesn't wrap around
    { sound: new Float32Array(10).fill(-1), pause: 0, isChapter: true },
  ]);
  expect(chapters).toEqual([0, 2]);
  const view = new DataView(file);
  expect(new TextDecoder().decode(file.slice(0, 4))).toBe('RIFF');
  expect(view.getUint32(4, true)).toBe(file.byteLength - 8);
  expect(view.getUint32(24, true)).toBe(RATE);
  expect(view.getUint32(40, true)).toBe(file.byteLength - 44);
  const samples = new Int16Array(file, 44);
  expect(samples).toHaveLength(RATE * 2 + 10);
  expect([samples[0], samples[RATE], samples[RATE * 1.5], samples[RATE * 2]]).toEqual([16383, 0, 32767, -32767]);
});
