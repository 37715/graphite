import { describe, expect, test } from 'vitest';
import { mapKeyToTurn } from './keyboard';

describe('mapKeyToTurn', () => {
  test('Z and ArrowLeft turn left', () => {
    expect(mapKeyToTurn('KeyZ')).toBe('L');
    expect(mapKeyToTurn('ArrowLeft')).toBe('L');
  });

  test('X and ArrowRight turn right', () => {
    expect(mapKeyToTurn('KeyX')).toBe('R');
    expect(mapKeyToTurn('ArrowRight')).toBe('R');
  });

  test('other keys map to nothing', () => {
    expect(mapKeyToTurn('Space')).toBeNull();
    expect(mapKeyToTurn('KeyA')).toBeNull();
  });
});
