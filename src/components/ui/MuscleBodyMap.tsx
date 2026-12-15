import { useMemo, useState } from 'react';
import {
  SPLIT_BACK_PATHS,
  SPLIT_FRONT_PATHS,
  type SplitBodyPath,
} from '../../domain/bodyPaths';
import {
  COSMETIC_SVG_IDS,
  SVG_PATH_TO_MUSCLE,
  type AnatomicalMuscle,
  type MuscleTag,
} from '../../domain/muscles';
import { MUSCLE_LABELS } from '../../domain/types';

interface MuscleBodyMapProps {
  primary: AnatomicalMuscle[];
  secondary?: AnatomicalMuscle[];
  intensityByMuscle?: Partial<Record<AnatomicalMuscle, number>>;
  muscleTags?: MuscleTag[];
  compact?: boolean;
  title?: string;
  emptyNote?: string;
}

const EMPTY_MUSCLES: AnatomicalMuscle[] = [];

export function MuscleBodyMap({
  primary,
  secondary = EMPTY_MUSCLES,
  intensityByMuscle,
  muscleTags,
  compact = false,
  title,
  emptyNote,
}: MuscleBodyMapProps) {
  const [selectedMuscle, setSelectedMuscle] = useState<AnatomicalMuscle | null>(null);

  const primarySet = useMemo(() => new Set(primary), [primary]);
  const secondarySet = useMemo(
    () => new Set(secondary.filter((m) => !primarySet.has(m))),
    [secondary, primarySet],
  );

  const tags = useMemo<MuscleTag[]>(
    () =>
      muscleTags ?? [
        ...primary.map((m) => ({ muscle: m, role: 'primary' as const, sets: 0 })),
        ...Array.from(secondarySet).map((m) => ({
          muscle: m,
          role: 'secondary' as const,
          sets: 0,
        })),
      ],
    [muscleTags, primary, secondarySet],
  );

  const tagByMuscle = useMemo(() => new Map(tags.map((t) => [t.muscle, t])), [tags]);

  const renderPaths = (defs: SplitBodyPath[]) =>
    defs.map((def) => {
      const isCosmetic = COSMETIC_SVG_IDS.has(def.id);
      const muscle = SVG_PATH_TO_MUSCLE[def.id];

      if (isCosmetic || !muscle) {
        return (
          <path
            key={def.id}
            d={def.path}
            fill="#171721"
            stroke="#282836"
            strokeWidth={0.18}
            strokeLinejoin="round"
          />
        );
      }

      const isPrimary = primarySet.has(muscle);
      const isSecondary = secondarySet.has(muscle);
      const isSelected = selectedMuscle === muscle;

      let fill = '#262634';
      let fillOpacity = 1;
      let stroke = '#0B0B10';
      let strokeOpacity = 1;
      let strokeWidth = 0.22;

      if (isPrimary) {
        fill = '#3B82F6';
        fillOpacity = intensityByMuscle?.[muscle] ?? 0.94;
        stroke = isSelected ? '#93C5FD' : '#60A5FA';
        strokeOpacity = 1;
        strokeWidth = isSelected ? 0.42 : 0.26;
      } else if (isSecondary) {
        fill = '#38BDF8';
        fillOpacity = intensityByMuscle?.[muscle] ?? 0.45;
        stroke = isSelected ? '#93C5FD' : '#38BDF8';
        strokeOpacity = isSelected ? 1 : 0.62;
        strokeWidth = isSelected ? 0.4 : 0.22;
      } else if (isSelected) {
        fill = '#323244';
        stroke = '#8E8EA0';
        strokeWidth = 0.35;
      }

      return (
        <path
          key={def.id}
          d={def.path}
          fill={fill}
          fillOpacity={fillOpacity}
          stroke={stroke}
          strokeOpacity={strokeOpacity}
          strokeWidth={strokeWidth}
          strokeLinejoin="round"
          tabIndex={0}
          role="button"
          aria-label={MUSCLE_LABELS[muscle]}
          aria-pressed={isSelected}
          className="cursor-pointer transition-opacity duration-150 motion-reduce:transition-none focus:outline-none focus-visible:stroke-[#93C5FD]"
          onClick={() => setSelectedMuscle((prev) => (prev === muscle ? null : muscle))}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setSelectedMuscle((prev) => (prev === muscle ? null : muscle));
            }
          }}
        >
          <title>{MUSCLE_LABELS[muscle]}</title>
        </path>
      );
    });

  const selectedInfo = selectedMuscle ? tagByMuscle.get(selectedMuscle) : null;

  return (
    <div
      className={`rounded-2xl border border-white/[0.08] bg-[#121217] ${
        compact ? 'p-3' : 'p-4'
      }`}
    >
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <span className="text-xs font-bold uppercase tracking-wider text-[#8E8EA0]">
          {title ?? 'Muscles Targeted'}
        </span>
        <div className="flex items-center gap-3 text-[10px] font-semibold text-[#8E8EA0]">
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-[#3B82F6]" />
            Primary
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-[#38BDF8]/70" />
            Secondary
          </span>
        </div>
      </div>

      <div
        className={`mx-auto grid grid-cols-2 gap-2 ${
          compact ? 'max-w-[240px]' : 'max-w-[310px]'
        }`}
      >
        <div className="flex flex-col items-center">
          <svg
            viewBox="0 0 35 93"
            className={compact ? 'h-44 w-auto' : 'h-60 w-auto'}
            role="img"
            aria-label="Front anatomical muscle diagram"
          >
            {renderPaths(SPLIT_FRONT_PATHS)}
          </svg>
          <span className="mt-1 text-[10px] font-bold uppercase tracking-widest text-[#555568]">
            Front
          </span>
        </div>

        <div className="flex flex-col items-center">
          <svg
            viewBox="37 0 35 93"
            className={compact ? 'h-44 w-auto' : 'h-60 w-auto'}
            role="img"
            aria-label="Back anatomical muscle diagram"
          >
            {renderPaths(SPLIT_BACK_PATHS)}
          </svg>
          <span className="mt-1 text-[10px] font-bold uppercase tracking-widest text-[#555568]">
            Back
          </span>
        </div>
      </div>

      {selectedMuscle && (
        <div className="mt-2.5 flex items-center justify-between rounded-xl border border-white/[0.08] bg-[#1B1B24] px-3 py-1.5 text-xs">
          <span className="font-bold text-[#F4F4F7]">{MUSCLE_LABELS[selectedMuscle]}</span>
          <span className="tabular-nums text-[#8E8EA0]">
            {selectedInfo
              ? `${selectedInfo.role === 'primary' ? 'Primary' : 'Secondary'}${
                  selectedInfo.sets > 0 ? ` · ${selectedInfo.sets} sets` : ''
                }`
              : 'Not worked'}
          </span>
        </div>
      )}

      {tags.length > 0 ? (
        <div className="mt-3 flex flex-wrap gap-1.5 border-t border-white/[0.06] pt-2.5">
          {tags.map((tag) => {
            const active = selectedMuscle === tag.muscle;
            return (
              <button
                key={tag.muscle}
                type="button"
                onClick={() => setSelectedMuscle((prev) => (prev === tag.muscle ? null : tag.muscle))}
                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-semibold cursor-pointer transition-colors ${
                  tag.role === 'primary'
                    ? active
                      ? 'border-[#60A5FA] bg-[#3B82F6]/30 text-white'
                      : 'border-[#3B82F6]/35 bg-[#3B82F6]/15 text-[#60A5FA]'
                    : active
                      ? 'border-[#38BDF8] bg-[#38BDF8]/25 text-white'
                      : 'border-[#38BDF8]/25 bg-[#38BDF8]/10 text-[#38BDF8]'
                }`}
              >
                <span>{MUSCLE_LABELS[tag.muscle]}</span>
                {tag.sets > 0 && <span className="tabular-nums opacity-75">· {tag.sets}</span>}
              </button>
            );
          })}
        </div>
      ) : (
        emptyNote && (
          <p className="mt-3 border-t border-white/[0.06] pt-2.5 text-center text-xs text-[#8E8EA0]">
            {emptyNote}
          </p>
        )
      )}
    </div>
  );
}

interface MuscleBodyMiniProps {
  primary: AnatomicalMuscle[];
  secondary?: AnatomicalMuscle[];
  intensityByMuscle?: Partial<Record<AnatomicalMuscle, number>>;
  heightClass?: string;
}

export function MuscleBodyMini({
  primary,
  secondary = [],
  intensityByMuscle,
  heightClass = 'h-20',
}: MuscleBodyMiniProps) {
  const primarySet = new Set(primary);
  const secondarySet = new Set(secondary.filter((m) => !primarySet.has(m)));

  const renderMiniPaths = (defs: SplitBodyPath[]) =>
    defs.map((def) => {
      const isCosmetic = COSMETIC_SVG_IDS.has(def.id);
      const muscle = SVG_PATH_TO_MUSCLE[def.id];

      if (isCosmetic || !muscle) {
        return (
          <path
            key={def.id}
            d={def.path}
            fill="#171721"
            stroke="#282836"
            strokeWidth={0.22}
            strokeLinejoin="round"
          />
        );
      }

      const isPrimary = primarySet.has(muscle);
      const isSecondary = secondarySet.has(muscle);

      let fill = '#262634';
      let fillOpacity = 1;
      let stroke = '#0B0B10';
      let strokeOpacity = 1;

      if (isPrimary) {
        fill = '#3B82F6';
        fillOpacity = intensityByMuscle?.[muscle] ?? 0.94;
        stroke = '#60A5FA';
      } else if (isSecondary) {
        fill = '#38BDF8';
        fillOpacity = intensityByMuscle?.[muscle] ?? 0.45;
        stroke = '#38BDF8';
        strokeOpacity = 0.6;
      }

      return (
        <path
          key={def.id}
          d={def.path}
          fill={fill}
          fillOpacity={fillOpacity}
          stroke={stroke}
          strokeOpacity={strokeOpacity}
          strokeWidth={0.24}
          strokeLinejoin="round"
        />
      );
    });

  return (
    <div className="inline-flex items-center gap-1 rounded-xl border border-white/[0.06] bg-[#0B0B10]/80 px-1.5 py-1.5">
      <svg viewBox="0 0 35 93" className={`${heightClass} w-auto`} aria-hidden="true">
        {renderMiniPaths(SPLIT_FRONT_PATHS)}
      </svg>
      <svg viewBox="37 0 35 93" className={`${heightClass} w-auto`} aria-hidden="true">
        {renderMiniPaths(SPLIT_BACK_PATHS)}
      </svg>
    </div>
  );
}
