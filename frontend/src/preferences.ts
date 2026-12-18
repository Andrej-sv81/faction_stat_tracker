import { isCompactFactionStat, type CompactFactionStat } from './factionStats';

export type ThemeMode = 'light' | 'dark';

export interface Preferences {
  theme: ThemeMode;
  cardDensity: 'comfortable' | 'compact';
  compactFactionStat: CompactFactionStat;
  showFactionDescriptions: boolean;
  eventLimit: 10 | 25 | 50;
}

export const defaultPreferences: Preferences = {
  theme: 'dark',
  cardDensity: 'comfortable',
  compactFactionStat: 'highest',
  showFactionDescriptions: true,
  eventLimit: 25,
};

const storageKey = 'faction-tracker-preferences';

export function loadPreferences(): Preferences {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(storageKey) ?? 'null');
    if (typeof saved !== 'object' || saved === null) return defaultPreferences;
    const value = saved as Partial<Preferences>;
    return {
      theme: value.theme === 'light' ? 'light' : 'dark',
      cardDensity: value.cardDensity === 'compact' ? 'compact' : 'comfortable',
      compactFactionStat: isCompactFactionStat(value.compactFactionStat)
        ? value.compactFactionStat
        : 'highest',
      showFactionDescriptions: value.showFactionDescriptions !== false,
      eventLimit: [10, 25, 50].includes(value.eventLimit ?? 25)
        ? (value.eventLimit as Preferences['eventLimit'])
        : 25,
    };
  } catch {
    return defaultPreferences;
  }
}

export function savePreferences(preferences: Preferences): void {
  localStorage.setItem(storageKey, JSON.stringify(preferences));
}
