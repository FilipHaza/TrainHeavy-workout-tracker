import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

export interface BodyweightChartPoint {
  label: string;
  weight: number;
}

interface BodyweightTrendChartProps {
  data: BodyweightChartPoint[];
}

export default function BodyweightTrendChart({ data }: BodyweightTrendChartProps) {
  return (
    <div className="h-44 w-full pt-1">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 2 }}>
          <defs>
            <linearGradient id="bwArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#10B981" stopOpacity={0.32} />
              <stop offset="100%" stopColor="#10B981" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="rgba(255,255,255,0.06)" strokeDasharray="3 3" />
          <XAxis
            dataKey="label"
            tick={{ fill: '#8E8EA0', fontSize: 10 }}
            tickMargin={6}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            tick={{ fill: '#8E8EA0', fontSize: 10 }}
            tickMargin={4}
            axisLine={false}
            tickLine={false}
            domain={['auto', 'auto']}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: '#1B1B24',
              border: '1px solid rgba(255,255,255,0.1)',
              borderRadius: '12px',
              fontSize: '12px',
              color: '#F4F4F7',
            }}
            formatter={(val: number | string) => [`${val} kg`, 'Bodyweight']}
          />
          <Area
            type="monotone"
            dataKey="weight"
            stroke="#10B981"
            strokeWidth={2}
            fill="url(#bwArea)"
            dot={{ r: 3, fill: '#10B981', stroke: '#09090B', strokeWidth: 1.5 }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
