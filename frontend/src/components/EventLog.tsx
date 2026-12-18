import type { ReactNode } from 'react';
import { panelClass } from './dashboardStyles';

export interface ChronicleEntry {
  id: string;
  title: string;
  category: string;
  description: string;
  occurredAt: string;
  deltas: Array<{ label: string; value: number; suffix?: string }>;
}

export function formatTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Time unknown';
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

interface EventLogProps {
  entries: ChronicleEntry[];
  limit: number;
  children: ReactNode;
}

export default function EventLog({ entries, limit, children }: EventLogProps) {
  return (
    <section className={`${panelClass} flex min-h-0 flex-col`}>
      <header className="flex flex-none items-center justify-between border-b border-slate-800 px-5 py-4">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-violet-300">
            World chronicle
          </p>
          <h2 className="mt-1 font-serif text-lg text-slate-100">Recent events</h2>
        </div>
        <span className="rounded-full border border-slate-700 bg-slate-950/70 px-2.5 py-1 text-xs tabular-nums text-slate-400">
          {entries.length}
        </span>
      </header>
      <div className="flex-none space-y-3 border-b border-slate-800 p-4">{children}</div>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
        {entries.length === 0 ? (
          <div className="grid min-h-40 place-items-center rounded-xl border border-dashed border-slate-800 px-6 text-center">
            <p className="text-sm leading-6 text-slate-500">
              The chronicle is quiet. Events will appear here as your world changes.
            </p>
          </div>
        ) : (
          entries.slice(0, limit).map((entry) => (
            <article
              className="rounded-xl border border-slate-800/90 bg-slate-950/55 p-3.5"
              key={entry.id}
            >
              <div className="flex items-start justify-between gap-3">
                <span
                  className={`rounded-md px-2 py-1 text-[9px] font-bold uppercase tracking-[0.13em] ${
                    /war|battle|conflict/i.test(entry.category)
                      ? 'bg-rose-500/10 text-rose-300'
                      : /global|arcane|magic/i.test(entry.category)
                        ? 'bg-violet-500/10 text-violet-300'
                        : 'bg-emerald-500/10 text-emerald-300'
                  }`}
                >
                  {entry.category}
                </span>
                <time className="shrink-0 pt-1 text-[10px] text-slate-600">
                  {formatTime(entry.occurredAt)}
                </time>
              </div>
              <h3 className="mt-3 text-sm font-semibold text-slate-200">{entry.title}</h3>
              <p className="mt-1 line-clamp-3 text-xs leading-5 text-slate-500">
                {entry.description}
              </p>
              {entry.deltas.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {entry.deltas.map((delta) => (
                    <span
                      className={`rounded-md border px-2 py-1 text-[10px] font-semibold tabular-nums ${
                        delta.value > 0
                          ? 'border-emerald-500/15 bg-emerald-500/5 text-emerald-300'
                          : 'border-rose-500/15 bg-rose-500/5 text-rose-300'
                      }`}
                      key={delta.label}
                    >
                      {delta.value > 0 ? '+' : ''}
                      {delta.value}
                      {delta.suffix ?? ''} {delta.label}
                    </span>
                  ))}
                </div>
              )}
            </article>
          ))
        )}
      </div>
    </section>
  );
}
