// The commentators' better voices, made on our server (see functions/voice.ts), which has a daily limit.
// Every call can fail, and then the browser's own voices say the line.
import { audioContext } from './sounds';
import { CLASSIC_ID } from './styleId';
import type { Speaker } from './voices';

const SPELLING = '2'; // browsers keep a line for 30 days. Raise this when sayable.ts changes, so they ask again.
const TOO_SLOW = 3000; // the show can't wait longer than this for a line

let isOff = false; // the limit is reached, or this site has no voices. Asking again would only cost time.
const stamps = new Map<string, string>(); // for polished lines, which the server wouldn't know otherwise
let style = CLASSIC_ID; // the server looks a line up in its style's file
const lines = new Map<string, Promise<AudioBuffer | null>>();
let playing: { stop(): void } | null = null;
let hushes = 0; // goes up when everyone has to be quiet, so a line that is still on its way isn't played

export const stampLine = (who: Speaker, text: string, stamp: string) => stamps.set(`${who} ${text}`, stamp);

export const setVoiceStyle = (id: string) => { style = id; };

export const isVoiceOff = () => isOff;

// A line as an audio file, or null if the server says no
export async function fetchSpeech(who: Speaker, text: string, signal?: AbortSignal): Promise<ArrayBuffer | null> {
  const stamp = stamps.get(`${who} ${text}`);
  const query = new URLSearchParams({ who, text, v: SPELLING, ...(style !== CLASSIC_ID && { style }), ...(stamp && { stamp }) });
  const response = await fetch(`/voice?${query}`, { signal: AbortSignal.any([AbortSignal.timeout(25_000), ...(signal ? [signal] : [])]) });
  if (response.ok && response.headers.get('Content-Type')?.startsWith('audio/')) {
    return response.arrayBuffer();
  }
  // 400 and 502 are about this line only
  if (![400, 502].includes(response.status)) isOff = true;
  return null;
}

// Asks for a line before it is needed, because making it takes a moment
export function prepareLine(who: Speaker, text: string): Promise<AudioBuffer | null> {
  const context = audioContext();
  if (!context) return Promise.resolve(null);
  const key = `${who} ${text}`;
  let line = lines.get(key);
  if (!line) {
    if (isOff) return Promise.resolve(null); // the lines that did arrive can still be played
    line = fetchSpeech(who, text).then((data) => data && context.decodeAudioData(data)).catch(() => null).then((audio) => {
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
