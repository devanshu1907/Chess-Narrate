// Asks the real AI for 100 polished lines, for a person to read. It costs a few cents, so "npm test" skips it.
// Run it with "npm run check-polish", with your key in GEMINI_API_KEY.
import { writeFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { commentate } from './commentary';
import { GAME_NAMES, loadGame } from './fixtures/load';
import { choose, polishRequest, readReply } from './polish';

const REPORT = 'polish-report.txt';
const ENOUGH = 100;

it.skipIf(import.meta.env.MODE !== 'live')('gets 100 polished lines', { timeout: 300_000 }, async () => {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error('Put your Gemini key in GEMINI_API_KEY first.');
  const shows = [null, 'white', 'black'].flatMap((side) => GAME_NAMES.map((name) => ({ name, side: side as 'white' | 'black' | null })));
  const report: string[] = [];
  let kept = 0;
  let asked = 0;
  for (const { name, side } of shows) {
    if (kept >= ENOUGH) break;
    const pairs = commentate(loadGame(name), side).map(({ caller, analyst }) => ({ caller, analyst }));
    const response = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify(polishRequest(pairs)),
    });
    if (!response.ok) throw new Error(`Google said ${response.status}: ${await response.text()}`);
    asked += pairs.length * 2;
    choose(pairs, readReply(await response.json())).forEach((polished, i) => {
      for (const who of ['caller', 'analyst'] as const) {
        if (polished[who]) report.push(`${++kept}. written:  ${pairs[i][who]}\n   polished: ${polished[who]}\n`);
      }
    });
  }
  writeFileSync(REPORT, `${kept} of ${asked} lines passed the check. Does any polished line say more than the written one?\n\n${report.join('\n')}`);
  expect(kept, `See ${REPORT}`).toBeGreaterThanOrEqual(ENOUGH);
});
