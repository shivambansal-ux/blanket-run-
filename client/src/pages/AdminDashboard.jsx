import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  CheckCircle2,
  Clock,
  HeartHandshake,
  Shirt,
  Truck,
  Users,
  Zap
} from 'lucide-react';
import { AppLayout } from '../components/AppLayout.jsx';
import { StatCard } from '../components/ui/StatCard.jsx';
import { PriorityBadge } from '../components/ui/PriorityBadge.jsx';
import { SampleDataBanner } from '../components/ui/SampleDataBanner.jsx';
import { LoadingState } from '../components/ui/LoadingState.jsx';
import { DailyDonationsChart } from '../components/charts/DailyDonationsChart.jsx';
import { DistributionChart } from '../components/charts/DistributionChart.jsx';
import { InventoryStatusChart } from '../components/charts/InventoryStatusChart.jsx';
import { VolunteerActivityChart } from '../components/charts/VolunteerActivityChart.jsx';
import { api } from '../lib/api.js';
import { useRealtime } from '../context/RealtimeContext.jsx';
import { formatRelativeTime } from '../lib/utils.js';

export default function AdminDashboard() {
  const { tick } = useRealtime();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadStats = useCallback(async () => {
    try {
      const res = await api.get('/dashboard/stats');
      setData(res);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStats();
  }, [loadStats, tick.dashboard]);

  if (loading || !data) {
    return (
      <AppLayout title="Admin Operations Dashboard" subtitle="Real-time command center">
        <LoadingState label="Aggregating live relief telemetry..." />
      </AppLayout>
    );
  }

  const { kpis, charts, urgent_shelters, recent_activity } = data;

  return (
    <AppLayout
      title="Admin Operations Dashboard"
      subtitle="Live donations, inventory allocation, shelter urgency & volunteer dispatch"
    >
      <SampleDataBanner />

      {/* Top KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          title="Blankets Collected"
          value={kpis.total_blankets_collected.toLocaleString()}
          subtitle={`${kpis.available_blankets} currently available for pickup`}
          icon={HeartHandshake}
          accent="blue"
          delay={0}
        />
        <StatCard
          title="Jackets Collected"
          value={kpis.total_jackets_collected.toLocaleString()}
          subtitle={`${kpis.available_jackets} currently available for pickup`}
          icon={Shirt}
          accent="teal"
          delay={0.05}
        />
        <StatCard
          title="Available Donation Stock"
          value={kpis.available_stock_total.toLocaleString()}
          subtitle={`${kpis.reserved_stock_total} items reserved on active routes`}
          icon={Boxes}
          accent="orange"
          delay={0.1}
        />
        <StatCard
          title="Urgent Shelters"
          value={kpis.urgent_shelters_count}
          subtitle="Marked critical priority tonight"
          icon={AlertTriangle}
          accent="red"
          delay={0.15}
        />
      </div>

      {/* Secondary Operations Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="glass-card p-4 flex items-center gap-3.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-500/15 text-teal-400">
            <Users className="h-5 w-5" />
          </div>
          <div>
            <p className="text-[11px] uppercase tracking-wider text-slate-400">Active Volunteers</p>
            <p className="font-display text-2xl font-bold text-white">{kpis.active_volunteers}</p>
          </div>
        </div>
        <div className="glass-card p-4 flex items-center gap-3.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/15 text-sky-400">
            <Clock className="h-5 w-5" />
          </div>
          <div>
            <p className="text-[11px] uppercase tracking-wider text-slate-400">Pending Pickups</p>
            <p className="font-display text-2xl font-bold text-white">{kpis.pending_pickups}</p>
          </div>
        </div>
        <div className="glass-card p-4 flex items-center gap-3.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-500/15 text-orange-400">
            <Truck className="h-5 w-5" />
          </div>
          <div>
            <p className="text-[11px] uppercase tracking-wider text-slate-400">In Transit</p>
            <p className="font-display text-2xl font-bold text-white">{kpis.in_transit}</p>
          </div>
        </div>
        <div className="glass-card p-4 flex items-center gap-3.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
            <CheckCircle2 className="h-5 w-5" />
          </div>
          <div>
            <p className="text-[11px] uppercase tracking-wider text-slate-400">Completed Deliveries</p>
            <p className="font-display text-2xl font-bold text-white">{kpis.completed_deliveries}</p>
          </div>
        </div>
      </div>

      {/* Charts Row 1 */}
      <div className="grid xl:grid-cols-2 gap-5">
        <div className="glass-card p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-display text-base font-bold text-white">Daily Donations (Last 7 Days)</h3>
              <p className="text-xs text-slate-400">Blankets &amp; jackets logged across collection hubs</p>
            </div>
            <span className="rounded-lg bg-blue-500/15 border border-blue-500/25 px-2.5 py-1 text-[11px] font-medium text-sky-300">
              Live Sync
            </span>
          </div>
          <DailyDonationsChart data={charts.daily_donations} />
        </div>

        <div className="glass-card p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-display text-base font-bold text-white">Shelter Coverage vs. Shortage</h3>
              <p className="text-xs text-slate-400">Priority gap analysis across active shelters</p>
            </div>
            <Link to="/shelters" className="inline-flex items-center gap-1 text-xs font-medium text-teal-400 hover:text-teal-300">
              Manage <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <DistributionChart data={charts.distribution_by_shelter} />
        </div>
      </div>

      {/* Charts Row 2 */}
      <div className="grid xl:grid-cols-2 gap-5">
        <div className="glass-card p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-display text-base font-bold text-white">Inventory Status by Collection Point</h3>
              <p className="text-xs text-slate-400">Available stock vs. reserved bundles</p>
            </div>
            <Link to="/inventory" className="inline-flex items-center gap-1 text-xs font-medium text-sky-400 hover:text-sky-300">
              Inventory <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <InventoryStatusChart data={charts.inventory_status} />
        </div>

        <div className="glass-card p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-display text-base font-bold text-white">Volunteer Activity Leaderboard</h3>
              <p className="text-xs text-slate-400">Top contributors by completed deliveries</p>
            </div>
            <Link to="/users" className="inline-flex items-center gap-1 text-xs font-medium text-orange-400 hover:text-orange-300">
              All Users <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <VolunteerActivityChart data={charts.volunteer_activity} />
        </div>
      </div>

      {/* Urgent Shelters + Live Audit Feed */}
      <div className="grid xl:grid-cols-12 gap-5">
        <div className="xl:col-span-7 glass-card p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-display text-base font-bold text-white">Shelters Requiring Urgent Help</h3>
              <p className="text-xs text-slate-400">Immediate shortages ranked by severity</p>
            </div>
            <Link to="/smart-lab" className="btn-orange py-1.5 px-3 text-xs">
              <Zap className="h-3.5 w-3.5" />
              Test Atomic Lock
            </Link>
          </div>

          <div className="space-y-3">
            {urgent_shelters.length === 0 ? (
              <p className="text-sm text-emerald-300 py-6 text-center">All shelters are currently stabilized!</p>
            ) : (
              urgent_shelters.map((s) => (
                <div key={s.id} className="rounded-xl border border-red-500/25 bg-red-500/5 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs text-red-300">{s.code}</span>
                        <h4 className="text-sm font-bold text-white">{s.name}</h4>
                        <PriorityBadge priority={s.priority_level} />
                      </div>
                      <p className="mt-1 text-xs text-slate-400">{s.address}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-bold text-red-300">-{s.total_shortage} items</p>
                      <p className="text-[11px] text-slate-400">{s.shortage_blankets}B · {s.shortage_jackets}J needed</p>
                    </div>
                  </div>
                  <div className="mt-3">
                    <div className="flex justify-between text-[10px] text-slate-400 mb-1">
                      <span>Fulfillment</span>
                      <span>{s.fulfillment_percent}%</span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-red-500 to-orange-400 transition-all duration-500"
                        style={{ width: `${s.fulfillment_percent}%` }}
                      />
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="xl:col-span-5 glass-card p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-display text-base font-bold text-white">Recent Transactions</h3>
            <Link to="/history" className="text-xs font-medium text-sky-400 hover:text-sky-300">View all</Link>
          </div>
          <div className="space-y-3 max-h-[360px] overflow-y-auto pr-1">
            {recent_activity.map((tx) => (
              <div key={tx.id} className="flex items-start gap-3 rounded-xl bg-slate-900/55 border border-slate-800/70 p-3">
                <span className={`mt-1 h-2 w-2 rounded-full shrink-0 ${
                  tx.action.includes('BLOCKED') ? 'bg-red-400'
                    : tx.action.includes('RELEASED') ? 'bg-amber-400'
                      : tx.action.includes('CONFIRMED') || tx.action.includes('COMPLETED') ? 'bg-emerald-400'
                        : 'bg-sky-400'
                }`} />
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-slate-200 leading-relaxed">{tx.summary}</p>
                  <div className="mt-1 flex items-center gap-2 text-[10px] text-slate-500">
                    <span className="font-mono text-slate-400">{tx.action}</span>
                    <span>·</span>
                    <span>{formatRelativeTime(tx.created_at)}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
