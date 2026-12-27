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
    undefended,
    material: { white, black, leader: white === black ? null : white > black ? 'w' : 'b', lead: Math.abs(white - black) },
  };
}
