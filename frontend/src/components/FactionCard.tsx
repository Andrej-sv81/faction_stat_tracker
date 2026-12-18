import { useEffect, useState, type DragEvent } from 'react';
import { api, type Faction } from '../api';
import {
  getCompactFactionStat,
  getFactionStats,
  type CompactFactionStat,
} from '../factionStats';

export function StatBar({
  label,
  value,
  color,
}: {
  label: string;
  value: number;
  color: string;
}) {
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

export function FactionImage({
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

interface FactionCardProps {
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
}

export default function FactionCard({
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
}: FactionCardProps) {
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
