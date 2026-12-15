import { memo } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { usePrefersReducedMotion } from '../../hooks/usePrefersReducedMotion';

export interface ExerciseChartPoint {
  label: string;
  value: number;
}

interface ExerciseProgressChartProps {
  data: ExerciseChartPoint[];
  metricLabel: string;
  metricUnit: string;
}

const CHART_MARGIN = { top: 10, right: 10, left: -8, bottom: 4 };
const AXIS_TICK = { fill: '#8E8EA0', fontSize: 11 };
const Y_DOMAIN: [string, string] = ['auto', 'auto'];
const TOOLTIP_STYLE = {
  backgroundColor: '#1B1B24',
  border: '1px solid rgba(255,255,255,0.1)',
  borderRadius: '12px',
  fontSize: '12px',
  color: '#F4F4F7',
};
const DOT = { r: 3.5, fill: '#3B82F6', stroke: '#09090B', strokeWidth: 1.5 };
const ACTIVE_DOT = { r: 5, fill: '#60A5FA' };

function ExerciseProgressChartImpl({ data, metricLabel, metricUnit }: ExerciseProgressChartProps) {
  const reducedMotion = usePrefersReducedMotion();

  return (
    <div className="h-56 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={CHART_MARGIN}>
          <defs>
            <linearGradient id="trainHeavyArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#3B82F6" stopOpacity={0.35} />
              <stop offset="100%" stopColor="#3B82F6" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="rgba(255,255,255,0.06)" strokeDasharray="3 3" />
          <XAxis dataKey="label" tick={AXIS_TICK} tickMargin={8} axisLine={false} tickLine={false} />
          <YAxis
            tick={AXIS_TICK}
            tickMargin={6}
            axisLine={false}
            tickLine={false}
            domain={Y_DOMAIN}
          />
          <Tooltip
            contentStyle={TOOLTIP_STYLE}
            formatter={(val: number | string) => [`${val} ${metricUnit}`, metricLabel]}
          />
          <Area
            type="monotone"
            dataKey="value"
            stroke="#3B82F6"
            strokeWidth={2.5}
            fill="url(#trainHeavyArea)"
            dot={DOT}
            activeDot={ACTIVE_DOT}
            isAnimationActive={!reducedMotion}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

const ExerciseProgressChart = memo(ExerciseProgressChartImpl);
export default ExerciseProgressChart;
