import { useEffect, useState } from 'react';
import { latestGames, type ImportedGame } from '../lib/import';
import { newGamesText, type SavedPlayer } from '../lib/player';

interface Props {
  player: SavedPlayer;
  onGames: (games: ImportedGame[]) => void;
  onOpen: (game: ImportedGame) => void;
  onForget: () => void;
}

// Greets a returning player with the newest game, one tap away. It keeps its size while loading, so nothing jumps.
export default function WelcomeBack({ player, onGames, onOpen, onForget }: Props) {
  const [games, setGames] = useState<ImportedGame[] | null>(null);
  const [hasFailed, setHasFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let isCurrent = true;
    setHasFailed(false);
    latestGames(player.site, player.name).then(
      (found) => {
        if (!isCurrent) return;
        setGames(found);
        onGames(found);
      },
      () => { if (isCurrent) setHasFailed(true); }
    );
    return () => { isCurrent = false; };
  }, [player, attempt]);

  const newest = games?.[0];
  return (
    <div className="w-full max-w-sm flex flex-col gap-3 text-center lg:text-left">
      <p aria-live="polite" className="text-base text-brand-body wrap-anywhere">
        Welcome back, <span className="font-semibold text-brand-ink">{player.name}</span>.{' '}
        {hasFailed ? "Couldn't check for new games." : games ? newGamesText(player, games) : 'Looking for new games…'}
      </p>
      <button
        type="button"
        disabled={!newest && !hasFailed}
        onClick={() => (newest ? onOpen(newest) : setAttempt(attempt + 1))}
        className="min-h-14 px-6 py-2 rounded-pill bg-brand-primary text-brand-on-primary hover:opacity-90 disabled:opacity-60 transition-opacity focus-visible:ring-2 focus-visible:ring-brand-accent focus-visible:outline-hidden cursor-pointer"
      >
        <span className="block text-base font-semibold">{hasFailed ? 'Try again' : 'Open your newest game'}</span>
        {newest && <span className="block text-sm truncate">{newest.outcome} vs {newest.opponent}</span>}
      </button>
      <button
        type="button"
        onClick={onForget}
        className="self-center lg:self-start py-1 text-sm text-brand-body hover:text-brand-ink underline underline-offset-4 focus-visible:ring-2 focus-visible:ring-brand-accent focus-visible:outline-hidden rounded-xs cursor-pointer"
      >
        Forget this name
      </button>
    </div>
  );
}
