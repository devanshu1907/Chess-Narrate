// Records the Narrator Panel's lines, and the homepage's broadcast, with Kokoro, an open-source voice (Apache 2.0), into public/voices.
// Only missing lines are made, and recordings of lines that no longer exist are removed. From the project folder:
//
//   npm install --no-save kokoro-js @breezystack/lamejs
//   node scripts/record-narrator.mjs            (or with one name: ... pirate, or caller)
//
// The first run downloads the voice, about 92 MB. Neither package is part of the site.
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { runnerImport } from 'vite';
import { fileOf, linesOf, PERSONALITIES } from '../src/data/narratorLines.ts';

const VOICES = { sarcastic: 'am_puck', supportive: 'af_heart', grandmaster: 'bm_george', pirate: 'am_fenrir', caller: 'af_bella', analyst: 'am_michael' };
const RATE = 24_000;
const KBPS = 48;
const LOUDNESS = 0.1; // the same for every line
const QUIET = 0.01;

// The packages, and the voice, can be kept in another folder
const tools = process.env.VOICE_TOOLS ?? process.cwd();
const load = createRequire(join(tools, 'index.js'));
const { env } = load('@huggingface/transformers');
if (existsSync(join(tools, 'models'))) Object.assign(env, { localModelPath: join(tools, 'models'), allowRemoteModels: false });
const { KokoroTTS } = load('kokoro-js');
// Its version for require() is empty
const { Mp3Encoder } = await import(pathToFileURL(join(tools, 'node_modules/@breezystack/lamejs/dist/lamejs.js')).href);

// Node can't follow the imports in this one by itself
const { showcaseLines } = (await runnerImport('./src/lib/showcaseLines.ts', { configFile: false, logLevel: 'error' })).module;
const LINES = { ...Object.fromEntries(PERSONALITIES.map((who) => [who, linesOf(who)])), ...showcaseLines() };

// With three r's it says "a-er"
const sayable = (line) => line.replaceAll('Arrr', 'Arr');

function trim(sound) {
  const from = sound.findIndex((x) => Math.abs(x) > QUIET);
  const to = sound.findLastIndex((x) => Math.abs(x) > QUIET);
  return sound.slice(Math.max(0, from - RATE * 0.03), to + RATE * 0.1);
}

function toMp3(sound) {
  const volume = LOUDNESS / Math.sqrt(sound.reduce((sum, x) => sum + x * x, 0) / sound.length);
  const samples = Int16Array.from(sound, (x) => Math.max(-1, Math.min(1, x * volume)) * 32767);
  const encoder = new Mp3Encoder(1, RATE, KBPS);
  return Buffer.concat([encoder.encodeBuffer(samples), encoder.flush()].map((part) => Buffer.from(part)));
}

const chosen = Object.keys(LINES).filter((who) => !process.argv[2] || who === process.argv[2]);
let tts;
for (const who of chosen) {
  const folder = join('public', 'voices', who);
  mkdirSync(folder, { recursive: true });
  const lines = LINES[who];
  const wanted = new Set(lines.map((line) => basename(fileOf(who, line))));
  for (const file of readdirSync(folder)) if (file.endsWith('.mp3') && !wanted.has(file)) rmSync(join(folder, file));

  let made = 0;
  for (const line of lines) {
    const file = join('public', fileOf(who, line));
    if (existsSync(file)) continue;
    tts ??= await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', { dtype: 'q8', device: 'cpu' });
    const sound = trim((await tts.generate(sayable(line), { voice: VOICES[who] })).audio);
    const speed = line.length / (sound.length / RATE); // letters a second
    if (!(speed > 7 && speed < 24)) console.warn(`Listen to this one, ${speed.toFixed(0)} letters a second: ${file} "${line}"`);
    writeFileSync(file, toMp3(sound));
    made++;
  }
  console.log(`${who}: ${made} made, ${lines.length} in all`);
}
