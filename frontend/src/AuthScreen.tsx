import { FormEvent, useEffect, useState } from 'react';
import { api, ApiError, TokenPair } from './api';

type AuthMode =
  | 'login'
  | 'register'
  | 'request-reset'
  | 'reset-password'
  | 'verify-email';

interface AuthScreenProps {
  initialMode: AuthMode;
  resetToken: string;
  verificationToken: string;
  notice?: string;
  onAuthenticated: (tokens: TokenPair) => void;
  onAuthActionComplete: () => void;
}

const fieldClass =
  'mt-2 w-full rounded-xl border border-slate-700 bg-slate-950/80 px-4 py-3 text-sm text-slate-100 outline-none transition placeholder:text-slate-600 focus:border-border-accent focus:ring-2 focus:ring-amber-400/15';

export default function AuthScreen({
  initialMode,
  resetToken,
  verificationToken,
  notice,
  onAuthenticated,
  onAuthActionComplete,
}: AuthScreenProps) {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [token, setToken] = useState(resetToken);
  const [message, setMessage] = useState(notice ?? '');
  const [error, setError] = useState('');
  const [emailFormatError, setEmailFormatError] = useState('');
  const [busy, setBusy] = useState(false);
  const [canResendVerification, setCanResendVerification] = useState(false);

  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;

    const channel = new BroadcastChannel('faction-chronicle-auth');
    channel.onmessage = (event: MessageEvent<{ type: string }>) => {
      if (event.data?.type !== 'email-verified') return;
      setCanResendVerification(false);
      setMessage('Your email is verified. Sign in to continue.');
      setError('');
    };

    return () => channel.close();
  }, []);

  const isPasswordForm = mode === 'login' || mode === 'register';
  const isEmailForm =
    mode === 'login' ||
    mode === 'register' ||
    mode === 'request-reset';

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setMessage('');
    setCanResendVerification(false);
    if (
      (mode === 'register' || mode === 'reset-password') &&
      password !== confirmation
    ) {
      setError('The passwords do not match.');
      return;
    }
    if (mode === 'verify-email' && !verificationToken) {
      setError('This verification link is missing its token. Request another email to continue.');
      return;
    }
    setBusy(true);
    try {
      if (mode === 'login') {
        onAuthenticated(await api.login(email, password));
      } else if (mode === 'register') {
        await api.register(email, password);
        setPassword('');
        setConfirmation('');
        setMode('login');
        setMessage(
          'Check your inbox for a verification link. You must verify your email before signing in.',
        );
      } else if (mode === 'request-reset') {
        await api.requestPasswordReset(email);
        setMessage(
          'If an account exists for that address, password reset instructions are on their way.',
        );
      } else if (mode === 'verify-email') {
        await api.verifyEmail(verificationToken);
        onAuthActionComplete();
        setCanResendVerification(false);
        setMode('login');
        setMessage('Your email is verified. Sign in to continue.');
        if (typeof BroadcastChannel !== 'undefined') {
          const channel = new BroadcastChannel('faction-chronicle-auth');
          channel.postMessage({ type: 'email-verified' });
          channel.close();
        }
      } else {
        await api.confirmPasswordReset(token, password);
        onAuthActionComplete();
        setPassword('');
        setConfirmation('');
        setMode('login');
        setMessage('Your password has been updated. Sign in with your new password.');
      }
    } catch (reason) {
      if (
        mode === 'login' &&
        reason instanceof ApiError &&
        reason.code === 'EMAIL_NOT_VERIFIED'
      ) {
        setCanResendVerification(true);
      }
      setError(
        reason instanceof ApiError || reason instanceof Error
          ? reason.message
          : 'Something went wrong. Please try again.',
      );
    } finally {
      setBusy(false);
    }
  }

  function changeMode(nextMode: AuthMode) {
    setMode(nextMode);
    setPassword('');
    setConfirmation('');
    setError('');
    setMessage('');
    setCanResendVerification(false);
  }

  async function resendVerification() {
    setError('');
    setMessage('');
    setBusy(true);
    try {
      await api.requestEmailVerification(email);
      setMessage(
        'If an unverified account exists for that address, a verification email has been sent.',
      );
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : 'Could not request a verification email.',
      );
    } finally {
      setBusy(false);
    }
  }

  const title =
    mode === 'register'
      ? 'Create your account'
      : mode === 'request-reset'
        ? 'Recover your account'
        : mode === 'reset-password'
          ? 'Choose a new password'
          : mode === 'verify-email'
            ? 'Confirm your email'
            : 'Return to your world';

  return (
    <main className="relative flex min-h-[100dvh] items-center justify-center overflow-hidden bg-canvas px-4 py-8 text-slate-100">
      <div className="pointer-events-none absolute -left-28 top-[-7rem] h-96 w-96 rounded-full bg-amber-500/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-40 right-[-5rem] h-[30rem] w-[30rem] rounded-full bg-violet-700/10 blur-3xl" />
      <div className="relative grid w-full max-w-5xl overflow-hidden rounded-[2rem] border border-slate-800 bg-slate-900/70 shadow-2xl shadow-black/50 backdrop-blur-xl md:grid-cols-[1.05fr_0.95fr]">
        <section className="auth-story-panel hidden flex-col justify-between border-r border-slate-800 p-10 md:flex">
          <div>
            <div className="flex items-center gap-3">
              <span className="grid h-11 w-11 place-items-center rounded-2xl border border-border-accent/30 bg-amber-400/10 font-serif text-xl text-amber-300">
                F
              </span>
              <span className="font-serif text-lg tracking-wide text-amber-100">
                Faction Chronicle
              </span>
            </div>
            <p className="mt-24 max-w-sm font-serif text-4xl leading-tight text-slate-100">
              Every realm begins with a story.
            </p>
            <p className="mt-5 max-w-sm text-sm leading-7 text-slate-400">
              Shape rival powers, record turning points, and watch your world change one
              decision at a time.
            </p>
          </div>
          <p className="text-xs uppercase tracking-[0.24em] text-slate-600">
            A living atlas for imagined worlds
          </p>
        </section>

        <section className="p-6 sm:p-10">
          <div className="mb-8 flex items-center gap-3 md:hidden">
            <span className="grid h-10 w-10 place-items-center rounded-xl border border-border-accent/30 bg-amber-400/10 font-serif text-lg text-amber-300">
              F
            </span>
            <span className="font-serif tracking-wide text-amber-100">Faction Chronicle</span>
          </div>
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-amber-400">
            Realm keeper access
          </p>
          <h1 className="mt-3 font-serif text-3xl text-slate-50">{title}</h1>
          <p className="mt-2 text-sm leading-6 text-slate-400">
            {mode === 'register'
              ? 'Begin a new chronicle and keep your worlds in one place.'
              : mode === 'request-reset'
                ? 'Enter your email and we will send instructions if an account is found.'
                : mode === 'reset-password'
                  ? 'Use a strong password you have not used here before.'
                  : mode === 'verify-email'
                    ? 'Confirm the email address associated with your new account.'
                    : 'Sign in to continue building your world.'}
          </p>

          <form className="mt-8 space-y-5" onSubmit={submit}>
            {isEmailForm && (
              <label className="block text-sm font-medium text-slate-300">
                Email address
                <input
                  autoComplete="email"
                  className={fieldClass}
                  maxLength={254}
                  onChange={(event) => {
                    const input = event.currentTarget;
                    setEmail(input.value);
                    setCanResendVerification(false);
                    setEmailFormatError(
                      mode === 'register' &&
                        input.value !== '' &&
                        input.validity.typeMismatch
                        ? 'Enter a valid email address.'
                        : '',
                    );
                  }}
                  onBlur={(event) => {
                    const input = event.currentTarget;
                    setEmailFormatError(
                      mode === 'register' &&
                        input.value !== '' &&
                        input.validity.typeMismatch
                        ? 'Enter a valid email address.'
                        : '',
                    );
                  }}
                  required
                  type="email"
                  value={email}
                  aria-describedby={emailFormatError ? 'email-format-error' : undefined}
                  aria-invalid={emailFormatError ? true : undefined}
                />
                {emailFormatError && (
                  <span
                    className="mt-2 block text-xs text-rose-300"
                    id="email-format-error"
                    role="alert"
                  >
                    {emailFormatError}
                  </span>
                )}
              </label>
            )}

            {isPasswordForm && (
              <>
                <label className="block text-sm font-medium text-slate-300">
                  Password
                  <input
                    autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                    className={fieldClass}
                    maxLength={100}
                    minLength={8}
                    onChange={(event) => {
                      setPassword(event.target.value);
                      setCanResendVerification(false);
                    }}
                    required
                    type="password"
                    value={password}
                  />
                  {mode === 'register' && (
                    <span className="mt-2 block text-xs text-slate-500">
                      Use at least 8 characters.
                    </span>
                  )}
                </label>
                {mode === 'register' && (
                  <label className="block text-sm font-medium text-slate-300">
                    Confirm password
                    <input
                      autoComplete="new-password"
                      className={fieldClass}
                      maxLength={100}
                      minLength={8}
                      onChange={(event) => setConfirmation(event.target.value)}
                      required
                      type="password"
                      value={confirmation}
                    />
                  </label>
                )}
              </>
            )}

            {mode === 'reset-password' && (
              <>
                {!token && (
                  <label className="block text-sm font-medium text-slate-300">
                    Reset token
                    <input
                      autoComplete="one-time-code"
                      className={fieldClass}
                      onChange={(event) => setToken(event.target.value)}
                      required
                      value={token}
                    />
                  </label>
                )}
                <label className="block text-sm font-medium text-slate-300">
                  New password
                  <input
                    autoComplete="new-password"
                    className={fieldClass}
                    maxLength={100}
                    minLength={8}
                    onChange={(event) => setPassword(event.target.value)}
                    required
                    type="password"
                    value={password}
                  />
                </label>
                <label className="block text-sm font-medium text-slate-300">
                  Confirm new password
                  <input
                    autoComplete="new-password"
                    className={fieldClass}
                    maxLength={100}
                    minLength={8}
                    onChange={(event) => setConfirmation(event.target.value)}
                    required
                    type="password"
                    value={confirmation}
                  />
                </label>
              </>
            )}

            {mode === 'verify-email' && (
              <p className="text-sm leading-6 text-slate-400">
                {verificationToken
                  ? 'Use the button below to verify your email address.'
                  : 'This link is missing its verification token. Request another verification email from the sign-in screen.'}
              </p>
            )}

            {error && (
              <p
                aria-live="polite"
                className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
                role="alert"
              >
                {error}
              </p>
            )}
            {message && (
              <p
                aria-live="polite"
                className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200"
                role="status"
              >
                {message}
              </p>
            )}

            <button
              className="w-full rounded-xl bg-accent-primary px-5 py-3.5 text-sm font-bold text-on-accent shadow-lg shadow-amber-950/20 transition hover:bg-accent-primary-hover disabled:cursor-wait disabled:opacity-60"
              disabled={busy || (mode === 'verify-email' && !verificationToken)}
              type="submit"
            >
              {busy
                ? 'Please wait…'
                : mode === 'login'
                  ? 'Sign in'
                  : mode === 'register'
                    ? 'Create account'
                    : mode === 'request-reset'
                      ? 'Send recovery instructions'
                      : mode === 'verify-email'
                        ? 'Verify email'
                        : 'Update password'}
            </button>
          </form>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 text-sm">
            {mode === 'login' ? (
              <>
                <button
                  className="text-slate-400 transition hover:text-amber-300"
                  onClick={() => changeMode('request-reset')}
                  type="button"
                >
                  Forgot password?
                </button>
                <button
                  className="font-medium text-amber-300 transition hover:text-amber-200"
                  onClick={() => changeMode('register')}
                  type="button"
                >
                  Create account
                </button>
                {canResendVerification && (
                  <button
                    className="text-slate-400 transition hover:text-amber-300 disabled:opacity-50"
                    disabled={busy}
                    onClick={() => void resendVerification()}
                    type="button"
                  >
                    {busy ? 'Sending…' : 'Resend verification'}
                  </button>
                )}
              </>
            ) : (
              <button
                className="font-medium text-amber-300 transition hover:text-amber-200"
                onClick={() => changeMode('login')}
                type="button"
              >
                Back to sign in
              </button>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
