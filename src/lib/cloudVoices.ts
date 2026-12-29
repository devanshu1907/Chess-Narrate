// The commentators' better voices, made on our server (see functions/voice.ts), which has a daily limit.
// Every call can fail, and then the browser's own voices say the line.
import { fileOf } from '../data/narratorLines';
import { report } from './events';
import { sayable } from './sayable';
import { audioContext } from './sounds';
import { CLASSIC_ID } from './styleId';
import type { Speaker } from './voices';

const SPELLING = '2'; // browsers keep a line for 30 days. Raise this when sayable.ts changes, so they ask again.
const TOO_SLOW = 3000; // the show can't wait longer than this for a line

let isOff = false; // the limit is reached, or this site has no voices. Asking again would only cost time.
const stamps = new Map<string, string>(); // for polished lines, which the server wouldn't know otherwise
let style = CLASSIC_ID; // the server looks a line up in its style's file
const lines = new Map<string, Promise<AudioBuffer | null>>();
let isRecorded = false; // the homepage's show. Its lines are files on our own site, so they never use up the limit.
let playing: { stop(): void } | null = null;
let hushes = 0; // goes up when everyone has to be quiet, so a line that is still on its way isn't played

export const stampLine = (who: Speaker, text: string, stamp: string) => stamps.set(`${who} ${text}`, stamp);

export const setVoiceStyle = (id: string) => { style = id; };

export const setRecordedLines = (isOn: boolean) => { isRecorded = isOn; };

export const isVoiceOff = () => isOff;

const radioLines = new Set<string>(); // the ones made since the page opened. The browser keeps them, so they cost nothing more.

// Whether today's limit has room for a whole radio show. It leaves some for the broadcasts, see functions/voice.ts.
export async function hasRoomForRadio(script: { who: Speaker; text: string }[], signal: AbortSignal): Promise<boolean> {
  if (isOff) return false;
  const toMake = new Map(script.map(({ who, text }) => [`${who} ${text}`, sayable(text).length])); // the same line is made once
  for (const key of radioLines) toMake.delete(key);
  if (!toMake.size) return true;
  const response = await fetch('/voice?left&for=radio', { signal: AbortSignal.any([AbortSignal.timeout(TOO_SLOW), signal]) });
  if (!response.ok) return false;
  const { left } = await response.json();
  return [...toMake.values()].reduce((sum, letters) => sum + letters, 0) <= left;
}

// A line as an audio file, or null if the server says no
export async function fetchSpeech(who: Speaker, text: string, { signal, isRadio = false }: { signal?: AbortSignal; isRadio?: boolean } = {}): Promise<ArrayBuffer | null> {
  const key = `${who} ${text}`;
  const stamp = stamps.get(key);
  const query = new URLSearchParams({ who, text, v: SPELLING, ...(style !== CLASSIC_ID && { style }), ...(stamp && { stamp }), ...(isRadio && { for: 'radio' }) });
  const response = await fetch(`/voice?${query}`, { signal: AbortSignal.any([AbortSignal.timeout(25_000), ...(signal ? [signal] : [])]) }).catch((error) => {
    if (!signal?.aborted) report('voice');
    throw error;
  });
  if (response.ok && response.headers.get('Content-Type')?.startsWith('audio/')) {
    const sound = await response.arrayBuffer();
    if (isRadio) radioLines.add(key);
    return sound;
  }
  // Reaching the limit is no failure, and neither is a host without our functions
  if (![404, 429].includes(response.status)) report('voice');
  // 400 and 502 are about this line only, and the radio's limit is reached before the one for broadcasts
  if (![400, 502].includes(response.status) && !(isRadio && response.status === 429)) isOff = true;
  return null;
}

async function fetchRecording(who: Speaker, text: string): Promise<ArrayBuffer | null> {
  const response = await fetch(`/${fileOf(who, text)}`, { signal: AbortSignal.timeout(25_000) });
  return response.ok && response.headers.get('Content-Type')?.startsWith('audio/') ? response.arrayBuffer() : null;
}

// Asks for a line before it is needed, because making it takes a moment
export function prepareLine(who: Speaker, text: string): Promise<AudioBuffer | null> {
  const context = audioContext();
  if (!context) return Promise.resolve(null);
  const key = `${who} ${text}`;
  let line = lines.get(key);
  if (!line) {
    if (isOff && !isRecorded) return Promise.resolve(null); // the lines that did arrive can still be played
    line = (isRecorded ? fetchRecording(who, text) : fetchSpeech(who, text)).then((data) => data && context.decodeAudioData(data)).catch(() => null).then((audio) => {
      if (!audio) lines.delete(key); // try again if it comes up again
      return audio;
    });
    lines.set(key, line);
  }
  return line;
}

// True once the line has been said to its end
export async function sayLine(who: Speaker, text: string): Promise<boolean> {
  const before = hushes;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const audio = await Promise.race([
    prepareLine(who, text),
    new Promise<null>((resolve) => { timer = setTimeout(() => resolve(null), TOO_SLOW); }),
  ]);
  clearTimeout(timer);
  return !!audio && before === hushes && playLine(audio);
}

// Plays it in place of any other line. True once it has been heard to its end.
export function playLine(audio: AudioBuffer): Promise<boolean> {
  const context = audioContext();
  if (context?.state !== 'running') return Promise.resolve(false);
  return new Promise((resolve) => {
    const source = context.createBufferSource();
    source.buffer = audio;
    source.connect(context.destination);
    const finish = (said: boolean) => {
      clearTimeout(stuck);
      source.onended = null;
      if (playing === me) playing = null;
      resolve(said);
    };
    const me = { stop: () => { source.stop(); finish(false); } };
    // A phone call can stop the sound without telling us
    const stuck = setTimeout(() => me.stop(), audio.duration * 1000 + 2000);
    source.onended = () => finish(true);
    playing?.stop();
    playing = me;
    source.start();
  });
}

export function hushLines() {
  hushes++;
  playing?.stop();
}

export const forgetLines = () => lines.clear();
