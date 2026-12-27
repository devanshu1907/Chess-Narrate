// A low pulse, like a heartbeat, that builds as the game gets sharp. Made with the browser's own audio.
import type { BeatGame } from './beats';
import { winChance } from './grade';
import { audioContext } from './sounds';

const SHARP = 20; // a swing of this many points of winning chance is as tense as it gets
const AHEAD = 0.75; // it can be felt coming a few moves early
const BEHIND = 0.6; // and dies away a little faster
const AUDIBLE = 0.15;

// From 0 (calm) to 1, for each move. Broadcasts know what happens next, so the pulse can build before a big swing.
export function tensions(game: BeatGame): number[] {
  const chances = [game.startFen, ...game.moves.map(({ fen }) => fen)].map((fen) => {
    const score = game.evalCache[fen];
    return score === undefined ? null : winChance(score);
  });
  const swings = game.moves.map((_, i) => {
    const before = chances[i];
    const after = chances[i + 1];
    return before === null || after === null ? 0 : Math.abs(after - before);
  });
  return swings.map((_, i) =>
    Math.min(1, Math.max(...swings.map((swing, j) => (swing / SHARP) * (j >= i ? AHEAD ** (j - i) : BEHIND ** (i - j))))));
}

export const beatsPerMinute = (tension: number) => 55 + 75 * tension;
export const loudness = (tension: number) => (tension < AUDIBLE ? 0 : 0.15 + 0.45 * tension);

export interface Pulse {
  set: (tension: number) => void; // 0 is silence, at once
  stop: () => void;
}

export function startPulse(): Pulse {
  const ctx = audioContext();
  if (!ctx) return { set: () => {}, stop: () => {} }; // nobody has tapped yet, so there is no sound at all

  const volume = ctx.createGain();
  volume.gain.value = 0;
  volume.connect(ctx.destination);
  let tension = 0;

  // Phone speakers can't play a real bass note, so there is a softer one an octave and a half above it
  const thump = (at: number, strength: number) => {
    for (const [pitch, share] of [[62, 1], [175, 0.35]]) {
      const tone = ctx.createOscillator();
      const shape = ctx.createGain();
      tone.frequency.setValueAtTime(pitch * 1.5, at);
      tone.frequency.exponentialRampToValueAtTime(pitch, at + 0.08);
      shape.gain.setValueAtTime(0.0001, at);
      shape.gain.exponentialRampToValueAtTime(strength * share, at + 0.015);
      shape.gain.exponentialRampToValueAtTime(0.0001, at + 0.22);
      tone.connect(shape).connect(volume);
      tone.start(at);
      tone.stop(at + 0.25);
    }
  };

  let timer: ReturnType<typeof setTimeout>;
  const beat = () => {
    if (loudness(tension) > 0) {
      thump(ctx.currentTime + 0.02, 1);
      thump(ctx.currentTime + 0.2, 0.6);
    }
    timer = setTimeout(beat, 60_000 / beatsPerMinute(tension));
  };
  beat();

  return {
    set: (next) => {
      tension = next;
      volume.gain.setTargetAtTime(loudness(next), ctx.currentTime, next === 0 ? 0.03 : 0.3);
    },
    stop: () => {
      clearTimeout(timer);
      volume.disconnect();
    },
  };
}
