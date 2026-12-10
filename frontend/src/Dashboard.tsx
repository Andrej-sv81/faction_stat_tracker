import { FormEvent, useCallback, useEffect, useMemo, useState, type DragEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  api,
  ApiError,
  Faction,
  SimulationLog,
  SimulationStatus,
  WorldEvent,
  WorldSnapshot,
} from './api';
import { moveFaction, reconcileFactionOrder } from './factionOrder';
import { loadPreferences } from './preferences';

interface DashboardProps {
  navbarTarget: HTMLDivElement | null;
  token: string;
}

interface ChronicleEntry {
  id: string;
  title: string;
  category: string;
  description: string;
  occurredAt: string;
  deltas: Array<{ label: string; value: number; suffix?: string }>;
}

const panelClass =
  'rounded-2xl border border-slate-800/90 bg-slate-900/75 shadow-xl shadow-black/15 backdrop-blur-md';
const inputClass =
  'mt-2 w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-slate-100 outline-none transition placeholder:text-slate-600 focus:border-border-accent focus:ring-2 focus:ring-amber-400/15';

function formatTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Time unknown';
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

function readFactionOrder(worldId: string): string[] {
  try {
    const saved: unknown = JSON.parse(
      window.localStorage.getItem(`faction-tracker-order:${worldId}`) ?? 'null',
    );
    if (!Array.isArray(saved)) return [];
    return [...new Set(saved.filter((id): id is string => typeof id === 'string'))];
  } catch {
    return [];
  }
}

function saveFactionOrder(worldId: string, order: string[]): boolean {
  try {
    window.localStorage.setItem(
      `faction-tracker-order:${worldId}`,
      JSON.stringify(order),
    );
    return true;
  } catch {
    return false;
  }
}

function eventDeltas(event: WorldEvent): ChronicleEntry['deltas'] {
  return [
    { label: 'Power', value: event.powerDelta },
    { label: 'Wealth', value: event.wealthDelta },
    { label: 'Manpower', value: event.manpowerDelta },
    { label: 'Influence', value: event.influenceDelta },
    { label: 'Territory', value: event.territoryDelta, suffix: '%' },
  ].filter((delta) => delta.value !== 0);
}

function makeChronicle(snapshot: WorldSnapshot): ChronicleEntry[] {
  const eventEntries = snapshot.events.map((event) => ({
    id: `event-${event.id}`,
    title: event.title,
    category: event.category || 'World event',
    description: event.details || event.type.replace(/_/g, ' ').toLowerCase(),
    occurredAt: event.occurredAt,
    deltas: eventDeltas(event),
  }));
  const unmatchedLogs = snapshot.logs
    .filter((log) => !snapshot.events.some((event) => log.message.startsWith(event.title)))
    .map((log: SimulationLog) => ({
      id: `log-${log.id}`,
      title: 'Chronicle entry',
      category: 'World log',
      description: log.message,
      occurredAt: log.createdAt,
      deltas: [],
    }));

  return [...eventEntries, ...unmatchedLogs].sort(
    (first, second) =>
      new Date(second.occurredAt).getTime() - new Date(first.occurredAt).getTime(),
  );
}

function StatBar({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between text-[11px] uppercase tracking-[0.12em] text-slate-500">
        <span>{label}</span>
        <span className="font-semibold tabular-nums text-slate-300">{value}%</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-elevated">
        <div
          className={`h-full rounded-full ${color}`}
          style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
        />
      </div>
    </div>
  );
}

function FactionCard({
  faction,
  showDescription,
  showPower,
  compact,
  onSelect,
  dragging,
  dropTarget,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
}: {
  faction: Faction;
  showDescription: boolean;
  showPower: boolean;
  compact: boolean;
  onSelect: () => void;
  dragging: boolean;
  dropTarget: boolean;
  onDragStart: (event: DragEvent<HTMLButtonElement>) => void;
  onDragOver: (event: DragEvent<HTMLButtonElement>) => void;
  onDrop: (event: DragEvent<HTMLButtonElement>) => void;
  onDragEnd: () => void;
}) {
  const [imageFailed, setImageFailed] = useState(false);
  useEffect(() => setImageFailed(false), [faction.imageUrl]);

  return (
    <button
      aria-label={`${faction.name}. Drag onto another faction to swap positions.`}
      className={`group relative cursor-grab overflow-hidden rounded-2xl border bg-slate-950/75 text-left transition duration-200 hover:-translate-y-0.5 hover:border-border-accent/40 hover:shadow-lg hover:shadow-amber-950/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 active:cursor-grabbing ${
        dropTarget
          ? 'z-10 scale-[1.02] border-amber-300 bg-amber-400/10 shadow-lg shadow-amber-400/15 ring-2 ring-amber-300/60 motion-safe:animate-pulse'
          : 'border-slate-800'
      } ${
        dragging
          ? 'scale-95 rotate-1 cursor-grabbing border-dashed border-amber-400/70 opacity-40 shadow-inner'
          : ''
      } ${
        compact ? 'p-3' : 'p-4'
      }`}
      draggable
      onClick={onSelect}
      onDragEnd={onDragEnd}
      onDragOver={onDragOver}
      onDragStart={onDragStart}
      onDrop={onDrop}
      type="button"
    >
      {dropTarget && !dragging && (
        <span className="pointer-events-none absolute right-3 top-3 z-10 rounded-lg border border-amber-300/50 bg-slate-950/95 px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wide text-amber-200 shadow-lg shadow-black/30">
          Release to place
        </span>
      )}
      <div className="faction-banner relative -mx-4 -mt-4 mb-4 h-20 overflow-hidden border-b border-slate-800">
        {faction.imageUrl && !imageFailed ? (
          <img
            alt=""
            className="h-full w-full object-cover opacity-65 transition duration-300 group-hover:scale-105"
            onError={() => setImageFailed(true)}
            src={faction.imageUrl}
          />
        ) : (
          <div className="grid h-full place-items-center font-serif text-4xl text-amber-300/70">
            ✦
          </div>
        )}
        <span className="absolute bottom-2 right-3 rounded-full border border-slate-700/80 bg-slate-950/80 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.15em] text-slate-300">
          {faction.alignment || 'Unaligned'}
        </span>
      </div>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate font-serif text-lg text-amber-100">{faction.name}</h3>
          {showDescription && faction.description && (
            <p className="mt-1 line-clamp-2 min-h-10 text-xs leading-5 text-slate-500">
              {faction.description}
            </p>
          )}
        </div>
        <span className="rounded-lg border border-violet-400/15 bg-violet-400/5 px-2 py-1 text-[10px] font-semibold text-violet-300">
          {faction.influence} INF
        </span>
      </div>
      <div className="mt-4 space-y-3">
        <StatBar color="bg-emerald-500" label="Territory" value={faction.territory} />
        {showPower && <StatBar color="bg-violet-500" label="Power" value={faction.power} />}
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <span className="rounded-lg border border-border-accent/15 bg-amber-400/5 px-2.5 py-1.5 text-xs text-amber-200">
          Wealth <strong className="ml-1 tabular-nums">{faction.wealth}</strong>
        </span>
        <span className="rounded-lg border border-emerald-400/15 bg-emerald-400/5 px-2.5 py-1.5 text-xs text-emerald-200">
          Manpower <strong className="ml-1 tabular-nums">{faction.manpower}</strong>
        </span>
      </div>
    </button>
  );
}

function EventLog({
  entries,
  limit,
  children,
}: {
  entries: ChronicleEntry[];
  limit: number;
  children: React.ReactNode;
}) {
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
      <div className="flex-none space-y-3 border-b border-slate-800 p-4">
        {children}
      </div>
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

function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div
      className="fixed inset-0 z-30 grid place-items-center overflow-y-auto bg-black/70 p-4 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        aria-labelledby="modal-title"
        aria-modal="true"
        className="w-full max-w-lg rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-2xl shadow-black/50"
        role="dialog"
      >
        <div className="mb-5 flex items-center justify-between gap-4">
          <h2 className="font-serif text-xl text-amber-100" id="modal-title">
            {title}
          </h2>
          <button
            aria-label="Close dialog"
            className="rounded-lg px-2 py-1 text-slate-500 hover:bg-elevated hover:text-slate-100"
            onClick={onClose}
            type="button"
          >
            ✕
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}

export default function Dashboard({ navbarTarget, token }: DashboardProps) {
  const [worlds, setWorlds] = useState<WorldSnapshot['world'][]>([]);
  const [worldId, setWorldId] = useState('');
  const [snapshot, setSnapshot] = useState<WorldSnapshot | null>(null);
  const [factionOrders, setFactionOrders] = useState<Record<string, string[]>>({});
  const [draggingFactionId, setDraggingFactionId] = useState('');
  const [dropTargetFactionId, setDropTargetFactionId] = useState('');
  const [selectedFaction, setSelectedFaction] = useState<Faction | null>(null);
  const [modal, setModal] = useState<'world' | 'edit-world' | 'delete-world' | 'faction' | null>(null);
  const [loadingWorlds, setLoadingWorlds] = useState(true);
  const [loadingSnapshot, setLoadingSnapshot] = useState(false);
  const [busy, setBusy] = useState(false);
  const [simulationStatus, setSimulationStatus] = useState<SimulationStatus | null>(null);
  const [simulationStatusLoading, setSimulationStatusLoading] = useState(false);
  const [simulationBusy, setSimulationBusy] = useState(false);
  const [intervalMinutes, setIntervalMinutes] = useState('5');
  const [severity, setSeverity] = useState('3');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const preferences = useMemo(() => loadPreferences(), []);

  useEffect(() => {
    let active = true;
    setLoadingWorlds(true);
    api
      .listWorlds(token)
      .then((availableWorlds) => {
        if (!active) return;
        setWorlds(availableWorlds);
        setWorldId((current) =>
          availableWorlds.some((world) => world.id === current)
            ? current
            : (availableWorlds[0]?.id ?? ''),
        );
        setError('');
      })
      .catch((reason: unknown) => {
        if (!active) return;
        setError(
          reason instanceof Error ? reason.message : 'Could not load your worlds.',
        );
      })
      .finally(() => {
        if (active) setLoadingWorlds(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  const loadSnapshot = useCallback(async () => {
    if (!worldId) {
      setSnapshot(null);
      return;
    }
    setLoadingSnapshot(true);
    try {
      const current = await api.getWorld(worldId, token);
      setSnapshot(current);
      setError('');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not load this world.');
    } finally {
      setLoadingSnapshot(false);
    }
  }, [token, worldId, refreshKey]);

  useEffect(() => {
    void loadSnapshot();
  }, [loadSnapshot]);

  useEffect(() => {
    let active = true;
    setSimulationStatus(null);
    if (!worldId) {
      setSimulationStatusLoading(false);
      return () => {
        active = false;
      };
    }

    setSimulationStatusLoading(true);
    api
      .simulationStatus(worldId, token)
      .then((status) => {
        if (!active) return;
        setSimulationStatus(status);
        setIntervalMinutes(String(status.intervalMinutes));
        setSeverity(String(status.severity));
      })
      .catch((reason: unknown) => {
        if (active) {
          setError(
            reason instanceof Error ? reason.message : 'Could not load simulation status.',
          );
        }
      })
      .finally(() => {
        if (active) setSimulationStatusLoading(false);
      });

    return () => {
      active = false;
    };
  }, [token, worldId]);

  useEffect(() => {
    if (!worldId || !simulationStatus?.running) return;
    const timer = window.setInterval(() => {
      void api
        .getWorld(worldId, token)
        .then(setSnapshot)
        .catch((reason: unknown) => {
          setError(
            reason instanceof Error ? reason.message : 'Could not refresh the world chronicle.',
          );
        });
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [simulationStatus?.running, token, worldId]);

  const chronicle = useMemo(
    () => (snapshot ? makeChronicle(snapshot) : []),
    [snapshot],
  );
  const orderedFactions = useMemo(() => {
    if (!snapshot) return [];
    const factionIds = snapshot.factions.map((faction) => faction.id);
    const order = factionOrders[worldId] ?? readFactionOrder(worldId);
    const reconciledOrder = reconcileFactionOrder(order, factionIds);
    const factionsById = new Map(snapshot.factions.map((faction) => [faction.id, faction]));
    return reconciledOrder
      .map((id) => factionsById.get(id))
      .filter((faction): faction is Faction => faction !== undefined);
  }, [factionOrders, snapshot, worldId]);

  useEffect(() => {
    if (!snapshot || snapshot.world.id !== worldId) return;
    const factionIds = snapshot.factions.map((faction) => faction.id);
    const savedOrder = factionOrders[worldId] ?? readFactionOrder(worldId);
    const nextOrder = reconcileFactionOrder(savedOrder, factionIds);
    const alreadyKnown = factionOrders[worldId];
    if (
      alreadyKnown &&
      alreadyKnown.length === nextOrder.length &&
      alreadyKnown.every((id, index) => id === nextOrder[index])
    ) {
      return;
    }

    setFactionOrders((current) => ({ ...current, [worldId]: nextOrder }));
    if (!saveFactionOrder(worldId, nextOrder)) {
      setError('Faction order could not be saved in this browser.');
    }
  }, [factionOrders, snapshot, worldId]);

  function reorderFaction(sourceId: string, targetId: string) {
    if (!worldId) return;
    const currentOrder = orderedFactions.map((faction) => faction.id);
    const nextOrder = moveFaction(currentOrder, sourceId, targetId);
    if (nextOrder === currentOrder) return;
    setFactionOrders((current) => ({ ...current, [worldId]: nextOrder }));
    if (!saveFactionOrder(worldId, nextOrder)) {
      setError('Faction order could not be saved in this browser.');
    }
  }

  async function createWorld(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      const world = await api.createWorld(
        String(form.get('name')).trim(),
        String(form.get('description')).trim(),
        token,
      );
      setWorlds((current) => [world, ...current]);
      setSnapshot(null);
      setLoadingSnapshot(true);
      setWorldId(world.id);
      setModal(null);
      setNotice('Your world is ready. Add a faction to begin its chronicle.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not create the world.');
    } finally {
      setBusy(false);
    }
  }

  async function updateWorld(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!worldId) return;
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      const updatedWorld = await api.updateWorld(
        worldId,
        String(form.get('name')).trim(),
        String(form.get('description')).trim(),
        token,
      );
      setWorlds((current) =>
        current.map((world) => (world.id === updatedWorld.id ? updatedWorld : world)),
      );
      setSnapshot((current) => current ? { ...current, world: updatedWorld } : current);
      setModal(null);
      setNotice('World details updated.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not update this world.');
    } finally {
      setBusy(false);
    }
  }

  async function deleteWorld() {
    if (!worldId) return;
    const deletedWorldId = worldId;
    setBusy(true);
    setError('');
    try {
      await api.deleteWorld(deletedWorldId, token);
      const remainingWorlds = worlds.filter((world) => world.id !== deletedWorldId);
      setWorlds(remainingWorlds);
      setWorldId(remainingWorlds[0]?.id ?? '');
      setSnapshot(null);
      setLoadingSnapshot(remainingWorlds.length > 0);
      setSimulationStatus(null);
      setModal(null);
      setNotice('World and its factions and chronicle were deleted.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not delete this world.');
    } finally {
      setBusy(false);
    }
  }

  async function createFaction(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!worldId) return;
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      await api.createFaction(
        worldId,
        {
          name: String(form.get('name')).trim(),
          alignment: String(form.get('alignment')),
          power: 50,
          wealth: 50,
          manpower: 50,
          influence: 50,
          territory: 10,
          description: String(form.get('description')).trim(),
          imageUrl: String(form.get('imageUrl')).trim(),
        },
        token,
      );
      setModal(null);
      setNotice('Faction added to the world.');
      setRefreshKey((key) => key + 1);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not create the faction.');
    } finally {
      setBusy(false);
    }
  }

  async function triggerTurn() {
    if (!worldId) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await api.simulate(worldId, token);
      setNotice('A new turn has been recorded in the chronicle.');
      setRefreshKey((key) => key + 1);
    } catch (reason) {
      setError(reason instanceof ApiError || reason instanceof Error
        ? reason.message
        : 'Could not simulate a turn.');
    } finally {
      setBusy(false);
    }
  }

  async function startPeriodicSimulation() {
    if (!worldId) return;
    const interval = Number(intervalMinutes);
    const impact = Number(severity);
    if (!Number.isInteger(interval) || interval < 1 || interval > 1440) {
      setError('Choose an interval from 1 to 1440 minutes.');
      return;
    }
    if (!Number.isInteger(impact) || impact < 1 || impact > 5) {
      setError('Choose a severity from 1 to 5.');
      return;
    }

    setSimulationBusy(true);
    setError('');
    setNotice('');
    try {
      const status = await api.startSimulation(worldId, interval, impact, token);
      setSimulationStatus(status);
      setIntervalMinutes(String(status.intervalMinutes));
      setSeverity(String(status.severity));
      setNotice(`Periodic simulation started. The first turn runs in ${status.intervalMinutes} minute${status.intervalMinutes === 1 ? '' : 's'}.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not start periodic simulation.');
    } finally {
      setSimulationBusy(false);
    }
  }

  async function stopPeriodicSimulation() {
    if (!worldId) return;
    setSimulationBusy(true);
    setError('');
    setNotice('');
    try {
      const status = await api.stopSimulation(worldId, token);
      setSimulationStatus(status);
      setNotice('Periodic simulation stopped. A turn already in progress may still finish.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not stop periodic simulation.');
    } finally {
      setSimulationBusy(false);
    }
  }

  const factionEvents = selectedFaction && snapshot
    ? snapshot.events.filter(
        (event) =>
          event.targetFactionId === selectedFaction.id ||
          event.secondTargetFactionId === selectedFaction.id ||
          (!event.targetFactionId && !event.secondTargetFactionId),
      )
    : [];

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      {navbarTarget &&
        createPortal(
          <div className="flex w-full min-w-0 items-center justify-center gap-2 md:w-auto">
            {worlds.length > 0 ? (
              <select
                aria-label="Active world"
                className="min-w-0 max-w-[min(60vw,20rem)] rounded-lg border border-slate-700 bg-slate-950/70 px-3 py-2 font-serif text-sm text-amber-100 outline-none focus:border-border-accent sm:text-base"
                onChange={(event) => {
                  setWorldId(event.target.value);
                  setSnapshot(null);
                  setLoadingSnapshot(true);
                  setModal(null);
                  setNotice('');
                }}
                value={worldId}
              >
                {worlds.map((world) => (
                  <option className="bg-slate-900" key={world.id} value={world.id}>
                    {world.name}
                  </option>
                ))}
              </select>
            ) : (
              <span className="min-w-0 truncate font-serif text-sm text-amber-100">
                Your first realm
              </span>
            )}
            <button
              className="shrink-0 rounded-xl border border-slate-700 bg-slate-950/60 px-3 py-2 text-xs font-semibold text-slate-300 transition hover:border-slate-500 hover:text-slate-100"
              onClick={() => setModal('world')}
              type="button"
            >
              + New world
            </button>
          </div>,
          navbarTarget,
        )}
      <section className={`${panelClass} flex flex-none flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5`}>
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-serif text-xl text-amber-100 sm:text-2xl">
            {snapshot?.world.name || 'Your first realm'}
          </h1>
          <p className="mt-1 line-clamp-1 text-xs text-slate-500">
            {snapshot?.world.description || 'A new chronicle is waiting to be written.'}
          </p>
        </div>
        {snapshot?.world.id === worldId && (
          <div className="flex shrink-0 items-center gap-2">
            <button
              className="rounded-lg border border-slate-700 bg-slate-950/60 px-3 py-2 text-xs font-semibold text-slate-300 transition hover:border-border-accent/50 hover:text-amber-100 disabled:opacity-50"
              disabled={busy}
              onClick={() => setModal('edit-world')}
              type="button"
            >
              Edit world
            </button>
            <button
              className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-200 transition hover:bg-rose-500/20 disabled:opacity-50"
              disabled={busy}
              onClick={() => setModal('delete-world')}
              type="button"
            >
              Delete
            </button>
          </div>
        )}
      </section>

      {error && (
        <div
          className="flex flex-none items-center justify-between gap-3 rounded-xl border border-rose-500/25 bg-rose-500/10 px-4 py-2.5 text-sm text-rose-200"
          role="alert"
        >
          <span>{error}</span>
          <button
            className="text-xs underline decoration-rose-300/40 underline-offset-2"
            onClick={() => setError('')}
            type="button"
          >
            Dismiss
          </button>
        </div>
      )}
      {notice && (
        <div
          className="flex flex-none items-center justify-between gap-3 rounded-xl border border-emerald-500/20 bg-emerald-500/5 px-4 py-2.5 text-sm text-emerald-200"
          role="status"
        >
          <span>{notice}</span>
          <button
            className="text-xs text-emerald-300/70 hover:text-emerald-200"
            onClick={() => setNotice('')}
            type="button"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="grid min-h-0 flex-1 grid-cols-1 grid-rows-[minmax(0,1.15fr)_minmax(0,0.85fr)] gap-3 overflow-hidden lg:grid-cols-[minmax(0,1.8fr)_minmax(18rem,0.88fr)] lg:grid-rows-1">
        <section className={`${panelClass} flex min-h-0 flex-col`}>
          <header className="flex flex-none items-center justify-between border-b border-slate-800 px-5 py-4">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-emerald-300">
                Realm powers
              </p>
              <h2 className="mt-1 font-serif text-lg text-slate-100">Factions</h2>
            </div>
            <div className="flex items-center gap-2">
              <button
                className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/15 disabled:cursor-not-allowed disabled:opacity-50"
                disabled={!worldId}
                onClick={() => setModal('faction')}
                type="button"
              >
                + Add faction
              </button>
              <span className="hidden text-[10px] text-slate-500 sm:inline">
                Drag onto another faction to swap places
              </span>
              <span className="rounded-full border border-slate-700 bg-slate-950/70 px-2.5 py-1 text-xs tabular-nums text-slate-400">
                {orderedFactions.length}
              </span>
            </div>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto p-4">
            {loadingWorlds || loadingSnapshot ? (
              <div className="grid h-full min-h-36 place-items-center text-sm text-slate-500">
                Loading world…
              </div>
            ) : !snapshot ? (
              <div className="grid h-full min-h-36 place-items-center rounded-xl border border-dashed border-slate-800 px-6 text-center">
                <div>
                  <p className="font-serif text-lg text-slate-200">No worlds yet</p>
                  <p className="mt-2 text-sm text-slate-500">
                    Create a world to gather factions and begin its chronicle.
                  </p>
                  <button
                    className="mt-4 rounded-lg bg-accent-primary px-4 py-2 text-xs font-bold text-on-accent"
                    onClick={() => setModal('world')}
                    type="button"
                  >
                    Create your first world
                  </button>
                </div>
              </div>
            ) : snapshot.factions.length === 0 ? (
              <div className="grid h-full min-h-36 place-items-center rounded-xl border border-dashed border-slate-800 px-6 text-center">
                <div>
                  <p className="font-serif text-lg text-slate-200">A quiet beginning</p>
                  <p className="mt-2 text-sm text-slate-500">
                    Add your first faction before simulating a turn.
                  </p>
                  <button
                    className="mt-4 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-xs font-semibold text-emerald-200"
                    onClick={() => setModal('faction')}
                    type="button"
                  >
                    Add a faction
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 2xl:grid-cols-3">
                {orderedFactions.map((faction) => (
                  <FactionCard
                    compact={preferences.cardDensity === 'compact'}
                    dragging={draggingFactionId === faction.id}
                    dropTarget={dropTargetFactionId === faction.id}
                    faction={faction}
                    key={faction.id}
                    onDragEnd={() => {
                      setDraggingFactionId('');
                      setDropTargetFactionId('');
                    }}
                    onDragOver={(event) => {
                      event.preventDefault();
                      event.dataTransfer.dropEffect = 'move';
                      setDropTargetFactionId(faction.id);
                    }}
                    onDragStart={(event) => {
                      event.dataTransfer.effectAllowed = 'move';
                      event.dataTransfer.setData('text/plain', faction.id);
                      setDraggingFactionId(faction.id);
                    }}
                    onDrop={(event) => {
                      event.preventDefault();
                      const sourceId = event.dataTransfer.getData('text/plain') || draggingFactionId;
                      reorderFaction(sourceId, faction.id);
                      setDropTargetFactionId('');
                    }}
                    onSelect={() => setSelectedFaction(faction)}
                    showDescription={preferences.showFactionDescriptions}
                    showPower={preferences.showPower}
                  />
                ))}
              </div>
            )}
          </div>
        </section>

        <EventLog entries={chronicle} limit={preferences.eventLimit}>
          <button
            className="w-full rounded-xl bg-accent-primary px-3.5 py-2.5 text-xs font-bold text-on-accent shadow-md shadow-amber-950/20 transition hover:bg-accent-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
            disabled={!worldId || busy || (snapshot?.factions.length ?? 0) === 0}
            onClick={() => void triggerTurn()}
            type="button"
          >
            {busy ? 'Working…' : 'Trigger random turn'}
          </button>
          <section
            aria-label="Periodic simulation controls"
            className="rounded-xl border border-slate-800 bg-slate-950/45 p-3"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="font-serif text-sm text-violet-100">Periodic simulation</p>
              <span
                className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                  simulationStatus?.running
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                    : 'border-slate-700 bg-slate-950/60 text-slate-400'
                }`}
                role="status"
              >
                {simulationStatusLoading ? 'Checking' : simulationStatus?.running ? 'Running' : 'Stopped'}
              </span>
            </div>
            <p className="mt-1 text-[11px] text-slate-500">
              {simulationStatus?.lastError ?? (
                snapshot?.factions.length
                  ? 'Events appear in the chronicle automatically.'
                  : 'Add a faction before starting event generation.'
              )}
            </p>
            <div className="mt-3 flex flex-wrap items-end gap-2">
              <label className="text-[11px] text-slate-400">
                Every
                <input
                  aria-label="Simulation interval in minutes"
                  className="ml-1 w-16 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-slate-100 outline-none focus:border-violet-400 disabled:opacity-50"
                  disabled={simulationBusy || simulationStatus?.running}
                  max={1440}
                  min={1}
                  onChange={(event) => setIntervalMinutes(event.target.value)}
                  type="number"
                  value={intervalMinutes}
                />
                <span className="ml-1">min</span>
              </label>
              <label className="text-[11px] text-slate-400">
                Severity
                <select
                  aria-label="Simulation severity"
                  className="ml-1 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-slate-100 outline-none focus:border-violet-400 disabled:opacity-50"
                  disabled={simulationBusy || simulationStatus?.running}
                  onChange={(event) => setSeverity(event.target.value)}
                  value={severity}
                >
                  {[1, 2, 3, 4, 5].map((level) => (
                    <option className="bg-slate-900" key={level} value={level}>
                      {level}
                    </option>
                  ))}
                </select>
              </label>
              {simulationStatus?.running ? (
                <button
                  className="rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-200 transition hover:bg-rose-500/20 disabled:opacity-50"
                  disabled={simulationBusy || simulationStatusLoading}
                  onClick={() => void stopPeriodicSimulation()}
                  type="button"
                >
                  {simulationBusy ? 'Stopping…' : 'Stop'}
                </button>
              ) : (
                <button
                  className="rounded-lg border border-violet-400/30 bg-violet-500/15 px-3 py-2 text-xs font-semibold text-violet-100 transition hover:bg-violet-500/25 disabled:cursor-not-allowed disabled:opacity-50"
                  disabled={
                    simulationBusy ||
                    simulationStatusLoading ||
                    !worldId ||
                    (snapshot?.factions.length ?? 0) === 0
                  }
                  onClick={() => void startPeriodicSimulation()}
                  type="button"
                >
                  {simulationBusy ? 'Starting…' : 'Start'}
                </button>
              )}
            </div>
          </section>
        </EventLog>
      </div>

      {modal === 'world' && (
        <Modal onClose={() => setModal(null)} title="Create a world">
          <form className="space-y-4" onSubmit={(event) => void createWorld(event)}>
            <label className="block text-sm text-slate-300">
              World name
              <input
                autoFocus
                className={inputClass}
                maxLength={120}
                name="name"
                placeholder="The Ashen Marches"
                required
              />
            </label>
            <label className="block text-sm text-slate-300">
              Description
              <textarea
                className={`${inputClass} min-h-24 resize-y`}
                maxLength={1000}
                name="description"
                placeholder="A short introduction to this realm…"
              />
            </label>
            <button
              className="w-full rounded-xl bg-accent-primary px-4 py-3 text-sm font-bold text-on-accent disabled:opacity-60"
              disabled={busy}
              type="submit"
            >
              {busy ? 'Creating…' : 'Create world'}
            </button>
          </form>
        </Modal>
      )}

      {modal === 'edit-world' && snapshot?.world.id === worldId && (
        <Modal onClose={() => setModal(null)} title="Edit world">
          <form className="space-y-4" onSubmit={(event) => void updateWorld(event)}>
            <label className="block text-sm text-slate-300">
              World name
              <input
                autoFocus
                className={inputClass}
                maxLength={120}
                name="name"
                required
                defaultValue={snapshot.world.name}
              />
            </label>
            <label className="block text-sm text-slate-300">
              Description
              <textarea
                className={`${inputClass} min-h-24 resize-y`}
                maxLength={1000}
                name="description"
                defaultValue={snapshot.world.description ?? ''}
              />
            </label>
            <button
              className="w-full rounded-xl bg-accent-primary px-4 py-3 text-sm font-bold text-on-accent disabled:opacity-60"
              disabled={busy}
              type="submit"
            >
              {busy ? 'Saving…' : 'Save changes'}
            </button>
          </form>
        </Modal>
      )}

      {modal === 'delete-world' && snapshot?.world.id === worldId && (
        <Modal onClose={() => setModal(null)} title="Delete this world?">
          <div className="space-y-5">
            <p className="text-sm leading-6 text-slate-300">
              This permanently deletes <strong className="text-slate-100">{snapshot.world.name}</strong>,
              all its factions, events, and chronicle entries. This cannot be undone.
            </p>
            <div className="flex justify-end gap-3">
              <button
                className="rounded-lg border border-slate-700 px-4 py-2.5 text-sm font-semibold text-slate-300 hover:bg-elevated"
                disabled={busy}
                onClick={() => setModal(null)}
                type="button"
              >
                Cancel
              </button>
              <button
                className="rounded-lg border border-rose-500/40 bg-rose-500/15 px-4 py-2.5 text-sm font-bold text-rose-200 hover:bg-rose-500/25 disabled:opacity-60"
                disabled={busy}
                onClick={() => void deleteWorld()}
                type="button"
              >
                {busy ? 'Deleting…' : 'Delete world'}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {modal === 'faction' && (
        <Modal onClose={() => setModal(null)} title="Add a faction">
          <form className="space-y-4" onSubmit={(event) => void createFaction(event)}>
            <label className="block text-sm text-slate-300">
              Faction name
              <input
                autoFocus
                className={inputClass}
                maxLength={120}
                name="name"
                placeholder="House Veyr"
                required
              />
            </label>
            <label className="block text-sm text-slate-300">
              Alignment
              <select className={inputClass} defaultValue="Neutral" name="alignment">
                <option className="bg-slate-900">Neutral</option>
                <option className="bg-slate-900">Order</option>
                <option className="bg-slate-900">Rebel</option>
                <option className="bg-slate-900">Arcane</option>
              </select>
            </label>
            <label className="block text-sm text-slate-300">
              Crest image URL <span className="text-slate-600">(optional)</span>
              <input className={inputClass} maxLength={500} name="imageUrl" type="url" />
            </label>
            <label className="block text-sm text-slate-300">
              Lore
              <textarea
                className={`${inputClass} min-h-20 resize-y`}
                maxLength={1000}
                name="description"
                placeholder="What should the world remember about them?"
              />
            </label>
            <p className="text-xs leading-5 text-slate-500">
              New factions begin with balanced core stats. You can shape them through world
              events.
            </p>
            <button
              className="w-full rounded-xl bg-emerald-500 px-4 py-3 text-sm font-bold text-on-accent disabled:opacity-60"
              disabled={busy}
              type="submit"
            >
              {busy ? 'Adding…' : 'Add faction'}
            </button>
          </form>
        </Modal>
      )}

      {selectedFaction && (
        <Modal onClose={() => setSelectedFaction(null)} title={selectedFaction.name}>
          <div className="space-y-5">
            <div className="flex flex-wrap gap-2">
              <span className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-300">
                {selectedFaction.alignment || 'Unaligned'}
              </span>
              <span className="rounded-lg border border-border-accent/15 bg-amber-400/5 px-3 py-2 text-xs text-amber-200">
                Wealth {selectedFaction.wealth}
              </span>
              <span className="rounded-lg border border-emerald-400/15 bg-emerald-400/5 px-3 py-2 text-xs text-emerald-200">
                Manpower {selectedFaction.manpower}
              </span>
              <span className="rounded-lg border border-violet-400/15 bg-violet-400/5 px-3 py-2 text-xs text-violet-200">
                Influence {selectedFaction.influence}
              </span>
            </div>
            <div className="space-y-3">
              <StatBar color="bg-emerald-500" label="Territory" value={selectedFaction.territory} />
              <StatBar color="bg-violet-500" label="Power" value={selectedFaction.power} />
            </div>
            <p className="text-sm leading-6 text-slate-400">
              {selectedFaction.description || 'No lore has been recorded for this faction yet.'}
            </p>
            <div>
              <h3 className="mb-3 text-xs font-bold uppercase tracking-[0.15em] text-slate-500">
                Events affecting this faction
              </h3>
              <div className="max-h-48 space-y-2 overflow-y-auto">
                {factionEvents.length === 0 ? (
                  <p className="text-sm text-slate-500">No related events yet.</p>
                ) : (
                  factionEvents.map((event) => (
                    <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3" key={event.id}>
                      <p className="text-sm font-medium text-slate-200">{event.title}</p>
                      <p className="mt-1 text-xs text-slate-600">{formatTime(event.occurredAt)}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
