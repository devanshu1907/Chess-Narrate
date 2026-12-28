// The last username looked up, kept in the visitor's own browser to greet them with new games next time
import { SITES, WANTED, type ImportedGame, type Site } from './import';

export interface SavedPlayer {
  site: Site;
  name: string;
  newest: number; // when the newest game they have seen ended, in milliseconds
  seenAt: number; // when they last saw their list
}

const KEY = 'chess-player';
const DAY = 24 * 60 * 60 * 1000;

// Null if there is nothing usable. Storage can be blocked, or hold something from another version.
export function loadPlayer(): SavedPlayer | null {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    const isValid = saved && Object.hasOwn(SITES, saved.site) && typeof saved.name === 'string' && saved.name
      && Number.isFinite(saved.newest) && Number.isFinite(saved.seenAt);
    return isValid ? saved : null;
  } catch {
    return null;
  }
}

export function savePlayer(site: Site, name: string, games: ImportedGame[]) {
  const newest = Math.max(0, ...games.map((game) => game.endedAt));
  try {
    localStorage.setItem(KEY, JSON.stringify({ site, name, newest, seenAt: Date.now() } satisfies SavedPlayer));
  } catch {
    // They just won't be greeted next time
  }
}

export function forgetPlayer() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nothing could be saved either
  }
}

// "earlier today", "yesterday", "Tuesday", or "3 December" when a weekday could mean two different days
export function sinceWhen(time: number, now = Date.now()): string {
  const midnight = (t: number) => new Date(t).setHours(0, 0, 0, 0);
  const days = Math.round((midnight(now) - midnight(time)) / DAY); // rounded, as a day can have 23 or 25 hours
  if (days <= 0) return 'earlier today';
  if (days === 1) return 'yesterday';
  return new Date(time).toLocaleDateString('en-GB', days < 7 ? { weekday: 'long' } : { day: 'numeric', month: 'long' });
}

// "3 new games since Tuesday."
export function newGamesText(player: SavedPlayer, games: ImportedGame[], now = Date.now()): string {
  const count = games.filter((game) => game.endedAt > player.newest).length;
  const amount = count === 0 ? 'No' : count >= WANTED ? `${count}+` : String(count); // a full list of new games: there may be more
  return `${amount} new ${count === 1 ? 'game' : 'games'} since ${sinceWhen(player.seenAt, now)}.`;
}
