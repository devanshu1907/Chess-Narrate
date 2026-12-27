import { useEffect, useRef, useState } from 'react';
import { ImportError, latestGames, SITES, type ImportedGame, type Site } from '../lib/import';

interface Props {
  inputId: string;
  onPick: (game: ImportedGame) => void;
}

const OUTCOME_COLOR = { Won: 'text-emerald-600', Lost: 'text-brand-danger', Draw: 'text-brand-body' };
const formatDate = (time: number) => new Date(time).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

// Pick a site, type a username, get the latest games, tap one to open it
export default function GameImport({ inputId, onPick }: Props) {
  const [site, setSite] = useState<Site>('chesscom');
  const [username, setUsername] = useState('');
  const [games, setGames] = useState<ImportedGame[]>([]);
  const [pickedId, setPickedId] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const searchRef = useRef(0); // goes up with each search, so a slow one can't replace a newer one

  useEffect(() => () => { searchRef.current++; }, []);

  const search = async () => {
    const id = ++searchRef.current;
    setIsLoading(true);
    setError('');
    setGames([]);
    setPickedId('');
    try {
      const found = await latestGames(site, username);
      if (id === searchRef.current) setGames(found);
    } catch (err) {
      if (id !== searchRef.current) return;
      if (!(err instanceof ImportError)) console.error('Game import failed:', err);
      setError(err instanceof ImportError ? err.message : 'Something went wrong. Try again.');
    } finally {
      if (id === searchRef.current) setIsLoading(false);
    }
  };

  // The games on screen belong to the other site, so they go, and so does a search still running there
  const chooseSite = (next: Site) => {
    if (next === site) return;
    searchRef.current++;
    setSite(next);
    setGames([]);
    setError('');
    setIsLoading(false);
  };

  return (
    <div className="flex flex-col gap-3">
      <div role="group" aria-label="Where you play" className="flex gap-2">
        {(Object.keys(SITES) as Site[]).map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={site === option}
            onClick={() => chooseSite(option)}
            className={`flex-1 min-h-10 px-3 rounded-sm text-sm border transition-colors focus-visible:ring-2 focus-visible:ring-brand-accent focus-visible:outline-hidden cursor-pointer ${
              site === option
                ? 'border-brand-accent bg-brand-accent/5 text-brand-accent font-semibold'
                : 'border-brand-hairline text-brand-body hover:bg-brand-canvas-soft2'
            }`}
          >
            {SITES[option]}
          </button>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          search();
        }}
        className="flex flex-col gap-3"
      >
        <label htmlFor={inputId} className="text-xs font-mono text-brand-body select-none">
          Your {SITES[site]} username
        </label>
        <div className="flex gap-2">
          {/* 16px text, or iPhones zoom the page in when the box is tapped */}
          <input
            id={inputId}
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoCapitalize="none"
            autoCorrect="off"
            autoComplete="off"
            spellCheck={false}
            enterKeyHint="search"
            className="flex-1 min-w-0 bg-brand-canvas border border-brand-hairline rounded-sm px-3 py-2 text-base text-brand-ink focus-visible:ring-2 focus-visible:ring-brand-accent focus-visible:outline-hidden"
          />
          <button
            type="submit"
            disabled={isLoading}
            className="shrink-0 px-5 py-2 rounded-pill text-sm font-semibold bg-brand-primary text-brand-on-primary hover:opacity-90 disabled:opacity-60 transition-opacity focus-visible:ring-2 focus-visible:ring-brand-accent/50 focus-visible:outline-hidden cursor-pointer"
          >
            {isLoading ? 'Finding…' : 'Find games'}
          </button>
        </div>
      </form>

      <div aria-live="polite">
        {error && (
          <p className="text-sm text-brand-danger bg-brand-danger/5 border border-brand-danger/20 rounded-sm p-3">{error}</p>
        )}
        {games.length > 0 && <p className="text-xs text-brand-body">Latest games, newest first. Tap one to open it.</p>}
      </div>

      {games.length > 0 && (
        <ul className="divide-y divide-brand-hairline border border-brand-hairline rounded-sm max-h-72 overflow-y-auto">
          {games.map((game) => (
            <li key={game.id}>
              <button
                type="button"
                aria-current={game.id === pickedId ? 'true' : undefined}
                onClick={() => {
                  setPickedId(game.id);
                  onPick(game);
                }}
                className={`w-full min-h-11 px-3 py-2 flex items-center gap-3 text-left text-sm transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-accent focus-visible:outline-hidden cursor-pointer ${
                  game.id === pickedId ? 'bg-brand-accent/10' : 'hover:bg-brand-canvas-soft2'
                }`}
              >
                <span className={`w-10 shrink-0 font-semibold ${OUTCOME_COLOR[game.outcome]}`}>{game.outcome}</span>
                <span className="flex-1 min-w-0">
                  <span className="sr-only">as {game.userColor} </span>
                  <span className="block truncate text-brand-ink">vs {game.opponent}</span>
                  {game.opponentRating && <span className="block text-xs text-brand-body">{game.opponentRating}</span>}
                </span>
                <span className="shrink-0 text-xs text-brand-body text-right">
                  <span className="capitalize">{game.speed}</span>, {formatDate(game.endedAt)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
