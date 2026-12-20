import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

export function DailyDonationsChart({ data = [] }) {
  return (
    <div className="h-[260px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
          <defs>
            <linearGradient id="blanketGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#38BDF8" stopOpacity={0.45} />
              <stop offset="95%" stopColor="#38BDF8" stopOpacity={0.02} />
            </linearGradient>
            <linearGradient id="jacketGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#14B8A6" stopOpacity={0.42} />
              <stop offset="95%" stopColor="#14B8A6" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" vertical={false} />
          <XAxis dataKey="label" tick={{ fill: '#94A3B8', fontSize: 11 }} axisLine={false} tickLine={false} />
          <YAxis tick={{ fill: '#94A3B8', fontSize: 11 }} axisLine={false} tickLine={false} />
          <Tooltip
            contentStyle={{
              backgroundColor: '#0B1325',
              border: '1px solid rgba(100,116,139,0.45)',
              borderRadius: '12px',
              color: '#F1F5F9',
              fontSize: '12px'
            }}
          />
          <Area type="monotone" dataKey="blankets" name="Blankets" stroke="#38BDF8" strokeWidth={2.4} fill="url(#blanketGrad)" />
          <Area type="monotone" dataKey="jackets" name="Jackets" stroke="#14B8A6" strokeWidth={2.4} fill="url(#jacketGrad)" />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
