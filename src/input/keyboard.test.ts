import { describe, expect, test } from 'vitest';
import { mapKeyToTurn } from './keyboard';

describe('mapKeyToTurn — piano scheme', () => {
  test('Z and ArrowLeft turn left', () => {
    expect(mapKeyToTurn('KeyZ', 'piano')).toBe('L');
    expect(mapKeyToTurn('ArrowLeft', 'piano')).toBe('L');
  });

  test('X and ArrowRight turn right', () => {
    expect(mapKeyToTurn('KeyX', 'piano')).toBe('R');
    expect(mapKeyToTurn('ArrowRight', 'piano')).toBe('R');
  });

  test('homerow keys do nothing', () => {
    for (const code of ['KeyD', 'KeyF', 'KeyJ', 'KeyK']) {
      expect(mapKeyToTurn(code, 'piano')).toBeNull();
    }
  });

  test('other keys map to nothing', () => {
    expect(mapKeyToTurn('Space', 'piano')).toBeNull();
    expect(mapKeyToTurn('KeyA', 'piano')).toBeNull();
  });
});

describe('mapKeyToTurn — homerow scheme', () => {
  test('D and F turn left', () => {
    expect(mapKeyToTurn('KeyD', 'homerow')).toBe('L');
    expect(mapKeyToTurn('KeyF', 'homerow')).toBe('L');
  });

  test('J and K turn right', () => {
    expect(mapKeyToTurn('KeyJ', 'homerow')).toBe('R');
    expect(mapKeyToTurn('KeyK', 'homerow')).toBe('R');
  });

  test('arrows still work', () => {
    expect(mapKeyToTurn('ArrowLeft', 'homerow')).toBe('L');
    expect(mapKeyToTurn('ArrowRight', 'homerow')).toBe('R');
  });

  test('piano letters do nothing', () => {
    expect(mapKeyToTurn('KeyZ', 'homerow')).toBeNull();
    expect(mapKeyToTurn('KeyX', 'homerow')).toBeNull();
  });
});
