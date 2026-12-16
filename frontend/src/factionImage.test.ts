import { describe, expect, it } from 'vitest';
import { validateFactionImageFile } from './factionImage';

describe('faction image uploads', () => {
  it('accepts supported image types within the upload limit', () => {
    expect(() => validateFactionImageFile({ type: 'image/png', size: 1024 })).not.toThrow();
    expect(() => validateFactionImageFile({ type: 'image/webp', size: 1024 })).not.toThrow();
  });

  it('rejects unsupported files and oversized images', () => {
    expect(() => validateFactionImageFile({ type: 'image/svg+xml', size: 1024 }))
      .toThrow('Choose a JPG, PNG, WebP, or GIF image.');
    expect(() => validateFactionImageFile({ type: 'image/jpeg', size: 5 * 1024 * 1024 + 1 }))
      .toThrow('Choose an image smaller than 5 MB.');
  });
});
