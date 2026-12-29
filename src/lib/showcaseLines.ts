// Everything the commentators can say in the homepage's broadcast, for scripts/record-narrator.mjs and the tests
import { Chess } from 'chess.js';
import { commentate } from './commentary';
import { openShowcase } from './showcase';
import type { Speaker } from './voices';
import { askLine, betterAnswer, findStops, judgeAttempt, verdictLine } from './yourMove';

export function showcaseLines(): Record<Speaker, string[]> {
  const game = openShowcase();
  const commentary = commentate(game);
  const caller = commentary.map((moment) => moment.caller);
  const analyst = commentary.map((moment) => moment.analyst);
  for (const at of findStops(commentary, game)) {
    caller.push(askLine(game, at));
    const answer = betterAnswer(game, at);
    if (answer) analyst.push(answer.line);
    for (const { san, from, to, after } of new Chess(game.moves[at - 1].fen).moves({ verbose: true })) {
      const attempt = { san, from, to, fen: after };
      const score = game.evalCache[after];
      if (score === undefined) throw new Error(`${san} has no score in opera-tries.json`);
      analyst.push(verdictLine(game, at, attempt, judgeAttempt(game, at, attempt, score)));
    }
  }
  return { caller: [...new Set(caller)], analyst: [...new Set(analyst)] };
}
