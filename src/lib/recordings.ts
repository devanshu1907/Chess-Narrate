// Plays the Narrator Panel's recorded lines. They are files on our own site, so they have no limit and cost nothing.
import { fileOf, linesOf, type Personality } from '../data/narratorLines';
import { playLine } from './cloudVoices';
import { audioContext } from './sounds';

const TOO_SLOW = 3000;
const PAUSE = 0.25; // seconds between two recordings

// The recorded lines that make up a text, or null if part of it was never recorded
export function splitIntoLines(who: Personality, text: string): string[] | null {
  const known = linesOf(who);
  const lines: string[] = [];
  for (let rest = text.trim(); rest; ) {
    const line = known.find((candidate) => rest === candidate || rest.startsWith(`${candidate} `));
    if (!line) return null;
    lines.push(line);
    rest = rest.slice(line.length).trim();
  }
  return lines.length ? lines : null;
}

let latest = 0; // goes up with every text, so one that loads slowly doesn't talk over the next

async function load(context: AudioContext, file: string) {
  const response = await fetch(`/${file}`, { signal: AbortSignal.timeout(TOO_SLOW) });
  if (!response.ok || !response.headers.get('Content-Type')?.startsWith('audio/')) throw new Error(`${file}: ${response.status}`);
  return context.decodeAudioData(await response.arrayBuffer());
}

export const skipRecording = () => { latest++; };

// True once it has been said to its end
export async function sayRecorded(who: Personality, text: string): Promise<boolean> {
  const me = ++latest;
  const context = audioContext();
  const lines = splitIntoLines(who, text);
  if (!context || !lines) return false;
  try {
    const clips = await Promise.all(lines.map((line) => load(context, fileOf(who, line))));
    if (me !== latest) return false;
    const pause = Math.round(PAUSE * context.sampleRate);
    const all = context.createBuffer(1, clips.reduce((sum, { length }) => sum + length + pause, 0), context.sampleRate);
    let at = 0;
    for (const clip of clips) {
      all.copyToChannel(clip.getChannelData(0), 0, at);
      at += clip.length + pause;
    }
    return await playLine(all);
  } catch (error) {
    console.warn('Could not play the recording:', error);
    return false;
  }
}
