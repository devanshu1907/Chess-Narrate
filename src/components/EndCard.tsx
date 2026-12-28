import { useMemo, useState } from 'react';
import type { PieceRenderObject } from 'react-chessboard';
import type { Beat, BeatGame } from '../lib/beats';
import { endCard } from '../lib/endCard';
import { sideName, type GameDetails, type Side } from '../lib/pgn';
import { shareLink } from '../lib/share';
import { CLASSIC, type Style } from '../lib/style';

interface Props {
  game: BeatGame;
  beats: Beat[];
  details: GameDetails | null;
  side: Side | null; // the one this broadcast cheered for
  style: Style;
  pieces: PieceRenderObject;
  onReplay: () => void;
  onClip?: () => void; // left out if this browser can't record
}

const PIECE = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const count = (amount: number, thing: string) => `${amount} ${thing}${amount === 1 ? '' : 's'}`;

// The turning point, the star piece, one lesson and a link to each side's story
export default function EndCard({ game, beats, details, side, style, pieces, onReplay, onClip }: Props) {
  const { headline, turningPoint, star, lesson } = useMemo(() => endCard(game, beats, details, style), [game, beats, details, style]);
  const [copied, setCopied] = useState<Side | null>(null);

  const turningIndex = beats.find(({ reasons }) => reasons.includes('turning_point'))?.index;

  const copyLink = async (theirSide: Side) => {
    const link = shareLink(window.location.origin, game, details, theirSide, turningIndex, style.id);
    try {
      await navigator.clipboard.writeText(link);
      setCopied(theirSide);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      window.prompt('Copy this:', link); // the browser wouldn't let us copy
    }
  };

  const heading = 'text-sm text-brand-body';
  const button = 'min-h-11 px-5 rounded-pill text-sm font-semibold border cursor-pointer focus-visible:ring-2 focus-visible:ring-brand-accent focus-visible:outline-hidden';
  const quiet = 'border-brand-hairline-strong hover:bg-brand-canvas-soft2';

  return (
    <section aria-label="End of the broadcast" className="max-sm:mx-3 p-5 sm:p-6 flex flex-col gap-5 rounded-md bg-brand-canvas border border-brand-hairline shadow-lvl3 animate-fadeIn">
      <h3 lang={headline ? style.language : undefined} className="text-2xl font-semibold tracking-tight text-balance">{headline ?? "That's the game"}</h3>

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
        <p lang={style.language}>{lesson}</p>
      </div>

      <div>
        <h4 className={heading}>{style === CLASSIC ? 'Same game, two stories. Copy a link:' : `Copy a link, told the same way (${style.name}):`}</h4>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {(['white', 'black'] as const).map((option) => (
            // The side they just watched is the one they need least
            <button
              key={option}
              onClick={() => copyLink(option)}
              aria-label={copied === option ? undefined : `Copy the link to ${sideName(option, details)}'s side`}
              className={`${button} min-w-0 truncate ${option === side ? quiet : 'border-brand-primary bg-brand-primary text-brand-on-primary hover:opacity-90'}`}
            >
              {copied === option ? 'Link copied' : `For ${sideName(option, details)}`}
            </button>
          ))}
        </div>
        <p role="status" className="sr-only">{copied && 'Link copied'}</p>
      </div>

      <div className="flex flex-wrap gap-2">
        {onClip && <button onClick={onClip} className={`${button} ${quiet}`}>Make a clip</button>}
        <button onClick={onReplay} className={`${button} ${quiet}`}>Watch again</button>
      </div>
    </section>
  );
}
