import { useCallback, useEffect, useState } from 'react';
import { History, Search } from 'lucide-react';
import { AppLayout } from '../components/AppLayout.jsx';
import { LoadingState } from '../components/ui/LoadingState.jsx';
import { EmptyState } from '../components/ui/EmptyState.jsx';
import { api } from '../lib/api.js';
import { useRealtime } from '../context/RealtimeContext.jsx';
import { formatDateTime } from '../lib/utils.js';

export default function HistoryPage() {
  const { tick } = useRealtime();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [actionFilter, setActionFilter] = useState('all');

  const loadHistory = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (actionFilter !== 'all') params.set('action', actionFilter);
      if (search.trim()) params.set('search', search.trim());
      const res = await api.get(`/dashboard/history?${params.toString()}`);
      setRows(res.history || []);
    } finally {
      setLoading(false);
    }
  }, [actionFilter, search]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory, tick.dashboard]);

  const badgeClass = (action) => {
    if (action.includes('BLOCKED')) return 'bg-red-500/15 text-red-300 border-red-500/35';
    if (action.includes('CLAIMED')) return 'bg-blue-500/15 text-sky-300 border-blue-500/35';
    if (action.includes('RELEASED')) return 'bg-amber-500/15 text-amber-300 border-amber-500/35';
    if (action.includes('COMPLETED') || action.includes('CONFIRMED')) return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35';
    if (action.includes('SHELTER') || action.includes('REROUTED')) return 'bg-orange-500/15 text-orange-300 border-orange-500/35';
    return 'bg-slate-800 text-slate-300 border-slate-700';
  };

  return (
    <AppLayout title="Audit & Transaction History" subtitle="Immutable log of claims, conflicts, stock updates & shelter changes">
      <div className="glass-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative">
            <Search className="h-4 w-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              className="glass-input pl-9 py-2 text-xs w-64"
              placeholder="Search actor, task or summary..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select className="glass-input py-2 text-xs w-auto" value={actionFilter} onChange={(e) => setActionFilter(e.target.value)}>
            <option value="all">All Actions</option>
            <option value="PICKUP_CLAIMED">Pickup Claimed</option>
            <option value="DUPLICATE_CLAIM_BLOCKED">Duplicate Claim Blocked</option>
            <option value="PICKUP_RELEASED">Pickup Released</option>
            <option value="STATUS_UPDATED">Status Updated</option>
            <option value="DELIVERY_COMPLETED">Delivery Completed</option>
            <option value="DELIVERY_CONFIRMED">Delivery Confirmed</option>
            <option value="DELIVERY_REROUTED">Delivery Rerouted</option>
            <option value="SHELTER_NEED_UPDATED">Shelter Need Updated</option>
            <option value="DONATION_ADDED">Donation Added</option>
          </select>
        </div>

        {loading ? (
          <LoadingState />
        ) : rows.length === 0 ? (
          <EmptyState icon={History} title="No matching audit events" description="Adjust filters to inspect system transactions." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
                  <th className="py-3 pr-3">Action</th>
                  <th className="py-3 px-3">Summary</th>
                  <th className="py-3 px-3">Actor</th>
                  <th className="py-3 pl-3 text-right">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/50">
                {rows.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-800/35">
                    <td className="py-3 pr-3 whitespace-nowrap">
                      <span className={`inline-flex rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold ${badgeClass(r.action)}`}>
                        {r.action}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-slate-200 max-w-xl">{r.summary}</td>
                    <td className="py-3 px-3">
                      <p className="font-medium text-white">{r.actor_name || 'System'}</p>
                      <p className="text-[10px] text-slate-500 capitalize">{(r.actor_role || '').replace('_', ' ')}</p>
                    </td>
                    <td className="py-3 pl-3 text-right font-mono text-[11px] text-slate-400 whitespace-nowrap">
                      {formatDateTime(r.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </AppLayout>
  );
}
