// Counts what visitors do, with Google Analytics. Every value is a fixed word from this file, so a username,
// a player's name or a move can't end up in one. The privacy page describes them: keep the two in step.

// Where the game on the board came from. 'board' is one that was played or changed here.
export type GameSource = 'homepage' | 'username' | 'pasted' | 'sample' | 'shared_link' | 'board';

interface Events {
  game_opened: { game: GameSource };
  shared_link_opened: Record<string, never>;
  broadcast_started: { game: GameSource };
  broadcast_finished: { game: GameSource };
  key_move_played: { game: GameSource; result: 'found' | 'missed' }; // the first try at each stop
  link_shared: Record<string, never>;
}

declare global {
  interface Window {
    gtag?: (command: 'event', name: string, values: object) => void; // see Layout.astro
  }
}

// It must never get in the way, so a blocked or broken Google Analytics changes nothing
export function track<Name extends keyof Events>(name: Name, values: Events[Name]) {
  try {
    window.gtag?.('event', name, values);
  } catch (error) {
    console.warn('Could not count this:', error);
  }
}
