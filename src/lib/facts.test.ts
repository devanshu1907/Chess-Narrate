import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { STORIES } from '../data/stories';
import PUZZLES from './fixtures/tactic-puzzles.json'; // from Lichess, which labels them (CC0)
import { moveFacts, type Facts, type PieceAt } from './facts';

const FRIED_LIVER = '1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. Ng5 d5 5. exd5 Nxd5';
const story = (slug: string) => STORIES.find((s) => s.slug === slug)!.pgn;

// Pieces are written the FEN way: "Nf7" is White's knight, "nf7" is Black's
const short = ({ type, color, square }: PieceAt) => (color === 'w' ? type.toUpperCase() : type) + square;
const undefended = (facts: Facts) => facts.undefended.map(short).sort();
// "pe5": "Nf3 / nc6" means the knight on f3 attacks it and the one on c6 defends it
const attacked = (facts: Facts) =>
  Object.fromEntries(facts.attacked.map((target) => [
    short(target),
    `${target.attackers.map(short).join(' ')} / ${target.defenders.map(short).join(' ')}`.trim(),
  ]));

const from = (fen: string, move: string) => moveFacts(fen, move);
// The facts of the last move of these
function after(pgn: string) {
  const chess = new Chess();
  chess.loadPgn(pgn);
  const last = chess.history({ verbose: true }).at(-1)!;
  return moveFacts(last.before, last.san);
}
// The facts of a move inside a longer game
function during(pgn: string, san: string) {
  const chess = new Chess();
  chess.loadPgn(pgn);
  return moveFacts(chess.history({ verbose: true }).find((move) => move.san === san)!.before, san);
}

describe('20 known positions', () => {
  it('1. a first move takes and attacks nothing', () => {
    const facts = after('1. e4');
    expect(facts).toMatchObject({ san: 'e4', from: 'e2', promoted: false, isCheck: false, attacked: [] });
    expect(short(facts.moved)).toBe('Pe4');
    expect(facts.captured).toBeUndefined();
    expect(facts.castled).toBeUndefined();
    expect(facts.ending).toBeUndefined();
    expect(undefended(facts)).toEqual(['Pe4', 'Ra1', 'Rh1', 'ra8', 'rh8']);
    expect(facts.material).toEqual({ white: 39, black: 39, leader: null, lead: 0 });
  });

  it('2. Nf3 attacks a pawn nobody defends', () => {
    const facts = after('1. e4 e5 2. Nf3');
    expect(attacked(facts)).toEqual({ pe5: 'Nf3 /' });
    expect(undefended(facts)).toContain('pe5');
  });

  it('3. Nc6 defends it', () => {
    const facts = after('1. e4 e5 2. Nf3 Nc6');
    expect(attacked(facts)).toEqual({ pe5: 'Nf3 / nc6' });
    expect(undefended(facts)).not.toContain('pe5');
  });

  it('4. the Fried Liver knight has no defender, and forks queen and rook', () => {
    const facts = after(`${FRIED_LIVER} 6. Nxf7`);
    expect(short(facts.captured!)).toBe('pf7');
    expect(attacked(facts)).toEqual({
      Nf7: 'ke8 /',
      qd8: 'Nf7 / nc6 ke8',
      rh8: 'Nf7 /',
      nd5: 'Bc4 / qd8',
      pe5: 'Nf7 / nc6',
    });
    expect(facts.material).toEqual({ white: 38, black: 37, leader: 'w', lead: 1 });
  });

  it('5. a piece keeps its defender while its king is in check', () => {
    const facts = after(`${FRIED_LIVER} 6. Nxf7 Kxf7 7. Qf3+`);
    expect(facts.isCheck).toBe(true);
    expect(attacked(facts)).toEqual({ nd5: 'Bc4 Qf3 / qd8' });
  });

  it('6. Morphy gives a knight for a pawn', () => {
    const facts = during(story('opera-game'), 'Nxb5');
    expect(short(facts.captured!)).toBe('pb5');
    expect(attacked(facts).Nb5).toBe('pc6 / Bc4 Qb3');
    expect(facts.material).toMatchObject({ leader: 'w', lead: 1 });
  });

  it('7. Morphy gives the queen', () => {
    const facts = during(story('opera-game'), 'Qb8+');
    expect(facts.isCheck).toBe(true);
    expect(attacked(facts).Qb8).toBe('nd7 /');
  });

  it('8. Morphy mates with a defended rook', () => {
    const facts = during(story('opera-game'), 'Rd8#');
    expect(facts).toMatchObject({ isCheck: true, ending: 'checkmate' });
    expect(undefended(facts)).not.toContain('Rd8');
    expect(attacked(facts)).not.toHaveProperty('Rd8');
  });

  it('9. a pawn can be attacked en passant', () => {
    const facts = from('4k3/3p4/8/4P3/8/8/8/4K3 b - - 0 1', 'd5');
    expect(attacked(facts)).toEqual({ pd5: 'Pe5 /' });
  });

  it('10. en passant takes the pawn on its own square', () => {
    const facts = from('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1', 'exd6');
    expect(short(facts.moved)).toBe('Pd6');
    expect(short(facts.captured!)).toBe('pd5');
    expect(facts.material).toMatchObject({ white: 1, black: 0 });
  });

  it('11. a pawn takes and becomes a queen', () => {
    const facts = from('1n2k3/P7/8/8/8/8/8/4K3 w - - 0 1', 'axb8=Q+');
    expect(short(facts.moved)).toBe('Qb8');
    expect(short(facts.captured!)).toBe('nb8');
    expect(facts).toMatchObject({ promoted: true, isCheck: true, material: { white: 9, black: 0 } });
  });

  it('12. castling says which side', () => {
    expect(during(story('opera-game'), 'O-O-O').castled).toBe('queenside');
    expect(after('1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. O-O').castled).toBe('kingside');
  });

  it('13. a pinned piece defends nothing', () => {
    // The e7 knight covers d5, but it can't leave the e-file
    const facts = from('4k3/4n3/8/3p4/8/1B6/7P/4R1K1 w - - 0 1', 'h3');
    expect(attacked(facts)).toEqual({ pd5: 'Bb3 /', ne7: 'Re1 / ke8' });
  });

  it('14. a pinned piece attacks nothing', () => {
    // The d7 knight covers e5, but the queen on d1 pins it to the king
    const facts = from('3k4/3n4/8/8/8/8/8/3QR1K1 w - - 0 1', 'Re5');
    expect(attacked(facts)).toEqual({ nd7: 'Qd1 / kd8' });
    expect(undefended(facts)).toContain('Re5');
  });

  it('15. a piece is free to take back when its pinner is the one that took', () => {
    const facts = from('4k3/4n3/8/3pQ3/8/8/7P/6K1 w - - 0 1', 'h3');
    expect(attacked(facts)).toEqual({ pd5: 'Qe5 / ne7', ne7: 'Qe5 / ke8' });
  });

  it('16. a king defends against one attacker, not two', () => {
    expect(attacked(after('1. e4 e5 2. Bc4'))).toEqual({ pf7: 'Bc4 / ke8' });
    expect(attacked(after('1. e4 e5 2. Bc4 Nc6 3. Qh5'))).toEqual({
      pf7: 'Bc4 Qh5 /',
      pe5: 'Qh5 / nc6',
      ph7: 'Qh5 / rh8',
    });
  });

  it('17. a rook defends from behind the attacker', () => {
    const facts = from('6k1/8/8/8/3P4/8/3r4/3R2K1 w - - 0 1', 'Kf1');
    expect(attacked(facts)).toEqual({ Pd4: 'rd2 / Rd1', rd2: 'Rd1 /', Rd1: 'rd2 /' });
  });

  it('18. stalemate is not check', () => {
    const facts = from('7k/5K2/8/6Q1/8/8/8/8 w - - 0 1', 'Qg6');
    expect(facts).toMatchObject({ isCheck: false, ending: 'stalemate' });
  });

  it('19. Black moves first and hangs the queen', () => {
    const facts = from('rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2', 'Qg5');
    expect(short(facts.moved)).toBe('qg5');
    expect(attacked(facts)).toEqual({
      qg5: 'Nf3 /',
      pe5: 'Nf3 / qg5',
      Pg2: 'qg5 / Bf1',
      Pd2: 'qg5 / Nb1 Bc1 Nf3 Qd1 Ke1',
    });
  });

  it('20. Anderssen mates while 21 points behind', () => {
    const facts = after(story('immortal-game'));
    expect(facts.ending).toBe('checkmate');
    expect(facts.material).toEqual({ white: 15, black: 36, leader: 'b', lead: 21 });
  });
});

it('writes a sheet that agrees with itself for every move of every story', () => {
  for (const { pgn } of STORIES) {
    const chess = new Chess();
    chess.loadPgn(pgn);
    for (const move of chess.history({ verbose: true })) {
      const facts = moveFacts(move.before, move.san);
      const board = new Chess(move.after);
      const stands = ({ type, color, square }: PieceAt) => expect(board.get(square)).toEqual({ type, color });
      [facts.moved, ...facts.undefended].forEach(stands);
      // What the other side can take is exactly what chess.js says it can
      const legal = board.moves({ verbose: true }).filter((reply) => reply.captured);
      const pairs = legal.map((reply) => reply.from + (reply.isEnPassant() ? reply.to[0] + reply.from[1] : reply.to));
      const listed = facts.attacked.filter(({ color }) => color === move.color);
      expect(listed.flatMap(({ square, attackers }) => attackers.map((attacker) => attacker.square + square)).sort())
        .toEqual([...new Set(pairs)].sort());
      for (const target of facts.attacked) {
        [target, ...target.attackers, ...target.defenders].forEach(stands);
        expect(target.attackers.every(({ color }) => color !== target.color)).toBe(true);
        expect(target.defenders.every(({ color }) => color === target.color)).toBe(true);
        expect(facts.undefended.some(({ square }) => square === target.square)).toBe(!target.defenders.length);
      }
    }
  }
}, 30_000);

// 200 puzzles labelled fork, pin or skewer, then 50 with none of them. None was used to write the detectors.
describe('Lichess puzzles', () => {
  // Everything seen in the moves the solver plays, which are the first, third, fifth...
  const seen = ({ fen, moves }: { fen: string; moves: string }) => {
    const chess = new Chess(fen);
    return new Set(moves.split(' ').flatMap((uci, i) => {
      const { before, san } = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
      return i % 2 === 0 ? moveFacts(before, san).tactics.map(({ kind }) => kind as string) : [];
    }));
  };

  it('finds the tactic in 9 out of 10', () => {
    const labelled = PUZZLES.filter(({ tactics }) => tactics.length > 0);
    expect(labelled).toHaveLength(200);
    const found = labelled.filter((puzzle) => puzzle.tactics.every((tactic) => seen(puzzle).has(tactic)));
    expect(found.length).toBeGreaterThanOrEqual(180);
  }, 30_000);

  it('stays quiet when there is none', () => {
    const quiet = PUZZLES.filter(({ tactics }) => tactics.length === 0);
    expect(quiet).toHaveLength(50);
    expect(quiet.filter((puzzle) => seen(puzzle).size > 0).map(({ id }) => id)).toEqual([]);
  }, 30_000);
});

describe('tactics by name', () => {
  const tactics = (facts: Facts) => facts.tactics.map((t) =>
    `${t.kind} ${short(t.by)}: ${(t.kind === 'fork' ? t.targets : [t.kind === 'pin' ? t.pinned : t.front, t.behind]).map(short).join(' ')}`);

  it('names the pieces in a fork, a pin and a skewer', () => {
    expect(tactics(from('r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1', 'Nc7+'))).toEqual(['fork Nc7: ke8 ra8']);
    expect(tactics(from('4k3/8/2n5/8/8/8/8/4KB2 w - - 0 1', 'Bb5'))).toEqual(['pin Bb5: nc6 ke8']);
    expect(tactics(from('q7/8/8/3k4/8/8/8/4KB2 w - - 0 1', 'Bg2+'))).toEqual(['skewer Bg2: kd5 qa8']);
  });

  it('does not call it a fork when the forking piece is simply lost', () => {
    expect(tactics(from('r3k3/3q4/8/3N4/8/8/8/4K3 w - - 0 1', 'Nc7+'))).toEqual([]);
  });

  it('does not call it a skewer when the king can step aside and keep guarding', () => {
    expect(tactics(from('8/3k4/p7/6R1/1P6/4N1p1/4Kp2/1r6 b - - 3 62', 'Re1+'))).toEqual([]);
  });
});
