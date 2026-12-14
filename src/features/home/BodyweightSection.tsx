import { Pencil, Plus, Scale } from 'lucide-react';
import { lazy, Suspense, useMemo, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { formatDecimal } from '../../domain/numbers';
import type { BodyWeightEntry, Settings } from '../../domain/types';

const BodyweightTrendChart = lazy(() => import('./BodyweightTrendChart'));

interface BodyweightSectionProps {
  settings: Settings | undefined;
  bodyWeights: BodyWeightEntry[] | undefined;
  onEditProfile: () => void;
  onAddWeight: () => void;
  onEditWeight: (entry: BodyWeightEntry) => void;
}

export function BodyweightSection({
  settings,
  bodyWeights,
  onEditProfile,
  onAddWeight,
  onEditWeight,
}: BodyweightSectionProps) {
  const [showAllWeights, setShowAllWeights] = useState(false);

  const weightChartData = useMemo(() => {
    if (!bodyWeights || bodyWeights.length < 2) return [];
    return [...bodyWeights]
      .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt))
      .slice(-20)
      .map((entry) => ({
        label: new Date(`${entry.date}T12:00:00`).toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
        }),
        weight: entry.weightKg,
      }));
  }, [bodyWeights]);

  const displayedWeights = showAllWeights
    ? (bodyWeights ?? [])
    : (bodyWeights ?? []).slice(0, 5);

  return (
    <section className="rounded-2xl border border-white/[0.08] bg-[#121217] p-4 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Scale className="h-4 w-4 text-[#3B82F6]" />
          <div>
            <h2 className="text-sm font-bold text-[#F4F4F7]">Profile &amp; Bodyweight</h2>
            <p className="text-[11px] text-[#8E8EA0]">
              {settings?.heightCm ? `${settings.heightCm} cm` : 'Set height'}
              {settings?.targetWeightKg
                ? ` · Goal: ${formatDecimal(settings.targetWeightKg)} kg`
                : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <Button size="sm" variant="secondary" onClick={onEditProfile}>
            <Pencil className="h-3.5 w-3.5" />
          </Button>
          <Button size="sm" onClick={onAddWeight}>
            <Plus className="h-3.5 w-3.5" />
            Weight
          </Button>
        </div>
      </div>

      {/* Lazy-loaded bodyweight trend chart */}
      {weightChartData.length >= 2 && (
        <Suspense
          fallback={
            <div className="flex h-44 w-full items-center justify-center rounded-xl bg-[#1B1B24]/30 text-xs text-[#8E8EA0]">
              Loading chart...
            </div>
          }
        >
          <BodyweightTrendChart data={weightChartData} />
        </Suspense>
      )}

      {/* Weight Entries List */}
      {!bodyWeights || bodyWeights.length === 0 ? (
        <div className="rounded-xl border border-dashed border-white/[0.1] bg-[#1B1B24]/30 px-4 py-5 text-center text-xs text-[#8E8EA0]">
          No bodyweight entries yet. Tap <strong className="text-[#F4F4F7]">+ Weight</strong> to
          track your weight trend.
        </div>
      ) : (
        <div className="space-y-1.5">
          {displayedWeights.map((entry) => (
            <button
              key={entry.id}
              type="button"
              onClick={() => onEditWeight(entry)}
              className="flex w-full items-center justify-between gap-3 rounded-xl bg-[#1B1B24]/60 px-3 py-2 text-left hover:bg-[#1B1B24] cursor-pointer transition-colors"
            >
              <div className="min-w-0">
                <div className="text-xs font-semibold tabular-nums text-[#F4F4F7]">
                  {new Date(`${entry.date}T12:00:00`).toLocaleDateString('en-US', {
                    weekday: 'short',
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                  })}
                </div>
                {entry.note && (
                  <div className="truncate text-[11px] text-[#8E8EA0]">{entry.note}</div>
                )}
              </div>
              <span className="shrink-0 text-sm font-extrabold tabular-nums text-[#10B981]">
                {formatDecimal(entry.weightKg)} kg
              </span>
            </button>
          ))}

          {bodyWeights.length > 5 && (
            <button
              type="button"
              onClick={() => setShowAllWeights((v) => !v)}
              className="w-full py-1.5 text-center text-xs font-semibold text-[#60A5FA] cursor-pointer"
            >
              {showAllWeights ? 'Show less' : `Show all (${bodyWeights.length})`}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
