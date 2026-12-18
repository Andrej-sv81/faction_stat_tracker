import { describe, expect, it } from 'vitest';
import { moveFaction, reconcileFactionOrder } from './factionOrder';

describe('faction ordering', () => {
  it('keeps existing faction positions and appends newly added factions', () => {
    expect(reconcileFactionOrder(['faction-2', 'faction-1'], [
      'faction-1',
      'faction-2',
      'faction-3',
    ])).toEqual(['faction-2', 'faction-1', 'faction-3']);
  });

  it('removes factions that no longer belong to the world', () => {
    expect(reconcileFactionOrder(['faction-2', 'removed', 'faction-1'], [
      'faction-1',
      'faction-2',
    ])).toEqual(['faction-2', 'faction-1']);
  });

  it('moves a dropped faction after the target card when dropping from above', () => {
    expect(moveFaction(['a', 'b', 'c'], 'a', 'c')).toEqual(['b', 'c', 'a']);
    expect(moveFaction(['a', 'b', 'c'], 'c', 'a')).toEqual(['c', 'a', 'b']);
    expect(moveFaction(['a', 'b', 'c'], 'missing', 'a')).toEqual(['a', 'b', 'c']);
  });
});
