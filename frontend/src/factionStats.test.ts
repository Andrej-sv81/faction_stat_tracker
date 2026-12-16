import { describe, expect, it } from 'vitest';
import { getCompactFactionStat, getFactionStats, getHighestFactionStat } from './factionStats';
import { defaultPreferences } from './preferences';

const factionStats = {
  power: 42,
  manpower: 75,
  wealth: 60,
  influence: 30,
  territory: 10,
};

describe('faction stats', () => {
  it('defaults compact cards to the highest stat', () => {
    expect(defaultPreferences.compactFactionStat).toBe('highest');
  });

  it('uses the five displayed stat names and values in a stable order', () => {
    expect(getFactionStats(factionStats).map(({ label, value }) => [label, value])).toEqual([
      ['Arcane power', 42],
      ['Manpower', 75],
      ['Wealth', 60],
      ['Political power', 30],
      ['Territory', 10],
    ]);
  });

  it('returns only the highest stat for compact cards', () => {
    expect(getHighestFactionStat(factionStats)).toMatchObject({
      label: 'Manpower',
      value: 75,
    });
  });

  it('returns the selected stat when a specific compact-card stat is chosen', () => {
    expect(getCompactFactionStat(factionStats, 'wealth')).toMatchObject({
      label: 'Wealth',
      value: 60,
    });
  });

  it('uses the first stat in the displayed order to break ties', () => {
    expect(
      getHighestFactionStat({
        power: 50,
        manpower: 50,
        wealth: 10,
        influence: 10,
        territory: 10,
      }).label,
    ).toBe('Arcane power');
  });
});
