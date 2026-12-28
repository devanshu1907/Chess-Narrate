// The script of the radio version: the big moments of a game, told so that nobody needs to see the board.
// After each one the analyst says who is ahead and why, and now and then what is left on the board.
import { Chess, type Color } from 'chess.js';
import type { BeatGame } from './beats';
import type { Commentary } from './commentary';
import { endCard } from './endCard';
import { moveFacts } from './facts';
import { isWhiteToMove, winChance } from './grade';
import type { GameDetails } from './pgn';
import { soundFor, type ChessSound } from './sounds';
import { CLASSIC, type Style } from './style';
import type { Speaker } from './voices';
import { countOf, fill, join, pointsOf, readAloud, sideWord, type Words } from './words';

export interface RadioLine {
  who: Speaker;
  text: string;
  pause: number; // milliseconds of silence after it
  knock?: ChessSound; // the sound of the move, just before the line
  isChapter?: boolean; // where "next" on the lock screen can jump to
}

const SHORT = 350;
const LONG = 900;

const ARMY = ['q', 'r', 'b', 'n', 'p'] as const;
const MANY_GONE = 6; // pieces taken since the board was last described, so it's time to do it again

// "a queen, two rooks and five pawns"
function armyOf(chess: Chess, color: Color, words: Words) {
  const parts = ARMY.flatMap((type) => {
    const count = chess.findPiece({ type, color }).length;
    return count ? [countOf(type, count, words)] : [];
  });
  return parts.length ? join(parts, words) : words.onlyKing;
}

const kingOf = (chess: Chess, color: Color) => chess.findPiece({ type: 'k', color })[0];

function describeBoard(fen: string, { radio, words }: Style): string[] {
  const chess = new Chess(fen);
  return (['w', 'b'] as const).map((color) =>
    fill(radio.board, { Side: sideWord(color, words), army: armyOf(chess, color, words), square: kingOf(chess, color) }));
}

type Balance = { leader: Color | null; lead: number };

// Who is ahead and why, from the engine's score and the board
function describeState(fen: string, score: number, { leader, lead }: Balance, { radio, words }: Style): { verdict: string; why: string[] } {
  const white = winChance(score);
  const ahead: Color = white >= 50 ? 'w' : 'b';
  const chance = Math.max(white, 100 - white);
  const { verdict, why, balance } = radio;
  const points = pointsOf(lead, words);
  if (chance < 57) {
    return {
      verdict: verdict.even,
      why: [leader ? fill(balance.uneven, { Side: sideWord(leader, words), lead: points }) : balance.level],
    };
  }
  const Side = sideWord(ahead, words);
  const reasons = [fill(leader === null ? why.level : leader === ahead ? why.up : why.down, { Side, lead: points })];

  // It takes a queen to make this a problem, and in the opening a king in the middle is nothing special
  const chess = new Chess(fen);
  const behind: Color = ahead === 'w' ? 'b' : 'w';
  const king = kingOf(chess, behind);
  const isInMiddle = /[de]/.test(king[0]) && king[1] === (behind === 'w' ? '1' : '8') && Number(fen.split(' ')[5]) >= 8;
  const isInOpen = /[3-6]/.test(king[1]);
  if ((isInMiddle || isInOpen) && chess.findPiece({ type: 'q', color: ahead }).length) {
    reasons.push(fill(isInOpen ? why.kingInOpen : why.kingInMiddle, { Side: sideWord(behind, words), square: king }));
  }
  return { verdict: fill(chance >= 85 ? verdict.winning : chance >= 70 ? verdict.better : verdict.slightly, { Side }), why: reasons };
}

export function radioScript(game: BeatGame, commentary: Commentary[], details: GameDetails | null, style: Style = CLASSIC): RadioLine[] {
  const { radio, words } = style;
  const lines: RadioLine[] = [
    { who: 'caller', text: radio.welcome, pause: SHORT, isChapter: true },
    { who: 'analyst', text: radio.promise, pause: LONG },
  ];
  const analyst = (texts: string[]) => texts.forEach((text) => lines.push({ who: 'analyst', text, pause: SHORT }));
  const fenBefore = (index: number) => (index === 0 ? game.startFen : game.moves[index - 1].fen);
  const numberOf = (index: number) => fenBefore(index).split(' ')[5] ?? '1';
  const moverOf = (index: number) => sideWord(isWhiteToMove(fenBefore(index)) ? 'w' : 'b', words);
  const piecesOn = (fen: string) => fen.split(' ')[0].replace(/[^a-z]/gi, '').length;

  let saidWhy: string[] = []; // the reasons that still hold and were given already
  let described = Infinity; // how many pieces there were at the last description
  for (const { index, caller, analyst: explanation, reasons } of commentary) {
    const move = game.moves[index];
    const facts = moveFacts(fenBefore(index), move.san);
    lines.push(
      { who: 'caller', text: fill(radio.jump, { number: numberOf(index), Side: moverOf(index) }), pause: SHORT, isChapter: true },
      { who: 'caller', text: caller, pause: SHORT, knock: soundFor(move) },
      { who: 'analyst', text: explanation, pause: SHORT },
    );
    if (!facts.ending) {
      const { verdict, why } = describeState(move.fen, game.evalCache[move.fen], facts.material, style);
      analyst([verdict]);
      analyst(why.filter((reason) => !saidWhy.includes(reason)));
      saidWhy = why;
      const pieces = piecesOn(move.fen);
      if (described - pieces >= MANY_GONE || reasons.includes('turning_point')) {
        analyst(describeBoard(move.fen, style));
        described = pieces;
      }
    }
    lines.at(-1)!.pause = LONG;
  }

  const last = game.moves.at(-1)!;
  const chess = new Chess(last.fen);
  const winner: Color | null = chess.isCheckmate() ? (chess.turn() === 'w' ? 'b' : 'w')
    : details?.result === '1-0' ? 'w' : details?.result === '0-1' ? 'b' : null;
  const end = chess.isCheckmate() ? radio.end.checkmate : winner ? radio.end.win
    : chess.isDraw() || details?.result === '1/2-1/2' ? radio.end.draw : radio.end.open;
  lines.push({ who: 'caller', text: fill(end, { Side: winner ? sideWord(winner, words) : '' }), pause: LONG, isChapter: true });

  const turning = commentary.find(({ reasons }) => reasons.includes('turning_point'))?.index;
  if (turning !== undefined) {
    const call = readAloud(moveFacts(fenBefore(turning), game.moves[turning].san), words);
    analyst([fill(radio.turning, { number: numberOf(turning), Side: moverOf(turning), call })]);
  }
  analyst([endCard(game, commentary, details, style).lesson]);
  lines.push({ who: 'caller', text: radio.goodbye, pause: LONG });
  return lines;
}
