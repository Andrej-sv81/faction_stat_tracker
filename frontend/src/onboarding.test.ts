import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  rememberWelcomeTutorialDismissal,
  shouldShowWelcomeTutorial,
} from './onboarding';

const storedValues = new Map<string, string>();

describe('welcome tutorial preference', () => {
  beforeEach(() => {
    storedValues.clear();
    vi.stubGlobal('window', {
      localStorage: {
        getItem: (key: string) => storedValues.get(key) ?? null,
        setItem: (key: string, value: string) => storedValues.set(key, value),
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('shows for new users and remembers dismissal per email', () => {
    expect(shouldShowWelcomeTutorial('keeper@example.test')).toBe(true);

    rememberWelcomeTutorialDismissal('Keeper@Example.Test');

    expect(shouldShowWelcomeTutorial('keeper@example.test')).toBe(false);
    expect(shouldShowWelcomeTutorial('another@example.test')).toBe(true);
  });
});
