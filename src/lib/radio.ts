// The script of the radio version: the big moments of a game, told so that nobody needs to see the board.
// After each one the analyst says who is ahead and why, and now and then what is left on the board.
import { Chess, type Color } from 'chess.js';
import { RADIO } from '../data/radioLines';
import type { BeatGame } from './beats';
import { readAloud, type Commentary } from './commentary';
import { endCard } from './endCard';
import { moveFacts } from './facts';
import { isWhiteToMove, winChance } from './grade';
import type { GameDetails } from './pgn';
import { soundFor, type ChessSound } from './sounds';
import type { Speaker } from './voices';

export interface RadioLine {
  who: Speaker;
  text: string;
  pause: number; // milliseconds of silence after it
  knock?: ChessSound; // the sound of the move, just before the line
  isChapter?: boolean; // where "next" on the lock screen can jump to
}

const SHORT = 350;
const LONG = 900;

const SIDE: Record<Color, 'White' | 'Black'> = { w: 'White', b: 'Black' };
const PIECES = [['q', 'queen'], ['r', 'rook'], ['b', 'bishop'], ['n', 'knight'], ['p', 'pawn']] as const;
const COUNT = ['no', 'a', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const MANY_GONE = 6; // pieces taken since the board was last described, so it's time to do it again

const fill = (line: string, blanks: Record<string, string>) => line.replace(/\{(\w+)\}/g, (_, blank) => blanks[blank]);
const points = (count: number) => `${count} point${count === 1 ? '' : 's'}`;

// "a queen, two rooks and five pawns"
function armyOf(chess: Chess, color: Color) {
  const parts = PIECES.flatMap(([type, name]) => {
    const count = chess.findPiece({ type, color }).length;
    return count ? [`${COUNT[count]} ${name}${count === 1 ? '' : 's'}`] : [];
  });
  if (!parts.length) return 'only the king left';
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0];
}

const kingOf = (chess: Chess, color: Color) => chess.findPiece({ type: 'k', color })[0];

function describeBoard(fen: string): string[] {
  const chess = new Chess(fen);
  return (['w', 'b'] as const).map((color) =>
    fill(RADIO.board, { Side: SIDE[color], army: armyOf(chess, color), square: kingOf(chess, color) }));
}

type Balance = { leader: Color | null; lead: number };

// Who is ahead and why, from the engine's score and the board
function describeState(fen: string, score: number, { leader, lead }: Balance): { verdict: string; why: string[] } {
  const white = winChance(score);
  const ahead: Color = white >= 50 ? 'w' : 'b';
  const chance = Math.max(white, 100 - white);
  const { verdict, why, balance } = RADIO;
  if (chance < 57) {
    return {
      verdict: verdict.even,
      why: [leader ? fill(balance.uneven, { Side: SIDE[leader], lead: points(lead) }) : balance.level],
    };
  }
  const Side = SIDE[ahead];
  const reasons = [fill(leader === null ? why.level : leader === ahead ? why.up : why.down, { Side, lead: points(lead) })];

  // It takes a queen to make this a problem, and in the opening a king in the middle is nothing special
  const chess = new Chess(fen);
  const behind: Color = ahead === 'w' ? 'b' : 'w';
  const king = kingOf(chess, behind);
  const isInMiddle = /[de]/.test(king[0]) && king[1] === (behind === 'w' ? '1' : '8') && Number(fen.split(' ')[5]) >= 8;
  const isInOpen = /[3-6]/.test(king[1]);
  if ((isInMiddle || isInOpen) && chess.findPiece({ type: 'q', color: ahead }).length) {
    reasons.push(fill(isInOpen ? why.kingInOpen : why.kingInMiddle, { Side: SIDE[behind], square: king }));
  }
  return { verdict: fill(chance >= 85 ? verdict.winning : chance >= 70 ? verdict.better : verdict.slightly, { Side }), why: reasons };
}

export function radioScript(game: BeatGame, commentary: Commentary[], details: GameDetails | null): RadioLine[] {
  const lines: RadioLine[] = [
    { who: 'caller', text: RADIO.welcome, pause: SHORT, isChapter: true },
    { who: 'analyst', text: RADIO.promise, pause: LONG },
  ];
  const analyst = (texts: string[]) => texts.forEach((text) => lines.push({ who: 'analyst', text, pause: SHORT }));
  const fenBefore = (index: number) => (index === 0 ? game.startFen : game.moves[index - 1].fen);
  const numberOf = (index: number) => fenBefore(index).split(' ')[5] ?? '1';
  const moverOf = (index: number) => (isWhiteToMove(fenBefore(index)) ? 'White' : 'Black');
  const piecesOn = (fen: string) => fen.split(' ')[0].replace(/[^a-z]/gi, '').length;

  let saidWhy: string[] = []; // the reasons that still hold and were given already
  let described = Infinity; // how many pieces there were at the last description
  for (const { index, caller, analyst: explanation, reasons } of commentary) {
    const move = game.moves[index];
    const facts = moveFacts(fenBefore(index), move.san);
    lines.push(
      { who: 'caller', text: fill(RADIO.jump, { number: numberOf(index), Side: moverOf(index) }), pause: SHORT, isChapter: true },
      { who: 'caller', text: caller, pause: SHORT, knock: soundFor(move) },
      { who: 'analyst', text: explanation, pause: SHORT },
    );
    if (!facts.ending) {
      const { verdict, why } = describeState(move.fen, game.evalCache[move.fen], facts.material);
      analyst([verdict]);
      analyst(why.filter((reason) => !saidWhy.includes(reason)));
      saidWhy = why;
      const pieces = piecesOn(move.fen);
      if (described - pieces >= MANY_GONE || reasons.includes('turning_point')) {
        analyst(describeBoard(move.fen));
        described = pieces;
      }
    }
    lines.at(-1)!.pause = LONG;
  }

  const last = game.moves.at(-1)!;
  const chess = new Chess(last.fen);
  const winner = chess.isCheckmate() ? (chess.turn() === 'w' ? 'Black' : 'White')
    : details?.result === '1-0' ? 'White' : details?.result === '0-1' ? 'Black' : null;
  const end = chess.isCheckmate() ? RADIO.end.checkmate : winner ? RADIO.end.win
    : chess.isDraw() || details?.result === '1/2-1/2' ? RADIO.end.draw : RADIO.end.open;
  lines.push({ who: 'caller', text: fill(end, { Side: winner ?? '' }), pause: LONG, isChapter: true });

  const turning = commentary.find(({ reasons }) => reasons.includes('turning_point'))?.index;
  if (turning !== undefined) {
    const call = readAloud(moveFacts(fenBefore(turning), game.moves[turning].san));
    analyst([fill(RADIO.turning, { number: numberOf(turning), Side: moverOf(turning), call })]);
  }
  analyst([endCard(game, commentary, details).lesson]);
  lines.push({ who: 'caller', text: RADIO.goodbye, pause: LONG });
  return lines;
}
