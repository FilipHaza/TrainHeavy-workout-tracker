import { useMemo, useState } from 'react';
import {
  BACK_BODY_PATHS,
  BACK_SILHOUETTE_PATH,
  BODY_BACK_VIEWBOX,
  BODY_FRONT_VIEWBOX,
  FRONT_BODY_PATHS,
  FRONT_SILHOUETTE_PATH,
  type BodyPathDef,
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

  const renderPaths = (defs: BodyPathDef[]) =>
    defs.map((def) => {
      const isCosmetic = COSMETIC_SVG_IDS.has(def.id);
      const muscle = SVG_PATH_TO_MUSCLE[def.id];

      if (isCosmetic || !muscle) {
        return (
          <path
            key={def.id}
            d={def.path}
            fill="#191A24"
            stroke="#0B0B10"
            strokeWidth={1.6}
            strokeLinejoin="round"
          />
        );
      }

      const isPrimary = primarySet.has(muscle);
      const isSecondary = secondarySet.has(muscle);
      const isSelected = selectedMuscle === muscle;

      let fill = '#2B2E3D';
      let fillOpacity = 1;
      let stroke = '#0B0B10';
      let strokeOpacity = 1;
      let strokeWidth = 1.8;

      if (isPrimary) {
        fill = '#3B82F6';
        fillOpacity = intensityByMuscle?.[muscle] ?? 0.94;
        stroke = isSelected ? '#93C5FD' : '#60A5FA';
        strokeOpacity = 1;
        strokeWidth = isSelected ? 3.2 : 2.0;
      } else if (isSecondary) {
        fill = '#A855F7';
        fillOpacity = intensityByMuscle?.[muscle] ?? 0.65;
        stroke = isSelected ? '#E9D5FF' : '#C084FC';
        strokeOpacity = isSelected ? 1 : 0.78;
        strokeWidth = isSelected ? 3.0 : 1.8;
      } else if (isSelected) {
        fill = '#383B4E';
        stroke = '#9CA3AF';
        strokeWidth = 2.8;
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
            <span className="h-2 w-2 rounded-full bg-[#A855F7]" />
            Secondary
          </span>
        </div>
      </div>

      <div
        className={`mx-auto grid grid-cols-2 gap-2 ${
          compact ? 'max-w-[260px]' : 'max-w-[330px]'
        }`}
      >
        <div className="flex flex-col items-center">
          <svg
            viewBox={BODY_FRONT_VIEWBOX}
            className={compact ? 'h-44 w-auto' : 'h-60 w-auto'}
            role="img"
            aria-label="Front anatomical muscle diagram"
          >
            <path
              d={FRONT_SILHOUETTE_PATH}
              fill="#09090E"
              stroke="#1E202C"
              strokeWidth={2.5}
              strokeLinejoin="round"
              aria-hidden="true"
            />
            {renderPaths(FRONT_BODY_PATHS)}
          </svg>
          <span className="mt-1 text-[10px] font-bold uppercase tracking-widest text-[#555568]">
            Front
          </span>
        </div>

        <div className="flex flex-col items-center">
          <svg
            viewBox={BODY_BACK_VIEWBOX}
            className={compact ? 'h-44 w-auto' : 'h-60 w-auto'}
            role="img"
            aria-label="Back anatomical muscle diagram"
          >
            <path
              d={BACK_SILHOUETTE_PATH}
              fill="#09090E"
              stroke="#1E202C"
              strokeWidth={2.5}
              strokeLinejoin="round"
              aria-hidden="true"
            />
            {renderPaths(BACK_BODY_PATHS)}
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
                      ? 'border-[#C084FC] bg-[#A855F7]/30 text-white'
                      : 'border-[#A855F7]/30 bg-[#A855F7]/15 text-[#C084FC]'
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

  const renderMiniPaths = (defs: BodyPathDef[]) =>
    defs.map((def) => {
      const isCosmetic = COSMETIC_SVG_IDS.has(def.id);
      const muscle = SVG_PATH_TO_MUSCLE[def.id];

      if (isCosmetic || !muscle) {
        return (
          <path
            key={def.id}
            d={def.path}
            fill="#191A24"
            stroke="#0B0B10"
            strokeWidth={2.0}
            strokeLinejoin="round"
          />
        );
      }

      const isPrimary = primarySet.has(muscle);
      const isSecondary = secondarySet.has(muscle);

      let fill = '#2B2E3D';
      let fillOpacity = 1;
      let stroke = '#0B0B10';
      let strokeOpacity = 1;
      let strokeWidth = 2.0;

      if (isPrimary) {
        fill = '#3B82F6';
        fillOpacity = intensityByMuscle?.[muscle] ?? 0.94;
        stroke = '#60A5FA';
        strokeWidth = 2.2;
      } else if (isSecondary) {
        fill = '#A855F7';
        fillOpacity = intensityByMuscle?.[muscle] ?? 0.65;
        stroke = '#C084FC';
        strokeOpacity = 0.78;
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
        />
      );
    });

  return (
    <div className="inline-flex items-center gap-1 rounded-xl border border-white/[0.06] bg-[#0B0B10]/80 px-1.5 py-1.5">
      <svg viewBox={BODY_FRONT_VIEWBOX} className={`${heightClass} w-auto`} aria-hidden="true">
        <path
          d={FRONT_SILHOUETTE_PATH}
          fill="#09090E"
          stroke="#1E202C"
          strokeWidth={3}
          strokeLinejoin="round"
        />
        {renderMiniPaths(FRONT_BODY_PATHS)}
      </svg>
      <svg viewBox={BODY_BACK_VIEWBOX} className={`${heightClass} w-auto`} aria-hidden="true">
        <path
          d={BACK_SILHOUETTE_PATH}
          fill="#09090E"
          stroke="#1E202C"
          strokeWidth={3}
          strokeLinejoin="round"
        />
        {renderMiniPaths(BACK_BODY_PATHS)}
      </svg>
    </div>
  );
}
