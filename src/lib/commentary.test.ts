import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { ANALYST, CALLER } from '../data/lines';
import { MAX_BEATS, type BeatGame } from './beats';
import { BLANKS, commentate } from './commentary';
import { moveFacts } from './facts';
import GAMES from './fixtures/game-scores.json';
import { playMove } from './moves';

const NAMES = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const ALL_LINES = [CALLER, ANALYST].flatMap((lines) => Object.values(lines).flat());

function load(name: string): BeatGame {
  const saved = GAMES.find((game) => game.name === name)!;
  const chess = new Chess();
  const startFen = chess.fen();
  const moves = saved.pgn.split(' ').map((san) => playMove(chess, san));
  const positions = [startFen, ...moves.map((move) => move.fen)];
  const byFen = <T,>(list: (T | null)[]) =>
    Object.fromEntries(list.flatMap((value, i) => (value === null ? [] : [[positions[i], value]]))) as Record<string, T>;
  return {
    moves, startFen, evalCache: byFen(saved.scores), bestMovesCache: byFen(saved.best), gapCache: byFen<number>(saved.gaps),
  };
}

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
function check(game: BeatGame) {
  const commentary = commentate(game);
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
      for (const [, piece, square] of text.matchAll(/(pawn|knight|bishop|rook|queen|king) on ([a-h][1-8])/g)) {
        expect(NAMES[board.get(square as 'a1')!.type], text).toBe(piece);
      }
    }
  }
  return commentary;
}

const about = (game: BeatGame, san: string) => commentate(game).find(({ index }) => game.moves[index].san === san)!;
// One move from a position, scored in centipawns before and after
function oneMove(fen: string, san: string, before: number, after: number, extra: Partial<BeatGame['moves'][0]> = {}): BeatGame {
  const move = { ...playMove(new Chess(fen), san), ...extra };
  return { startFen: fen, moves: [move], evalCache: { [fen]: before, [move.fen]: after }, bestMovesCache: {}, startClock: 300 };
}

describe('the lines', () => {
  it('are about 150, and all different', () => {
    expect(ALL_LINES.length).toBeGreaterThanOrEqual(140);
    expect(new Set(ALL_LINES).size).toBe(ALL_LINES.length);
  });

  it.each(ALL_LINES)('%s', (line) => {
    expect(line.length).toBeLessThanOrEqual(110);
    const blanks = [...line.matchAll(/\{(.*?)\}/g)].map(([, blank]) => blank);
    expect(BLANKS).toEqual(expect.arrayContaining(blanks));
    // Squares and numbers only come from the facts
    const words = line.replace(/\{.*?\}/g, '');
    expect(words).not.toMatch(/\d|[{}]/);
    expect(line).not.toMatch(/[^.!?:] \{call\}/); // it starts with a capital
  });

  it('never run out: the last topic has one for every moment, with blanks that are always filled', () => {
    for (const lines of [CALLER.plain, ANALYST.chances]) {
      expect(lines.length).toBeGreaterThanOrEqual(MAX_BEATS);
      for (const line of lines) {
        for (const [, blank] of line.matchAll(/\{(.*?)\}/g)) {
          expect(['call', 'Mover', 'Other', 'chance', 'otherChance']).toContain(blank);
        }
      }
    }
  });
});

it.each(GAMES.map(({ name }) => name))('%s: no line repeats, and every square is on the fact sheet', (name) => {
  expect(check(load(name)).length).toBeGreaterThan(0);
});

it('holds for random games', () => {
  let moments = 0;
  for (let seed = 1; seed <= 8; seed++) moments += check(randomGame(seed)).length;
  // Few pieces and pawns about to promote
  for (let seed = 1; seed <= 8; seed++) moments += check(randomGame(seed, '3r3k/2P3pp/8/3Pp3/8/8/1p4PP/R6K w - e6 0 1')).length;
  expect(moments).toBeGreaterThan(100);
}, 30_000);

it('says the same about a game every time', () => {
  expect(commentate(load('opera-game'))).toEqual(commentate(load('opera-game')));
});

it('says nothing before the engine has scored the game', () => {
  expect(commentate({ ...load('opera-game'), evalCache: {} })).toEqual([]);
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
