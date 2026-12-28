import { useEffect, useMemo, useState } from 'react';
import { useLook } from '../lib/look';
import { sideName } from '../lib/pgn';
import { canDelete, deleteRecording, loadRecording, RecordingError, toBlob, type Recording } from '../lib/recording';
import { unpackGame, type SharedGame } from '../lib/share';
import RecordingPlayer from './RecordingPlayer';

const messageOf = (error: unknown) => (error instanceof RecordingError ? error.message : 'This link is broken. Ask for it again.');
const LINK = 'min-h-11 inline-flex items-center text-brand-accent underline underline-offset-4 cursor-pointer rounded-xs focus-visible:ring-2 focus-visible:ring-brand-accent focus-visible:outline-hidden';

// Plays the recording that the address names, like /v/?id=...
export default function RecordingPage() {
  const id = useMemo(() => new URLSearchParams(window.location.search).get('id') ?? '', []);
  const look = useLook();
  const [found, setFound] = useState<{ recording: Recording; game: SharedGame; sound: Blob } | null>(null);
  const [message, setMessage] = useState('');
  const [isAsking, setIsAsking] = useState(false); // whether to delete it

  useEffect(() => {
    loadRecording(id)
      .then((recording) => {
        const game = unpackGame(recording.game);
        // Steps past the end would show an empty board
        if (recording.steps.some(([, played]) => played > game.moves.length)) throw new Error('Not this game');
        setFound({ recording, game, sound: toBlob(recording) });
      })
      .catch((error) => setMessage(messageOf(error)));
  }, [id]);

  const remove = async () => {
    try {
      await deleteRecording(id);
      setFound(null);
      setMessage('The recording is deleted.');
    } catch (error) {
      setMessage(messageOf(error));
    }
    setIsAsking(false);
  };

  if (!found) {
    return (
      <div className="flex flex-col items-start gap-4 max-sm:px-3">
        <p role="status" className="text-lg text-brand-ink">{message || 'Loading the recording…'}</p>
        {message && <a href="/" className={LINK}>Open a game of your own</a>}
      </div>
    );
  }

  const { recording, game, sound } = found;
  return (
    <div className="flex flex-col gap-4">
      {game.details && (
        <p className="text-brand-body wrap-anywhere max-sm:px-3">{sideName('white', game.details)} – {sideName('black', game.details)}</p>
      )}
      <RecordingPlayer {...recording} sound={sound} startFen={game.startFen} moves={game.moves} look={look} />
      <div className="flex flex-wrap gap-x-5 text-sm max-sm:px-3">
        <a href={`/g/?${recording.game}`} className={LINK}>Open this game</a>
        <a href={`mailto:admin@chessnarrate.com?subject=${encodeURIComponent(`Recording ${id}`)}`} className={LINK}>Report this recording</a>
        {canDelete(id) && !isAsking && <button onClick={() => setIsAsking(true)} className={LINK}>Delete this recording</button>}
      </div>
      {isAsking && (
        <div className="flex flex-wrap items-center gap-3 text-sm max-sm:px-3">
          <p>Delete it for everyone? This can't be undone.</p>
          <button onClick={remove} className="min-h-11 px-4 rounded-pill font-semibold bg-brand-danger text-white cursor-pointer">Delete</button>
          <button onClick={() => setIsAsking(false)} className="min-h-11 px-4 rounded-pill font-semibold border border-brand-hairline-strong cursor-pointer">Keep it</button>
        </div>
      )}
      {message && <p role="alert" className="text-sm text-brand-danger max-sm:px-3">{message}</p>}
    </div>
  );
}
