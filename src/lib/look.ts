import { createElement, useState } from 'react';
import { defaultPieces, type PieceRenderObject } from 'react-chessboard';

// Slate follows the site's light and dark theme. The arrow for a better move has to stand out on the dark squares.
export const BOARDS = {
  slate: { name: 'Slate', light: 'var(--color-board-light)', dark: 'var(--color-board-dark)', arrow: '#16a34a' },
  wood: { name: 'Wood', light: '#f0d9b5', dark: '#b58863', arrow: '#15803d' },
  green: { name: 'Green', light: '#eaeed8', dark: '#719159', arrow: '#1d4ed8' },
};

// Drawings in public/pieces, with their licences
const fromFolder = (folder: string): PieceRenderObject =>
  Object.fromEntries(
    ['wP', 'wN', 'wB', 'wR', 'wQ', 'wK', 'bP', 'bN', 'bB', 'bR', 'bQ', 'bK'].map((piece) => [
      piece,
      () => createElement('img', { src: `/pieces/${folder}/${piece}.svg`, alt: '', draggable: false, className: 'block w-full h-full' }),
    ])
  );

export const PIECES = {
  classic: { name: 'Classic', set: defaultPieces },
  rhosgfx: { name: 'Rounded', set: fromFolder('rhosgfx') },
  chessnut: { name: 'Bold', set: fromFolder('chessnut') },
  fantasy: { name: 'Fantasy', set: fromFolder('fantasy') },
};

export type BoardName = keyof typeof BOARDS;
export type PiecesName = keyof typeof PIECES;

const BOARD_KEY = 'chess-board';
const PIECES_KEY = 'chess-pieces';

// A saved choice can name something we no longer offer, so it is checked. Storage can also be blocked.
export function savedChoice<T extends string>(key: string, options: Record<T, unknown>, fallback: T): T {
  try {
    const saved = localStorage.getItem(key);
    return saved !== null && Object.hasOwn(options, saved) ? (saved as T) : fallback;
  } catch {
    return fallback;
  }
}

export function saveChoice(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // The choice still holds until the page closes
  }
}

// The visitor's board and pieces, kept in the browser and shared by the analysis board and the stories
export function useLook() {
  const [board, setBoard] = useState<BoardName>(() => savedChoice(BOARD_KEY, BOARDS, 'slate'));
  const [pieces, setPieces] = useState<PiecesName>(() => savedChoice(PIECES_KEY, PIECES, 'classic'));
  const { light, dark, arrow } = BOARDS[board];
  return {
    board,
    pieces,
    chooseBoard: (name: BoardName) => { setBoard(name); saveChoice(BOARD_KEY, name); },
    choosePieces: (name: PiecesName) => { setPieces(name); saveChoice(PIECES_KEY, name); },
    arrow,
    pieceSet: PIECES[pieces].set,
    // Options for react-chessboard. The coordinates take the other square's colour, so they show on every board.
    boardOptions: {
      pieces: PIECES[pieces].set,
      lightSquareStyle: { backgroundColor: light },
      darkSquareStyle: { backgroundColor: dark },
      lightSquareNotationStyle: { color: dark },
      darkSquareNotationStyle: { color: light },
    },
  };
}
