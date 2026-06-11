import type { TurnInput } from '../sim/types';

/** "piano": Z / X like pedals. "homerow": D F / J K, two fingers per side.
 * Arrow keys always work in both. */
export type ControlScheme = 'piano' | 'homerow';

export function mapKeyToTurn(code: string, scheme: ControlScheme): TurnInput | null {
  switch (code) {
    case 'ArrowLeft':
      return 'L';
    case 'ArrowRight':
      return 'R';
    case 'KeyZ':
      return scheme === 'piano' ? 'L' : null;
    case 'KeyX':
      return scheme === 'piano' ? 'R' : null;
    case 'KeyD':
    case 'KeyF':
      return scheme === 'homerow' ? 'L' : null;
    case 'KeyJ':
    case 'KeyK':
      return scheme === 'homerow' ? 'R' : null;
    default:
      return null;
  }
}

/**
 * One physical keypress = one queued turn (OS key-repeat is ignored), sampled
 * per-event rather than per-frame so turn precision is independent of display
 * refresh rate. Two same-direction keys pressed together = two turns = a 180.
 */
export function attachKeyboard(handlers: {
  getScheme: () => ControlScheme;
  onTurn: (turn: TurnInput) => void;
  onPause: () => void;
  onAnyKey: () => void;
}): () => void {
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.repeat) return;
    if (e.code === 'Escape') {
      handlers.onPause();
      return;
    }
    const turn = mapKeyToTurn(e.code, handlers.getScheme());
    if (turn) {
      e.preventDefault();
      handlers.onTurn(turn);
    }
    handlers.onAnyKey();
  };
  window.addEventListener('keydown', onKeyDown);
  return () => window.removeEventListener('keydown', onKeyDown);
}
