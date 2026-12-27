import { describe, expect, it } from 'vitest';
import { readInput } from './input';

const FEN = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2';

describe('readInput', () => {
  it('knows our own links', () => {
    expect(readInput('https://chessnarrate.com/g/?m=ECL')).toEqual({ kind: 'shared', search: '?m=ECL' });
  });

  it.each([
    ['hikaru', { kind: 'user', name: 'hikaru' }],
    [' @Dr-Nyk_1 ', { kind: 'user', name: 'Dr-Nyk_1' }],
    ['https://lichess.org/@/thibault', { kind: 'user', name: 'thibault', site: 'lichess' }],
    ['https://www.chess.com/member/hikaru', { kind: 'user', name: 'hikaru', site: 'chesscom' }],
  ])('finds the player in %s', (text, expected) => expect(readInput(text)).toEqual(expected));

  it.each([
    ['https://lichess.org/q7ZvsdUF', undefined],
    ['lichess.org/q7ZvsdUF/black#23', 'black'],
    ['https://lichess.org/q7ZvsdUFabcd', undefined],
    ['https://lichess.org/game/export/q7ZvsdUF?clocks=true', undefined],
  ])('finds the game in %s', (text, color) => expect(readInput(text)).toEqual({ kind: 'lichessGame', id: 'q7ZvsdUF', color }));

  it.each([
    '1. e4 e5 2. Nf3',
    '1.e4 e5',
    'e4 e5 Nf3',
    '40... e1=Q+ 41. Kb2',
    '[Event "x"]\n[Site "https://lichess.org/q7ZvsdUF"]\n\n1. e4 *',
    '[White "Anna"]\n\n*',
  ])('knows a game: %s', (text) => expect(readInput(text)).toEqual({ kind: 'pgn', pgn: text }));

  it.each([
    [FEN, FEN],
    ['8/8/8/4k3/8/4K3/4P3/8', '8/8/8/4k3/8/4K3/4P3/8 w - - 0 1'],
    [`https://lichess.org/analysis/standard/${FEN.replaceAll(' ', '_')}`, FEN],
    [`https://lichess.org/editor/${encodeURI(FEN.replaceAll(' ', '_'))}?color=white`, FEN],
  ])('knows a position: %s', (text, fen) => expect(readInput(text)).toEqual({ kind: 'fen', fen }));

  it.each([
    ['', 'Type a username'],
    ['John Smith', 'typo'],
    ['rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB2R b KQkq - 1 2', 'too many squares'],
    ['8/8/8/8/8/8/8/8 w - - 0 1', "can't be set up"],
    ['https://www.chess.com/game/live/188463846084', 'username instead'],
    ['https://lichess.org/study/abcdefgh/ijklmnop', "isn't a game"],
    ['https://lichess.org/%E0%A4%A', 'damaged'],
    ['https://example.com/game', 'Only links from Lichess'],
  ])('helps with %j', (text, message) =>
    expect(readInput(text)).toMatchObject({ kind: 'problem', message: expect.stringContaining(message) }));
});
