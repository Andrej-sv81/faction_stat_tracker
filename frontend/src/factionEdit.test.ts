import { describe, expect, it } from 'vitest';
import type { Faction } from './api';
import { isFactionEditDraftDirty, makeFactionEditDraft } from './factionEdit';

const faction: Faction = {
  id: 'faction-1',
  version: 3,
  name: 'House Veyr',
  alignment: 'Lawful Neutral',
  power: 50,
  wealth: 40,
  manpower: 60,
  influence: 30,
  territory: 20,
  imageUrl: 'https://example.test/crest.webp',
  description: 'A border house',
};

describe('faction edit draft', () => {
  it('is clean until a faction field changes', () => {
    const draft = makeFactionEditDraft(faction);
    expect(isFactionEditDraftDirty(faction, draft)).toBe(false);
    expect(
      isFactionEditDraftDirty(faction, { ...draft, territory: 21 }),
    ).toBe(true);
  });

  it('does not treat an unused image source switch as a change', () => {
    const draft = makeFactionEditDraft(faction);
    expect(
      isFactionEditDraftDirty(faction, { ...draft, imageMode: 'upload', imageUrl: '' }),
    ).toBe(false);
  });

  it('detects an edited link, an uploaded image, and image removal', () => {
    const draft = makeFactionEditDraft(faction);
    expect(
      isFactionEditDraftDirty(faction, { ...draft, imageUrl: 'https://example.test/new.webp' }),
    ).toBe(true);
    expect(isFactionEditDraftDirty(faction, { ...draft, image: new Blob(['image']) })).toBe(true);
    expect(isFactionEditDraftDirty(faction, { ...draft, clearImage: true })).toBe(true);
  });

  it('keeps an existing private upload untouched until replacement or removal', () => {
    const uploadedFaction = { ...faction, imageUrl: '/api/faction-images/private-image' };
    const draft = makeFactionEditDraft(uploadedFaction);
    expect(isFactionEditDraftDirty(uploadedFaction, draft)).toBe(false);
    expect(
      isFactionEditDraftDirty(uploadedFaction, { ...draft, imageMode: 'link' }),
    ).toBe(false);
    expect(
      isFactionEditDraftDirty(uploadedFaction, {
        ...draft,
        imageMode: 'link',
        imageUrl: 'https://example.test/new.webp',
      }),
    ).toBe(true);
  });
});
