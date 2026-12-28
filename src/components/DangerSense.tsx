import { useEffect, useMemo, useRef, useState } from 'react';
import { Chessboard } from 'react-chessboard';
import type { BeatGame } from '../lib/beats';
import { countPresses, explain, film, findDangers, pressedAt, scoreText } from '../lib/dangerSense';
import { betterMove } from '../lib/grade';
import type { useLook } from '../lib/look';
import type { Side } from '../lib/pgn';
import { playSound, soundFor } from '../lib/sounds';

interface Props {
  game: BeatGame; // with every score already in it
  side: Side; // who the visitor was
  look: ReturnType<typeof useLook>;
  onClose: () => void;
}

const NOTED = 700; // how long the button shows that it was pressed

// The visitor's own game as a film, with one button: "something is there". It tells nothing until the end.
export default function DangerSense({ game, side, look, onClose }: Props) {
  const { dangers, scenes } = useMemo(() => {
    const found = findDangers(game, side);
    return { dangers: found, scenes: film(game, side, found) };
  }, [game, side]);

  const [phase, setPhase] = useState<'ready' | 'playing' | 'paused' | 'done'>('ready');
  const [at, setAt] = useState(0); // which scene is on the board
  const [presses, setPresses] = useState<Set<number>>(new Set());
  const [isNoted, setIsNoted] = useState(false);
  const [shown, setShown] = useState<number | null>(null); // the danger looked at afterwards
  const dialogRef = useRef<HTMLDialogElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current!;
    dialog.showModal();
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = overflow;
      dialog.close();
    };
  }, []);

  useEffect(() => {
    if (phase !== 'playing') return;
    const timer = setTimeout(() => {
      playSound(soundFor(game.moves[scenes[at].index]));
      if (at + 1 < scenes.length) setAt(at + 1);
      else setPhase('done');
    }, scenes[at].time);
    return () => clearTimeout(timer);
  }, [phase, at, scenes, game]);

  useEffect(() => {
    if (!isNoted) return;
    const timer = setTimeout(() => setIsNoted(false), NOTED);
    return () => clearTimeout(timer);
  }, [isNoted, presses]);

  const press = () => {
    const index = pressedAt(scenes, at);
    if (phase !== 'playing' || index === undefined) return;
    setPresses((before) => new Set(before).add(index));
    setIsNoted(true);
  };

  const start = () => {
    setAt(0);
    setPresses(new Set());
    setShown(null);
    setPhase('playing');
  };

  const score = countPresses(dangers, presses);
  const results = [...dangers.map((danger) => ({ index: danger.index, text: explain(game, danger), label: presses.has(danger.index) ? 'Spotted' : 'Missed' })),
    ...score.falseAlarms.map((index) => ({ index, text: 'Nothing much was going on here.', label: 'False alarm' }))]
    .sort((a, b) => a.index - b.index);

  const isDone = phase === 'done';
  const index = isDone ? shown ?? game.moves.length : scenes[at].index; // the half-move about to be played
  const last = game.moves[index - 1];
  const better = isDone && shown !== null && dangers.find((danger) => danger.index === shown)?.kind !== 'onlyMove' ? betterMove(shown, game) : null;

  const button = 'min-h-11 px-4 rounded-pill text-sm font-semibold border cursor-pointer focus-visible:ring-2 focus-visible:ring-brand-accent focus-visible:outline-hidden';
  const quiet = `${button} border-brand-hairline-strong text-brand-ink hover:bg-brand-canvas-soft2`;
  const main = `${button} border-brand-primary bg-brand-primary text-brand-on-primary hover:opacity-90`;
  const COLORS: Record<string, string> = { Spotted: 'text-emerald-600', Missed: 'text-brand-danger', 'False alarm': 'text-brand-body' };

  return (
    <dialog
      ref={dialogRef}
      role="dialog" // spelled out, because the board behind looks for it before it takes a key press
      aria-label="Danger Sense"
      className="fixed inset-0 m-0 w-screen h-dvh max-w-none max-h-none overflow-y-auto bg-brand-bg text-brand-ink"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onKeyDown={(event) => {
        if (event.key !== ' ' || phase !== 'playing' || (event.target as HTMLElement).closest('button')) return;
        event.preventDefault();
        if (!event.repeat) press();
      }}
    >
      <div className="min-h-full w-full max-w-[clamp(260px,calc(100dvh-17rem),500px)] mx-auto flex flex-col justify-center gap-3 py-3">
        <div className="flex items-center justify-between gap-3 max-sm:px-3">
          <h2 className="font-semibold">Danger Sense</h2>
          <button onClick={onClose} className={quiet}>Close</button>
        </div>

        <div ref={boardRef} className="w-full aspect-square sm:rounded-md overflow-hidden">
          <Chessboard
            options={{
              id: 'danger-sense',
              position: last?.fen ?? game.startFen,
              boardOrientation: side,
              allowDragging: false,
              squareStyles: last ? {
                [last.from]: { backgroundColor: 'rgba(0, 112, 243, 0.18)' },
                [last.to]: { backgroundColor: 'rgba(0, 112, 243, 0.32)' },
              } : {},
              arrows: better ? [{ startSquare: better.from, endSquare: better.to, color: look.arrow }] : [],
              ...look.boardOptions,
            }}
          />
        </div>

        <div className="max-sm:px-3 flex flex-col gap-3">
          {phase === 'ready' && (
            <>
              <p>
                Your game plays by itself. When it's your turn and you feel that something is there, press the button.
                It can be a mistake you are about to make, a chance your opponent gave you, or the only good move.
              </p>
              <button autoFocus onClick={start} className={`${main} self-start`}>Start</button>
            </>
          )}

          {(phase === 'playing' || phase === 'paused') && (
            <>
              <button
                autoFocus
                onClick={press}
                disabled={phase === 'paused'}
                className="min-h-16 w-full rounded-md text-lg font-semibold bg-brand-accent text-white cursor-pointer disabled:opacity-50 focus-visible:ring-4 focus-visible:ring-brand-warning focus-visible:outline-hidden"
              >
                {isNoted ? 'Noted' : 'Something is there'}
              </button>
              <div className="flex items-center gap-3">
                <button onClick={() => setPhase(phase === 'paused' ? 'playing' : 'paused')} className={quiet}>{phase === 'paused' ? 'Play' : 'Pause'}</button>
                <progress value={at} max={scenes.length} aria-label="Moves shown" className="flex-1 h-2 accent-brand-accent" />
              </div>
            </>
          )}

          {isDone && (
            <>
              <p role="status" className="text-2xl font-semibold tracking-tight">
                {dangers.length || score.falseAlarms.length ? scoreText(score) : 'A calm game, and you stayed calm too.'}
              </p>
              {!dangers.length && score.falseAlarms.length > 0 && <p>There was no danger in this game.</p>}
              {results.length > 0 && (
                <ul className="divide-y divide-brand-hairline border-y border-brand-hairline">
                  {results.map(({ index: place, text, label }) => (
                    <li key={place}>
                      <button
                        aria-pressed={shown === place}
                        onClick={() => {
                          setShown(place);
                          boardRef.current?.scrollIntoView({ block: 'nearest' });
                        }}
                        className={`w-full min-h-11 px-2 py-2 text-left cursor-pointer focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-accent focus-visible:outline-hidden ${shown === place ? 'bg-brand-accent/10' : 'hover:bg-brand-canvas-soft2'}`}
                      >
                        <b className={COLORS[label]}>{label}.</b> {text}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <button onClick={start} className={`${main} self-start`}>Play it again</button>
            </>
          )}
        </div>
      </div>
    </dialog>
  );
}
