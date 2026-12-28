import { useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import { Chessboard } from 'react-chessboard';
import type { BeatGame } from '../lib/beats';
import { canRecord } from '../lib/clipVideo';
import { forgetLines, hushLines, prepareLine, sayLine, setRecordedLines, setVoiceStyle } from '../lib/cloudVoices';
import { commentate } from '../lib/commentary';
import { moveLabel } from '../lib/endCard';
import { createJudge, type Judge } from '../lib/engine';
import { track, type GameSource } from '../lib/events';
import { betterMove, winChance } from '../lib/grade';
import type { Memories } from '../lib/memory';
import type { useLook } from '../lib/look';
import { targetsFrom } from '../lib/moves';
import { sideName, type GameDetails, type Side } from '../lib/pgn';
import { polishLines } from '../lib/polishLines';
import { playSound, soundFor } from '../lib/sounds';
import { CLASSIC, type Style } from '../lib/style';
import { startPulse, tensions, type Pulse } from '../lib/tension';
import { buildTimeline, talkTime } from '../lib/timeline';
import { hush as hushBrowser, loadVoices, speak, unlockVoices, type Speaker } from '../lib/voices';
import { askLine, betterAnswer, findStops, isRight, judgeAttempt, verdictLine, type Attempt } from '../lib/yourMove';
import ClipMaker from './ClipMaker';
import EndCard from './EndCard';
import PromotionPicker from './PromotionPicker';

interface Props {
  game: BeatGame; // with every score already in it
  details: GameDetails | null;
  side: Side | null; // whose fans the commentators are
  style: Style; // how they tell it
  memories: Memories | null; // what they know from earlier games
  source: GameSource;
  orientation: Side;
  look: ReturnType<typeof useLook>;
  onClose: () => void;
}

// yourMove: waiting for the viewer. judging: the engine is looking at it. missed: they can try again or go on.
type Phase = 'playing' | 'paused' | 'yourMove' | 'judging' | 'missed' | 'done';

const NOTHING_SAID = { caller: '', analyst: '' };
const POLISH_TIME = 4000; // how long the first voices wait for fresher words
const TAKE_IT_IN = 600; // after the better move is named
const LAST_LOOK = 1200; // at the final position, before the end card

const hush = () => {
  hushLines();
  hushBrowser();
};

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

// A switch that stays the way the visitor left it. Storage can be blocked; then it holds until the page closes.
function useSwitch(key: string) {
  const [isOn, setIsOn] = useState(() => {
    try {
      return localStorage.getItem(key) !== 'off';
    } catch {
      return true;
    }
  });
  const latest = useRef(isOn);
  const toggle = () => {
    latest.current = !latest.current;
    setIsOn(latest.current);
    try {
      localStorage.setItem(key, latest.current ? 'on' : 'off');
    } catch {
      // It still works for now
    }
  };
  return { isOn, latest, toggle };
}

// Replays a finished game like a live event: two commentators, a pulse that follows the tension,
// and a stop or two where the viewer plays the move.
export default function Broadcast({ game, details, side, style, memories, source, orientation, look, onClose }: Props) {
  const show = useMemo(() => {
    const commentary = commentate(game, side, style, memories);
    return { commentary, steps: buildTimeline(game, commentary), stops: findStops(commentary, game), tension: tensions(game) };
  }, [game, side, style, memories]);

  const [script, setScript] = useState(show.commentary); // the written words, until fresher ones arrive
  const [index, setIndex] = useState(-1); // the last move played
  const [phase, setPhase] = useState<Phase>('playing');
  const [said, setSaid] = useState(NOTHING_SAID);
  const [attempt, setAttempt] = useState<Attempt | null>(null); // the viewer's move, while it is on the board
  const [answer, setAnswer] = useState<{ at: number; from: string; to: string } | null>(null); // the better move, shown before move number at is played
  const [selected, setSelected] = useState<string | null>(null);
  const [promoting, setPromoting] = useState<{ from: string; to: string } | null>(null);
  const [isMakingClip, setIsMakingClip] = useState(false);
  const [hasVoices, setHasVoices] = useState(true);
  const voicesOn = useSwitch('chess-broadcast-voices');
  const pulseOn = useSwitch('chess-broadcast-pulse');

  const dialogRef = useRef<HTMLDialogElement>(null);
  const runRef = useRef(0); // goes up whenever the show is stopped or restarted, so an older run ends itself
  const nextRef = useRef(0); // the move to go on with after a pause
  const answeredRef = useRef(new Set<number>()); // stops the viewer has been through
  const triedRef = useRef(new Set<number>()); // stops where a move was judged
  const hasFinishedRef = useRef(false); // watching it again isn't counted
  const scriptRef = useRef(script);
  const usedRef = useRef(new Set<number>()); // moments whose words are fixed, because a voice has them already
  const polishedRef = useRef<Promise<unknown>>(Promise.resolve());
  const pulseRef = useRef<Pulse | null>(null);
  const tensionRef = useRef(0);
  const judgeRef = useRef<Judge | null>(null);

  const isRecorded = source === 'homepage'; // the voices and the engine's answers are files, see showcase.ts
  const isEnglish = style.language === 'en'; // the better voices speak nothing else
  const ask = (i: number) => askLine(game, i, style);

  const fenAt = (i: number) => (i < 0 ? game.startFen : game.moves[i].fen);

  const setTension = (tension: number) => {
    tensionRef.current = tension;
    pulseRef.current?.set(pulseOn.latest.current ? tension : 0);
  };

  const wordsFor = (i: number) => {
    usedRef.current.add(i);
    return scriptRef.current.find((moment) => moment.index === i)!;
  };

  const polish = async () => {
    if (isRecorded) return; // other words would have no recording
    if (style !== CLASSIC) return; // the check on fresher words only knows the classic ones
    const polished = await polishLines(show.commentary);
    scriptRef.current = show.commentary.map((written, i) => (usedRef.current.has(written.index) ? written : polished[i]));
    setScript(scriptRef.current);
  };

  // Says it aloud, or leaves it on screen for as long as it takes to read
  const talk = async (who: Speaker, text: string, run: number) => {
    setSaid((now) => (who === 'caller' ? { caller: text, analyst: '' } : { ...now, analyst: text }));
    if (isEnglish && voicesOn.latest.current && (await sayLine(who, text))) {
      if (run === runRef.current) setHasVoices(true);
      return;
    }
    if (run !== runRef.current) return;
    if (voicesOn.latest.current) {
      const voices = await loadVoices(style.language);
      if (run !== runRef.current) return;
      setHasVoices(!!voices);
      if (voices && (await speak(text, voices[who]))) return;
      if (run !== runRef.current) return;
    }
    await wait(talkTime(text));
  };

  // The better voices take a moment to make, so ask for the next two big moments while the moves before them are played
  const prepareFrom = async (from: number, run: number) => {
    await polishedRef.current;
    if (run !== runRef.current || !voicesOn.latest.current || !isEnglish) return;
    for (const { index: i } of show.commentary.filter((moment) => moment.index >= from).slice(0, 2)) {
      const moment = wordsFor(i);
      if (show.stops.includes(i) && !answeredRef.current.has(i)) prepareLine('caller', ask(i));
      prepareLine('caller', moment.caller);
      prepareLine('analyst', moment.analyst);
    }
  };

  // Runs until the end, the next stop, or until something else raises runRef.
  // If the viewer found the move from the game, it stays on the board, or it would be taken back and played again.
  const play = async (from: number, keepAttempt = false) => {
    const run = ++runRef.current;
    const isOver = () => run !== runRef.current;
    setPhase('playing');
    if (!keepAttempt) setAttempt(null);
    setSelected(null);
    setPromoting(null);

    for (let i = from; i < game.moves.length; i++) {
      nextRef.current = i;
      prepareFrom(i, run);
      const { before, after, moment } = show.steps[i];
      // The pulse builds through the quiet moves, then drops to silence for the big one
      setTension(moment ? 0 : show.tension[i]);
      await wait(before);
      if (isOver()) return;

      if (show.stops.includes(i) && !answeredRef.current.has(i)) {
        setPhase('yourMove');
        if (!isRecorded) judgeRef.current ??= createJudge(); // it can load while they think
        await talk('caller', ask(i), run);
        return;
      }

      setIndex(i);
      setAttempt(null);
      if (!keepAttempt || i !== from) playSound(soundFor(game.moves[i]));
      setSaid(NOTHING_SAID);
      if (!moment) continue;
      const { caller, analyst } = wordsFor(i);
      await talk('caller', caller, run);
      if (isOver()) return;
      await talk('analyst', analyst, run);
      if (isOver()) return;
      await wait(after);
      if (isOver()) return;
    }

    nextRef.current = game.moves.length;
    setTension(0);
    await wait(LAST_LOOK);
    if (isOver()) return;
    setPhase('done');
    if (!hasFinishedRef.current) track('broadcast_finished', { game: source });
    hasFinishedRef.current = true;
  };

  const pause = () => {
    runRef.current++;
    hush();
    setTension(0);
    setPhase('paused');
  };

  const resume = () => {
    unlockVoices();
    play(nextRef.current);
  };

  const restart = () => {
    unlockVoices();
    answeredRef.current.clear();
    setIndex(-1);
    setAnswer(null);
    setSaid(NOTHING_SAID);
    play(0);
  };

  // Past a stop where they found a good move
  const carryOn = (keepAttempt = false) => {
    hush();
    answeredRef.current.add(nextRef.current);
    play(nextRef.current, keepAttempt);
  };

  // Past a stop they missed or skipped. The game's own move is often the mistake, so they hear the better one first.
  const showAnswer = async () => {
    const at = nextRef.current;
    const better = betterAnswer(game, at, style);
    if (!better) return carryOn();
    const run = ++runRef.current;
    hush();
    answeredRef.current.add(at);
    setAttempt(null);
    setSelected(null);
    setPromoting(null);
    setAnswer({ at, from: better.from, to: better.to });
    setSaid(NOTHING_SAID);
    setPhase('playing');
    await talk('analyst', better.line, run);
    if (run !== runRef.current) return;
    await wait(TAKE_IT_IN);
    if (run === runRef.current) play(at);
  };

  const tryAgain = () => {
    runRef.current++;
    hush();
    setAttempt(null);
    setSaid({ caller: ask(nextRef.current), analyst: '' });
    setPhase('yourMove');
  };

  const tryMove = async (from: string, to: string, promotion?: string) => {
    if (phase !== 'yourMove') return;
    const at = nextRef.current;
    const fen = fenAt(at - 1);
    setSelected(null);
    if (!promotion && targetsFrom(fen, from)?.[to]?.isPromotion) {
      setPromoting({ from, to });
      return;
    }
    setPromoting(null);

    const chess = new Chess(fen);
    let mine: Attempt;
    try {
      const move = chess.move({ from, to, promotion });
      mine = { san: move.san, from, to, fen: chess.fen() };
    } catch {
      return; // not a legal move
    }

    const run = ++runRef.current;
    hush();
    setAttempt(mine);
    playSound(soundFor(mine));
    setPhase('judging');
    setSaid(NOTHING_SAID);
    try {
      // The move from the game has its score already, on the homepage every move does, and a finished game needs none
      const score = game.moves[at].san === mine.san || isRecorded ? game.evalCache[mine.fen]
        : chess.isCheckmate() ? (chess.turn() === 'b' ? 10000 : -10000)
        : chess.isDraw() ? 0
        : await (judgeRef.current ??= createJudge()).score(mine.fen);
      if (run !== runRef.current) return;
      const judged = judgeAttempt(game, at, mine, score);
      const right = isRight(judged.verdict);
      if (!triedRef.current.has(at)) track('key_move_played', { game: source, result: right ? 'found' : 'missed' });
      triedRef.current.add(at);
      if (!right) setPhase('missed');
      await talk('analyst', verdictLine(game, at, mine, judged, style), run);
      if (run === runRef.current && right) carryOn(judged.verdict === 'asPlayed');
    } catch (error) {
      if (run !== runRef.current) return;
      console.warn('Could not judge the move:', error);
      judgeRef.current?.stop();
      judgeRef.current = null;
      setSaid({ caller: '', analyst: "The engine isn't answering, so this one goes unjudged." });
      setPhase('missed');
    }
  };

  const latestPlay = useRef(play);
  latestPlay.current = play;
  const latestPolish = useRef(polish);
  useEffect(() => {
    const dialog = dialogRef.current!;
    dialog.showModal();
    track('broadcast_started', { game: source });
    setVoiceStyle(style.id);
    setRecordedLines(isRecorded);
    pulseRef.current = startPulse();
    polishedRef.current = Promise.race([latestPolish.current(), wait(POLISH_TIME)]);
    latestPlay.current(0);
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    return () => {
      runRef.current++;
      hush();
      forgetLines();
      pulseRef.current?.stop();
      judgeRef.current?.stop();
      judgeRef.current = null;
      document.body.style.overflow = overflow;
      dialog.close();
    };
  }, []);

  const isMyTurn = phase === 'yourMove';
  const position = attempt?.fen ?? fenAt(index);
  const targets = (isMyTurn && selected && targetsFrom(position, selected)) || {};
  const lastMove = attempt ?? game.moves[index];
  // Not while the viewer is thinking: an arrow for the last move would look like a hint for theirs
  const better = isMyTurn || attempt ? null
    : answer?.at === index + 1 ? answer
    : answeredRef.current.has(index + 1) ? null // after a stop, an arrow for the move before it would pass for the answer
    : show.steps[index]?.moment ? betterMove(index, game) : null;
  const whiteChance = winChance(game.evalCache[fenAt(index)] ?? 0);

  const tapSquare = (square: string) => {
    if (!isMyTurn) return;
    if (selected && targets[square]) tryMove(selected, square);
    else setSelected(square !== selected && targetsFrom(position, square) ? square : null);
  };

  const squareStyles: Record<string, React.CSSProperties> = {};
  if (lastMove) {
    squareStyles[lastMove.from] = { backgroundColor: 'rgba(0, 112, 243, 0.18)' };
    squareStyles[lastMove.to] = { backgroundColor: 'rgba(0, 112, 243, 0.32)' };
  }
  if (selected) squareStyles[selected] = { backgroundColor: 'rgba(250, 204, 21, 0.45)' };
  for (const [square, { isCapture }] of Object.entries(targets)) {
    squareStyles[square] = {
      ...squareStyles[square],
      backgroundImage: isCapture
        ? 'radial-gradient(circle, transparent 60%, rgba(0,0,0,0.4) 62%)'
        : 'radial-gradient(circle, rgba(0,0,0,0.4) 20%, transparent 22%)',
    };
  }

  const button = 'min-h-11 px-4 rounded-pill text-sm font-semibold border cursor-pointer focus-visible:ring-2 focus-visible:ring-brand-accent focus-visible:outline-hidden';
  const quiet = `${button} border-brand-hairline-strong text-brand-ink hover:bg-brand-canvas-soft2`;
  const main = `${button} border-brand-primary bg-brand-primary text-brand-on-primary hover:opacity-90`;

  return (
    <dialog
      ref={dialogRef}
      role="dialog" // spelled out, because the board behind looks for it before it takes a key press
      aria-label="Broadcast of the game"
      className="fixed inset-0 m-0 w-screen h-dvh max-w-none max-h-none overflow-y-auto bg-brand-bg text-brand-ink"
      onCancel={(event) => {
        event.preventDefault();
        if (promoting) setPromoting(null);
        else onClose();
      }}
      onKeyDown={(event) => {
        if (event.key !== ' ' || (event.target as HTMLElement).closest('button, [role="button"]')) return;
        event.preventDefault();
        if (phase === 'playing') pause();
        else if (phase === 'paused') resume();
      }}
    >
      <div className="min-h-full w-full max-w-[clamp(260px,calc(100dvh-20rem),500px)] mx-auto flex flex-col justify-center gap-3 py-3">
        <div className="flex items-center justify-between gap-3 max-sm:px-3">
          <h2 className="min-w-0 truncate font-semibold">
            {sideName('white', details)} <span className="text-brand-body font-normal">v</span> {sideName('black', details)}
          </h2>
          <button onClick={onClose} className={quiet}>Close</button>
        </div>

        {phase === 'done' && isMakingClip ? (
          <ClipMaker game={game} commentary={script} details={details} orientation={orientation} style={style} look={look} onBack={() => setIsMakingClip(false)} />
        ) : phase === 'done' ? (
          <EndCard
            game={game}
            beats={show.commentary}
            details={details}
            side={side}
            style={style}
            pieces={look.pieceSet}
            onReplay={restart}
            onClip={canRecord() ? () => setIsMakingClip(true) : undefined}
          />
        ) : (
          <>
            <div
              role="img"
              aria-label={`White's winning chances: ${Math.round(whiteChance)}%`}
              className="h-2 sm:rounded-full overflow-hidden bg-[#262626] border-y sm:border border-brand-hairline"
            >
              <div className="h-full bg-[#f4f4f4] transition-[width] duration-500" style={{ width: `${whiteChance}%` }} />
            </div>

            <div className={`relative w-full aspect-square sm:rounded-md overflow-hidden ${isMyTurn ? 'ring-4 ring-brand-warning' : ''}`}>
              <Chessboard
                options={{
                  id: 'broadcast',
                  position,
                  boardOrientation: orientation,
                  allowDragging: isMyTurn,
                  dragActivationDistance: 8,
                  onSquareClick: ({ square }) => tapSquare(square),
                  onPieceDrop: ({ sourceSquare, targetSquare }) => {
                    if (!targetSquare || !targetsFrom(position, sourceSquare)?.[targetSquare]) return false;
                    tryMove(sourceSquare, targetSquare);
                    return true;
                  },
                  squareStyles,
                  arrows: better ? [{ startSquare: better.from, endSquare: better.to, color: look.arrow }] : [],
                  ...look.boardOptions,
                }}
              />
              {promoting && (
                <PromotionPicker
                  square={promoting.to}
                  orientation={orientation}
                  pieces={look.pieceSet}
                  onPick={(piece) => tryMove(promoting.from, promoting.to, piece)}
                  onCancel={() => setPromoting(null)}
                />
              )}
            </div>

            {/* A screen reader would talk over the voices, so it only reads this out when they are off */}
            <div aria-live={voicesOn.isOn && hasVoices ? 'off' : 'polite'} className="min-h-36 max-sm:px-3 flex flex-col gap-1.5 text-base leading-snug">
              <p className="flex justify-between gap-3 text-sm text-brand-body">
                <span className="shrink-0 font-mono">
                  {attempt ? `Your move: ${attempt.san}` : index < 0 ? 'The game begins' : moveLabel(fenAt(index - 1), game.moves[index].san)}
                </span>
                {style !== CLASSIC ? <span className="truncate">{style.name}</span>
                  : side && <span className="truncate">Cheering for {sideName(side, details)}</span>}
              </p>
              {said.caller && <p><b className="text-brand-accent">Caller</b> <span lang={style.language}>{said.caller}</span></p>}
              {said.analyst && <p><b className="text-emerald-600">Analyst</b> <span lang={style.language}>{said.analyst}</span></p>}
              {!hasVoices && !isEnglish && <p className="text-sm text-brand-body">Your browser has no voice for this language, so read along.</p>}
              {phase === 'judging' && !said.analyst && <p className="text-brand-body">The engine is looking at your move…</p>}
            </div>

            <div className="flex flex-wrap items-center gap-2 max-sm:px-3">
              {phase === 'playing' && <button onClick={pause} className={main}>Pause</button>}
              {phase === 'paused' && <button onClick={resume} className={main}>Play</button>}
              {phase === 'yourMove' && <button onClick={showAnswer} className={main}>Show me</button>}
              {phase === 'missed' && (
                <>
                  <button onClick={tryAgain} className={main}>Try again</button>
                  <button onClick={showAnswer} className={quiet}>Carry on</button>
                </>
              )}
              <span className="ml-auto flex gap-2">
                {hasVoices && (
                  <button
                    aria-pressed={voicesOn.isOn}
                    onClick={() => {
                      voicesOn.toggle();
                      if (voicesOn.latest.current) unlockVoices();
                      else hush(); // the line stays on screen instead
                    }}
                    className={quiet}
                  >
                    Voices {voicesOn.isOn ? 'on' : 'off'}
                  </button>
                )}
                <button
                  aria-pressed={pulseOn.isOn}
                  onClick={() => {
                    pulseOn.toggle();
                    setTension(tensionRef.current);
                  }}
                  className={quiet}
                >
                  Pulse {pulseOn.isOn ? 'on' : 'off'}
                </button>
              </span>
            </div>
          </>
        )}
      </div>
    </dialog>
  );
}
