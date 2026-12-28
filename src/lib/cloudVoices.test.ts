import { beforeEach, expect, it, vi } from 'vitest';
import { sayable } from './sayable';

const report = vi.fn();
vi.mock('./events', () => ({ report }));
vi.mock('./sounds', () => ({ audioContext: () => ({ decodeAudioData: async () => ({}) }) }));

const LINES = [
  { who: 'caller', text: 'Knight takes f7.', pause: 0 },
  { who: 'analyst', text: 'Black is winning.', pause: 0 },
  { who: 'analyst', text: 'Black is winning.', pause: 0 },
] as const;
const NEEDED = sayable(LINES[0].text).length + LINES[1].text.length; // the same line is only made once

let left = 0;
let lineStatus = 200;
const asked: URL[] = [];
const signal = new AbortController().signal;
let voices: typeof import('./cloudVoices');
let radioFile: typeof import('./radioFile');

beforeEach(async () => {
  asked.length = 0;
  lineStatus = 200;
  vi.resetModules(); // it remembers what it was told
  vi.stubGlobal('OfflineAudioContext', class {});
  vi.stubGlobal('fetch', async (path: string) => {
    const url = new URL(path, 'https://x.com');
    asked.push(url);
    if (url.searchParams.has('left')) return Response.json({ left });
    return new Response('sound', { status: lineStatus, headers: { 'Content-Type': lineStatus === 200 ? 'audio/mpeg' : 'text/plain' } });
  });
  voices = await import('./cloudVoices');
  radioFile = await import('./radioFile');
});

it('asks for no line of a radio show that does not fit', async () => {
  left = NEEDED - 1;
  expect(await radioFile.makeRadioFile([...LINES], signal, () => {})).toBeNull();
  expect(asked.map(({ search }) => search)).toEqual(['?left&for=radio']);
  left = NEEDED;
  expect(await voices.hasRoomForRadio([...LINES], signal)).toBe(true);
});

it('leaves the broadcast its voices when the radio has used its part', async () => {
  lineStatus = 429;
  expect(await voices.fetchSpeech('caller', LINES[0].text, { isRadio: true })).toBeNull();
  expect(asked[0].searchParams.get('for')).toBe('radio');
  expect(voices.isVoiceOff()).toBe(false);
  expect(await voices.fetchSpeech('caller', LINES[0].text)).toBeNull();
  expect(asked[1].searchParams.has('for')).toBe(false);
  expect(voices.isVoiceOff()).toBe(true);
});

it('can always make a show again that it has just made', async () => {
  for (const { who, text } of LINES) await voices.fetchSpeech(who, text, { isRadio: true });
  left = 0;
  expect(await voices.hasRoomForRadio([...LINES], signal)).toBe(true);
});

it('counts a voice that fails, but not a limit that is reached', async () => {
  report.mockReset();
  lineStatus = 429;
  await voices.fetchSpeech('caller', LINES[0].text);
  expect(report).not.toHaveBeenCalled();
  lineStatus = 502;
  await voices.fetchSpeech('caller', LINES[0].text);
  expect(report).toHaveBeenCalledWith('voice');
});

it("plays the homepage's lines from our own files, even when the limit is reached", async () => {
  lineStatus = 429;
  await voices.fetchSpeech('caller', LINES[0].text);
  expect(voices.isVoiceOff()).toBe(true);
  lineStatus = 200;
  asked.length = 0;
  voices.setRecordedLines(true);
  expect(await voices.prepareLine('caller', LINES[0].text)).not.toBeNull();
  expect(asked.map(({ pathname }) => pathname)).toEqual([expect.stringMatching(/^\/voices\/caller\/\w+\.mp3$/)]);
  voices.setRecordedLines(false);
  expect(await voices.prepareLine('caller', LINES[1].text)).toBeNull();
  expect(asked).toHaveLength(1);
});
