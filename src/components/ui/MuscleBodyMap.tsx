import type { SVGProps } from 'react';
import type { AnatomicalMuscle, MuscleTag } from '../../domain/muscles';
import { MUSCLE_LABELS } from '../../domain/types';

interface MuscleBodyMapProps {
  primary: AnatomicalMuscle[];
  secondary?: AnatomicalMuscle[];
  intensityByMuscle?: Partial<Record<AnatomicalMuscle, number>>;
  muscleTags?: MuscleTag[];
  compact?: boolean;
  title?: string;
}

export function MuscleBodyMap({
  primary,
  secondary = [],
  intensityByMuscle,
  muscleTags,
  compact = false,
  title,
}: MuscleBodyMapProps) {
  const primarySet = new Set(primary);
  const secondarySet = new Set(secondary.filter((m) => !primarySet.has(m)));

  const getMuscleProps = (
    muscle: AnatomicalMuscle,
    scaleFactor = 1,
  ): Pick<SVGProps<SVGPathElement>, 'fill' | 'fillOpacity' | 'stroke' | 'strokeOpacity' | 'strokeWidth'> => {
    if (primarySet.has(muscle)) {
      const baseOpacity = intensityByMuscle?.[muscle] ?? 0.92;
      return {
        fill: '#3B82F6',
        fillOpacity: Math.min(1, Math.max(0.35, baseOpacity * scaleFactor)),
        stroke: '#60A5FA',
        strokeOpacity: 0.95 * scaleFactor,
        strokeWidth: 1.15,
      };
    }
    if (secondarySet.has(muscle)) {
      const baseOpacity = intensityByMuscle?.[muscle] ?? 0.44;
      return {
        fill: '#38BDF8',
        fillOpacity: Math.min(0.65, Math.max(0.22, baseOpacity * scaleFactor)),
        stroke: '#38BDF8',
        strokeOpacity: 0.55 * scaleFactor,
        strokeWidth: 0.9,
      };
    }
    return {
      fill: '#23232F',
      fillOpacity: 1,
      stroke: '#111116',
      strokeOpacity: 1,
      strokeWidth: 0.85,
    };
  };

  const defaultTags: MuscleTag[] =
    muscleTags ??
    [
      ...primary.map((m) => ({ muscle: m, role: 'primary' as const, sets: 0 })),
      ...Array.from(secondarySet).map((m) => ({
        muscle: m,
        role: 'secondary' as const,
        sets: 0,
      })),
    ];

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
        className={`mx-auto grid grid-cols-2 gap-3 ${
          compact ? 'max-w-[230px]' : 'max-w-[300px]'
        }`}
      >
        {/* ================= FRONT VIEW ================= */}
        <div className="flex flex-col items-center">
          <svg
            viewBox="0 0 180 350"
            className={compact ? 'h-40 w-auto' : 'h-52 w-auto'}
            role="img"
            aria-label="Front body muscle diagram"
          >
            {/* Base silhouette: Head, Neck, Torso, Arms, Legs */}
            <circle cx="90" cy="27" r="15" fill="#181822" stroke="#2D2D3D" strokeWidth="1.2" />
            <path
              d="M82 41 L98 41 L101 55 L125 60 C134 62 140 70 142 82 L149 128 L155 174 L151 190 L142 189 L136 172 L129 132 L123 98 L119 162 L125 205 L121 262 L122 315 L126 336 L112 338 L104 316 L100 260 L93 196 L87 196 L80 260 L76 316 L68 338 L54 336 L58 315 L59 262 L55 205 L61 162 L57 98 L51 132 L44 172 L38 189 L29 190 L25 174 L31 128 L38 82 C40 70 46 62 55 60 L79 55 Z"
              fill="#171720"
              stroke="#2A2A38"
              strokeWidth="1.2"
              strokeLinejoin="round"
            />

            {/* Upper Traps (subtle front collar contribution from Back) */}
            <path d="M62 59 L82 49 L83 59 L64 64 Z" {...getMuscleProps('back', 0.7)} />
            <path d="M118 59 L98 49 L97 59 L116 64 Z" {...getMuscleProps('back', 0.7)} />

            {/* Front/Side Shoulders (Deltoids) */}
            <path
              d="M59 61 C47 63 39 73 40 88 C45 91 53 89 58 82 C60 75 61 67 59 61 Z"
              {...getMuscleProps('shoulders')}
            />
            <path
              d="M121 61 C133 63 141 73 140 88 C135 91 127 89 122 82 C120 75 119 67 121 61 Z"
              {...getMuscleProps('shoulders')}
            />

            {/* Chest (Pectoralis Major) */}
            <path
              d="M61 65 C71 62 84 64 88 70 L88 94 C80 98 67 97 60 88 C58 80 58 72 61 65 Z"
              {...getMuscleProps('chest')}
            />
            <path
              d="M119 65 C109 62 96 64 92 70 L92 94 C100 98 113 97 120 88 C122 80 122 72 119 65 Z"
              {...getMuscleProps('chest')}
            />

            {/* Biceps */}
            <path
              d="M42 91 C47 93 54 91 57 86 L55 128 C49 132 42 130 39 123 Z"
              {...getMuscleProps('biceps')}
            />
            <path
              d="M138 91 C133 93 126 91 123 86 L125 128 C131 132 138 130 141 123 Z"
              {...getMuscleProps('biceps')}
            />

            {/* Forearms (Front) */}
            <path
              d="M39 133 C45 134 51 135 53 140 L45 174 C40 176 34 174 31 169 Z"
              {...getMuscleProps('forearms')}
            />
            <path
              d="M141 133 C135 134 129 135 127 140 L135 174 C140 176 146 174 149 169 Z"
              {...getMuscleProps('forearms')}
            />

            {/* Core: Rectus Abdominis + Obliques */}
            <path d="M77 100 L88 100 L88 115 L76 115 Z" {...getMuscleProps('core')} />
            <path d="M92 100 L103 100 L104 115 L92 115 Z" {...getMuscleProps('core')} />
            <path d="M76 118 L88 118 L88 133 L76 133 Z" {...getMuscleProps('core')} />
            <path d="M92 118 L104 118 L104 133 L92 133 Z" {...getMuscleProps('core')} />
            <path d="M77 136 L88 136 L88 164 L82 164 Z" {...getMuscleProps('core')} />
            <path d="M92 136 L103 136 L98 164 L92 164 Z" {...getMuscleProps('core')} />
            {/* Obliques */}
            <path d="M62 103 L73 106 L74 156 L64 150 Z" {...getMuscleProps('core', 0.85)} />
            <path d="M118 103 L107 106 L106 156 L116 150 Z" {...getMuscleProps('core', 0.85)} />

            {/* Quads */}
            <path
              d="M60 174 C67 170 78 176 85 190 L83 244 C76 248 67 247 61 241 C57 218 57 194 60 174 Z"
              {...getMuscleProps('quads')}
            />
            <path
              d="M120 174 C113 170 102 176 95 190 L97 244 C104 248 113 247 119 241 C123 218 123 194 120 174 Z"
              {...getMuscleProps('quads')}
            />

            {/* Subtle front calf flare */}
            <path d="M60 266 C58 282 59 298 63 311 L68 308 L66 268 Z" {...getMuscleProps('calves', 0.75)} />
            <path d="M120 266 C122 282 121 298 117 311 L112 308 L114 268 Z" {...getMuscleProps('calves', 0.75)} />
          </svg>
          <span className="mt-1 text-[10px] font-bold uppercase tracking-widest text-[#555568]">
            Front
          </span>
        </div>

        {/* ================= BACK VIEW ================= */}
        <div className="flex flex-col items-center">
          <svg
            viewBox="0 0 180 350"
            className={compact ? 'h-40 w-auto' : 'h-52 w-auto'}
            role="img"
            aria-label="Back body muscle diagram"
          >
            {/* Base silhouette */}
            <circle cx="90" cy="27" r="15" fill="#181822" stroke="#2D2D3D" strokeWidth="1.2" />
            <path
              d="M82 41 L98 41 L101 55 L125 60 C134 62 140 70 142 82 L149 128 L155 174 L151 190 L142 189 L136 172 L129 132 L123 98 L119 162 L125 205 L121 262 L122 315 L126 336 L112 338 L104 316 L100 260 L93 196 L87 196 L80 260 L76 316 L68 338 L54 336 L58 315 L59 262 L55 205 L61 162 L57 98 L51 132 L44 172 L38 189 L29 190 L25 174 L31 128 L38 82 C40 70 46 62 55 60 L79 55 Z"
              fill="#171720"
              stroke="#2A2A38"
              strokeWidth="1.2"
              strokeLinejoin="round"
            />

            {/* Back: Traps + Rhomboids + Lats + Erectors */}
            <path
              d="M82 48 L98 48 L117 61 L99 95 L90 108 L81 95 L63 61 Z"
              {...getMuscleProps('back')}
            />
            <path
              d="M60 80 L79 96 L86 135 L66 136 C61 116 58 96 60 80 Z"
              {...getMuscleProps('back')}
            />
            <path
              d="M120 80 L101 96 L94 135 L114 136 C119 116 122 96 120 80 Z"
              {...getMuscleProps('back')}
            />
            <path d="M77 126 L88 122 L88 156 L73 153 Z" {...getMuscleProps('back', 0.9)} />
            <path d="M103 126 L92 122 L92 156 L107 153 Z" {...getMuscleProps('back', 0.9)} />

            {/* Rear Shoulders */}
            <path
              d="M59 61 C47 63 39 73 40 88 C45 91 53 89 58 82 C60 75 61 67 59 61 Z"
              {...getMuscleProps('shoulders')}
            />
            <path
              d="M121 61 C133 63 141 73 140 88 C135 91 127 89 122 82 C120 75 119 67 121 61 Z"
              {...getMuscleProps('shoulders')}
            />

            {/* Triceps */}
            <path
              d="M41 91 C46 93 53 91 57 86 L55 129 C49 133 42 130 39 123 Z"
              {...getMuscleProps('triceps')}
            />
            <path
              d="M139 91 C134 93 127 91 123 86 L125 129 C131 133 138 130 141 123 Z"
              {...getMuscleProps('triceps')}
            />

            {/* Forearms (Back) */}
            <path
              d="M39 133 C45 134 51 135 53 140 L45 174 C40 176 34 174 31 169 Z"
              {...getMuscleProps('forearms')}
            />
            <path
              d="M141 133 C135 134 129 135 127 140 L135 174 C140 176 146 174 149 169 Z"
              {...getMuscleProps('forearms')}
            />

            {/* Glutes */}
            <path
              d="M62 158 C71 154 83 156 88 164 L88 195 C77 199 64 196 58 186 C57 175 58 165 62 158 Z"
              {...getMuscleProps('glutes')}
            />
            <path
              d="M118 158 C109 154 97 156 92 164 L92 195 C103 199 116 196 122 186 C123 175 122 165 118 158 Z"
              {...getMuscleProps('glutes')}
            />

            {/* Hamstrings */}
            <path
              d="M59 198 C68 202 79 202 87 199 L83 248 C76 250 67 249 61 244 C58 228 57 212 59 198 Z"
              {...getMuscleProps('hamstrings')}
            />
            <path
              d="M121 198 C112 202 101 202 93 199 L97 248 C104 250 113 249 119 244 C122 228 123 212 121 198 Z"
              {...getMuscleProps('hamstrings')}
            />

            {/* Calves (Back) */}
            <path
              d="M61 262 C69 258 78 260 82 268 C81 286 77 302 72 314 L65 314 C60 300 58 280 61 262 Z"
              {...getMuscleProps('calves')}
            />
            <path
              d="M119 262 C111 258 102 260 98 268 C99 286 103 302 108 314 L115 314 C120 300 122 280 119 262 Z"
              {...getMuscleProps('calves')}
            />
          </svg>
          <span className="mt-1 text-[10px] font-bold uppercase tracking-widest text-[#555568]">
            Back
          </span>
        </div>
      </div>

      {defaultTags.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5 border-t border-white/[0.06] pt-2.5">
          {defaultTags.map((tag) => (
            <span
              key={tag.muscle}
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-semibold ${
                tag.role === 'primary'
                  ? 'border-[#3B82F6]/35 bg-[#3B82F6]/15 text-[#60A5FA]'
                  : 'border-[#38BDF8]/25 bg-[#38BDF8]/10 text-[#38BDF8]'
              }`}
            >
              <span>{MUSCLE_LABELS[tag.muscle]}</span>
              {tag.sets > 0 && (
                <span className="tabular-nums opacity-75">· {tag.sets}</span>
              )}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
