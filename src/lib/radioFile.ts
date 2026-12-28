// Puts the whole radio show into one audio file. Phones stop a page's timers and its speech when the screen goes off,
// but they keep playing a file.
import { fetchSpeech, hasRoomForRadio, isVoiceOff } from './cloudVoices';
import type { RadioLine } from './radio';
import type { ChessSound } from './sounds';

export const RATE = 24_000; // samples a second, plenty for speech
const AT_ONCE = 3; // requests
const TRIES = 2;

interface Clip {
  sound: Float32Array;
  pause: number; // milliseconds
  isChapter?: boolean;
}

// One after the other, as a WAV file, and the second at which each chapter starts
export function joinClips(clips: Clip[]): { file: ArrayBuffer; chapters: number[] } {
  const lengths = clips.map(({ sound, pause }) => sound.length + Math.round((pause * RATE) / 1000));
  const total = lengths.reduce((sum, length) => sum + length, 0);
  const file = new ArrayBuffer(44 + total * 2);
  const view = new DataView(file);
  const write = (at: number, text: string) => [...text].forEach((char, i) => view.setUint8(at + i, char.charCodeAt(0)));
  write(0, 'RIFF');
  view.setUint32(4, 36 + total * 2, true);
  write(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // plain samples
  view.setUint16(22, 1, true); // one channel
  view.setUint32(24, RATE, true);
  view.setUint32(28, RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  write(36, 'data');
  view.setUint32(40, total * 2, true);

  const samples = new Int16Array(file, 44);
  const chapters: number[] = [];
  let at = 0;
  clips.forEach(({ sound, isChapter }, i) => {
    if (isChapter) chapters.push(at / RATE);
    for (let j = 0; j < sound.length; j++) samples[at + j] = Math.max(-1, Math.min(1, sound[j])) * 32767;
    at += lengths[i];
  });
  return { file, chapters };
}

// Null if a line can't be had, because half a show is no use to anyone
export async function makeRadioFile(lines: RadioLine[], signal: AbortSignal, onProgress: (done: number) => void) {
  if (!(await hasRoomForRadio(lines, signal))) return null;
  const context = new OfflineAudioContext(1, 1, RATE); // it only decodes, so nobody has to tap first
  const decode = async (data: ArrayBuffer) => (await context.decodeAudioData(data)).getChannelData(0);

  const knocks: Partial<Record<ChessSound, Promise<Float32Array>>> = {};
  const knock = (name: ChessSound) =>
    (knocks[name] ??= fetch(`/sounds/${name}.wav`, { signal }).then((response) => response.arrayBuffer()).then(decode));

  const spoken: Float32Array[] = [];
  let next = 0;
  let done = 0;
  let hasFailed = false;
  const work = async () => {
    while (next < lines.length && !hasFailed) {
      const i = next++;
      let data: ArrayBuffer | null = null;
      for (let tries = 0; !data && tries < TRIES && !isVoiceOff(); tries++) {
        data = await fetchSpeech(lines[i].who, lines[i].text, { signal, isRadio: true }).catch(() => null);
        signal.throwIfAborted();
      }
      if (!data) {
        hasFailed = true;
        return;
      }
      spoken[i] = await decode(data);
      onProgress(++done);
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, work));
  if (hasFailed) return null;

  const clips: Clip[] = [];
  for (const [i, { pause, knock: name, isChapter }] of lines.entries()) {
    if (name) clips.push({ sound: await knock(name), pause: 100 });
    clips.push({ sound: spoken[i], pause, isChapter });
  }
  const { file, chapters } = joinClips(clips);
  return { blob: new Blob([file], { type: 'audio/wav' }), chapters };
}
