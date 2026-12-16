interface WelcomeTutorialProps {
  dontShowAgain: boolean;
  onClose: () => void;
  onDontShowAgainChange: (checked: boolean) => void;
}

const tutorialSections = [
  {
    number: '01',
    title: 'World controls',
    description:
      'Choose your active world or create a new one from the selector in the top bar. Edit or delete the current world from its overview.',
    accent: 'text-amber-300',
  },
  {
    number: '02',
    title: 'Faction board',
    description:
      'Review your factions, compare their stats, and open a card to view its lore or make edits. Add factions or switch between comfortable and compact cards here.',
    accent: 'text-emerald-300',
  },
  {
    number: '03',
    title: 'Events & simulation',
    description:
      'Trigger an event by category and choose which factions it affects. Start periodic simulation to let turns run automatically at your chosen interval.',
    accent: 'text-violet-300',
  },
  {
    number: '04',
    title: 'World chronicle',
    description:
      'Follow events and stat changes in the side panel. Open a faction to see its event history and undo supported events.',
    accent: 'text-rose-300',
  },
  {
    number: '05',
    title: 'Navigation & settings',
    description:
      'Use the top navigation to open Settings and customize the theme, faction card density, and chronicle display. Sign out from the same bar.',
    accent: 'text-sky-300',
  },
];

export default function WelcomeTutorial({
  dontShowAgain,
  onClose,
  onDontShowAgainChange,
}: WelcomeTutorialProps) {
  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-slate-950/80 p-3 backdrop-blur-md sm:p-6">
      <section
        aria-labelledby="welcome-tutorial-title"
        aria-modal="true"
        className="my-auto max-h-[calc(100dvh-1.5rem)] w-full max-w-3xl overflow-y-auto rounded-2xl border border-slate-700/80 bg-slate-900 shadow-2xl shadow-black/50 sm:max-h-[calc(100dvh-3rem)]"
        role="dialog"
      >
        <header className="flex items-start justify-between gap-4 border-b border-slate-800 px-5 py-5 sm:px-7">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-amber-300">
              A field guide
            </p>
            <h2
              className="mt-1 font-serif text-2xl text-amber-100 sm:text-3xl"
              id="welcome-tutorial-title"
            >
              Welcome to your chronicle
            </h2>
            <p className="mt-2 text-sm leading-6 text-slate-400">
              Here’s a quick guide to the main sections of your world-building dashboard.
            </p>
          </div>
          <button
            aria-label="Close tutorial"
            className="shrink-0 rounded-lg p-2 text-slate-500 transition hover:bg-slate-800 hover:text-slate-200"
            onClick={onClose}
            type="button"
          >
            <svg aria-hidden="true" className="h-4 w-4" fill="none" viewBox="0 0 24 24">
              <path
                d="m6 6 12 12M18 6 6 18"
                stroke="currentColor"
                strokeLinecap="round"
                strokeWidth="1.8"
              />
            </svg>
          </button>
        </header>

        <div className="grid gap-3 p-4 sm:grid-cols-2 sm:p-6">
          {tutorialSections.map((section) => (
            <article
              className="rounded-xl border border-slate-700/80 bg-slate-950/60 p-4"
              key={section.number}
            >
              <div className="flex items-center gap-2">
                <span className={`font-mono text-[10px] font-bold ${section.accent}`}>
                  {section.number}
                </span>
                <h3 className="font-serif text-base text-slate-100">{section.title}</h3>
              </div>
              <p className="mt-2 text-xs leading-5 text-slate-400">{section.description}</p>
            </article>
          ))}
        </div>

        <footer className="flex flex-col gap-4 border-t border-slate-800 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-7">
          <label className="flex cursor-pointer items-center gap-2.5 text-xs text-slate-400">
            <input
              checked={dontShowAgain}
              className="h-4 w-4 accent-amber-400"
              onChange={(event) => onDontShowAgainChange(event.currentTarget.checked)}
              type="checkbox"
            />
            Don’t show this tutorial again
          </label>
          <button
            className="rounded-xl bg-amber-400 px-5 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-amber-300"
            onClick={onClose}
            type="button"
          >
            Start exploring
          </button>
        </footer>
      </section>
    </div>
  );
}
