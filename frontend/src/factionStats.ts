import type { Faction } from './api';

export const compactFactionStatOptions = [
  { value: 'highest', label: 'Highest' },
  { value: 'arcanePower', label: 'Arcane power' },
  { value: 'manpower', label: 'Manpower' },
  { value: 'wealth', label: 'Wealth' },
  { value: 'politicalPower', label: 'Political power' },
  { value: 'territory', label: 'Territory' },
] as const;

export type CompactFactionStat = (typeof compactFactionStatOptions)[number]['value'];
export type FactionStatKey = Exclude<CompactFactionStat, 'highest'>;
export type FactionStatField = 'power' | 'manpower' | 'wealth' | 'influence' | 'territory';

export interface FactionStat {
  key: FactionStatKey;
  field: FactionStatField;
  label: string;
  value: number;
  color: string;
  sliderColor: string;
}

type FactionStatSource = Pick<Faction, 'power' | 'manpower' | 'wealth' | 'influence' | 'territory'>;

export function isCompactFactionStat(value: unknown): value is CompactFactionStat {
  return compactFactionStatOptions.some((option) => option.value === value);
}

export function getFactionStats(faction: FactionStatSource): FactionStat[] {
  return [
    {
      key: 'arcanePower',
      field: 'power',
      label: 'Arcane power',
      value: faction.power,
      color: 'bg-violet-500',
      sliderColor: 'accent-violet-400',
    },
    {
      key: 'manpower',
      field: 'manpower',
      label: 'Manpower',
      value: faction.manpower,
      color: 'bg-emerald-500',
      sliderColor: 'accent-emerald-400',
    },
    {
      key: 'wealth',
      field: 'wealth',
      label: 'Wealth',
      value: faction.wealth,
      color: 'bg-amber-500',
      sliderColor: 'accent-amber-400',
    },
    {
      key: 'politicalPower',
      field: 'influence',
      label: 'Political power',
      value: faction.influence,
      color: 'bg-indigo-500',
      sliderColor: 'accent-indigo-400',
    },
    {
      key: 'territory',
      field: 'territory',
      label: 'Territory',
      value: faction.territory,
      color: 'bg-teal-500',
      sliderColor: 'accent-teal-400',
    },
  ];
}

export function getHighestFactionStat(faction: FactionStatSource): FactionStat {
  return getFactionStats(faction).reduce((highest, stat) =>
    stat.value > highest.value ? stat : highest,
  );
}

export function getCompactFactionStat(
  faction: FactionStatSource,
  selection: CompactFactionStat,
): FactionStat {
  if (selection === 'highest') return getHighestFactionStat(faction);

  const selectedStat = getFactionStats(faction).find((stat) => stat.key === selection);
  if (!selectedStat) {
    throw new Error(`Unknown faction stat selection: ${selection}`);
  }
  return selectedStat;
}
