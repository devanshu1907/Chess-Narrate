// Works out what someone typed or pasted into the box
import { Chess } from 'chess.js';
import type { Site } from './import';

export type Input =
  | { kind: 'user'; name: string; site?: Site } // the site is only known from a profile link
  | { kind: 'lichessGame'; id: string; color?: 'white' | 'black' }
  | { kind: 'pgn'; pgn: string }
  | { kind: 'fen'; fen: string }
  | { kind: 'shared'; search: string } // one of our own links
  | { kind: 'problem'; message: string }; // written for the visitor

const FEN = /^[pnbrqk1-8]+(?:\/[pnbrqk1-8]+){7}(?:\s|$)/i;
const HEADER = /^\s*\[\w+\s+"/m;
const NUMBERED_MOVE = /(?:^|\s)\d+\s*\.+\s*[KQRBNOa-h0]/;
const MOVE = /^(?:O-O(?:-O)?|0-0(?:-0)?|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](?:=?[QRBN])?)[+#]?[!?]*$/;
const LINK = /^(?:https?:\/\/)?(?:[a-z]+\.)?(lichess\.org|chess\.com)(?=\/|$)/i;

const problem = (message: string): Input => ({ kind: 'problem', message });

function readFen(text: string): Input {
  // A bare board, without whose turn it is, gets White to move
  const fen = text.split(/\s+/).length === 1 ? `${text} w - - 0 1` : text;
  try {
    return { kind: 'fen', fen: new Chess(fen).fen() };
  } catch (error) {
    const reason = error instanceof Error ? error.message.replace(/^Invalid FEN: /, '') : 'unknown problem';
    return problem(`This position can't be set up: ${reason}.`);
  }
}

function readLink(link: string, site: string): Input {
  let path: string;
  try {
    path = decodeURIComponent(link.replace(LINK, '').replace(/[?#].*$/s, '')).replace(/\/+$/, '');
  } catch {
    return problem("This link looks damaged. Copy it again.");
  }

  if (site === 'chess.com') {
    const name = path.match(/^\/member\/([\w-]+)$/i)?.[1];
    if (name) return { kind: 'user', name, site: 'chesscom' };
    return problem("Chess.com doesn't hand out single games by link. Type the player's username instead, or paste the game's PGN.");
  }

  const name = path.match(/^\/@\/([\w-]+)/)?.[1];
  if (name) return { kind: 'user', name, site: 'lichess' };
  // An analysis or editor link has the position in it, with "_" for spaces
  const position = path.match(/^\/(?:analysis|editor)\/(?:standard\/)?(.+)$/i)?.[1].replaceAll('_', ' ');
  if (position && FEN.test(position)) return readFen(position);
  // 8 characters name the game. A player's own link has 4 more, which are private and not needed.
  const game = path.match(/^\/(?:game\/export\/|embed\/game\/|embed\/|game\/)?([a-z0-9]{8})(?:[a-z0-9]{4})?(?:\/(white|black))?$/i);
  if (game) return { kind: 'lichessGame', id: game[1], color: game[2]?.toLowerCase() as 'white' | 'black' | undefined };
  return problem("This Lichess link isn't a game. Open the game on Lichess and copy its address, or paste its PGN.");
}

export function readInput(raw: string): Input {
  const text = raw.trim();
  if (!text) return problem('Type a username, or paste a game, a position or a Lichess link.');

  const shared = text.match(/^\S+\/g\/?(\?\S+)$/)?.[1];
  if (shared) return { kind: 'shared', search: shared };

  const site = text.match(LINK)?.[1].toLowerCase();
  if (site && !/\s/.test(text)) return readLink(text, site);
  if (FEN.test(text)) return readFen(text);

  const [first, second] = text.split(/\s+/);
  if (HEADER.test(text) || NUMBERED_MOVE.test(text) || (second && MOVE.test(first) && MOVE.test(second))) {
    return { kind: 'pgn', pgn: text };
  }
  if (/^@?[\w-]{2,30}$/.test(text)) return { kind: 'user', name: text.replace(/^@/, '') };
  if (/^\S+:\/\//.test(text)) return problem('Only links from Lichess work here. For a game from anywhere else, paste its PGN.');
  return problem("This doesn't look like a username, a game, a position or a Lichess link. Check it for a typo.");
}
