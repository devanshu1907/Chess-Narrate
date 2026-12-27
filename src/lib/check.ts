// Checks a line that an AI has reworded against the written line, which only says what the code has proved.
//
// It doesn't look for lies, because there are too many ways to tell one. Every word counts as a fact unless it's on
// the short list of harmless words below. The new line must state the same facts as the written one, in the same
// order, so it can't add one, lose one, or swap who attacks whom. Anything unexpected means the written line is used.

const words = (list: string) => list.trim().split(/\s+/);

// These can come and go. Before adding one, be sure that it can't change what is true about a game:
// not "still", "almost", "now" or "again", for example.
export const HARMLESS = words(`
  a an the and but so to of in on at for with from into as is are am be it its this that these those here there
  what how who where when which has have having do does i me my you your oh ooh ah aha well yes hey wow whoa my
  goodness gosh heavens look see listen watch hear feel believe imagine remember tell say come comes
  friends folks everyone everybody ladies gentlemen people fans crowd room house audience seat seats edge feet
  moment moments drama dramatic tension theatre stage scene story breath silence quiet loud noise roar roaring buzz
  buzzing heart hearts racing pulse eyes ears music scarves lean leans closely tonight today chess game board
  big huge enormous really truly indeed very quite let's
`);
const harmless = new Set(HARMLESS);

// Harmless only if the written line has one from the same row: no cheering for a blunder
const MOODS = [
  words('lovely beautiful brilliant wonderful superb fantastic magnificent glorious gorgeous stunning marvellous sensational bravo nice courage nerve proud happy happily'),
  words('ouch alas sadly terrible awful dreadful horrible painful hurts sorry pity poor disaster annoying'),
].map((mood) => new Set(mood));

// Where a percentage comes from. Harmless in a line that has one.
const SOURCES = new Set(words('engine meter number numbers says gives shows reads puts stand stands chance chances'));

// Different words for the same fact. "Taken" and "attacked" are not here, because they turn a sentence around.
const SAME: Record<string, string> = {};
for (const row of [
  'takes take took taking captures capture captured capturing grabs grab grabbed grabbing',
  'attacks attack attacking hits hit hitting',
  'guards guard guarding defends defend defending protects protect protecting',
  'checkmate mate',
  'check checks',
  'falls fall falling drops drop dropping tumbles tumble',
  'climbs climb climbing rises rise rising',
  'wins win',
  'plays play',
  'moves move',
  'pins pin',
  'forks fork',
  'skewers skewer',
  'slips slip slipped',
  'castles castle',
  'chances chance',
  'we us our ours',
  'they them their theirs',
  'not no never nobody nothing none',
  'was were had did been',
]) for (const word of words(row)) SAME[word] = words(row)[0];

const ALLOWED = /^[A-Za-z0-9 .,!?;:%'"\u2013\u2014-]+$/;

interface Reading {
  facts: string[];
  breaks: Set<number>; // after how many facts a sentence ends
  moods: Set<number>;
}

function read(line: string): Reading {
  const text = line.toLowerCase()
    .replace(/(\d) ?percent\b/g, '$1%')
    .replace(/\bcannot\b/g, 'can not').replace(/\bcan't\b/g, 'can not').replace(/\bwon't\b/g, 'will not').replace(/n't\b/g, ' not')
    .replace(/\bno one\b/g, 'nobody')
    .replace(/\blet us\b/g, "let's");
  const hasPercent = text.includes('%');
  const facts: string[] = [];
  const breaks = new Set<number>();
  const moods = new Set<number>();

  for (const [token] of text.matchAll(/[a-z0-9]+(?:'[a-z]+)?%?|[.!?;]/g)) {
    if (/[.!?;]/.test(token)) {
      breaks.add(facts.length);
      continue;
    }
    if (harmless.has(token)) continue;
    const word = token.replace(/'(s|re|m)$/, ''); // "White's", "that's", "they're"
    if (harmless.has(word) || (hasPercent && SOURCES.has(word))) continue;
    const mood = MOODS.findIndex((set) => set.has(word));
    if (mood >= 0) {
      moods.add(mood);
      continue;
    }
    const fact = Object.hasOwn(SAME, word) ? SAME[word] : word;
    if (fact !== facts.at(-1)) facts.push(fact);
  }
  return { facts, breaks, moods };
}

// What a line states, for the AI to keep
export const factsOf = (line: string) => read(line).facts;

export const LONGEST_LINE = 300;

export function saysTheSame(polished: string, written: string): boolean {
  if (polished.length > Math.min(LONGEST_LINE, written.length * 2 + 30) || !ALLOWED.test(polished)) return false;
  if (polished.includes('?') && !written.includes('?')) return false; // a question casts doubt
  const [mine, theirs] = [read(polished), read(written)];
  const hasSameFacts = mine.facts.length === theirs.facts.length && mine.facts.every((fact, i) => fact === theirs.facts[i]);
  // A new full stop between two facts can tie the second one to something else
  const count = mine.facts.length;
  const hasNoNewBreaks = [...mine.breaks].every((at) => at === 0 || at === count || theirs.breaks.has(at));
  return hasSameFacts && hasNoNewBreaks && [...mine.moods].every((mood) => theirs.moods.has(mood));
}
