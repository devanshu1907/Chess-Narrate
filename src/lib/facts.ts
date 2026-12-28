// The fact sheet: what one move did, worked out from the board alone. No engine and no AI in here.
// The commentators may only say what is on this sheet, so when in doubt it leaves a thing out.
import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js';
import { VALUE } from './moves';

export interface PieceAt {
  type: PieceSymbol;
  color: Color;
  square: Square;
}

export interface AttackedPiece extends PieceAt {
  attackers: PieceAt[]; // who can legally take it, or could if it were their turn. Cheapest first.
  defenders: PieceAt[]; // who could then legally take back. Cheapest first.
}

// A pattern the move made or used. Only the side that just moved gets credit, and only if it can win something.
export type Tactic =
  | { kind: 'fork'; by: PieceAt; targets: PieceAt[] } // targets can include the king
  | { kind: 'pin'; by: PieceAt; pinned: PieceAt; behind: PieceAt } // the pinned piece shields a better one
  | { kind: 'skewer'; by: PieceAt; front: PieceAt; behind: PieceAt }; // the front piece has to step aside

export interface Facts {
  san: string;
  moved: PieceAt; // where it stands now, and what it is now if a pawn promoted
  from: Square;
  captured?: PieceAt; // on its own square, which en passant makes different from the mover's
  promoted: boolean;
  castled?: 'kingside' | 'queenside';
  isCheck: boolean;
  ending?: 'checkmate' | 'stalemate';
  attacked: AttackedPiece[]; // both colours. Kings are left out: see isCheck.
  tactics: Tactic[];
  undefended: PieceAt[]; // both colours, attacked or not: nobody could take back here
  material: { white: number; black: number; leader: Color | null; lead: number }; // in pawns
}

const other = (color: Color): Color => (color === 'w' ? 'b' : 'w');
const cheapestFirst = (a: PieceAt, b: PieceAt) => VALUE[a.type] - VALUE[b.type] || a.square.localeCompare(b.square);
const pieceOn = (chess: Chess, square: Square): PieceAt => ({ ...chess.get(square)!, square });
const kingAttackers = (chess: Chess, color: Color) =>
  chess.findPiece({ type: 'k', color }).flatMap((king) => chess.attackers(king, other(color)));

const capturedSquare = (move: Move) => (move.isEnPassant() ? ((move.to[0] + move.from[1]) as Square) : move.to);

// The same position with the other side to move. En passant is a right of the side whose turn it was.
function passTurn(fen: string) {
  const fields = fen.split(' ');
  fields[1] = other(fields[1] as Color);
  fields[3] = '-';
  return new Chess(fields.join(' '), { skipValidation: true });
}

// Who of this colour can take on the square without exposing their king. A check that is already on the
// board (from oldCheckers) doesn't count against them: it has to be answered before anything else happens.
function takersOn(chess: Chess, square: Square, color: Color, oldCheckers: Square[]): PieceAt[] {
  const fen = chess.fen();
  return chess
    .attackers(square, color)
    .map((from) => pieceOn(chess, from))
    .filter((piece) => {
      const after = new Chess(fen, { skipValidation: true });
      after.remove(piece.square);
      after.remove(square);
      after.put({ type: piece.type, color }, square);
      const checkers = kingAttackers(after, color);
      return piece.type === 'k' ? !checkers.length : checkers.every((from) => oldCheckers.includes(from));
    })
    .sort(cheapestFirst);
}

// Plays a capture, or returns null if it isn't legal
function tryCapture(chess: Chess, from: Square, to: Square): Move | null {
  try {
    return chess.move({ from, to, promotion: 'q' });
  } catch {
    return null;
  }
}

// Everything the side to move can take, with who takes it and who takes back.
// It tries only the captures: asking chess.js for every legal move takes ten times as long.
function attacksBySideToMove(chess: Chess): AttackedPiece[] {
  const taker = chess.turn();
  const owner = other(taker);
  const oldCheckers = kingAttackers(chess, owner);
  const targets = chess
    .board()
    .flat()
    .filter((piece) => piece !== null)
    .filter((piece) => piece.color === owner && piece.type !== 'k')
    .map((piece) => ({ piece, to: piece.square }));
  // En passant lands on an empty square behind the pawn
  const passed = chess.fen().split(' ')[3];
  if (passed !== '-') {
    const pawn = (passed[0] + (taker === 'w' ? '5' : '4')) as Square;
    targets.push({ piece: { ...chess.get(pawn)!, square: pawn }, to: passed as Square });
  }

  const found = new Map<Square, AttackedPiece>();
  for (const { piece, to } of targets) {
    for (const from of chess.attackers(to, taker)) {
      const attacker = pieceOn(chess, from);
      if (!chess.get(to) && attacker.type !== 'p') continue; // only a pawn takes en passant
      if (!tryCapture(chess, from, to)) continue;
      const target = found.get(piece.square) ?? { ...piece, attackers: [], defenders: [] };
      found.set(piece.square, target);
      target.attackers.push(attacker);
      for (const defender of takersOn(chess, to, owner, oldCheckers)) {
        if (!target.defenders.some((known) => known.square === defender.square)) target.defenders.push(defender);
      }
      chess.undo();
    }
  }

  for (const target of found.values()) {
    target.attackers.sort(cheapestFirst);
    target.defenders.sort(cheapestFirst);
  }
  return [...found.values()];
}

const LINES: Partial<Record<PieceSymbol, number[][]>> = {
  r: [[0, 1], [0, -1], [1, 0], [-1, 0]],
  b: [[1, 1], [1, -1], [-1, 1], [-1, -1]],
};
LINES.q = [...LINES.r!, ...LINES.b!];

const isNextTo = (a: Square, b: Square) =>
  Math.max(Math.abs(a.charCodeAt(0) - b.charCodeAt(0)), Math.abs(Number(a[1]) - Number(b[1]))) === 1;

// The first two pieces this one sees along each line, if both belong to the other side
function linedUp(chess: Chess, by: PieceAt): { front: PieceAt; behind: PieceAt }[] {
  return (LINES[by.type] ?? []).flatMap(([dx, dy]) => {
    const seen: PieceAt[] = [];
    let file = by.square.charCodeAt(0) + dx;
    let rank = Number(by.square[1]) + dy;
    for (; seen.length < 2 && file >= 97 && file <= 104 && rank >= 1 && rank <= 8; file += dx, rank += dy) {
      const square = (String.fromCharCode(file) + rank) as Square;
      if (chess.get(square)) seen.push(pieceOn(chess, square));
    }
    const [front, behind] = seen;
    return behind && front.color !== by.color && behind.color !== by.color ? [{ front, behind }] : [];
  });
}

// Forks, pins and skewers by the side that just moved. chess is the position after the move.
function findTactics(chess: Chess, move: Move, attacked: AttackedPiece[]): Tactic[] {
  const isMate = chess.isCheckmate(); // nothing is left to win, but a pin can be what makes it mate
  const mover = move.color;
  const owner = other(mover);
  const targetOn = (square: Square) => attacked.find((target) => target.square === square);
  // Would taking it pay, even if somebody takes back?
  const wins = (by: PieceAt, target: AttackedPiece) => !target.defenders.length || VALUE[target.type] > VALUE[by.type];
  // Can the other side simply win the attacking piece?
  const isLost = (piece: PieceAt) => {
    const target = targetOn(piece.square);
    return !!target && target.attackers.some((attacker) => wins(attacker, target));
  };

  const tactics: Tactic[] = [];
  const moved = pieceOn(chess, move.to);
  const checkers = kingAttackers(chess, owner);
  const king = pieceOn(chess, chess.findPiece({ type: 'k', color: owner })[0]);

  if (!isMate && !isLost(moved)) {
    const targets: PieceAt[] = attacked
      .filter((target) => target.color === owner && target.type !== 'p')
      .filter((target) => target.attackers.some(({ square }) => square === moved.square) && wins(moved, target))
      // A piece that can take the forker back isn't trapped by it, unless it's worth more
      .filter((target) => VALUE[target.type] > VALUE[moved.type]
        || !targetOn(moved.square)?.attackers.some(({ square }) => square === target.square))
      .map(({ type, color, square }) => ({ type, color, square }));
    if (checkers.includes(moved.square)) targets.unshift(king);
    if (targets.length > 1) tactics.push({ kind: 'fork', by: moved, targets });
  }

  const linePieces = chess.board().flat().filter((piece) => piece !== null)
    .filter((piece) => piece.color === mover && LINES[piece.type]);
  for (const by of linePieces) {
    for (const { front, behind } of linedUp(chess, by)) {
      const frontTarget = targetOn(front.square);

      if (behind.type === 'k') {
        // Pinned to the king. It matters if the piece can be won, or if it would otherwise take something.
        const losesPiece = !!frontTarget && front.type !== 'p'
          && frontTarget.attackers.some((attacker) => wins(attacker, frontTarget));
        const blocked = chess.board().flat().some((piece) => piece && piece.color === mover && piece.type !== 'k'
          && chess.attackers(piece.square, owner).includes(front.square)
          && !targetOn(piece.square)?.attackers.some(({ square }) => square === front.square)
          && (VALUE[piece.type] > VALUE[front.type] || !takersOn(chess, piece.square, mover, []).length));
        const stopsCheckAnswer = checkers.some((square) => chess.attackers(square, owner).includes(front.square));
        if (stopsCheckAnswer || (!isMate && (losesPiece || blocked))) tactics.push({ kind: 'pin', by, pinned: front, behind });
        continue;
      }

      if (isMate || by.square !== moved.square || isLost(by) || behind.type === 'p') continue;
      const frontMustMove = front.type === 'k' || (!!frontTarget && VALUE[front.type] > VALUE[by.type]);
      if (!frontMustMove || VALUE[front.type] < VALUE[behind.type]) continue;
      const winsBehind = VALUE[behind.type] > VALUE[by.type];
      // A king next to the piece behind may step aside and still guard it
      const staysClose = front.type === 'k' && chess.moves({ square: front.square, verbose: true })
        .some(({ to }) => isNextTo(to, behind.square));
      if (staysClose && !winsBehind) continue;
      // Take the front piece away, then see whether the one behind can be won
      const opened = new Chess(chess.fen(), { skipValidation: true });
      opened.remove(front.square);
      opened.remove(by.square);
      opened.remove(behind.square);
      opened.put({ type: by.type, color: by.color }, behind.square);
      if (winsBehind || !opened.attackers(behind.square, owner).length) {
        tactics.push({ kind: 'skewer', by, front, behind });
      }
    }
  }
  return tactics;
}

// Plays the move from this position and writes down what happened. Throws if the move is illegal.
export function moveFacts(fenBefore: string, input: string | { from: string; to: string; promotion?: string }): Facts {
  const chess = new Chess(fenBefore);
  const move = chess.move(input);
  const fen = chess.fen();

  // The other side can take now. The side that just moved could take next.
  const attacked = [...attacksBySideToMove(new Chess(fen)), ...attacksBySideToMove(passTurn(fen))];
  const pieces: PieceAt[] = chess.board().flat().filter((piece) => piece !== null);
  const undefended = pieces.filter((piece) => {
    if (piece.type === 'k') return false;
    const target = attacked.find(({ square }) => square === piece.square);
    return !(target?.defenders ?? takersOn(chess, piece.square, piece.color, kingAttackers(chess, piece.color))).length;
  });

  const count = (color: Color) =>
    pieces.reduce((sum, { type, color: owner }) => sum + (owner === color && type !== 'k' ? VALUE[type] : 0), 0);
  const white = count('w');
  const black = count('b');

  return {
    san: move.san,
    moved: pieceOn(chess, move.to),
    from: move.from,
    captured: move.captured && { type: move.captured, color: other(move.color), square: capturedSquare(move) },
    promoted: !!move.promotion,
    castled: move.isKingsideCastle() ? 'kingside' : move.isQueensideCastle() ? 'queenside' : undefined,
    isCheck: chess.isCheck(),
    ending: chess.isCheckmate() ? 'checkmate' : chess.isStalemate() ? 'stalemate' : undefined,
    attacked,
    tactics: findTactics(new Chess(fen), move, attacked),
    undefended,
    material: { white, black, leader: white === black ? null : white > black ? 'w' : 'b', lead: Math.abs(white - black) },
  };
}
