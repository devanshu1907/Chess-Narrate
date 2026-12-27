// Asks our server for fresher words for a broadcast (see functions/polish.ts). Without an answer, or for a line that
// didn't pass the check, the written words stay.
import { stampLine } from './cloudVoices';
import type { Commentary } from './commentary';

const TOO_SLOW = 9000;

let isOff = false; // the limit is reached, or this site doesn't have it

type Polished = { text: string; stamp: string } | null;

export async function polishLines(commentary: Commentary[]): Promise<Commentary[]> {
  if (isOff || !commentary.length) return commentary;
  try {
    const response = await fetch('/polish', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(commentary.map(({ caller, analyst }) => ({ caller, analyst }))),
      signal: AbortSignal.timeout(TOO_SLOW),
    });
    if (!response.ok) {
      if (![400, 502].includes(response.status)) isOff = true;
      return commentary;
    }
    const lines: { caller: Polished; analyst: Polished }[] = await response.json();
    return commentary.map((moment, i) => {
      const { caller, analyst } = lines[i];
      if (caller) stampLine('caller', caller.text, caller.stamp);
      if (analyst) stampLine('analyst', analyst.text, analyst.stamp);
      return { ...moment, caller: caller?.text ?? moment.caller, analyst: analyst?.text ?? moment.analyst };
    });
  } catch {
    return commentary;
  }
}
