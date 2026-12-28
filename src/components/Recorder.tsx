import { useEffect, useRef, useState } from 'react';
import { Chessboard } from 'react-chessboard';
import { moveLabel } from '../lib/endCard';
import type { useLook } from '../lib/look';
import type { MoveItem } from '../lib/moves';
import type { GameDetails, Side } from '../lib/pgn';
import { arrowsOf, DAYS_KEPT, formatTime, LONGEST, MOST_SOUND, RecordingError, recordingFormat, saveRecording, toBase64, toggleArrow, type Step } from '../lib/recording';
import { packGame } from '../lib/share';
import RecordingPlayer from './RecordingPlayer';

interface Props {
  startFen: string;
  moves: MoveItem[];
  details: GameDetails | null;
  side: Side; // at the bottom of the board
  played: number; // half-moves on the board when it opens
  look: ReturnType<typeof useLook>;
  onClose: () => void;
}

const BITS = 32_000; // a second. Plenty for a voice.
const MOST_BYTES = MOST_SOUND * 0.75 - 50_000; // base64 makes it a third longer. Some browsers ignore BITS.

// Records a voice, and what the speaker does on the board. Nothing leaves the browser before "Share".
export default function Recorder({ startFen, moves, details, side, played: opensAt, look, onClose }: Props) {
  const [phase, setPhase] = useState<'ready' | 'asking' | 'recording' | 'review'>('ready');
  const [board, setBoard] = useState({ played: opensAt, arrows: '' });
  const [from, setFrom] = useState<string | null>(null); // where the next arrow starts
  const [time, setTime] = useState(0);
  const [error, setError] = useState('');
  const [take, setTake] = useState<{ sound: Blob; steps: Step[]; length: number } | null>(null);
  const [sharing, setSharing] = useState<'' | 'saving' | 'copied'>('');
  const [link, setLink] = useState('');

  const dialogRef = useRef<HTMLDialogElement>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const stepsRef = useRef<Step[]>([]);
  const startedRef = useRef(0);
  const isOpenRef = useRef(true);

  useEffect(() => {
    isOpenRef.current = true;
    const dialog = dialogRef.current!;
    dialog.showModal();
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    return () => {
      isOpenRef.current = false;
      document.body.style.overflow = overflow;
      dialog.close();
      const recorder = recorderRef.current;
      recorder?.stream.getTracks().forEach((track) => track.stop()); // the microphone's light goes out
    };
  }, []);

  const now = () => Math.round(performance.now() - startedRef.current);

  const show = (next: { played: number; arrows: string }) => {
    setBoard(next);
    if (phase === 'recording') stepsRef.current.push([now(), next.played, next.arrows]);
  };
  const go = (played: number) => {
    if (played < 0 || played > moves.length || played === board.played) return;
    setFrom(null);
    show({ played, arrows: '' });
  };

  const stop = () => {
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
  };

  const start = async () => {
    setError('');
    setPhase('asking');
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (problem) {
      const isMissing = (problem as Error).name === 'NotFoundError';
      setError(isMissing ? 'No microphone was found.' : "The microphone is blocked. Allow it for this site in your browser's settings, then try again.");
      setPhase('ready');
      return;
    }
    if (!isOpenRef.current) return stream.getTracks().forEach((track) => track.stop());

    const recorder = new MediaRecorder(stream, { mimeType: recordingFormat(), audioBitsPerSecond: BITS });
    recorderRef.current = recorder;
    const parts: Blob[] = [];
    let size = 0;
    let end = 0;
    recorder.onstart = () => {
      startedRef.current = performance.now();
      stepsRef.current = [[0, board.played, board.arrows]];
      setTime(0);
      setPhase('recording');
    };
    recorder.ondataavailable = ({ data }) => {
      parts.push(data);
      size += data.size;
      if (size > MOST_BYTES && recorder.state === 'recording') {
        setError('The recording is full, so it stopped here.');
        stop();
      }
    };
    recorder.onstop = () => {
      end = now();
      stream.getTracks().forEach((track) => track.stop());
      if (!isOpenRef.current) return;
      const sound = new Blob(parts, { type: recorder.mimeType });
      const length = Math.max(1, Math.min(end, LONGEST));
      setTake({ sound, length, steps: stepsRef.current.filter(([at]) => at <= length) });
      setFrom(null);
      setPhase('review');
    };
    recorder.start(1000); // a piece each second, so its size is known
  };

  useEffect(() => {
    if (phase !== 'recording') return;
    const timer = setInterval(() => {
      setTime(now());
      if (now() >= LONGEST) stop();
    }, 200);
    return () => clearInterval(timer);
  }, [phase]);

  const share = async () => {
    if (!take) return;
    setError('');
    setSharing('saving');
    try {
      const id = await saveRecording({
        game: packGame(startFen, moves, details, side), side, steps: take.steps, length: take.length,
        type: take.sound.type, sound: await toBase64(take.sound),
      });
      setLink(`${window.location.origin}/v/?id=${id}`);
    } catch (problem) {
      setError(problem instanceof RecordingError ? problem.message : 'Something went wrong. Try again.');
    }
    setSharing('');
  };

  const last = moves[board.played - 1];
  const isLive = phase === 'recording';
  const button = 'min-h-11 px-4 rounded-pill text-sm font-semibold border cursor-pointer disabled:opacity-40 disabled:cursor-default focus-visible:ring-2 focus-visible:ring-brand-accent focus-visible:outline-hidden';
  const quiet = `${button} border-brand-hairline-strong text-brand-ink hover:bg-brand-canvas-soft2`;
  const main = `${button} border-brand-primary bg-brand-primary text-brand-on-primary hover:opacity-90`;

  return (
    <dialog
      ref={dialogRef}
      role="dialog" // spelled out, because the board behind looks for it before it takes a key press
      aria-label="Record your voice"
      className="fixed inset-0 m-0 w-screen h-dvh max-w-none max-h-none overflow-y-auto bg-brand-bg text-brand-ink"
      onCancel={(event) => {
        event.preventDefault();
        if (!isLive && phase !== 'review') onClose(); // Escape would throw the recording away
      }}
      onKeyDown={(event) => {
        if (phase === 'review' || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
        event.preventDefault();
        go(board.played + (event.key === 'ArrowLeft' ? -1 : 1));
      }}
    >
      <div className="min-h-full w-full max-w-[clamp(260px,calc(100dvh-19rem),500px)] mx-auto flex flex-col justify-center gap-3 py-3">
        <div className="flex items-center justify-between gap-3 max-sm:px-3">
          <h2 className="font-semibold">{phase === 'review' ? 'Your recording' : isLive ? 'Recording' : 'Record your voice'}</h2>
          {isLive && (
            <span className="font-mono text-sm whitespace-nowrap flex items-center gap-2">
              <span aria-hidden="true" className="w-2.5 h-2.5 rounded-full bg-brand-danger motion-safe:animate-pulse" />
              {formatTime(time)} / {formatTime(LONGEST)}
            </span>
          )}
          <button onClick={onClose} className={quiet}>{isLive ? 'Cancel' : 'Close'}</button>
        </div>

        {phase === 'review' && take ? (
          <>
            <RecordingPlayer {...take} startFen={startFen} moves={moves} side={side} look={look} />
            <div className="max-sm:px-3 flex flex-col gap-3">
              {link ? (
                <>
                  <p role="status">It's saved. Anyone with this link can watch it:</p>
                  <div className="flex gap-2">
                    <input readOnly value={link} aria-label="Link to your recording" onFocus={(event) => event.target.select()}
                      className="flex-1 min-w-0 min-h-11 px-3 rounded-sm text-base border border-brand-hairline bg-brand-canvas text-brand-ink" />
                    <button
                      onClick={() => navigator.clipboard.writeText(link).then(() => setSharing('copied'), () => setError('Copy the link by hand.'))}
                      className={main}
                    >
                      {sharing === 'copied' ? 'Copied' : 'Copy link'}
                    </button>
                  </div>
                  <p className="text-sm text-brand-body">To delete it, open the link in this browser. It's deleted by itself after {DAYS_KEPT} days.</p>
                </>
              ) : (
                <>
                  <p className="text-sm text-brand-body">
                    So far it's only in this browser. "Share" saves it on our server for {DAYS_KEPT} days, and anyone with the link can hear it.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button onClick={share} disabled={sharing === 'saving'} className={main}>{sharing === 'saving' ? 'Saving…' : 'Share'}</button>
                    <button
                      onClick={() => {
                        setTake(null);
                        setError('');
                        setBoard({ played: opensAt, arrows: '' });
                        setPhase('ready');
                      }}
                      disabled={sharing === 'saving'}
                      className={quiet}
                    >
                      Record again
                    </button>
                  </div>
                </>
              )}
            </div>
          </>
        ) : (
          <>
            <div className="w-full aspect-square sm:rounded-md overflow-hidden">
              <Chessboard
                options={{
                  id: 'recorder',
                  position: last?.fen ?? startFen,
                  boardOrientation: side,
                  allowDragging: false,
                  allowDrawingArrows: false,
                  // Two taps make an arrow, so it works the same with a finger and a mouse
                  onSquareClick: ({ square }) => {
                    if (from && from !== square) show({ ...board, arrows: toggleArrow(board.arrows, from + square) });
                    setFrom(from ? null : square);
                  },
                  squareStyles: {
                    ...(last && {
                      [last.from]: { backgroundColor: 'rgba(0, 112, 243, 0.18)' },
                      [last.to]: { backgroundColor: 'rgba(0, 112, 243, 0.32)' },
                    }),
                    ...(from && { [from]: { boxShadow: `inset 0 0 0 4px ${look.arrow}` } }),
                  },
                  arrows: arrowsOf([0, board.played, board.arrows], look.arrow),
                  ...look.boardOptions,
                }}
              />
            </div>
            <div className="max-sm:px-3 flex flex-col gap-3">
              <div className="flex items-center gap-2">
                <button onClick={() => go(board.played - 1)} disabled={board.played === 0} aria-label="Previous move" className={`${quiet} flex-1`}>‹</button>
                <span className="min-w-24 text-center font-mono text-sm">
                  {last ? moveLabel(moves[board.played - 2]?.fen ?? startFen, last.san) : 'Start'}
                </span>
                <button onClick={() => go(board.played + 1)} disabled={board.played === moves.length} aria-label="Next move" className={`${quiet} flex-1`}>›</button>
                <button onClick={() => { setFrom(null); show({ ...board, arrows: '' }); }} disabled={!board.arrows} className={quiet}>Clear arrows</button>
              </div>
              {isLive ? (
                <button onClick={stop} className={`${button} min-h-14 text-base border-brand-danger bg-brand-danger text-white hover:opacity-90`}>Stop</button>
              ) : (
                <>
                  <p className="text-sm text-brand-body">
                    Talk while you step through the moves. Tap two squares to draw an arrow between them. You have up to {LONGEST / 60_000} minutes, and you can listen before you share it.
                  </p>
                  <button autoFocus onClick={start} disabled={phase === 'asking'} className={`${main} min-h-14 text-base`}>
                    {phase === 'asking' ? 'Allow the microphone…' : 'Start recording'}
                  </button>
                </>
              )}
            </div>
          </>
        )}
        {error && <p role="alert" className="text-sm text-brand-danger max-sm:px-3">{error}</p>}
      </div>
    </dialog>
  );
}
