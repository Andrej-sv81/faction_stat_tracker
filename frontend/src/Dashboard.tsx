import {
  FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ChangeEvent,
  type DragEvent,
} from 'react';
import { createPortal } from 'react-dom';
import {
  api,
  Faction,
  FactionCreateRequest,
  FactionUpdateRequest,
  SimulationLog,
  SimulationStatus,
  WorldEvent,
  WorldSnapshot,
} from './api';
import {
  isFactionEditDraftDirty,
  makeFactionEditDraft,
  type FactionEditDraft,
} from './factionEdit';
import { encodeFactionImage } from './factionImage';
import { moveFaction, reconcileFactionOrder } from './factionOrder';
import {
  compactFactionStatOptions,
  getCompactFactionStat,
  getFactionStats,
  isCompactFactionStat,
  type CompactFactionStat,
} from './factionStats';
import { loadPreferences, savePreferences, type Preferences } from './preferences';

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

const dndAlignments = [
  'Lawful Good',
  'Neutral Good',
  'Chaotic Good',
  'Lawful Neutral',
  'True Neutral',
  'Chaotic Neutral',
  'Lawful Evil',
  'Neutral Evil',
  'Chaotic Evil',
];

const panelClass =
  'rounded-2xl border border-slate-800/90 bg-slate-900/75 shadow-xl shadow-black/15 backdrop-blur-md';
const inputClass =
  'mt-2 w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-slate-100 outline-none transition placeholder:text-slate-600 focus:border-border-accent focus:ring-2 focus:ring-amber-400/15';
const randomFactionOption = 'RANDOM';

function reportDashboardError(message: string, reason?: unknown) {
  if (reason === undefined) {
    console.error(message);
  } else {
    console.error(message, reason);
  }
}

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
    { label: 'Arcane power', value: event.powerDelta },
    { label: 'Manpower', value: event.manpowerDelta },
    { label: 'Wealth', value: event.wealthDelta },
    { label: 'Political power', value: event.influenceDelta },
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

function FactionImage({
  imageUrl,
  token,
  className,
  fallbackClassName,
  bannerLayout = false,
}: {
  imageUrl: string | null;
  token: string;
  className: string;
  fallbackClassName: string;
  bannerLayout?: boolean;
}) {
  const [imageFailed, setImageFailed] = useState(false);
  const [imageSource, setImageSource] = useState(
    imageUrl?.startsWith('/api/faction-images/') ? '' : imageUrl ?? '',
  );

  useEffect(() => {
    let active = true;
    let objectUrl = '';
    setImageFailed(false);
    if (!imageUrl?.startsWith('/api/faction-images/')) {
      setImageSource(imageUrl ?? '');
      return () => {
        active = false;
      };
    }

    setImageSource('');
    api
      .factionImage(imageUrl, token)
      .then((image) => {
        objectUrl = URL.createObjectURL(image);
        if (active) setImageSource(objectUrl);
        else URL.revokeObjectURL(objectUrl);
      })
      .catch(() => {
        if (active) setImageFailed(true);
      });

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [imageUrl, token]);

  if (bannerLayout) {
    return (
      <div className={className}>
        {imageSource && !imageFailed ? (
          <>
            <img
              alt=""
              className="absolute inset-0 h-full w-full scale-110 object-cover opacity-30 blur-[1px]"
              onError={() => setImageFailed(true)}
              src={imageSource}
            />
            <div className="absolute inset-y-0 left-4 grid place-items-center">
              <div className="grid h-20 w-20 place-items-center overflow-hidden rounded-xl border border-amber-400/30 bg-slate-950/85 p-2 shadow-lg shadow-black/30">
                <img
                  alt=""
                  className="block h-14 w-14 max-h-full max-w-full object-contain"
                  onError={() => setImageFailed(true)}
                  src={imageSource}
                />
              </div>
            </div>
          </>
        ) : (
          <div className={fallbackClassName}>✦</div>
        )}
      </div>
    );
  }

  return imageSource && !imageFailed ? (
    <img alt="" className={className} onError={() => setImageFailed(true)} src={imageSource} />
  ) : (
    <div className={fallbackClassName}>✦</div>
  );
}

function FactionCard({
  faction,
  token,
  showDescription,
  compact,
  compactFactionStat,
  onSelect,
  dragging,
  dropTarget,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
}: {
  faction: Faction;
  token: string;
  showDescription: boolean;
  compact: boolean;
  compactFactionStat: CompactFactionStat;
  onSelect: () => void;
  dragging: boolean;
  dropTarget: boolean;
  onDragStart: (event: DragEvent<HTMLButtonElement>) => void;
  onDragOver: (event: DragEvent<HTMLButtonElement>) => void;
  onDrop: (event: DragEvent<HTMLButtonElement>) => void;
  onDragEnd: () => void;
}) {
  return (
    <button
      aria-label={faction.name}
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
      <div className="faction-banner relative -mx-4 -mt-4 mb-4 h-28 overflow-hidden border-b border-slate-800 bg-gradient-to-r from-slate-800 via-slate-900 to-slate-950">
        <FactionImage
          bannerLayout
          className="absolute inset-0 transition duration-300 group-hover:scale-[1.02]"
          fallbackClassName="grid h-full place-items-center font-serif text-4xl text-amber-300/70"
          imageUrl={faction.imageUrl}
          token={token}
        />
        <span className="absolute bottom-2 right-3 rounded-full border border-slate-700/80 bg-slate-950/80 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.15em] text-slate-300">
          {faction.alignment || 'True Neutral'}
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
      </div>
      <div className="mt-4 space-y-3">
        {(compact
          ? [getCompactFactionStat(faction, compactFactionStat)]
          : getFactionStats(faction)
        ).map((stat) => (
          <StatBar
            color={stat.color}
            key={stat.label}
            label={stat.label}
            value={stat.value}
          />
        ))}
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
  headerActions,
  wide = false,
  children,
}: {
  title: string;
  onClose: () => void;
  headerActions?: React.ReactNode;
  wide?: boolean;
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
        className={`max-h-[calc(100dvh-2rem)] w-full overflow-y-auto rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-2xl shadow-black/50 ${
          wide ? 'max-w-2xl' : 'max-w-lg'
        }`}
        role="dialog"
      >
        <div className="mb-5 flex items-center justify-between gap-4">
          <h2 className="font-serif text-xl text-amber-100" id="modal-title">
            {title}
          </h2>
          <div className="flex items-center gap-1">
            {headerActions}
            <button
              aria-label="Close dialog"
              className="rounded-lg px-2 py-1 text-slate-500 hover:bg-elevated hover:text-slate-100"
              onClick={onClose}
              type="button"
            >
              ✕
            </button>
          </div>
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
  const [factionEditDraft, setFactionEditDraft] = useState<FactionEditDraft | null>(null);
  const [factionEditMode, setFactionEditMode] = useState(false);
  const [factionEditSaving, setFactionEditSaving] = useState(false);
  const [factionEditImageProcessing, setFactionEditImageProcessing] = useState(false);
  const [factionEditImageError, setFactionEditImageError] = useState('');
  const [factionEditImagePreview, setFactionEditImagePreview] = useState('');
  const [modal, setModal] = useState<
    'world' | 'edit-world' | 'delete-world' | 'delete-faction' | 'faction' | null
  >(null);
  const [worldDeleteConfirmation, setWorldDeleteConfirmation] = useState('');
  const [factionDeleteConfirmation, setFactionDeleteConfirmation] = useState('');
  const [eventDeletingId, setEventDeletingId] = useState('');
  const [loadingWorlds, setLoadingWorlds] = useState(true);
  const [loadingSnapshot, setLoadingSnapshot] = useState(false);
  const [busy, setBusy] = useState(false);
  const [simulationStatus, setSimulationStatus] = useState<SimulationStatus | null>(null);
  const [simulationStatusLoading, setSimulationStatusLoading] = useState(false);
  const [simulationBusy, setSimulationBusy] = useState(false);
  const [eventCategories, setEventCategories] = useState<string[]>([]);
  const [eventCategory, setEventCategory] = useState('Random');
  const [eventFactionId, setEventFactionId] = useState(randomFactionOption);
  const [eventSecondFactionId, setEventSecondFactionId] = useState('');
  const [eventSeverity, setEventSeverity] = useState('1');
  const [factionImageMode, setFactionImageMode] = useState<'link' | 'upload'>('link');
  const [uploadedFactionImage, setUploadedFactionImage] = useState<Blob | null>(null);
  const [uploadedFactionImagePreview, setUploadedFactionImagePreview] = useState('');
  const [worldDescriptionLength, setWorldDescriptionLength] = useState(0);
  const [factionDescriptionLength, setFactionDescriptionLength] = useState(0);
  const [factionImageUploading, setFactionImageUploading] = useState(false);
  const [factionImageError, setFactionImageError] = useState('');
  const [intervalMinutes, setIntervalMinutes] = useState('5');
  const [simulationSeverity, setSimulationSeverity] = useState('1');
  const [refreshKey, setRefreshKey] = useState(0);
  const [preferences, setPreferences] = useState<Preferences>(loadPreferences);

  useEffect(() => {
    if (!uploadedFactionImage) {
      setUploadedFactionImagePreview('');
      return;
    }
    const previewUrl = URL.createObjectURL(uploadedFactionImage);
    setUploadedFactionImagePreview(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [uploadedFactionImage]);

  useEffect(() => {
    if (!factionEditDraft?.image) {
      setFactionEditImagePreview('');
      return;
    }
    const previewUrl = URL.createObjectURL(factionEditDraft.image);
    setFactionEditImagePreview(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [factionEditDraft?.image]);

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
      })
      .catch((reason: unknown) => {
        if (!active) return;
        reportDashboardError('Could not load your worlds.', reason);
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
      setSelectedFaction((selected) =>
        selected
          ? current.factions.find((faction) => faction.id === selected.id) ?? null
          : null,
      );
    } catch (reason) {
      reportDashboardError('Could not load this world.', reason);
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
        setSimulationSeverity(String(status.severity));
      })
      .catch((reason: unknown) => {
        if (active) {
          reportDashboardError('Could not load simulation status.', reason);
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
    let active = true;
    setEventCategories([]);
    setEventCategory('Random');
    setEventFactionId(randomFactionOption);
    setEventSecondFactionId('');
    if (!worldId) return () => {
      active = false;
    };

    api
      .eventCategories(worldId, token)
      .then((categories) => {
        if (active) setEventCategories(categories);
      })
      .catch((reason: unknown) => {
        if (active) reportDashboardError('Could not load event categories.', reason);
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
          reportDashboardError('Could not refresh the world chronicle.', reason);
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
      reportDashboardError('Faction order could not be saved in this browser.');
    }
  }, [factionOrders, snapshot, worldId]);

  function reorderFaction(sourceId: string, targetId: string) {
    if (!worldId) return;
    const currentOrder = orderedFactions.map((faction) => faction.id);
    const nextOrder = moveFaction(currentOrder, sourceId, targetId);
    if (nextOrder === currentOrder) return;
    setFactionOrders((current) => ({ ...current, [worldId]: nextOrder }));
    if (!saveFactionOrder(worldId, nextOrder)) {
      reportDashboardError('Faction order could not be saved in this browser.');
    }
  }

  function openWorldModal() {
    setWorldDescriptionLength(0);
    setModal('world');
  }

  function openEditWorldModal() {
    setWorldDescriptionLength(snapshot?.world.description?.length ?? 0);
    setModal('edit-world');
  }

  async function createWorld(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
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
      setWorldDescriptionLength(0);
    } catch (reason) {
      reportDashboardError('Could not create the world.', reason);
    } finally {
      setBusy(false);
    }
  }

  async function updateWorld(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!worldId) return;
    const form = new FormData(event.currentTarget);
    setBusy(true);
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
      setWorldDescriptionLength(0);
    } catch (reason) {
      reportDashboardError('Could not update this world.', reason);
    } finally {
      setBusy(false);
    }
  }

  async function deleteWorld() {
    if (
      !worldId ||
      !snapshot ||
      worldDeleteConfirmation.trim() !== snapshot.world.name
    ) {
      return;
    }
    const deletedWorldId = worldId;
    setBusy(true);
    try {
      await api.deleteWorld(deletedWorldId, token);
      const remainingWorlds = worlds.filter((world) => world.id !== deletedWorldId);
      setWorlds(remainingWorlds);
      setWorldId(remainingWorlds[0]?.id ?? '');
      setSnapshot(null);
      setLoadingSnapshot(remainingWorlds.length > 0);
      setSimulationStatus(null);
      setWorldDeleteConfirmation('');
      setModal(null);
    } catch (reason) {
      reportDashboardError('Could not delete this world.', reason);
    } finally {
      setBusy(false);
    }
  }

  async function deleteFaction() {
    if (
      !worldId ||
      !selectedFaction ||
      factionDeleteConfirmation.trim() !== selectedFaction.name
    ) {
      return;
    }
    const deletedFactionId = selectedFaction.id;
    setBusy(true);
    try {
      await api.deleteFaction(worldId, deletedFactionId, token);
      setSnapshot((current) =>
        current
          ? {
              ...current,
              factions: current.factions.filter((faction) => faction.id !== deletedFactionId),
            }
          : current,
      );
      setSelectedFaction(null);
      setFactionDeleteConfirmation('');
      setModal(null);
      setRefreshKey((key) => key + 1);
    } catch (reason) {
      reportDashboardError('Could not delete this faction.', reason);
    } finally {
      setBusy(false);
    }
  }

  async function deleteFactionHistoryEvent(eventId: string) {
    if (!worldId || !selectedFaction || eventDeletingId) return;
    setEventDeletingId(eventId);
    try {
      await api.deleteEvent(worldId, eventId, token);
      setRefreshKey((key) => key + 1);
    } catch (reason) {
      reportDashboardError('Could not delete this event.', reason);
    } finally {
      setEventDeletingId('');
    }
  }

  function openFactionModal() {
    setFactionImageMode('link');
    setUploadedFactionImage(null);
    setFactionDescriptionLength(0);
    setFactionImageUploading(false);
    setFactionImageError('');
    setModal('faction');
  }

  function beginFactionEdit() {
    if (!selectedFaction) return;
    setFactionEditDraft(makeFactionEditDraft(selectedFaction));
    setFactionEditImageError('');
    setFactionEditMode(true);
    setFactionDeleteConfirmation('');
  }

  function cancelFactionEdit() {
    setFactionEditDraft(null);
    setFactionEditImageError('');
    setFactionEditMode(false);
  }

  function updateFactionDraft<K extends keyof FactionEditDraft>(
    key: K,
    value: FactionEditDraft[K],
  ) {
    setFactionEditDraft((current) => current ? { ...current, [key]: value } : current);
  }

  function selectFactionEditImageMode(mode: FactionEditDraft['imageMode']) {
    if (!selectedFaction || factionEditDraft?.imageMode === mode) return;
    const hasStoredImage =
      selectedFaction.imageUrl?.startsWith('/api/faction-images/') ?? false;
    setFactionEditImageError('');
    setFactionEditDraft((current) =>
      current
        ? {
            ...current,
            imageMode: mode,
            image: mode === 'link' ? null : current.image,
            imageUrl: mode === 'link' && !hasStoredImage
              ? selectedFaction.imageUrl ?? ''
              : '',
            clearImage: mode === 'upload' ? false : current.clearImage,
          }
        : current,
    );
  }

  async function handleFactionEditImageChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    if (!file) return;
    setFactionEditImageError('');
    setFactionEditImageProcessing(true);
    try {
      const image = await encodeFactionImage(file);
      setFactionEditDraft((current) =>
        current ? { ...current, image, clearImage: false } : current,
      );
    } catch (reason) {
      setFactionEditImageError(
        reason instanceof Error ? reason.message : 'Could not prepare this image.',
      );
    } finally {
      setFactionEditImageProcessing(false);
    }
  }

  async function saveFactionEdits() {
    if (!worldId || !selectedFaction || !factionEditDraft) return;
    const draft = factionEditDraft;
    const hasStoredImage = selectedFaction.imageUrl?.startsWith('/api/faction-images/') ?? false;
    const faction: FactionUpdateRequest = {
      name: draft.name.trim(),
      alignment: draft.alignment,
      power: draft.power,
      wealth: draft.wealth,
      manpower: draft.manpower,
      influence: draft.influence,
      territory: draft.territory,
      description: draft.description.trim(),
      imageUrl: draft.clearImage
        ? ''
        : draft.imageMode === 'link' && (draft.imageUrl || !hasStoredImage)
          ? draft.imageUrl.trim()
          : selectedFaction.imageUrl ?? '',
      version: selectedFaction.version,
    };

    setFactionEditSaving(true);
    try {
      const updatedFaction = draft.image
        ? await api.updateFactionWithImage(
            worldId,
            selectedFaction.id,
            faction,
            draft.image,
            token,
          )
        : await api.updateFaction(worldId, selectedFaction.id, faction, token);
      setSnapshot((current) =>
        current
          ? {
              ...current,
              factions: current.factions.map((item) =>
                item.id === updatedFaction.id ? updatedFaction : item,
              ),
            }
          : current,
      );
      setSelectedFaction(updatedFaction);
      cancelFactionEdit();
    } catch (reason) {
      reportDashboardError('Could not save faction edits.', reason);
    } finally {
      setFactionEditSaving(false);
    }
  }

  function updateDashboardPreference<K extends 'cardDensity' | 'compactFactionStat'>(
    key: K,
    value: Preferences[K],
  ) {
    const updated = { ...preferences, [key]: value };
    setPreferences(updated);
    try {
      savePreferences(updated);
    } catch {
      reportDashboardError('Could not save dashboard display preferences in this browser.');
    }
  }

  async function handleFactionImageChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    if (!file) return;
    setUploadedFactionImage(null);
    setFactionImageError('');
    setFactionImageUploading(true);
    try {
      setUploadedFactionImage(await encodeFactionImage(file));
    } catch (reason) {
      setFactionImageError(
        reason instanceof Error ? reason.message : 'Could not prepare this image.',
      );
    } finally {
      setFactionImageUploading(false);
    }
  }

  async function createFaction(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!worldId || factionImageUploading) return;
    const form = new FormData(event.currentTarget);
    setBusy(true);
    try {
      const faction: FactionCreateRequest = {
        name: String(form.get('name')).trim(),
        alignment: String(form.get('alignment')),
        power: 50,
        wealth: 50,
        manpower: 50,
        influence: 50,
        territory: 10,
        description: String(form.get('description')).trim(),
        imageUrl: '',
      };
      if (factionImageMode === 'upload' && uploadedFactionImage) {
        await api.createFactionWithImage(worldId, faction, uploadedFactionImage, token);
      } else {
        await api.createFaction(
          worldId,
          {
            ...faction,
            imageUrl:
              factionImageMode === 'link'
                ? String(form.get('imageUrl') ?? '').trim()
                : '',
          },
          token,
        );
      }
      setModal(null);
      setUploadedFactionImage(null);
      setFactionDescriptionLength(0);
      setRefreshKey((key) => key + 1);
    } catch (reason) {
      reportDashboardError('Could not create the faction.', reason);
    } finally {
      setBusy(false);
    }
  }

  async function triggerEvent() {
    if (!worldId || !snapshot) return;
    setBusy(true);
    try {
      await api.triggerEvent(
        worldId,
        {
          category: eventCategory,
          targetFactionId:
            eventFactionId === randomFactionOption ? null : eventFactionId,
          secondTargetFactionId:
            eventSecondFactionId === randomFactionOption
              ? randomFactionOption
              : eventSecondFactionId || null,
          severity: Number(eventSeverity),
        },
        token,
      );
      setRefreshKey((key) => key + 1);
    } catch (reason) {
      reportDashboardError('Could not trigger an event.', reason);
    } finally {
      setBusy(false);
    }
  }

  async function startPeriodicSimulation() {
    if (!worldId) return;
    const interval = Number(intervalMinutes);
    if (!Number.isInteger(interval) || interval < 1 || interval > 1440) {
      reportDashboardError('Choose an interval from 1 to 1440 minutes.');
      return;
    }
    const severity = Number(simulationSeverity);
    if (severity !== 0.5 && (!Number.isInteger(severity) || severity < 1 || severity > 5)) {
      reportDashboardError('Choose a severity of 0.5 or a whole number from 1 to 5.');
      return;
    }

    setSimulationBusy(true);
    try {
      const status = await api.startSimulation(worldId, interval, severity, token);
      setSimulationStatus(status);
      setIntervalMinutes(String(status.intervalMinutes));
      setSimulationSeverity(String(status.severity));
      setRefreshKey((key) => key + 1);
    } catch (reason) {
      reportDashboardError('Could not start periodic simulation.', reason);
    } finally {
      setSimulationBusy(false);
    }
  }

  async function stopPeriodicSimulation() {
    if (!worldId) return;
    setSimulationBusy(true);
    try {
      const status = await api.stopSimulation(worldId, token);
      setSimulationStatus(status);
    } catch (reason) {
      reportDashboardError('Could not stop periodic simulation.', reason);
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
                className="h-10 min-w-0 max-w-[min(60vw,20rem)] rounded-lg border border-slate-700 bg-slate-950/70 px-3 font-serif text-sm text-amber-100 outline-none focus:border-border-accent sm:text-base"
                onChange={(event) => {
                  setWorldId(event.target.value);
                  setSnapshot(null);
                  setSelectedFaction(null);
                  setWorldDeleteConfirmation('');
                  setFactionDeleteConfirmation('');
                  setLoadingSnapshot(true);
                  setModal(null);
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
              <span className="flex h-10 min-w-0 items-center truncate font-serif text-sm text-amber-100">
                Your first realm
              </span>
            )}
            <button
              className="inline-flex h-10 shrink-0 items-center rounded-xl border border-slate-700 bg-slate-950/60 px-3 text-xs font-semibold text-slate-300 transition hover:border-slate-500 hover:text-slate-100"
              onClick={openWorldModal}
              type="button"
            >
              + New world
            </button>
          </div>,
          navbarTarget,
        )}
      <section
        className={`${panelClass} grid flex-none grid-cols-1 items-center gap-3 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:px-5`}
      >
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-serif text-xl text-amber-100 sm:text-2xl">
            {snapshot?.world.name || 'Your first realm'}
          </h1>
          <p className="mt-1 line-clamp-1 text-xs text-slate-500">
            {snapshot?.world.description || 'A new chronicle is waiting to be written.'}
          </p>
        </div>
        {snapshot?.world.id === worldId && (
          <div className="flex items-center gap-2 sm:col-start-2 sm:row-start-1 sm:justify-self-end">
            <button
              className="rounded-lg border border-slate-700 bg-slate-950/60 px-3 py-2 text-xs font-semibold text-slate-300 transition hover:border-border-accent/50 hover:text-amber-100 disabled:opacity-50"
              disabled={busy}
              onClick={openEditWorldModal}
              type="button"
            >
              Edit world
            </button>
            <button
              className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-200 transition hover:bg-rose-500/20 disabled:opacity-50"
              disabled={busy}
              onClick={() => {
                setWorldDeleteConfirmation('');
                setModal('delete-world');
              }}
              type="button"
            >
              Delete
            </button>
          </div>
        )}
      </section>

      <div className="grid min-h-0 flex-1 grid-cols-1 grid-rows-[minmax(0,1.15fr)_minmax(0,0.85fr)] gap-3 overflow-hidden lg:grid-cols-[minmax(0,1.8fr)_minmax(18rem,0.88fr)] lg:grid-rows-1">
        <section className={`${panelClass} flex min-h-0 flex-col`}>
          <header className="flex flex-none flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-5 py-4">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-emerald-300">
                Realm powers
              </p>
              <h2 className="mt-1 font-serif text-lg text-slate-100">Factions</h2>
            </div>
            <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
              <select
                aria-label="Compact card stat"
                className="h-9 w-36 min-w-0 rounded-lg border border-slate-700 bg-slate-950/70 px-2 text-xs text-slate-200 outline-none focus:border-border-accent disabled:cursor-not-allowed disabled:opacity-50"
                disabled={preferences.cardDensity !== 'compact'}
                onChange={(event) => {
                  if (isCompactFactionStat(event.target.value)) {
                    updateDashboardPreference('compactFactionStat', event.target.value);
                  }
                }}
                value={preferences.compactFactionStat}
              >
                {compactFactionStatOptions.map(({ label, value }) => (
                  <option className="bg-slate-900" key={value} value={value}>
                    {value === 'highest' ? `${label} (default)` : label}
                  </option>
                ))}
              </select>
              <button
                aria-label={`Switch to ${
                  preferences.cardDensity === 'compact' ? 'comfortable' : 'compact'
                } faction cards`}
                aria-pressed={preferences.cardDensity === 'compact'}
                className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-slate-700 bg-slate-950/60 text-slate-300 transition hover:border-border-accent/50 hover:text-amber-100"
                onClick={() =>
                  updateDashboardPreference(
                    'cardDensity',
                    preferences.cardDensity === 'compact' ? 'comfortable' : 'compact',
                  )
                }
                title={`Current card layout: ${preferences.cardDensity}`}
                type="button"
              >
                {preferences.cardDensity === 'compact' ? (
                  <svg aria-hidden="true" className="h-4 w-4" fill="none" viewBox="0 0 24 24">
                    <path
                      d="M5 6h14M5 12h14M5 18h14"
                      stroke="currentColor"
                      strokeLinecap="round"
                      strokeWidth="1.8"
                    />
                  </svg>
                ) : (
                  <svg aria-hidden="true" className="h-4 w-4" fill="none" viewBox="0 0 24 24">
                    <rect
                      height="6"
                      rx="1"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      width="6"
                      x="4"
                      y="4"
                    />
                    <rect
                      height="6"
                      rx="1"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      width="6"
                      x="14"
                      y="4"
                    />
                    <rect
                      height="6"
                      rx="1"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      width="6"
                      x="4"
                      y="14"
                    />
                    <rect
                      height="6"
                      rx="1"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      width="6"
                      x="14"
                      y="14"
                    />
                  </svg>
                )}
              </button>
              <button
                className="inline-flex h-9 items-center rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/15 disabled:cursor-not-allowed disabled:opacity-50"
                disabled={!worldId}
                onClick={openFactionModal}
                type="button"
              >
                + Add faction
              </button>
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
                    onClick={openWorldModal}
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
                    onClick={openFactionModal}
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
                    compactFactionStat={preferences.compactFactionStat}
                    dragging={draggingFactionId === faction.id}
                    dropTarget={dropTargetFactionId === faction.id}
                    faction={faction}
                    key={faction.id}
                    token={token}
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
                    onSelect={() => {
                      setFactionDeleteConfirmation('');
                      setSelectedFaction(faction);
                    }}
                    showDescription={preferences.showFactionDescriptions}

                  />
                ))}
              </div>
            )}
          </div>
        </section>

        <EventLog entries={chronicle} limit={preferences.eventLimit}>
          <form
            aria-label="Trigger an event"
            className="space-y-2 rounded-xl border border-amber-500/20 bg-slate-950/45 p-3"
            onSubmit={(event) => {
              event.preventDefault();
              void triggerEvent();
            }}
          >
            <details className="group rounded-lg border border-slate-800 bg-slate-900/50">
              <summary className="cursor-pointer px-3 py-2 text-xs font-semibold text-slate-300 marker:text-amber-400">
                Event options
                <span className="ml-2 font-normal text-slate-500">
                  {eventCategory === 'Random' ? 'Random category' : eventCategory}
                  {' · '}
                  {eventSecondFactionId ? '2 factions' : '1 faction'}
                  {' · '}
                  {'Severity ×'}{eventSeverity}
                </span>
              </summary>
              <div className="grid gap-2 border-t border-slate-800 p-3">
                <label className="block text-[11px] font-medium text-slate-400">
                  Event category
                  <select
                    aria-label="Event category"
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-slate-100 outline-none focus:border-amber-400 disabled:opacity-50"
                    disabled={!eventCategories.length || busy}
                    onChange={(event) => setEventCategory(event.target.value)}
                    value={eventCategory}
                  >
                    <option className="bg-slate-900" value="Random">Random category</option>
                    {eventCategories.map((category) => (
                      <option className="bg-slate-900" key={category} value={category}>
                        {category}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-[11px] font-medium text-slate-400">
                  First faction
                  <select
                    aria-label="First faction"
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-slate-100 outline-none focus:border-amber-400 disabled:opacity-50"
                    disabled={!snapshot?.factions.length || busy}
                    onChange={(event) => {
                      setEventFactionId(event.target.value);
                      if (event.target.value === eventSecondFactionId) setEventSecondFactionId('');
                    }}
                    value={eventFactionId}
                  >
                    <option className="bg-slate-900" value={randomFactionOption}>Random faction</option>
                    {snapshot?.factions.map((faction) => (
                      <option className="bg-slate-900" key={faction.id} value={faction.id}>
                        {faction.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-[11px] font-medium text-slate-400">
                  Second faction (optional)
                  <select
                    aria-label="Second faction"
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-slate-100 outline-none focus:border-amber-400 disabled:opacity-50"
                    disabled={(snapshot?.factions.length ?? 0) < 2 || busy}
                    onChange={(event) => setEventSecondFactionId(event.target.value)}
                    value={eventSecondFactionId}
                  >
                    <option className="bg-slate-900" value="">One faction only</option>
                    <option className="bg-slate-900" value={randomFactionOption}>Random second faction</option>
                    {snapshot?.factions
                      .filter((faction) => eventFactionId === randomFactionOption || faction.id !== eventFactionId)
                      .map((faction) => (
                        <option className="bg-slate-900" key={faction.id} value={faction.id}>
                          {faction.name}
                        </option>
                      ))}
                  </select>
                </label>
                <label className="block text-[11px] font-medium text-slate-400">
                  Event severity
                  <select
                    aria-label="Event severity"
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-slate-100 outline-none focus:border-amber-400 disabled:opacity-50"
                    disabled={busy}
                    onChange={(event) => setEventSeverity(event.target.value)}
                    value={eventSeverity}
                  >
                    {[0.5, 1, 2, 3, 4, 5].map((severity) => (
                      <option className="bg-slate-900" key={severity} value={severity}>
                        {severity}× stat changes
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </details>
            <button
              className="w-full rounded-xl bg-accent-primary px-3.5 py-2.5 text-xs font-bold text-on-accent shadow-md shadow-amber-950/20 transition hover:bg-accent-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
              disabled={
                !worldId ||
                busy ||
                !eventCategories.length ||
                (snapshot?.factions.length ?? 0) === 0 ||
                (!!eventSecondFactionId && (snapshot?.factions.length ?? 0) < 2)
              }
              type="submit"
            >
              {busy ? 'Working…' : 'Trigger event'}
            </button>
          </form>
          <section
            aria-label="Periodic simulation controls"
            className="rounded-xl border border-slate-800 bg-slate-950/45 px-3 py-2"
          >
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <p className="whitespace-nowrap font-serif text-xs text-violet-100">
                Periodic simulation
              </p>
              <span
                className={`rounded-full border px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wide ${
                  simulationStatus?.running
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                    : 'border-slate-700 bg-slate-950/60 text-slate-400'
                }`}
                role="status"
              >
                {simulationStatusLoading ? 'Checking' : simulationStatus?.running ? 'Running' : 'Stopped'}
              </span>
              <label className="flex items-center gap-1 whitespace-nowrap text-[11px] text-slate-400">
                Every
                <input
                  aria-label="Simulation interval in minutes"
                  className="w-14 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-100 outline-none focus:border-violet-400 disabled:opacity-50"
                  disabled={simulationBusy || simulationStatus?.running}
                  max={1440}
                  min={1}
                  onChange={(event) => setIntervalMinutes(event.target.value)}
                  type="number"
                  value={intervalMinutes}
                />
                <span>min</span>
              </label>
              <label className="flex items-center gap-1 whitespace-nowrap text-[11px] text-slate-400">
                Severity
                <select
                  aria-label="Periodic simulation severity"
                  className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-100 outline-none focus:border-violet-400 disabled:opacity-50"
                  disabled={simulationBusy || simulationStatus?.running}
                  onChange={(event) => setSimulationSeverity(event.target.value)}
                  value={simulationSeverity}
                >
                  {[0.5, 1, 2, 3, 4, 5].map((severity) => (
                    <option className="bg-slate-900" key={severity} value={severity}>
                      {severity}×
                    </option>
                  ))}
                </select>
              </label>
              {simulationStatus?.running ? (
                <button
                  className="rounded-lg border border-rose-500/35 bg-rose-500/10 px-2.5 py-1.5 text-xs font-semibold text-rose-200 transition hover:bg-rose-500/20 disabled:opacity-50"
                  disabled={simulationBusy || simulationStatusLoading}
                  onClick={() => void stopPeriodicSimulation()}
                  type="button"
                >
                  {simulationBusy ? 'Stopping…' : 'Stop'}
                </button>
              ) : (
                <button
                  className="rounded-lg border border-violet-400/30 bg-violet-500/15 px-2.5 py-1.5 text-xs font-semibold text-violet-100 transition hover:bg-violet-500/25 disabled:cursor-not-allowed disabled:opacity-50"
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
            {simulationStatus?.lastError && (
              <p className="mt-1 text-[10px] text-rose-300">{simulationStatus.lastError}</p>
            )}
          </section>
        </EventLog>
      </div>

      {modal === 'world' && (
        <Modal
          onClose={() => {
            setModal(null);
            setWorldDescriptionLength(0);
          }}
          title="Create a world"
        >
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
                aria-describedby="new-world-description-count"
                className={`${inputClass} min-h-24 resize-y`}
                maxLength={1000}
                name="description"
                onChange={(event) => setWorldDescriptionLength(event.currentTarget.value.length)}
                placeholder="A short introduction to this realm…"
              />
              <span
                className="mt-1 block text-right text-[11px] text-slate-500"
                id="new-world-description-count"
              >
                {worldDescriptionLength} / 1000 characters
              </span>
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
        <Modal
          onClose={() => {
            setModal(null);
            setWorldDescriptionLength(0);
          }}
          title="Edit world"
        >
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
                aria-describedby="edit-world-description-count"
                className={`${inputClass} min-h-24 resize-y`}
                maxLength={1000}
                name="description"
                defaultValue={snapshot.world.description ?? ''}
                onChange={(event) => setWorldDescriptionLength(event.currentTarget.value.length)}
              />
              <span
                className="mt-1 block text-right text-[11px] text-slate-500"
                id="edit-world-description-count"
              >
                {worldDescriptionLength} / 1000 characters
              </span>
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
        <Modal
          onClose={() => {
            setWorldDeleteConfirmation('');
            setModal(null);
          }}
          title="Delete this world?"
        >
          <div className="space-y-5">
            <p className="text-sm leading-6 text-slate-300">
              This permanently deletes <strong className="text-slate-100">{snapshot.world.name}</strong>,
              all its factions, events, and chronicle entries. This cannot be undone.
            </p>
            <label className="block text-sm text-slate-300">
              Type <strong className="text-slate-100">{snapshot.world.name}</strong> to confirm
              <input
                autoComplete="off"
                aria-label="World deletion confirmation"
                className={inputClass}
                onChange={(event) => setWorldDeleteConfirmation(event.currentTarget.value)}
                value={worldDeleteConfirmation}
              />
            </label>
            <div className="flex justify-end gap-3">
              <button
                className="rounded-lg border border-slate-700 px-4 py-2.5 text-sm font-semibold text-slate-300 hover:bg-elevated"
                disabled={busy}
                onClick={() => {
                  setWorldDeleteConfirmation('');
                  setModal(null);
                }}
                type="button"
              >
                Cancel
              </button>
              <button
                className="rounded-lg border border-rose-500/40 bg-rose-500/15 px-4 py-2.5 text-sm font-bold text-rose-200 hover:bg-rose-500/25 disabled:opacity-60"
                disabled={busy || worldDeleteConfirmation.trim() !== snapshot.world.name}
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
        <Modal
          onClose={() => {
            setModal(null);
            setUploadedFactionImage(null);
            setFactionDescriptionLength(0);
          }}
          title="Add a faction"
        >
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
              <select className={inputClass} defaultValue="True Neutral" name="alignment" required>
                {dndAlignments.map((alignment) => (
                  <option className="bg-slate-900" key={alignment}>
                    {alignment}
                  </option>
                ))}
              </select>
            </label>
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-slate-300">
                  Faction crest <span className="text-slate-600">(optional)</span>
                </p>
                <div
                  aria-label="Faction image source"
                  className="flex rounded-lg border border-slate-700 bg-slate-950 p-1"
                  role="group"
                >
                  <button
                    aria-pressed={factionImageMode === 'link'}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                      factionImageMode === 'link'
                        ? 'bg-elevated text-amber-100'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                    onClick={() => {
                      setFactionImageMode('link');
                      setFactionImageError('');
                    }}
                    type="button"
                  >
                    Image link
                  </button>
                  <button
                    aria-pressed={factionImageMode === 'upload'}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                      factionImageMode === 'upload'
                        ? 'bg-elevated text-amber-100'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                    onClick={() => {
                      setFactionImageMode('upload');
                      setFactionImageError('');
                    }}
                    type="button"
                  >
                    Upload
                  </button>
                </div>
              </div>
              {factionImageMode === 'link' ? (
                <input
                  aria-label="Faction crest image URL"
                  className={inputClass}
                  maxLength={500}
                  name="imageUrl"
                  placeholder="https://example.com/crest.jpg"
                  type="url"
                />
              ) : (
                <div className="space-y-2">
                  <input
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    aria-label="Upload faction crest image"
                    className="block w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-xs text-slate-300 file:mr-3 file:rounded-lg file:border-0 file:bg-elevated file:px-3 file:py-2 file:text-xs file:font-semibold file:text-amber-100 hover:file:bg-slate-700"
                    disabled={factionImageUploading}
                    onChange={(event) => void handleFactionImageChange(event)}
                    type="file"
                  />
                  <p className="text-[11px] leading-5 text-slate-500">
                    JPG, PNG, WebP, or GIF up to 5 MB. Images are resized and optimized before
                    saving.
                  </p>
                  {factionImageUploading && (
                    <p className="text-xs text-violet-300" role="status">
                      Preparing image…
                    </p>
                  )}
                  {factionImageError && (
                    <p className="text-xs text-rose-300" role="alert">
                      {factionImageError}
                    </p>
                  )}
                  {uploadedFactionImagePreview && (
                    <div className="flex items-center gap-3 rounded-xl border border-slate-700 bg-slate-950/70 p-2">
                      <img
                        alt="Faction crest preview"
                        className="h-14 w-14 rounded-lg border border-slate-700 object-cover"
                        src={uploadedFactionImagePreview}
                      />
                      <span className="text-xs text-emerald-300">Image ready to save</span>
                    </div>
                  )}
                </div>
              )}
            </div>
            <label className="block text-sm text-slate-300">
              Description
              <textarea
                aria-describedby="faction-description-count"
                className={`${inputClass} min-h-20 resize-y`}
                maxLength={1000}
                name="description"
                onChange={(event) => setFactionDescriptionLength(event.currentTarget.value.length)}
                placeholder="What should others know about this faction?"
              />
              <span
                className="mt-1 block text-right text-[11px] text-slate-500"
                id="faction-description-count"
              >
                {factionDescriptionLength} / 1000 characters
              </span>
            </label>
            <p className="text-xs leading-5 text-slate-500">
              New factions begin with balanced core stats. You can shape them through world
              events.
            </p>
            <button
              className="w-full rounded-xl bg-emerald-500 px-4 py-3 text-sm font-bold text-on-accent disabled:opacity-60"
              disabled={busy || factionImageUploading || Boolean(factionImageError)}
              type="submit"
            >
              {factionImageUploading ? 'Preparing image…' : busy ? 'Adding…' : 'Add faction'}
            </button>
          </form>
        </Modal>
      )}

      {selectedFaction && modal !== 'delete-faction' && (
        <Modal
          headerActions={
            !factionEditMode ? (
              <button
                aria-label="Edit faction"
                className="rounded-lg p-2 text-slate-500 transition hover:bg-elevated hover:text-amber-200"
                onClick={beginFactionEdit}
                title="Edit faction"
                type="button"
              >
                <svg aria-hidden="true" className="h-4 w-4" fill="none" viewBox="0 0 24 24">
                  <path
                    d="m14.5 6.5 3 3M4 20l4.25-.9L19 8.35a2.12 2.12 0 0 0-3-3L5.25 16.1 4 20Z"
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="1.7"
                  />
                </svg>
              </button>
            ) : null
          }
          onClose={() => {
            cancelFactionEdit();
            setSelectedFaction(null);
            setFactionDeleteConfirmation('');
            setModal(null);
          }}
          title={factionEditMode ? `Edit ${selectedFaction.name}` : selectedFaction.name}
          wide
        >
          {factionEditMode && factionEditDraft ? (
            <form
              className="space-y-5"
              onSubmit={(event) => {
                event.preventDefault();
                void saveFactionEdits();
              }}
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-sm text-slate-300">
                  Faction name
                  <input
                    autoFocus
                    className={inputClass}
                    maxLength={120}
                    onChange={(event) => updateFactionDraft('name', event.currentTarget.value)}
                    required
                    value={factionEditDraft.name}
                  />
                </label>
                <label className="block text-sm text-slate-300">
                  Alignment
                  <select
                    className={inputClass}
                    onChange={(event) => updateFactionDraft('alignment', event.currentTarget.value)}
                    required
                    value={factionEditDraft.alignment}
                  >
                    {dndAlignments.map((alignment) => (
                      <option className="bg-slate-900" key={alignment} value={alignment}>
                        {alignment}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="block text-sm text-slate-300">
                Description
                <textarea
                  className={`${inputClass} min-h-20 resize-y`}
                  maxLength={1000}
                  onChange={(event) =>
                    updateFactionDraft('description', event.currentTarget.value)
                  }
                  value={factionEditDraft.description}
                />
                <span className="mt-1 block text-right text-[11px] text-slate-500">
                  {factionEditDraft.description.length} / 1000 characters
                </span>
              </label>

              <section aria-label="Faction stats" className="space-y-4">
                <h3 className="text-xs font-bold uppercase tracking-[0.15em] text-slate-500">
                  Faction stats
                </h3>
                {getFactionStats({ ...selectedFaction, ...factionEditDraft }).map((stat) => (
                  <label className="block" key={stat.field}>
                    <span className="mb-1 flex items-center justify-between text-xs text-slate-300">
                      <span>{stat.label}</span>
                      <span className="tabular-nums text-slate-400">{stat.value}%</span>
                    </span>
                    <input
                      aria-label={stat.label}
                      className={`w-full cursor-pointer ${stat.sliderColor}`}
                      max={100}
                      min={0}
                      onChange={(event) =>
                        updateFactionDraft(
                          stat.field,
                          Number(event.currentTarget.value),
                        )
                      }
                      type="range"
                      value={stat.value}
                    />
                  </label>
                ))}
              </section>

              <section className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="text-xs font-bold uppercase tracking-[0.15em] text-slate-500">
                    Faction image
                  </h3>
                  <div aria-label="Faction image source" className="flex rounded-lg border border-slate-700 bg-slate-950 p-1" role="group">
                    {(['link', 'upload'] as const).map((mode) => (
                      <button
                        aria-pressed={factionEditDraft.imageMode === mode}
                        className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                          factionEditDraft.imageMode === mode
                            ? 'bg-elevated text-amber-100'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                        key={mode}
                        onClick={() => selectFactionEditImageMode(mode)}
                        type="button"
                      >
                        {mode === 'link' ? 'Image link' : 'Upload'}
                      </button>
                    ))}
                  </div>
                </div>

                {factionEditDraft.imageMode === 'link' ? (
                  <label className="block text-sm text-slate-300">
                    Image URL
                    <input
                      className={inputClass}
                      maxLength={500}
                      onChange={(event) => {
                        updateFactionDraft('imageUrl', event.currentTarget.value);
                        updateFactionDraft('clearImage', false);
                      }}
                      placeholder="https://example.com/crest.jpg"
                      type="url"
                      value={factionEditDraft.imageUrl}
                    />
                  </label>
                ) : (
                  <div className="space-y-2">
                    <input
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      aria-label="Upload replacement faction image"
                      className="block w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-xs text-slate-300 file:mr-3 file:rounded-lg file:border-0 file:bg-elevated file:px-3 file:py-2 file:text-xs file:font-semibold file:text-amber-100 hover:file:bg-slate-700"
                      disabled={factionEditImageProcessing}
                      onChange={(event) => void handleFactionEditImageChange(event)}
                      type="file"
                    />
                    <p className="text-[11px] leading-5 text-slate-500">
                      JPG, PNG, WebP, or GIF up to 5 MB. Images are resized and optimized before
                      saving.
                    </p>
                  </div>
                )}
                {factionEditImageError && (
                  <p className="text-xs text-rose-300" role="alert">
                    {factionEditImageError}
                  </p>
                )}
                <div className="flex items-center gap-3 rounded-xl border border-slate-700 bg-slate-950/70 p-2">
                  {factionEditImagePreview && factionEditDraft.image ? (
                    <img
                      alt=""
                      className="h-16 w-16 rounded-lg object-cover"
                      src={factionEditImagePreview}
                    />
                  ) : factionEditDraft.clearImage ? (
                    <div className="grid h-16 w-16 place-items-center rounded-lg border border-slate-700 font-serif text-3xl text-amber-300/70">
                      ✦
                    </div>
                  ) : (
                    <FactionImage
                      className="h-16 w-16 rounded-lg object-cover"
                      fallbackClassName="grid h-16 w-16 place-items-center rounded-lg border border-slate-700 font-serif text-3xl text-amber-300/70"
                      imageUrl={
                        factionEditDraft.imageMode === 'link' && factionEditDraft.imageUrl
                          ? factionEditDraft.imageUrl
                          : selectedFaction.imageUrl
                      }
                      token={token}
                    />
                  )}
                  <div className="min-w-0 flex-1 text-xs text-slate-400">
                    {factionEditDraft.image
                      ? 'Replacement image ready'
                      : factionEditDraft.clearImage
                        ? 'Image will be removed'
                        : 'Current faction image'}
                  </div>
                  <button
                    className="shrink-0 rounded-lg border border-rose-500/25 px-2.5 py-1.5 text-[11px] font-semibold text-rose-300 transition hover:bg-rose-500/10 disabled:cursor-not-allowed disabled:opacity-40"
                    disabled={
                      !selectedFaction.imageUrl &&
                      !factionEditDraft.image &&
                      !factionEditDraft.imageUrl
                    }
                    onClick={() => {
                      setFactionEditDraft((current) =>
                        current
                          ? {
                              ...current,
                              image: null,
                              imageMode: 'link',
                              imageUrl: '',
                              clearImage: true,
                            }
                          : current,
                      );
                    }}
                    type="button"
                  >
                    Remove
                  </button>
                </div>
              </section>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-4">
                <button
                  className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-sm font-semibold text-rose-200 transition hover:bg-rose-500/20 disabled:cursor-not-allowed disabled:opacity-50"
                  disabled={busy || factionEditSaving || factionEditImageProcessing}
                  onClick={() => {
                    setFactionDeleteConfirmation('');
                    setModal('delete-faction');
                  }}
                  type="button"
                >
                  Delete faction
                </button>
                <div className="flex justify-end gap-3">
                  <button
                    className="rounded-lg border border-slate-700 px-4 py-2.5 text-sm font-semibold text-slate-300 hover:bg-elevated disabled:opacity-50"
                    disabled={factionEditSaving}
                    onClick={cancelFactionEdit}
                    type="button"
                  >
                    Cancel
                  </button>
                  <button
                    className="rounded-lg bg-accent-primary px-4 py-2.5 text-sm font-bold text-on-accent disabled:cursor-not-allowed disabled:opacity-50"
                    disabled={
                      !isFactionEditDraftDirty(selectedFaction, factionEditDraft) ||
                      factionEditSaving ||
                      factionEditImageProcessing ||
                      Boolean(factionEditImageError)
                    }
                    type="submit"
                  >
                    {factionEditSaving ? 'Saving…' : 'Save edits'}
                  </button>
                </div>
              </div>
            </form>
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center gap-3">
                <FactionImage
                  className="h-20 w-20 rounded-xl object-cover"
                  fallbackClassName="grid h-20 w-20 place-items-center rounded-xl border border-slate-700 font-serif text-4xl text-amber-300/70"
                  imageUrl={selectedFaction.imageUrl}
                  token={token}
                />
                <span className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-300">
                  {selectedFaction.alignment || 'True Neutral'}
                </span>
              </div>
              <div className="space-y-3">
                {getFactionStats(selectedFaction).map((stat) => (
                  <StatBar
                    color={stat.color}
                    key={stat.label}
                    label={stat.label}
                    value={stat.value}
                  />
                ))}
              </div>
              <p className="text-sm leading-6 text-slate-400">
                {selectedFaction.description || 'No description has been recorded for this faction yet.'}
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
                      <article
                        className="rounded-lg border border-slate-800 bg-slate-950/60 p-3"
                        key={event.id}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <p className="min-w-0 text-sm font-medium text-slate-200">{event.title}</p>
                          <button
                            aria-label={`Delete event ${event.title}`}
                            className="shrink-0 rounded-md px-2 py-1 text-[10px] font-semibold text-rose-300 transition hover:bg-rose-500/10 disabled:cursor-not-allowed disabled:opacity-50"
                            disabled={Boolean(eventDeletingId)}
                            onClick={() => void deleteFactionHistoryEvent(event.id)}
                            type="button"
                          >
                            {eventDeletingId === event.id ? 'Deleting…' : 'Delete'}
                          </button>
                        </div>
                        <p className="mt-1 whitespace-pre-wrap text-xs leading-5 text-slate-400">
                          {event.details || 'No event description.'}
                        </p>
                        <p className="mt-2 text-[10px] text-slate-600">{formatTime(event.occurredAt)}</p>
                      </article>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </Modal>
      )}

      {modal === 'delete-faction' && selectedFaction && (
        <Modal
          onClose={() => {
            setFactionDeleteConfirmation('');
            setModal(null);
          }}
          title="Delete this faction?"
        >
          <div className="space-y-5">
            <p className="text-sm leading-6 text-slate-300">
              This permanently deletes{' '}
              <strong className="text-slate-100">{selectedFaction.name}</strong> and its history.
              This cannot be undone.
            </p>
            <label className="block text-sm text-slate-300">
              Type <strong className="text-slate-100">{selectedFaction.name}</strong> to confirm
              <input
                autoComplete="off"
                autoFocus
                aria-label="Faction deletion confirmation"
                className={inputClass}
                onChange={(event) => setFactionDeleteConfirmation(event.currentTarget.value)}
                value={factionDeleteConfirmation}
              />
            </label>
            <div className="flex justify-end gap-3">
              <button
                className="rounded-lg border border-slate-700 px-4 py-2.5 text-sm font-semibold text-slate-300 hover:bg-elevated"
                disabled={busy}
                onClick={() => {
                  setFactionDeleteConfirmation('');
                  setModal(null);
                }}
                type="button"
              >
                Cancel
              </button>
              <button
                className="rounded-lg border border-rose-500/40 bg-rose-500/15 px-4 py-2.5 text-sm font-bold text-rose-200 hover:bg-rose-500/25 disabled:opacity-60"
                disabled={busy || factionDeleteConfirmation.trim() !== selectedFaction.name}
                onClick={() => void deleteFaction()}
                type="button"
              >
                {busy ? 'Deleting…' : 'Delete faction'}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
