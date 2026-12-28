// A person's voice over a game: the sound, and what the board showed at each moment of it. Not a video, so it stays
// small and sharp. The page and functions/record.ts share these rules, so chess.js stays out of here.
import type { Side } from './pgn';

// What the board shows from this moment on: milliseconds, half-moves played, and the arrows, like "e2e4 g1f3"
export type Step = [time: number, played: number, arrows: string];

export interface Recording {
  game: string; // packed by share.ts, like the address of a shared game
  side: Side; // at the bottom of the board
  steps: Step[];
  length: number; // milliseconds
  type: string; // of the sound, like "audio/mp4"
  sound: string; // base64
}

export const LONGEST = 3 * 60_000;
export const MOST_SOUND = 3_600_000; // characters of base64. Chrome on Windows never records AAC below 96 kbit/s.
export const DAYS_KEPT = 90;
const MOST_STEPS = 3000;
const MOST_GAME = 4000; // characters

const TYPE = /^audio\/(mp4|webm|ogg)(;\s?codecs="?[\w.,-]{1,40}"?)?$/;
const ARROWS = /^([a-h][1-8]){2}( ([a-h][1-8]){2}){0,31}$/;
const isWhole = (value: unknown, most: number): value is number => Number.isInteger(value) && (value as number) >= 0 && (value as number) <= most;

// Anybody can send anything to the server, and a page can get an old recording, so both of them ask this
export function isRecording(value: unknown): value is Recording {
  const { game, side, steps, length, type, sound } = (value ?? {}) as Recording;
  return typeof game === 'string' && game.length <= MOST_GAME && /^m=[\w%.~+*=&/-]+$/.test(game)
    && (side === 'white' || side === 'black')
    && isWhole(length, LONGEST + 5000) && length > 0
    && typeof type === 'string' && TYPE.test(type)
    && typeof sound === 'string' && sound.length > 0 && sound.length <= MOST_SOUND && /^[A-Za-z0-9+/]+={0,2}$/.test(sound)
    && Array.isArray(steps) && steps.length > 0 && steps.length <= MOST_STEPS
    && steps.every((step, i) => Array.isArray(step) && step.length === 3
      && isWhole(step[0], LONGEST + 5000) && step[0] >= (i ? steps[i - 1][0] : 0)
      && isWhole(step[1], 1000)
      && typeof step[2] === 'string' && (step[2] === '' || ARROWS.test(step[2])));
}

// What was on the board at this moment
export function stepAt(steps: Step[], time: number): Step {
  let low = 0;
  let high = steps.length - 1;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (steps[middle][0] <= time) low = middle;
    else high = middle - 1;
  }
  return steps[low];
}

export const arrowsOf = ([, , arrows]: Step, color: string) =>
  (arrows ? arrows.split(' ') : []).map((arrow) => ({ startSquare: arrow.slice(0, 2), endSquare: arrow.slice(2), color }));

// Draws the arrow, or takes it away if it was there
export function toggleArrow(arrows: string, arrow: string) {
  const all = arrows ? arrows.split(' ') : [];
  return (all.includes(arrow) ? all.filter((other) => other !== arrow) : [...all, arrow].slice(-32)).join(' ');
}

export const formatTime = (milliseconds: number) => {
  const seconds = Math.floor(milliseconds / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
};

// MP4 first: every phone plays it. Firefox can't make it.
const FORMATS = ['audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/webm;codecs=opus', 'audio/ogg;codecs=opus'];
export const recordingFormat = () =>
  typeof MediaRecorder === 'undefined' || !navigator.mediaDevices ? undefined : FORMATS.find((format) => MediaRecorder.isTypeSupported(format));

export async function toBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let text = '';
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(text);
}

export const toBlob = ({ sound, type }: Pick<Recording, 'sound' | 'type'>) =>
  new Blob([Uint8Array.from(atob(sound), (char) => char.charCodeAt(0))], { type });

// ---- The server's side of it

export class RecordingError extends Error {} // its message is for the visitor

// The key that deletes a recording stays in the browser that made it
const KEYS = 'chess-recordings';

function keys(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(KEYS) ?? '{}') ?? {};
  } catch {
    return {};
  }
}

function keep(all: Record<string, string>) {
  try {
    localStorage.setItem(KEYS, JSON.stringify(all));
  } catch {
    // Storage is blocked. The recording goes by itself after 90 days.
  }
}

export const canDelete = (id: string) => Object.hasOwn(keys(), id);

const TRY_LATER = "It couldn't be saved. Check your connection and try again.";

// Returns its id
export async function saveRecording(recording: Recording): Promise<string> {
  const response = await fetch('/record', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(recording),
  }).catch(() => null);
  if (response?.status === 429) throw new RecordingError('No more recordings can be saved today. Try again tomorrow.');
  if (response?.status === 507) throw new RecordingError('There is no room for more recordings at the moment. Try again in a few days.');
  if (response?.status === 503) throw new RecordingError("Recordings can't be shared at the moment.");
  const saved = response?.ok ? await response.json().catch(() => null) : null;
  if (typeof saved?.id !== 'string') throw new RecordingError(TRY_LATER);
  keep({ ...keys(), [saved.id]: saved.key });
  return saved.id;
}

export async function loadRecording(id: string): Promise<Recording> {
  const response = await fetch(`/record?${new URLSearchParams({ id })}`).catch(() => null);
  if (response?.status === 404 || response?.status === 400) {
    throw new RecordingError(`This recording isn't here any more. They are deleted after ${DAYS_KEPT} days, or by whoever made them.`);
  }
  const recording: unknown = response?.ok ? await response.json().catch(() => null) : null;
  if (!isRecording(recording)) throw new RecordingError("The recording couldn't be loaded. Check your connection and try again.");
  return recording;
}

export async function deleteRecording(id: string): Promise<void> {
  const { [id]: key, ...others } = keys();
  const response = await fetch(`/record?${new URLSearchParams({ id })}`, { method: 'DELETE', headers: { 'X-Delete-Key': key ?? '' } }).catch(() => null);
  if (!response?.ok && response?.status !== 404) throw new RecordingError("It couldn't be deleted. Check your connection and try again.");
  keep(others);
}
