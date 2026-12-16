import type { MuscleRegionStat } from '../../domain/analytics';
import { formatDecimal } from '../../domain/numbers';

interface MuscleDistributionChartProps {
  items: MuscleRegionStat[];
  totalWeightedSets: number;
}

export function MuscleDistributionChart({
  items,
  totalWeightedSets,
}: MuscleDistributionChartProps) {
  if (totalWeightedSets === 0 || items.length === 0) {
    return (
      <div className="rounded-xl bg-[#1B1B24]/50 p-4 text-center text-xs text-[#8E8EA0]">
        No completed sets in this time range yet.
      </div>
    );
  }

  const maxSets = Math.max(...items.map((item) => item.weightedSets), 1);

  return (
    <div className="space-y-3">
      <div className="space-y-2.5">
        {items.map((item) => {
          const widthPct = Math.max(4, Math.round((item.weightedSets / maxSets) * 100));
          return (
            <div key={item.region} className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: item.color }}
                  />
                  <span className="truncate font-semibold text-[#F4F4F7]">
                    {item.label}
                  </span>
                </div>
                <div className="shrink-0 tabular-nums text-[#C4C4D0]">
                  <span className="font-bold text-[#F4F4F7]">
                    {formatDecimal(item.weightedSets)}
                  </span>{' '}
                  <span className="text-[#8E8EA0]">sets</span>
                  <span className="ml-1.5 text-[11px] text-[#8E8EA0]">
                    ({Math.round(item.percentage)}%)
                  </span>
                </div>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-white/[0.06]">
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${widthPct}%`,
                    backgroundColor: item.color,
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>

      <div className="border-t border-white/[0.06] pt-2 text-[11px] text-[#555568]">
        Primary 1× · Secondary 0.5× (working sets)
      </div>
    </div>
  );
}
