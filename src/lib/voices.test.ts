import { expect, it } from 'vitest';
import { pickVoices } from './voices';

const voice = (name: string, lang = 'en-US') => ({ name, lang }) as SpeechSynthesisVoice;
const names = (voices: SpeechSynthesisVoice[]) => {
  const picked = pickVoices(voices);
  return picked && [picked.caller.voice.name, picked.analyst.voice.name];
};

it('picks two different people, with different accents if it can', () => {
  expect(names([voice('Samantha'), voice('Alex'), voice('Daniel', 'en-GB')])).toEqual(['Samantha', 'Daniel']);
  expect(names([voice('Microsoft David'), voice('Microsoft Zira')])).toEqual(['Microsoft David', 'Microsoft Zira']);
});

it('prefers the better recordings, but not twice the same person', () => {
  expect(names([voice('Samantha'), voice('Samantha (Enhanced)'), voice('Karen', 'en-AU')])).toEqual(['Samantha (Enhanced)', 'Karen']);
});

it("skips other languages and Apple's joke voices", () => {
  expect(names([voice('Thomas', 'fr-FR'), voice('Zarvox'), voice('Bells'), voice('Samantha'), voice('Moira', 'en_IE')])).toEqual(['Samantha', 'Moira']);
});

it('changes the pitch when there is only one', () => {
  const { caller, analyst } = pickVoices([voice('Samantha')])!;
  expect(analyst.voice).toBe(caller.voice);
  expect(caller.pitch - analyst.pitch).toBeGreaterThan(0.3);
});

it('gives up without an English voice', () => {
  expect(pickVoices([])).toBeNull();
  expect(pickVoices([voice('Thomas', 'fr-FR')])).toBeNull();
});

it('finds voices for another language', () => {
  const voices = [voice('Samantha'), voice('Monica', 'es-ES'), voice('Paulina', 'es_MX')];
  const { caller, analyst } = pickVoices(voices, 'es')!;
  expect([caller.voice.name, analyst.voice.name].sort()).toEqual(['Monica', 'Paulina']);
  expect(pickVoices([voice('Samantha')], 'es')).toBeNull();
});
