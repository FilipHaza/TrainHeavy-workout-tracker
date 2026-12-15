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
import { formatDecimal } from '../../domain/numbers';
import { usePrefersReducedMotion } from '../../hooks/usePrefersReducedMotion';

export interface BodyweightChartPoint {
  label: string;
  weight: number;
}

interface BodyweightTrendChartProps {
  data: BodyweightChartPoint[];
}

const CHART_MARGIN = { top: 8, right: 8, left: -12, bottom: 2 };
const AXIS_TICK = { fill: '#8E8EA0', fontSize: 10 };
const Y_DOMAIN: [string, string] = ['auto', 'auto'];
const TOOLTIP_STYLE = {
  backgroundColor: '#1B1B24',
  border: '1px solid rgba(255,255,255,0.1)',
  borderRadius: '12px',
  fontSize: '12px',
  color: '#F4F4F7',
};
const DOT = { r: 3, fill: '#10B981', stroke: '#09090B', strokeWidth: 1.5 };

function formatTooltip(val: number | string): [string, string] {
  const n = typeof val === 'number' ? val : Number(val);
  return [`${Number.isFinite(n) ? formatDecimal(n) : val} kg`, 'Bodyweight'];
}

function BodyweightTrendChart({ data }: BodyweightTrendChartProps) {
  const reducedMotion = usePrefersReducedMotion();

  return (
    <div className="h-44 w-full pt-1">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={CHART_MARGIN}>
          <defs>
            <linearGradient id="bwArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#10B981" stopOpacity={0.32} />
              <stop offset="100%" stopColor="#10B981" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="rgba(255,255,255,0.06)" strokeDasharray="3 3" />
          <XAxis dataKey="label" tick={AXIS_TICK} tickMargin={6} axisLine={false} tickLine={false} />
          <YAxis
            tick={AXIS_TICK}
            tickMargin={4}
            axisLine={false}
            tickLine={false}
            domain={Y_DOMAIN}
          />
          <Tooltip contentStyle={TOOLTIP_STYLE} formatter={formatTooltip} />
          <Area
            type="monotone"
            dataKey="weight"
            stroke="#10B981"
            strokeWidth={2}
            fill="url(#bwArea)"
            dot={DOT}
            isAnimationActive={!reducedMotion}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export default memo(BodyweightTrendChart);
