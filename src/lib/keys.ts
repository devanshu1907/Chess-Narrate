import { useEffect, useRef } from 'react';

export interface BoardKeys {
  back: () => void;
  forward: () => void;
  flip: () => void;
  play?: () => void; // leave out while there is nothing to play
}

const TEXT_FIELDS = 'textarea, select, [contenteditable="true"], input:not([type="checkbox"])';
const CONTROLS = 'button, a[href], summary, input, [role="button"]';

function isBoardOnScreen() {
  const middle = document.querySelector('[data-square="d4"]')?.getBoundingClientRect();
  return !!middle && middle.bottom > 0 && middle.top < window.innerHeight;
}

// Left and Right step through the game, F flips the board, Space plays and pauses
export function useBoardKeys(keys: BoardKeys) {
  const latest = useRef(keys);
  useEffect(() => {
    latest.current = keys;
  });

  useEffect(() => {
    // A control reached with Tab keeps its own Space key. One that was only clicked gives it up,
    // or Space would press that button again, or pick up the piece that was just moved.
    let tabbed = false;
    const onPointerDown = () => {
      tabbed = false;
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Tab') tabbed = true;
      if (event.ctrlKey || event.altKey || event.metaKey) return;

      const target = event.target instanceof HTMLElement ? event.target : document.body;
      if (target.closest(TEXT_FIELDS)) return;
      // The promotion picker is open, or a piece is being moved with the keyboard
      if (document.querySelector('[role="dialog"], [data-square] [aria-pressed="true"]')) return;

      const { back, forward, flip, play } = latest.current;
      let action: (() => void) | undefined;
      if (event.key === 'ArrowLeft') action = back;
      else if (event.key === 'ArrowRight') action = forward;
      else if (event.key.toLowerCase() === 'f') action = flip;
      else if (event.key === ' ') {
        const control = target.closest<HTMLElement>(CONTROLS);
        if (control && (tabbed || control.matches('input'))) return;
        if (!isBoardOnScreen()) return; // someone reading further down wants to scroll
        action = play;
        if (action) control?.blur();
      }
      if (!action) return;

      event.preventDefault();
      event.stopPropagation();
      const isStep = action === back || action === forward;
      if (isStep || !event.repeat) action();
    };

    // Capturing, to come before the board, which uses Space to pick up a piece
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, []);
}
