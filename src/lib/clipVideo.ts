// Draws the clip on a canvas and records it with the browser's own recorder, so nothing is uploaded.
// The commentators are captions: browsers don't let a page record their voices.
import { createElement } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { BeatGame } from './beats';
import { ANSWER, captionAt, CLIP_LENGTH, QUESTION, showsArrow, type Clip } from './clip';
import type { useLook } from './look';
import { audioContext, playSound, soundFor } from './sounds';

export const CLIP_WIDTH = 1080;
export const CLIP_HEIGHT = 1920;
const FRAMES = 30; // a second
const SLIDE = 260; // how long a piece takes to move

// Shorts and Reels put their buttons over the right edge and the bottom, so nothing to read goes there
const SQUARE = 114;
const BOARD = { x: (CLIP_WIDTH - 8 * SQUARE) / 2, y: 640 };
const TEXT = { x: BOARD.x, width: 8 * SQUARE };
const COLORS = { background: '#0a0a0a', text: '#ededed', quiet: '#a3a3a3', caller: '#5aa9ff', analyst: '#34d399', bar: '#facc15' };
const LAST_MOVE = 'rgba(0, 112, 243, 0.38)';

// MP4 first: Reels and most phones want it. Firefox can only make WebM, which YouTube takes too.
const FORMATS = [
  'video/mp4;codecs=avc1.640028,mp4a.40.2',
  'video/mp4;codecs=avc1.42E028,mp4a.40.2',
  'video/mp4',
  'video/webm;codecs=vp9,opus',
  'video/webm',
];
const pickFormat = () => FORMATS.find((format) => MediaRecorder.isTypeSupported(format));

export const canRecord = () =>
  typeof MediaRecorder !== 'undefined' && 'captureStream' in HTMLCanvasElement.prototype && !!pickFormat();

type Look = Pick<ReturnType<typeof useLook>, 'pieceSet' | 'boardOptions' | 'arrow'>;
export interface ClipArt {
  pieces: Record<string, CanvasImageSource>;
  light: string;
  dark: string;
  arrow: string;
}

// The visitor's own board and pieces, as things a canvas can draw
export async function loadClipArt(look: Look): Promise<ClipArt> {
  // This wait also matters below: React can't draw at once while the effect that called this is still running
  await Promise.all([600, 500].map((weight) => document.fonts.load(`${weight} 40px "Inter Variable"`))).catch(() => {});
  const holder = document.createElement('div');
  holder.hidden = true;
  document.body.append(holder);
  const root = createRoot(holder);
  try {
    // A board colour can be a CSS variable, which a canvas doesn't understand
    const colorOf = (color: string | undefined) => {
      holder.style.color = color ?? '';
      return getComputedStyle(holder).color;
    };
    const light = colorOf(look.boardOptions.lightSquareStyle.backgroundColor);
    const dark = colorOf(look.boardOptions.darkSquareStyle.backgroundColor);

    const names = Object.keys(look.pieceSet);
    flushSync(() => root.render(names.map((name) => createElement('div', { key: name }, look.pieceSet[name]()))));
    if (holder.children.length !== names.length) throw new Error('The pieces were not drawn');
    const drawings = await Promise.all([...holder.children].map(async (box) => {
      const src = box.querySelector('img')?.src;
      const text = src ? await (await fetch(src)).text() : new XMLSerializer().serializeToString(box.querySelector('svg')!);
      const svg = new DOMParser().parseFromString(text, 'image/svg+xml');
      svg.documentElement.setAttribute('width', String(SQUARE)); // without a size, some browsers draw nothing
      svg.documentElement.setAttribute('height', String(SQUARE));
      const image = new Image();
      image.src = `data:image/svg+xml,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`;
      await image.decode();
      const canvas = document.createElement('canvas'); // much faster to draw every frame than an SVG
      canvas.width = canvas.height = SQUARE;
      canvas.getContext('2d')!.drawImage(image, 0, 0, SQUARE, SQUARE);
      return canvas;
    }));
    return { pieces: Object.fromEntries(names.map((name, i) => [name, drawings[i]])), light, dark, arrow: look.arrow };
  } finally {
    root.unmount();
    holder.remove();
  }
}

const font = (size: number, weight = 600) => `${weight} ${size}px "Inter Variable", system-ui, sans-serif`;

function wrap(ctx: CanvasRenderingContext2D, text: string, width: number): string[] {
  const lines = [''];
  for (const word of text.split(' ')) {
    const longer = `${lines.at(-1)} ${word}`.trim();
    if (ctx.measureText(longer).width <= width || !lines.at(-1)) lines[lines.length - 1] = longer;
    else lines.push(word);
  }
  return lines;
}

function shorten(ctx: CanvasRenderingContext2D, text: string, width: number) {
  if (ctx.measureText(text).width <= width) return text;
  const chars = [...text];
  while (chars.length && ctx.measureText(`${chars.join('')}…`).width > width) chars.pop();
  return `${chars.join('').trimEnd()}…`;
}

interface Text {
  text: string;
  size: number;
  color: string;
  weight: number;
  isHidden?: boolean; // keeps its place, so the text above doesn't change size when it appears
}

// One under the other, above the board. Long comments make all of it smaller until it fits.
function drawTexts(ctx: CanvasRenderingContext2D, texts: Text[]) {
  const [top, bottom] = [265, BOARD.y - 45];
  for (let scale = 1; ; scale -= 0.05) {
    let y = top;
    const lines = texts.flatMap(({ text, size, color, weight, isHidden }) => {
      let pixels = Math.round(size * scale);
      ctx.font = font(pixels, weight);
      // A long name can't wrap, so only its own text gets smaller
      const widest = Math.max(...text.split(' ').map((word) => ctx.measureText(word).width));
      if (widest > TEXT.width) pixels = Math.floor((pixels * TEXT.width) / widest);
      ctx.font = font(pixels, weight);
      const wrapped = wrap(ctx, text, TEXT.width).map((line) => {
        y += pixels * 1.25;
        return { line, y: y - pixels * 0.25, pixels, color, weight, isHidden };
      });
      y += 14;
      return wrapped;
    });
    if (y - 14 > bottom && scale > 0.4) continue;
    for (const { line, y, pixels, color, weight, isHidden } of lines) {
      if (isHidden) continue;
      ctx.font = font(pixels, weight);
      ctx.fillStyle = color;
      ctx.fillText(line, TEXT.x, y);
    }
    return;
  }
}

// The top left corner of a square
function squareAt(square: string, clip: Clip) {
  let [column, row] = [square.charCodeAt(0) - 97, 8 - Number(square[1])];
  if (clip.orientation === 'black') [column, row] = [7 - column, 7 - row];
  return { x: BOARD.x + column * SQUARE, y: BOARD.y + row * SQUARE };
}

function drawArrow(ctx: CanvasRenderingContext2D, clip: Clip, from: string, to: string, color: string) {
  const [a, b] = [squareAt(from, clip), squareAt(to, clip)];
  const angle = Math.atan2(b.y - a.y, b.x - a.x);
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  ctx.save();
  ctx.translate(a.x + SQUARE / 2, a.y + SQUARE / 2);
  ctx.rotate(angle);
  ctx.globalAlpha = 0.85;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.rect(20, -11, length - 62, 22);
  ctx.moveTo(length - 44, -34);
  ctx.lineTo(length + 6, 0);
  ctx.lineTo(length - 44, 34);
  ctx.fill();
  ctx.restore();
}

function drawBoard(ctx: CanvasRenderingContext2D, clip: Clip, game: BeatGame, art: ClipArt, time: number) {
  for (let i = 0; i < 64; i++) {
    ctx.fillStyle = (i + (i >> 3)) % 2 ? art.dark : art.light;
    ctx.fillRect(BOARD.x + (i % 8) * SQUARE, BOARD.y + (i >> 3) * SQUARE, SQUARE, SQUARE);
  }

  const latest = clip.moves.filter(({ at }) => at <= time).at(-1);
  const index = latest?.index ?? clip.startIndex;
  const fenAt = (i: number) => (i < 0 ? game.startFen : game.moves[i].fen);
  const move = game.moves[index];
  if (move) {
    ctx.fillStyle = LAST_MOVE;
    for (const square of [move.from, move.to]) {
      const { x, y } = squareAt(square, clip);
      ctx.fillRect(x, y, SQUARE, SQUARE);
    }
  }

  // While a piece is on its way, the rest still stands as it did before the move
  const progress = latest ? Math.min(1, (time - latest.at) / SLIDE) : 1;
  const isSliding = progress < 1;
  let slider: [CanvasImageSource, string] | null = null;
  fenAt(isSliding ? index - 1 : index).split(' ')[0].split('/').forEach((rank, row) => {
    let column = 0;
    for (const char of rank) {
      if (/\d/.test(char)) {
        column += Number(char);
        continue;
      }
      const square = 'abcdefgh'[column++] + (8 - row);
      const image = art.pieces[(char < 'a' ? 'w' : 'b') + char.toUpperCase()];
      if (isSliding && square === move.from) {
        slider = [image, square];
        continue;
      }
      const { x, y } = squareAt(square, clip);
      ctx.drawImage(image, x, y, SQUARE, SQUARE);
    }
  });
  if (slider) {
    const [a, b] = [squareAt(move.from, clip), squareAt(move.to, clip)];
    const eased = 1 - (1 - progress) ** 3;
    ctx.drawImage(slider[0], a.x + (b.x - a.x) * eased, a.y + (b.y - a.y) * eased, SQUARE, SQUARE);
  }
  if (clip.better && showsArrow(time)) drawArrow(ctx, clip, clip.better.from, clip.better.to, art.arrow);
}

export function drawClip(canvas: HTMLCanvasElement, clip: Clip, game: BeatGame, art: ClipArt, time: number) {
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = COLORS.background;
  ctx.fillRect(0, 0, CLIP_WIDTH, CLIP_HEIGHT);
  ctx.textBaseline = 'alphabetic';

  ctx.font = font(40, 500);
  ctx.fillStyle = COLORS.quiet;
  ctx.fillText(shorten(ctx, clip.title, TEXT.width), TEXT.x, 230);

  const caption = captionAt(clip, time);
  drawTexts(ctx, caption.kind === 'comment'
    ? [
      { text: caption.caller, size: 48, color: COLORS.caller, weight: 600 },
      { text: clip.analyst, size: 42, color: COLORS.analyst, weight: 500, isHidden: !caption.analyst },
    ]
    : caption.lines.map((text, i) => (i === 0
      ? { text, size: 72, color: COLORS.text, weight: 600 }
      : { text, size: 48, color: caption.kind === 'ending' ? COLORS.caller : COLORS.quiet, weight: 500 })));

  drawBoard(ctx, clip, game, art, time);

  // The time left to think
  if (time >= QUESTION && time < ANSWER) {
    ctx.fillStyle = COLORS.bar;
    ctx.fillRect(BOARD.x, BOARD.y - 20, 8 * SQUARE * (1 - (time - QUESTION) / (ANSWER - QUESTION)), 10);
  }
  ctx.font = font(36);
  ctx.fillStyle = COLORS.text;
  ctx.fillText('ChessNarrate', BOARD.x, BOARD.y + 8 * SQUARE + 58);
}

// Plays the clip on the canvas once, in real time, while recording it. Stop it early with the signal.
export async function recordClip(
  canvas: HTMLCanvasElement,
  clip: Clip,
  game: BeatGame,
  art: ClipArt,
  signal: AbortSignal,
  onProgress: (time: number) => void,
): Promise<Blob> {
  drawClip(canvas, clip, game, art, 0);
  const stream = canvas.captureStream(FRAMES);
  const audio = audioContext();
  const mixer = audio?.createMediaStreamDestination();
  const silence = audio?.createConstantSource();
  if (audio && mixer && silence) {
    // The recorder waits until every track sends something, and without this the sound track only does at the first move
    silence.offset.value = 0;
    silence.connect(mixer);
    silence.start();
    stream.addTrack(mixer.stream.getAudioTracks()[0]);
  }

  const recorder = new MediaRecorder(stream, { mimeType: pickFormat(), videoBitsPerSecond: 8_000_000, audioBitsPerSecond: 128_000 });
  const parts: Blob[] = [];
  recorder.ondataavailable = ({ data }) => { if (data.size) parts.push(data); };

  let frame = 0;
  try {
    return await new Promise<Blob>((resolve, reject) => {
      const stop = () => reject(signal.reason);
      if (signal.aborted) return stop();
      signal.addEventListener('abort', stop, { once: true });
      recorder.onerror = (event) => reject((event as ErrorEvent).error ?? new Error('The recorder stopped'));
      recorder.onstop = () => resolve(new Blob(parts, { type: recorder.mimeType.split(';')[0] }));

      recorder.start(1000);
      const start = performance.now();
      let played = 0;
      let lastFrame = -1;
      const tick = () => {
        const time = performance.now() - start;
        if (time >= CLIP_LENGTH) {
          if (recorder.state !== 'inactive') recorder.stop();
          return;
        }
        while (clip.moves[played]?.at <= time) {
          if (mixer) playSound(soundFor(game.moves[clip.moves[played].index]), mixer);
          played++;
        }
        const current = Math.floor((time * FRAMES) / 1000);
        if (current !== lastFrame) {
          lastFrame = current;
          drawClip(canvas, clip, game, art, time);
          onProgress(time);
        }
        frame = requestAnimationFrame(tick);
      };
      tick();
    });
  } finally {
    cancelAnimationFrame(frame);
    recorder.onstop = null;
    if (recorder.state !== 'inactive') recorder.stop();
    stream.getTracks().forEach((track) => track.stop());
    silence?.stop();
  }
}
