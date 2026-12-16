import type { Faction, FactionCreateRequest } from './api';

export interface FactionEditDraft extends FactionCreateRequest {
  imageMode: 'link' | 'upload';
  image: Blob | null;
  clearImage: boolean;
}

export function makeFactionEditDraft(faction: Faction): FactionEditDraft {
  const isStoredImage = faction.imageUrl?.startsWith('/api/faction-images/') ?? false;
  return {
    name: faction.name,
    alignment: faction.alignment ?? 'True Neutral',
    power: faction.power,
    wealth: faction.wealth,
    manpower: faction.manpower,
    influence: faction.influence,
    territory: faction.territory,
    description: faction.description ?? '',
    imageUrl: isStoredImage ? '' : faction.imageUrl ?? '',
    imageMode: isStoredImage ? 'upload' : 'link',
    image: null,
    clearImage: false,
  };
}

export function isFactionEditDraftDirty(faction: Faction, draft: FactionEditDraft): boolean {
  const hasStoredImage = faction.imageUrl?.startsWith('/api/faction-images/') ?? false;
  return (
    draft.name !== faction.name ||
    draft.alignment !== (faction.alignment ?? 'True Neutral') ||
    draft.power !== faction.power ||
    draft.wealth !== faction.wealth ||
    draft.manpower !== faction.manpower ||
    draft.influence !== faction.influence ||
    draft.territory !== faction.territory ||
    draft.description !== (faction.description ?? '') ||
    draft.image !== null ||
    draft.clearImage ||
    (draft.imageMode === 'link' &&
      (hasStoredImage
        ? draft.imageUrl !== ''
        : draft.imageUrl !== (faction.imageUrl ?? '')))
  );
}
