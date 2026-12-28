import { Chess } from 'chess.js';

// Four short recordings of wood, from Kenney's "Impact Sounds" (CC0). See public/sounds/License.txt.
export type ChessSound = 'move' | 'capture' | 'check' | 'end';
const SOUNDS: ChessSound[] = ['move', 'capture', 'check', 'end'];

// A sound that would come this late no longer belongs to the move on the board
const TOO_LATE = 1000;

export function soundFor(move: { san: string; fen: string }): ChessSound {
  if (new Chess(move.fen).isGameOver()) return 'end';
  if (move.san.includes('+')) return 'check';
  return move.san.includes('x') ? 'capture' : 'move';
}

let context: AudioContext | null = null;

// Null until the first tap
export const audioContext = () => context;
const buffers: Partial<Record<ChessSound, Promise<AudioBuffer>>> = {};

function load(ctx: AudioContext, name: ChessSound) {
  buffers[name] ??= fetch(`/sounds/${name}.wav`)
    .then((response) => {
      if (!response.ok) throw new Error(`${name}.wav: ${response.status}`);
      return response.arrayBuffer();
    })
    .then((data) => ctx.decodeAudioData(data))
    .catch((error) => {
      delete buffers[name]; // try again next time
      throw error;
    });
  return buffers[name];
}

// Browsers, iPhones above all, keep a page silent until a tap or key press has started its audio
function unlock() {
  if (!context) {
    context = new AudioContext();
    for (const name of SOUNDS) load(context, name).catch(() => {});
  }
  if (context.state !== 'running') context.resume().catch(() => {});
}

// Keeps listening after the first tap, because a phone call or a locked screen stops the audio again.
// Call it when the page opens; it returns the clean-up.
export function unlockSoundsOnTap() {
  const events = ['touchend', 'click', 'keydown'];
  events.forEach((event) => window.addEventListener(event, unlock, true));
  return () => events.forEach((event) => window.removeEventListener(event, unlock, true));
}

// Out loud, or into a recording if it is given one
export async function playSound(name: ChessSound, into?: AudioNode) {
  if (!context) return; // nobody has tapped yet, so the browser wouldn't play it anyway
  const asked = performance.now();
  try {
    const buffer = await load(context, name);
    if (performance.now() - asked > TOO_LATE) return;
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(into ?? context.destination);
    source.start();
  } catch (error) {
    console.warn('Could not play a sound:', error);
  }
}
