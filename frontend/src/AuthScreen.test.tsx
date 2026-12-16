import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import AuthScreen from './AuthScreen';

describe('registration form', () => {
  it('renders a required second password field for account creation', () => {
    const markup = renderToStaticMarkup(
      <AuthScreen
        initialMode="register"
        onAuthActionComplete={() => undefined}
        onAuthenticated={() => undefined}
        resetToken=""
        verificationToken=""
      />,
    );

    expect(markup).toContain('Confirm password');
    expect(markup).toContain('autoComplete="new-password"');
    expect(markup).toContain('minLength="8"');
    expect(markup).toContain('required=""');
  });

  it('does not show registration confirmation or resend verification on the login form', () => {
    const markup = renderToStaticMarkup(
      <AuthScreen
        initialMode="login"
        onAuthActionComplete={() => undefined}
        onAuthenticated={() => undefined}
        resetToken=""
        verificationToken=""
      />,
    );

    expect(markup).not.toContain('Confirm password');
    expect(markup).not.toContain('Resend verification');
  });
});
