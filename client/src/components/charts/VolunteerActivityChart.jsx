import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

export function VolunteerActivityChart({ data = [] }) {
  return (
    <div className="h-[250px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 5, right: 18, left: 0, bottom: 5 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" horizontal={false} />
          <XAxis type="number" tick={{ fill: '#94A3B8', fontSize: 11 }} axisLine={false} tickLine={false} />
          <YAxis type="category" dataKey="name" tick={{ fill: '#E2E8F0', fontSize: 11 }} axisLine={false} tickLine={false} width={68} />
          <Tooltip
            contentStyle={{
              backgroundColor: '#0B1325',
              border: '1px solid rgba(100,116,139,0.45)',
              borderRadius: '12px',
              color: '#F1F5F9',
              fontSize: '12px'
            }}
            labelFormatter={(_, payload) => payload?.[0]?.payload?.fullName || ''}
          />
          <Bar dataKey="completed" name="Completed Deliveries" radius={[0, 8, 8, 0]} barSize={18}>
            {data.map((entry, idx) => (
              <Cell key={entry.name} fill={entry.color || ['#38BDF8', '#14B8A6', '#F97316'][idx % 3]} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
