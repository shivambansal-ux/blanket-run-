import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, PackageCheck, Save, Truck } from 'lucide-react';
import { AppLayout } from '../components/AppLayout.jsx';
import { PriorityBadge } from '../components/ui/PriorityBadge.jsx';
import { StatusBadge } from '../components/ui/StatusBadge.jsx';
import { LoadingState } from '../components/ui/LoadingState.jsx';
import { EmptyState } from '../components/ui/EmptyState.jsx';
import { api } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useRealtime } from '../context/RealtimeContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { formatRelativeTime } from '../lib/utils.js';

export default function ShelterManagerDashboard() {
  const { user } = useAuth();
  const { tick } = useRealtime();
  const { pushToast } = useToast();

  const [shelters, setShelters] = useState([]);
  const [selectedShelterId, setSelectedShelterId] = useState(user?.assigned_shelter_id || '');
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ required_blankets: 0, required_jackets: 0, available_blankets: 0, available_jackets: 0, priority_level: 'critical', notes: '' });
  const [saving, setSaving] = useState(false);

  const loadList = useCallback(async () => {
    const res = await api.get('/shelters');
    const list = res.shelters || [];
    setShelters(list);
    if (!selectedShelterId && list.length > 0) {
      setSelectedShelterId(user?.assigned_shelter_id || list[0].id);
    }
  }, [selectedShelterId, user?.assigned_shelter_id]);

  const loadDetail = useCallback(async (id) => {
    if (!id) return;
    try {
      const res = await api.get(`/shelters/${id}`);
      setDetail(res);
      setForm({
        required_blankets: res.shelter.required_blankets,
        required_jackets: res.shelter.required_jackets,
        available_blankets: res.shelter.available_blankets,
        available_jackets: res.shelter.available_jackets,
        priority_level: res.shelter.priority_level,
        notes: res.shelter.requirement_notes || ''
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadList();
  }, [loadList]);

  useEffect(() => {
    if (selectedShelterId) loadDetail(selectedShelterId);
  }, [selectedShelterId, loadDetail, tick.shelter, tick.pickup]);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!selectedShelterId) return;
    setSaving(true);
    try {
      const res = await api.patch(`/shelters/${selectedShelterId}/requirements`, form);
      pushToast({
        type: res.route_alerts?.length ? 'warning' : 'success',
        title: res.route_alerts?.length ? 'Requirements Reduced — Volunteers Notified!' : 'Shelter Requirements Published',
        message: `Live shortage: ${res.shelter.shortage_blankets} blankets & ${res.shelter.shortage_jackets} jackets.`
      });
      loadDetail(selectedShelterId);
    } catch (err) {
      pushToast({ type: 'error', title: 'Update Failed', message: err.message });
    } finally {
      setSaving(false);
    }
  };

  const confirmReceipt = async (delivery) => {
    try {
      await api.post(`/shelters/deliveries/${delivery.id}/confirm`, {
        proof_notes: `Verified ${delivery.blankets_delivered} blankets & ${delivery.jackets_delivered} jackets at shelter desk.`
      });
      pushToast({ type: 'success', title: 'Receipt Confirmed!', message: `${delivery.task_code} marked verified and volunteer thanked.` });
      loadDetail(selectedShelterId);
    } catch (err) {
      pushToast({ type: 'error', title: 'Confirmation Failed', message: err.message });
    }
  };

  if (loading || !detail) {
    return (
      <AppLayout title="Shelter Manager Portal" subtitle="Live requirements & delivery confirmations">
        <LoadingState />
      </AppLayout>
    );
  }

  const { shelter, deliveries } = detail;
  const incoming = deliveries.filter((d) => ['claimed', 'picked_up', 'in_transit'].includes(d.status));
  const awaitingConfirm = deliveries.filter((d) => d.status === 'delivered' && !d.confirmed_by_shelter);
  const completed = deliveries.filter((d) => d.status === 'delivered' && d.confirmed_by_shelter);

  return (
    <AppLayout
      title="Shelter Manager Portal"
      subtitle="Update requirements in real time, monitor incoming runs, and confirm received donations"
    >
      {/* Shelter Selector (Admin can switch; Shelter manager sees their assigned shelter) */}
      <div className="glass-card p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="font-mono text-xs text-sky-400">{shelter.code}</span>
            <h2 className="font-display text-xl font-bold text-white">{shelter.name}</h2>
            <PriorityBadge priority={shelter.priority_level} />
          </div>
          <p className="mt-1 text-xs text-slate-400">{shelter.address} · {shelter.current_residents}/{shelter.capacity_residents} residents</p>
        </div>

        {user?.role === 'admin' && (
          <select
            className="glass-input w-auto text-xs"
            value={selectedShelterId}
            onChange={(e) => setSelectedShelterId(e.target.value)}
          >
            {shelters.map((s) => (
              <option key={s.id} value={s.id}>{s.name} ({s.priority_level})</option>
            ))}
          </select>
        )}
      </div>

      {/* Summary Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="glass-card p-4">
          <p className="text-[11px] uppercase tracking-wider text-slate-400">Fulfilled Coverage</p>
          <p className="mt-1.5 font-display text-3xl font-bold text-teal-400">{shelter.fulfillment_percent}%</p>
        </div>
        <div className="glass-card p-4">
          <p className="text-[11px] uppercase tracking-wider text-slate-400">Blanket Shortage</p>
          <p className="mt-1.5 font-display text-3xl font-bold text-red-400">{shelter.shortage_blankets}</p>
        </div>
        <div className="glass-card p-4">
          <p className="text-[11px] uppercase tracking-wider text-slate-400">Jacket Shortage</p>
          <p className="mt-1.5 font-display text-3xl font-bold text-orange-400">{shelter.shortage_jackets}</p>
        </div>
        <div className="glass-card p-4">
          <p className="text-[11px] uppercase tracking-wider text-slate-400">Incoming Deliveries</p>
          <p className="mt-1.5 font-display text-3xl font-bold text-sky-400">{incoming.length}</p>
        </div>
      </div>

      <div className="grid xl:grid-cols-12 gap-5">
        {/* Live Requirement Editor */}
        <form onSubmit={handleSave} className="xl:col-span-5 glass-card p-6 space-y-4">
          <div>
            <h3 className="font-display text-base font-bold text-white">Live Requirement Controls</h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Changes immediately recalculate shortages and alert volunteers currently en route.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Required Blankets</label>
              <input type="number" min="0" className="glass-input" value={form.required_blankets} onChange={(e) => setForm({ ...form, required_blankets: Number(e.target.value) })} />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Required Jackets</label>
              <input type="number" min="0" className="glass-input" value={form.required_jackets} onChange={(e) => setForm({ ...form, required_jackets: Number(e.target.value) })} />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">On-Site Blankets</label>
              <input type="number" min="0" className="glass-input" value={form.available_blankets} onChange={(e) => setForm({ ...form, available_blankets: Number(e.target.value) })} />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">On-Site Jackets</label>
              <input type="number" min="0" className="glass-input" value={form.available_jackets} onChange={(e) => setForm({ ...form, available_jackets: Number(e.target.value) })} />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Priority Indicator</label>
            <select className="glass-input" value={form.priority_level} onChange={(e) => setForm({ ...form, priority_level: e.target.value })}>
              <option value="critical">Critical — Red</option>
              <option value="medium">Medium — Orange</option>
              <option value="normal">Normal — Green</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Status Note for Volunteers</label>
            <textarea rows="3" className="glass-input" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </div>
          <button type="submit" disabled={saving} className="btn-primary w-full">
            <Save className="h-4 w-4" />
            {saving ? 'Updating...' : 'Publish Live Requirements'}
          </button>
        </form>

        {/* Deliveries Lists */}
        <div className="xl:col-span-7 space-y-5">
          {/* Awaiting Confirmation */}
          {awaitingConfirm.length > 0 && (
            <div className="glass-card border-amber-500/40 bg-amber-500/5 p-5 space-y-3">
              <div className="flex items-center gap-2 text-amber-300">
                <AlertTriangle className="h-4 w-4" />
                <h3 className="font-display text-sm font-bold">Arrived — Awaiting Your Confirmation ({awaitingConfirm.length})</h3>
              </div>
              {awaitingConfirm.map((d) => (
                <div key={d.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/25 bg-[#0C1425] p-3.5">
                  <div>
                    <p className="text-sm font-semibold text-white">{d.task_code} · {d.volunteer_name}</p>
                    <p className="text-xs text-slate-400">Delivered {d.blankets_delivered} blankets &amp; {d.jackets_delivered} jackets · {formatRelativeTime(d.delivered_at)}</p>
                  </div>
                  <button onClick={() => confirmReceipt(d)} className="btn-primary py-2 px-3.5 text-xs">
                    <CheckCircle2 className="h-4 w-4" />
                    Confirm Received
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Incoming Runs */}
          <div className="glass-card p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Truck className="h-5 w-5 text-sky-400" />
              <h3 className="font-display text-base font-bold text-white">Incoming Deliveries ({incoming.length})</h3>
            </div>
            {incoming.length === 0 ? (
              <EmptyState icon={Truck} title="No incoming deliveries right now" description="When a volunteer claims a bundle for your shelter, it appears here live." />
            ) : (
              <div className="space-y-3">
                {incoming.map((d) => (
                  <div key={d.id} className="rounded-xl border border-slate-700/60 bg-slate-900/60 p-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-sky-300">{d.task_code}</span>
                        <StatusBadge status={d.status} />
                      </div>
                      <p className="mt-1 text-sm font-semibold text-white">{d.volunteer_name} <span className="text-xs font-normal text-slate-400">from {d.collection_point_name}</span></p>
                      <p className="text-xs text-teal-300 mt-0.5">{d.blankets_planned} blankets · {d.jackets_planned} jackets (~{d.estimated_minutes} min ETA)</p>
                    </div>
                    <p className="text-xs text-slate-400">{d.volunteer_phone || '—'}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Confirmed History */}
          <div className="glass-card p-6 space-y-4">
            <div className="flex items-center gap-2">
              <PackageCheck className="h-5 w-5 text-emerald-400" />
              <h3 className="font-display text-base font-bold text-white">Verified Received Donations ({completed.length})</h3>
            </div>
            {completed.length === 0 ? (
              <p className="text-xs text-slate-400">No verified deliveries yet.</p>
            ) : (
              <div className="space-y-2">
                {completed.map((d) => (
                  <div key={d.id} className="flex items-center justify-between rounded-xl bg-slate-900/50 border border-slate-800/70 px-4 py-3 text-xs">
                    <div>
                      <span className="font-mono font-semibold text-emerald-300 mr-2">{d.task_code}</span>
                      <span className="text-white font-medium">{d.volunteer_name}</span>
                      <span className="text-slate-400"> · {d.blankets_delivered}B, {d.jackets_delivered}J</span>
                    </div>
                    <span className="text-emerald-400 font-medium inline-flex items-center gap-1">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Confirmed
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
