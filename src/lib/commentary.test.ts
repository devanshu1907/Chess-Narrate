import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { FANS, type LineSet } from '../data/fanLines';
import { MAX_BEATS, type BeatGame } from './beats';
import { BLANKS, commentate } from './commentary';
import { moveFacts } from './facts';
import { GAME_NAMES, loadGame as load } from './fixtures/load';
import { playMove } from './moves';
import type { Side } from './pgn';
import { CLASSIC, type Style } from './style';
import { STYLES } from './styleList';

const NAMES = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' } as const;
const SETS = { neutral: CLASSIC, ...FANS, ...Object.fromEntries(STYLES.map((style) => [style.id, style])) };
const linesOf = ({ caller, analyst }: LineSet) => [caller, analyst].flatMap((lines) => Object.values(lines).flat());
const NEUTRAL_LINES = linesOf(SETS.neutral);
// An English style may leave a topic to the classic one
const ALL_LINES = [...new Set(Object.values(SETS).flatMap(linesOf))];

// Random legal moves with random scores and clocks. No real game is this wild, so it reaches the rare topics.
function randomGame(seed: number, startFen = new Chess().fen()): BeatGame {
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
  const score = () => Math.round((random() - 0.5) * 1200);
  const chess = new Chess(startFen);
  const game = {
    moves: [], startFen, startClock: 300, evalCache: { [startFen]: score() }, bestMovesCache: {}, gapCache: {},
  } as BeatGame & { gapCache: Record<string, number> };
  while (game.moves.length < 60 && !chess.isGameOver()) {
    const before = chess.fen();
    const options = chess.moves({ verbose: true });
    const { from, to, promotion } = options[Math.floor(random() * options.length)];
    const move = playMove(chess, { from, to, promotion });
    game.moves.push({ ...move, clock: random() * 100 });
    game.evalCache[move.fen] = chess.isCheckmate() ? (chess.turn() === 'b' ? 10000 : -10000)
      : chess.isDraw() ? 0 : score();
    if (random() < 0.5) {
      game.bestMovesCache[before] = from + to + (promotion ?? '');
      game.gapCache[before] = 30;
    }
  }
  return game;
}

// Everything that has to be true of what is said about a game
function check(game: BeatGame, side: Side | null = null, style: Style = CLASSIC) {
  const commentary = commentate(game, side, style);
  // "the knight on f7" or "El caballo de f7"
  const placed = Object.entries(NAMES).map(([type, name]) => {
    const words = style.words.placed.replace('{piece}', style.words[name].split('|')[1].trim()).replace('{square}', '([a-h][1-8])');
    return { type, pattern: new RegExp(words, 'gi') };
  });
  const said = commentary.flatMap(({ caller, analyst }) => [caller, analyst]);
  expect(new Set(said).size).toBe(said.length);

  for (const { index, caller, analyst } of commentary) {
    const before = index ? game.moves[index - 1].fen : game.startFen;
    const facts = moveFacts(before, game.moves[index].san);
    const onSheet = new Set(JSON.stringify(facts, (key, value) => (key === 'san' ? undefined : value)).match(/\b[a-h][1-8]\b/g));
    const board = new Chess(game.moves[index].fen, { skipValidation: true });
    for (const text of [caller, analyst]) {
      expect(text).not.toMatch(/[{}]|undefined|NaN/);
      for (const square of text.match(/\b[a-h][1-8]\b/g) ?? []) expect(onSheet, text).toContain(square);
      // "knight on f7" means there is a knight on f7
      for (const { type, pattern } of placed) {
        for (const [, square] of text.matchAll(pattern)) expect(board.get(square as 'a1')!.type, text).toBe(type);
      }
      // "our knight on f7" means it belongs to the side they cheer for
      for (const [, whose, square] of text.matchAll(/\b(our|their) (?:pawn|knight|bishop|rook|queen|king) on ([a-h][1-8])/gi)) {
        expect(board.get(square as 'a1')!.color === side?.[0], text).toBe(whose.toLowerCase() === 'our');
      }
    }
  }
  return commentary;
}

// Both sides hear about the same moments, but never in the same words
function checkBothSides(game: BeatGame) {
  const [neutral, white, black] = ([null, 'white', 'black'] as const).map((side) => check(game, side));
  const facts = (commentary: typeof neutral) => commentary.map(({ index, score, reasons }) => ({ index, score, reasons }));
  expect(facts(white)).toEqual(facts(neutral));
  expect(facts(black)).toEqual(facts(neutral));
  white.forEach(({ caller, analyst }, i) => {
    expect(new Set([caller, black[i].caller, neutral[i].caller]).size).toBe(3);
    expect(new Set([analyst, black[i].analyst, neutral[i].analyst]).size).toBe(3);
  });
  for (const style of STYLES) expect(facts(check(game, null, style))).toEqual(facts(neutral));
  return neutral;
}

const about = (game: BeatGame, san: string) => commentate(game).find(({ index }) => game.moves[index].san === san)!;
// One move from a position, scored in centipawns before and after
function oneMove(fen: string, san: string, before: number, after: number, extra: Partial<BeatGame['moves'][0]> = {}): BeatGame {
  const move = { ...playMove(new Chess(fen), san), ...extra };
  return { startFen: fen, moves: [move], evalCache: { [fen]: before, [move.fen]: after }, bestMovesCache: {}, startClock: 300 };
}

describe('the lines', () => {
  it('are about 150, and all different', () => {
    expect(NEUTRAL_LINES.length).toBeGreaterThanOrEqual(140);
    for (const set of Object.values(SETS)) expect(new Set(linesOf(set)).size).toBe(linesOf(set).length);
    const { neutral, ours, theirs } = SETS;
    const classic = [neutral, ours, theirs].flatMap(linesOf);
    expect(new Set(classic).size).toBe(classic.length);
  });

  it.each(ALL_LINES)('%s', (line) => {
    expect(line.length).toBeLessThanOrEqual(110);
    const blanks = [...line.matchAll(/\{(.*?)\}/g)].map(([, blank]) => blank.toLowerCase());
    expect(BLANKS.map((blank) => blank.toLowerCase())).toEqual(expect.arrayContaining(blanks));
    // Squares and numbers only come from the facts
    const words = line.replace(/\{.*?\}/g, '');
    expect(words).not.toMatch(/\d|[{}]/);
    expect(line).not.toMatch(/[^.!?:] \{call\}/); // it starts with a capital
  });

  it('never run out: the last topic has one for every moment, with blanks that are always filled', () => {
    for (const lines of Object.values(SETS).flatMap(({ caller, analyst }) => [caller.plain, analyst.chances])) {
      expect(lines.length).toBeGreaterThanOrEqual(MAX_BEATS);
      for (const line of lines) {
        for (const [, blank] of line.matchAll(/\{(.*?)\}/g)) {
          expect(['call', 'mover', 'other', 'chance', 'otherchance'], line).toContain(blank.toLowerCase());
        }
      }
    }
  });
});

// These topics are tried without knowing whether they are true. Only a blank that can't be filled stops a false line.
it.each(Object.entries(SETS))('%s: a line that needs a fact has its blank', (_, { analyst }) => {
  const needs = {
    hanging: /\{(loose|unguarded|taker)\}/i, fork: /\{forker\}/i, pin: /\{pinned\}/i, skewer: /\{skewerer\}/i,
    timeTrouble: /\{clock\}/i, threat: /\{prey\}/i, material: /\{Leader\}/i,
  };
  for (const [topic, blank] of Object.entries(needs)) {
    for (const line of analyst[topic as keyof typeof needs]) expect(line).toMatch(blank);
  }
});

it.each(GAME_NAMES)('%s: no line repeats, and every square is on the fact sheet', (name) => {
  expect(checkBothSides(load(name)).length).toBeGreaterThan(0);
});

it('holds for random games', () => {
  let moments = 0;
  for (let seed = 1; seed <= 8; seed++) moments += checkBothSides(randomGame(seed)).length;
  // Few pieces and pawns about to promote
  for (let seed = 1; seed <= 8; seed++) moments += checkBothSides(randomGame(seed, '3r3k/2P3pp/8/3Pp3/8/8/1p4PP/R6K w - e6 0 1')).length;
  expect(moments).toBeGreaterThan(100);
}, 30_000);

it('says the same about a game every time', () => {
  expect(commentate(load('opera-game'))).toEqual(commentate(load('opera-game')));
});

it('says nothing before the engine has scored the game', () => {
  expect(commentate({ ...load('opera-game'), evalCache: {} })).toEqual([]);
});

describe('fans', () => {
  const blunder = oneMove('rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2', 'Qg5', 30, 900);

  it('mourn their own blunder and enjoy the other one', () => {
    const [white] = commentate(blunder, 'white');
    const [black] = commentate(blunder, 'black');
    expect(white.analyst).toMatch(/our knight on f3/i);
    expect(white.analyst).toContain('queen on g5');
    expect(black.analyst).toMatch(/our queen on g5/i);
  });

  it('win and lose the same checkmate', () => {
    const last = (side: Side) => commentate(load('opera-game'), side).at(-1)!.caller;
    expect(FANS.ours.caller.checkmate.map((line) => line.replace('{call}', 'Rook to d8'))).toContain(last('white'));
    expect(FANS.theirs.caller.checkmate.map((line) => line.replace('{call}', 'Rook to d8'))).toContain(last('black'));
  });
});

describe('what gets said', () => {
  it('says what can take a sacrificed piece, or that the engine approves', () => {
    const { caller, analyst } = about(load('sample'), 'Nxf7');
    expect(caller).toContain('Knight takes f7');
    expect(analyst).toMatch(/king on e8|engine|chance/);
  });

  it('names both targets of a fork', () => {
    const { analyst } = about(oneMove('r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1', 'Nc7+', 0, 400), 'Nc7+');
    expect(analyst).toContain('the king on e8 and the rook on a8');
  });

  it('calls checkmate', () => {
    expect(about(load('opera-game'), 'Rd8#').caller).toMatch(/mate|king|over/i);
  });

  it('points at the piece a blunder leaves hanging', () => {
    const { analyst } = about(oneMove('rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2', 'Qg5', 30, 900), 'Qg5');
    expect(analyst).toContain('queen on g5');
    expect(analyst).toContain('knight on f3');
  });

  it('reads castling, en passant and promotion aloud', () => {
    const call = (fen: string, san: string) => about(oneMove(fen, san, 0, 200), san).caller;
    expect(call('4k3/8/8/8/8/8/8/4K2R w K - 0 1', 'O-O')).toContain('White castles kingside');
    expect(call('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 2', 'exd6')).toContain('Pawn takes d6 en passant');
    expect(call('8/P6k/8/8/8/8/8/4K3 w - - 0 1', 'a8=N')).toContain('Pawn to a8 and becomes a knight');
  });

  it('calls a stalemate a draw, whoever was winning', () => {
    const { caller, analyst } = about(oneMove('7k/8/6K1/8/8/8/8/5Q2 w - - 0 1', 'Qf7', 9900, 0), 'Qf7');
    expect(caller).toMatch(/stalemate/i);
    expect(analyst).toMatch(/draw|half a point/);
  });

  it('counts the seconds in time trouble', () => {
    const fen = '4k3/pppp4/8/8/8/8/4PPPP/4K3 w - - 0 1';
    const { analyst } = about(oneMove(fen, 'e4', 300, 0, { clock: 7.8 }), 'e4');
    expect(analyst).toContain('7 seconds');
  });

  it('does not blame a player for the only legal move', () => {
    const fen = 'k7/8/8/8/8/8/5q2/7K b - - 0 1';
    const chess = new Chess(fen);
    chess.move('Qe2');
    const forced = 'Kg1';
    const { caller, analyst } = about(oneMove(chess.fen(), forced, 0, -500), forced);
    expect(caller).not.toMatch(/blunder|gift|disaster|slip/i);
    expect(analyst).toMatch(/legal/);
  });
});
