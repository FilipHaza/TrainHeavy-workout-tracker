import { memo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { WeeklyTrendPoint } from '../../domain/analytics';
import { formatDecimal } from '../../domain/numbers';
import { usePrefersReducedMotion } from '../../hooks/usePrefersReducedMotion';

export type WeeklyTrendMetric = 'volumeKg' | 'workingSets' | 'sessions';

interface WeeklyTrendsChartProps {
  data: WeeklyTrendPoint[];
  metric: WeeklyTrendMetric;
}

const CHART_MARGIN = { top: 10, right: 8, left: -12, bottom: 2 };
const AXIS_TICK = { fill: '#8E8EA0', fontSize: 10 };
const TOOLTIP_STYLE = {
  backgroundColor: '#1B1B24',
  border: '1px solid rgba(255,255,255,0.1)',
  borderRadius: '12px',
  fontSize: '12px',
  color: '#F4F4F7',
};
const BAR_RADIUS: [number, number, number, number] = [4, 4, 0, 0];

function WeeklyTrendsChartImpl({ data, metric }: WeeklyTrendsChartProps) {
  const reducedMotion = usePrefersReducedMotion();

  const metricLabel =
    metric === 'volumeKg'
      ? 'Volume'
      : metric === 'workingSets'
        ? 'Working Sets'
        : 'Workouts';

  return (
    <div className="h-52 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={CHART_MARGIN}>
          <CartesianGrid stroke="rgba(255,255,255,0.06)" strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey="label"
            tick={AXIS_TICK}
            tickMargin={6}
            axisLine={false}
            tickLine={false}
            interval={1}
          />
          <YAxis
            tick={AXIS_TICK}
            tickMargin={4}
            axisLine={false}
            tickLine={false}
            allowDecimals={false}
          />
          <Tooltip
            contentStyle={TOOLTIP_STYLE}
            cursor={{ fill: 'rgba(255,255,255,0.04)' }}
            formatter={(val: number | string) => {
              const num = typeof val === 'number' ? val : Number(val);
              if (metric === 'volumeKg') {
                return [`${Number.isFinite(num) ? formatDecimal(num) : val} kg`, metricLabel];
              }
              return [String(val), metricLabel];
            }}
          />
          <Bar
            dataKey={metric}
            fill="#3B82F6"
            radius={BAR_RADIUS}
            isAnimationActive={!reducedMotion}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export default memo(WeeklyTrendsChartImpl);
