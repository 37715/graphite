import type { TurnInput } from '../sim/types';

export function mapKeyToTurn(code: string): TurnInput | null {
  switch (code) {
    case 'KeyZ':
    case 'ArrowLeft':
      return 'L';
    case 'KeyX':
    case 'ArrowRight':
      return 'R';
    default:
      return null;
  }
}

/**
 * One physical keypress = one queued turn (OS key-repeat is ignored), sampled
 * per-event rather than per-frame so turn precision is independent of display
 * refresh rate. Z + ArrowLeft pressed together = two left turns = a 180.
 */
export function attachKeyboard(handlers: {
  onTurn: (turn: TurnInput) => void;
  onAnyKey: () => void;
}): () => void {
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.repeat) return;
    const turn = mapKeyToTurn(e.code);
    if (turn) {
      e.preventDefault();
      handlers.onTurn(turn);
    }
    handlers.onAnyKey();
  };
  window.addEventListener('keydown', onKeyDown);
  return () => window.removeEventListener('keydown', onKeyDown);
}
