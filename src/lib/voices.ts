// The two commentators' voices, from the browser itself: free, and nothing is sent by this site.
import { talkTime } from './timeline';

export type Speaker = 'caller' | 'analyst';

export interface Voice {
  voice: SpeechSynthesisVoice;
  pitch: number;
  rate: number;
}

// Apple devices list joke voices next to the real ones
const JOKES = /^(albert|bad news|bahh|bells|boing|bubbles|cellos|fred|good news|jester|junior|kathy|organ|ralph|superstar|trinoids|whisper|wobble|zarvox)\b/i;
const GOOD = /natural|premium|enhanced|neural/i;

// "Samantha (Enhanced)" and "Samantha" are the same person
const person = (voice: SpeechSynthesisVoice) => voice.name.replace(/\(.*\)/, '').trim().toLowerCase();

const rank = (voice: SpeechSynthesisVoice) =>
  (GOOD.test(voice.name) ? 4 : 0) + (/google/i.test(voice.name) ? 2 : 0) + (/^en[-_](us|gb)/i.test(voice.lang) ? 1 : 0);

// Two different voices for a language, with different accents if possible. With only one, the pitch tells them apart.
// Null if the device can't speak it.
export function pickVoices(voices: SpeechSynthesisVoice[], language = 'en'): Record<Speaker, Voice> | null {
  const speakers = voices.filter(({ lang }) => lang.toLowerCase().split(/[-_]/)[0] === language);
  const real = speakers.filter(({ name }) => !JOKES.test(name));
  const best = (real.length ? real : speakers).sort((a, b) => rank(b) - rank(a));
  const caller = best[0];
  if (!caller) return null;

  const others = best.filter((voice) => person(voice) !== person(caller));
  const analyst = others.find((voice) => voice.lang !== caller.lang && rank(voice) >= rank(caller)) ?? others[0];
  return analyst
    ? { caller: { voice: caller, pitch: 1.05, rate: 1.1 }, analyst: { voice: analyst, pitch: 0.95, rate: 1 } }
    : { caller: { voice: caller, pitch: 1.25, rate: 1.1 }, analyst: { voice: caller, pitch: 0.75, rate: 1 } };
}

const synth = () => (typeof window === 'undefined' ? undefined : window.speechSynthesis);

// iPhones only let a page speak after it has spoken once during a tap. Call it straight from a click.
export function unlockVoices() {
  const silence = new SpeechSynthesisUtterance(' ');
  silence.volume = 0;
  synth()?.speak(silence);
}

// Chrome's list is empty until it has loaded, and it doesn't say so if there is nothing to load
export function loadVoices(language = 'en'): Promise<Record<Speaker, Voice> | null> {
  const speech = synth();
  if (!speech) return Promise.resolve(null);
  const ready = pickVoices(speech.getVoices(), language);
  // Another language may simply not be there, and then every line would wait for nothing
  if (ready || (language !== 'en' && speech.getVoices().length)) return Promise.resolve(ready);
  return new Promise((resolve) => {
    const finish = () => {
      clearTimeout(timer);
      speech.removeEventListener('voiceschanged', finish);
      resolve(pickVoices(speech.getVoices(), language));
    };
    const timer = setTimeout(finish, 1000);
    speech.addEventListener('voiceschanged', finish);
  });
}

let speaking: SpeechSynthesisUtterance | null = null; // Chrome forgets to report the end of one nobody holds on to

// Some browsers without a working speaker say they are done at once. Nobody talks four times as fast as usual.
const TOO_FAST = 0.25;

// True once the line has been said to its end. False if it was stopped or the browser couldn't say it.
export function speak(text: string, { voice, pitch, rate }: Voice): Promise<boolean> {
  const speech = synth();
  if (!speech) return Promise.resolve(false);
  return new Promise((resolve) => {
    const utterance = new SpeechSynthesisUtterance(text);
    Object.assign(utterance, { voice, lang: voice.lang, pitch, rate });
    const finish = (said: boolean) => {
      clearTimeout(notStarting);
      clearTimeout(tooLong);
      resolve(said);
    };
    const giveUp = () => {
      speech.cancel();
      finish(false);
    };
    const notStarting = setTimeout(giveUp, 4000);
    const tooLong = setTimeout(giveUp, 5000 + talkTime(text) * 3);
    let startedAt = performance.now();
    utterance.onstart = () => {
      clearTimeout(notStarting);
      startedAt = performance.now();
    };
    utterance.onend = () => finish(performance.now() - startedAt > talkTime(text) * TOO_FAST);
    utterance.onerror = () => finish(false);
    speaking = utterance;
    speech.speak(speaking);
  });
}

export const hush = () => synth()?.cancel();
