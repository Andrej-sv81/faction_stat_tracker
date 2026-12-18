import { useState } from 'react';
import {
  defaultPreferences,
  loadPreferences,
  savePreferences,
  type Preferences,
  type ThemeMode,
} from './preferences';

const panelClass =
  'rounded-2xl border border-slate-800 bg-slate-900/70 p-5 shadow-xl shadow-black/10 backdrop-blur-md';

interface SettingsPageProps {
  email: string;
  onDeleteAccount: () => Promise<void>;
  onThemeChange: (theme: ThemeMode) => void;
}

export default function SettingsPage({
  email,
  onDeleteAccount,
  onThemeChange,
}: SettingsPageProps) {
  const [preferences, setPreferences] = useState<Preferences>(loadPreferences);
  const [savedNotice, setSavedNotice] = useState('');
  const [deleteAccountOpen, setDeleteAccountOpen] = useState(false);
  const [deleteAccountConfirmation, setDeleteAccountConfirmation] = useState('');
  const [deleteAccountBusy, setDeleteAccountBusy] = useState(false);
  const [deleteAccountError, setDeleteAccountError] = useState('');

  function update<K extends keyof Preferences>(key: K, value: Preferences[K]) {
    const updated = { ...preferences, [key]: value };
    setPreferences(updated);
    try {
      savePreferences(updated);
      setSavedNotice('Preferences saved on this device.');
    } catch {
      setSavedNotice('Could not save preferences in this browser.');
    }
  }

  function reset() {
    setPreferences(defaultPreferences);
    onThemeChange(defaultPreferences.theme);
    try {
      savePreferences(defaultPreferences);
      setSavedNotice('Preferences restored and saved.');
    } catch {
      setSavedNotice('Could not save preferences in this browser.');
    }
  }

  function closeDeleteAccountConfirmation() {
    setDeleteAccountOpen(false);
    setDeleteAccountConfirmation('');
    setDeleteAccountError('');
  }

  async function confirmAccountDeletion() {
    setDeleteAccountBusy(true);
    setDeleteAccountError('');
    try {
      await onDeleteAccount();
    } catch (reason) {
      setDeleteAccountError(
        reason instanceof Error ? reason.message : 'Could not delete the account.',
      );
      setDeleteAccountBusy(false);
    }
  }

  return (
    <div className="mx-auto h-full min-h-0 max-w-4xl overflow-y-auto px-1 pb-8">
      <header className="mb-6">
        <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-violet-300">
          Chronicle preferences
        </p>
        <h1 className="mt-2 font-serif text-3xl text-slate-100">Settings</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
          Adjust how your world is presented. These preferences are saved in this browser and
          can grow into account-wide settings later.
        </p>
      </header>

      <div className="space-y-4">
        <section className={panelClass}>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-serif text-lg text-slate-100">Appearance</h2>
              <p className="mt-1 text-xs text-slate-500">
                Choose parchment light or obsidian dark mode for this device.
              </p>
            </div>
            <button
              aria-label={`Switch to ${preferences.theme === 'dark' ? 'light' : 'dark'} mode`}
              aria-pressed={preferences.theme === 'light'}
              className="rounded-lg border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-300 transition hover:border-border-accent/40 hover:bg-elevated hover:text-amber-200"
              onClick={() => {
                const nextTheme: ThemeMode =
                  preferences.theme === 'dark' ? 'light' : 'dark';
                update('theme', nextTheme);
                onThemeChange(nextTheme);
              }}
              type="button"
            >
              {preferences.theme === 'dark' ? '☼ Switch to light mode' : '☾ Switch to dark mode'}
            </button>
          </div>
        </section>

        <section className={panelClass}>
          <div className="flex items-start gap-4">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-border-accent/20 bg-amber-400/5 text-amber-300">
              ◉
            </span>
            <div className="min-w-0">
              <h2 className="font-serif text-lg text-amber-100">Realm keeper</h2>
              <p className="mt-1 break-all text-sm text-slate-400">{email}</p>
              <p className="mt-2 text-xs text-slate-600">
                Account management and security controls are handled by your sign-in session.
              </p>
            </div>
          </div>
        </section>

        <section className={`${panelClass} border-rose-500/20`}>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-serif text-lg text-rose-200">Delete account</h2>
              <p className="mt-1 max-w-xl text-xs leading-5 text-slate-500">
                Permanently remove your account, worlds, factions, and chronicle history.
                This action cannot be undone.
              </p>
            </div>
            <button
              className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-200 transition hover:bg-rose-500/20"
              onClick={() => {
                setDeleteAccountConfirmation('');
                setDeleteAccountError('');
                setDeleteAccountOpen(true);
              }}
              type="button"
            >
              Delete account
            </button>
          </div>
        </section>

        <section className={panelClass}>
          <div className="mb-5">
            <h2 className="font-serif text-lg text-slate-100">Dashboard display</h2>
            <p className="mt-1 text-xs text-slate-500">
              Choose how much detail appears in the world view.
            </p>
          </div>
          <div className="divide-y divide-slate-800">
            <PreferenceToggle
              checked={preferences.showFactionDescriptions}
              description="Show each faction's short lore excerpt on its card."
              label="Faction descriptions"
              onChange={(checked) => update('showFactionDescriptions', checked)}
            />
            <label className="flex cursor-pointer items-center justify-between gap-5 py-4">
              <span>
                <span className="block text-sm font-medium text-slate-200">Chronicle entries</span>
                <span className="mt-1 block text-xs text-slate-500">
                  Maximum number of recent entries shown in the side panel.
                </span>
              </span>
              <select
                className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200 outline-none focus:border-border-accent"
                onChange={(event) =>
                  update('eventLimit', Number(event.target.value) as Preferences['eventLimit'])
                }
                value={preferences.eventLimit}
              >
                <option value={10}>10 entries</option>
                <option value={25}>25 entries</option>
                <option value={50}>50 entries</option>
              </select>
            </label>
          </div>
        </section>

        <div className="flex flex-wrap items-center justify-between gap-3 px-1">
          <p
            aria-live="polite"
            className={`text-xs ${
              savedNotice.startsWith('Could not') ? 'text-rose-300' : 'text-emerald-300'
            }`}
          >
            {savedNotice || 'Changes save automatically.'}
          </p>
          <button
            className="rounded-lg border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-400 transition hover:border-border-accent/40 hover:text-amber-200"
            onClick={reset}
            type="button"
          >
            Restore defaults
          </button>
        </div>
      </div>

      {deleteAccountOpen && (
        <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-slate-950/80 p-4 backdrop-blur-md">
          <section
            aria-labelledby="delete-account-title"
            aria-modal="true"
            className="my-auto w-full max-w-lg rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-2xl shadow-black/50"
            role="dialog"
          >
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-rose-300">
              Permanent action
            </p>
            <h2 className="mt-1 font-serif text-2xl text-slate-100" id="delete-account-title">
              Delete this account?
            </h2>
            <div className="mt-4 space-y-4">
              <p className="text-sm leading-6 text-slate-300">
                This permanently deletes your account and all its worlds, factions, events, and
                chronicle entries. This cannot be undone.
              </p>
              <label className="block text-sm text-slate-300">
                Type <strong className="text-slate-100">{email}</strong> to confirm
                <input
                  autoComplete="off"
                  autoFocus
                  aria-label="Account deletion confirmation"
                  className="mt-2 w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-slate-100 outline-none transition placeholder:text-slate-600 focus:border-border-accent focus:ring-2 focus:ring-amber-400/15"
                  onChange={(event) => setDeleteAccountConfirmation(event.currentTarget.value)}
                  value={deleteAccountConfirmation}
                />
              </label>
              {deleteAccountError && (
                <p className="text-sm text-rose-300" role="alert">
                  {deleteAccountError}
                </p>
              )}
              <div className="flex justify-end gap-3">
                <button
                  className="rounded-lg border border-slate-700 px-4 py-2.5 text-sm font-semibold text-slate-300 hover:bg-elevated disabled:opacity-50"
                  disabled={deleteAccountBusy}
                  onClick={closeDeleteAccountConfirmation}
                  type="button"
                >
                  Cancel
                </button>
                <button
                  className="rounded-lg border border-rose-500/40 bg-rose-500/15 px-4 py-2.5 text-sm font-bold text-rose-200 hover:bg-rose-500/25 disabled:cursor-not-allowed disabled:opacity-60"
                  disabled={deleteAccountBusy || deleteAccountConfirmation.trim() !== email}
                  onClick={() => void confirmAccountDeletion()}
                  type="button"
                >
                  {deleteAccountBusy ? 'Deleting…' : 'Delete account'}
                </button>
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

function PreferenceToggle({
  checked,
  description,
  label,
  onChange,
}: {
  checked: boolean;
  description: string;
  label: string;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-5 py-4">
      <span>
        <span className="block text-sm font-medium text-slate-200">{label}</span>
        <span className="mt-1 block text-xs text-slate-500">{description}</span>
      </span>
      <input
        checked={checked}
        className="h-4 w-4 accent-amber-400"
        onChange={(event) => onChange(event.target.checked)}
        type="checkbox"
      />
    </label>
  );
}
