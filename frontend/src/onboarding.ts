const welcomeTutorialKey = (email: string) =>
  `faction-tracker-welcome-tutorial:${email.trim().toLowerCase()}`;

export function shouldShowWelcomeTutorial(email: string): boolean {
  try {
    return window.localStorage.getItem(welcomeTutorialKey(email)) !== 'dismissed';
  } catch {
    return true;
  }
}

export function rememberWelcomeTutorialDismissal(email: string): void {
  window.localStorage.setItem(welcomeTutorialKey(email), 'dismissed');
}
