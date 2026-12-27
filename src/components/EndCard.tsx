import { useMemo, useState } from 'react';
import type { PieceRenderObject } from 'react-chessboard';
import type { Beat, BeatGame } from '../lib/beats';
import { endCard } from '../lib/endCard';
import type { GameDetails } from '../lib/pgn';
import { shareLink } from '../lib/share';

interface Props {
  game: BeatGame;
  beats: Beat[];
  details: GameDetails | null;
  pieces: PieceRenderObject;
  onReplay: () => void;
}

const PIECE = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const count = (amount: number, thing: string) => `${amount} ${thing}${amount === 1 ? '' : 's'}`;

// The turning point, the star piece, one lesson and a link to send
export default function EndCard({ game, beats, details, pieces, onReplay }: Props) {
  const { headline, turningPoint, star, lesson } = useMemo(() => endCard(game, beats, details), [game, beats, details]);
  const [copied, setCopied] = useState(false);

  const copyLink = async () => {
    const link = shareLink(window.location.origin, game.startFen, game.moves, details);
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt('Copy this:', link); // the browser wouldn't let us copy
    }
  };

  const heading = 'text-sm text-brand-body';
  const button = 'min-h-11 px-5 rounded-pill text-sm font-semibold border cursor-pointer focus-visible:ring-2 focus-visible:ring-brand-accent focus-visible:outline-hidden';

  return (
    <section aria-label="End of the broadcast" className="max-sm:mx-3 p-5 sm:p-6 flex flex-col gap-5 rounded-md bg-brand-canvas border border-brand-hairline shadow-lvl3 animate-fadeIn">
      <h3 className="text-2xl font-semibold tracking-tight text-balance">{headline ?? "That's the game"}</h3>

      <div>
        <h4 className={heading}>Turning point</h4>
        {turningPoint ? (
          <p>
            <b>{turningPoint.move}</b>. {turningPoint.mover}'s winning chances went from {turningPoint.before}% to {turningPoint.after}%.
          </p>
        ) : (
          <p>There wasn't one. Nobody made a costly mistake.</p>
        )}
      </div>

      <div className="flex items-center gap-3">
        <div aria-hidden="true" className="w-14 h-14 shrink-0 rounded-sm bg-[#94a3b8]">
          {pieces[star.color + star.type.toUpperCase()]()}
        </div>
        <div>
          <h4 className={heading}>Star piece</h4>
          <p>
            <b>{star.color === 'w' ? 'White' : 'Black'}'s {PIECE[star.type]} from {star.from}</b>
            <br />
            {count(star.captures, 'capture')}, {count(star.checks, 'check')}, {count(star.squares, 'square')} travelled
          </p>
        </div>
      </div>

      <div>
        <h4 className={heading}>One lesson</h4>
        <p>{lesson}</p>
      </div>

      <div className="flex flex-wrap gap-2">
        <button onClick={copyLink} className={`${button} border-brand-primary bg-brand-primary text-brand-on-primary hover:opacity-90`}>
          <span aria-live="polite">{copied ? 'Link copied' : 'Copy link to share'}</span>
        </button>
        <button onClick={onReplay} className={`${button} border-brand-hairline-strong hover:bg-brand-canvas-soft2`}>Watch again</button>
      </div>
    </section>
  );
}
