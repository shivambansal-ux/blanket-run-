import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Building2, Compass, Edit3, MapPin, Search, Truck } from 'lucide-react';
import { AppLayout } from '../components/AppLayout.jsx';
import { PriorityBadge } from '../components/ui/PriorityBadge.jsx';
import { Modal } from '../components/ui/Modal.jsx';
import { LoadingState } from '../components/ui/LoadingState.jsx';
import { EmptyState } from '../components/ui/EmptyState.jsx';
import { api } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useRealtime } from '../context/RealtimeContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { formatRelativeTime } from '../lib/utils.js';

export default function SheltersPage() {
  const { user } = useAuth();
  const { tick } = useRealtime();
  const { pushToast } = useToast();
  const canEdit = user?.role === 'admin' || user?.role === 'shelter_manager';

  const [shelters, setShelters] = useState([]);
  const [loading, setLoading] = useState(true);
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [search, setSearch] = useState('');

  const [editingShelter, setEditingShelter] = useState(null);
  const [reqForm, setReqForm] = useState({ required_blankets: 0, required_jackets: 0, available_blankets: 0, available_jackets: 0, priority_level: '', notes: '' });
  const [saving, setSaving] = useState(false);

  const [altModal, setAltModal] = useState(null);
  const [alternatives, setAlternatives] = useState([]);
  const [routeAlerts, setRouteAlerts] = useState([]);

  const loadShelters = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (priorityFilter !== 'all') params.set('priority', priorityFilter);
      if (search.trim()) params.set('search', search.trim());
      const res = await api.get(`/shelters?${params.toString()}`);
      setShelters(res.shelters || []);
    } finally {
      setLoading(false);
    }
  }, [priorityFilter, search]);

  useEffect(() => {
    loadShelters();
  }, [loadShelters, tick.shelter]);

  const openEditor = (s) => {
    setEditingShelter(s);
    setReqForm({
      required_blankets: s.required_blankets,
      required_jackets: s.required_jackets,
      available_blankets: s.available_blankets,
      available_jackets: s.available_jackets,
      priority_level: s.priority_level,
      notes: s.requirement_notes || ''
    });
  };

  const handleSaveRequirements = async (e) => {
    e.preventDefault();
    if (!editingShelter) return;
    setSaving(true);
    try {
      const res = await api.patch(`/shelters/${editingShelter.id}/requirements`, {
        ...reqForm,
        priority_level: reqForm.priority_level || undefined
      });
      setEditingShelter(null);
      if (res.route_alerts?.length > 0) {
        setRouteAlerts(res.route_alerts);
        pushToast({
          type: 'warning',
          title: `Over-Delivery Guard Triggered!`,
          message: `${res.route_alerts.length} active volunteer delivery(s) notified with alternative nearby shelters.`
        });
      } else {
        pushToast({
          type: 'success',
          title: `Requirements Updated`,
          message: `${res.shelter.name} shortage recalculated to ${res.shelter.shortage_blankets}B / ${res.shelter.shortage_jackets}J.`
        });
      }
      loadShelters();
    } catch (err) {
      pushToast({ type: 'error', title: 'Update Failed', message: err.message });
    } finally {
      setSaving(false);
    }
  };

  const viewAlternatives = async (s) => {
    setAltModal(s);
    setAlternatives([]);
    try {
      const res = await api.get(`/shelters/${s.id}/alternatives?blankets=20&jackets=12`);
      setAlternatives(res.alternatives || []);
    } catch {
      setAlternatives([]);
    }
  };

  const handleReroute = async (deliveryId, newShelterId, newName) => {
    try {
      await api.post(`/shelters/deliveries/${deliveryId}/reroute`, {
        new_shelter_id: newShelterId,
        reason: 'Smart reroute after shelter demand decreased'
      });
      pushToast({ type: 'success', title: 'Delivery Rerouted', message: `En-route bundle redirected to ${newName}.` });
      setRouteAlerts((prev) => prev.filter((a) => a.delivery_id !== deliveryId));
      loadShelters();
    } catch (err) {
      pushToast({ type: 'error', title: 'Reroute Failed', message: err.message });
    }
  };

  if (loading) {
    return (
      <AppLayout title="Shelter Need Management" subtitle="Live demand, shortages & smart rerouting">
        <LoadingState />
      </AppLayout>
    );
  }

  return (
    <AppLayout
      title="Shelter Need Management"
      subtitle="Dynamic requirements, shortage tracking, priority alerts & nearby shelter suggestions"
    >
      {/* Active Smart Over-Delivery Alerts */}
      {routeAlerts.length > 0 && (
        <div className="rounded-2xl border border-orange-500/45 bg-orange-500/10 p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <AlertTriangle className="h-5 w-5 text-orange-400 shrink-0 mt-0.5" />
              <div>
                <h3 className="font-display text-sm font-bold text-orange-200">
                  Smart Shelter Need Guard — Over-Delivery Risk Detected
                </h3>
                <p className="text-xs text-orange-200/80 mt-0.5">
                  The following en-route volunteers have already been notified. Reroute surplus stock to a recommended nearby shelter below.
                </p>
              </div>
            </div>
            <button onClick={() => setRouteAlerts([])} className="text-xs text-orange-300 hover:text-white">Dismiss</button>
          </div>
          <div className="grid md:grid-cols-2 gap-3">
            {routeAlerts.map((a) => (
              <div key={a.delivery_id} className="rounded-xl border border-orange-500/30 bg-[#0C1426]/90 p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-bold text-white">{a.task_code} · {a.volunteer_name}</span>
                  <span className="text-[11px] font-semibold text-orange-300">
                    Surplus: +{a.excess_blankets}B / +{a.excess_jackets}J
                  </span>
                </div>
                <p className="text-[11px] text-slate-400">
                  Suggested drop here: {a.suggested_drop_blankets} blankets, {a.suggested_drop_jackets} jackets. Or reroute entire bundle:
                </p>
                <div className="flex flex-wrap gap-2">
                  {a.alternatives.map((alt) => (
                    <button
                      key={alt.id}
                      onClick={() => handleReroute(a.delivery_id, alt.id, alt.name)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-teal-500/35 bg-teal-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-teal-200 hover:bg-teal-500/25 transition-colors"
                    >
                      <Compass className="h-3.5 w-3.5" />
                      Reroute → {alt.name} ({alt.distance_km} km)
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {['all', 'critical', 'medium', 'normal'].map((p) => (
            <button
              key={p}
              onClick={() => setPriorityFilter(p)}
              className={`rounded-xl px-3.5 py-2 text-xs font-semibold capitalize transition-all border ${
                priorityFilter === p
                  ? p === 'critical' ? 'bg-red-500/20 border-red-500/50 text-red-200'
                    : p === 'medium' ? 'bg-orange-500/20 border-orange-500/50 text-orange-200'
                      : p === 'normal' ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-200'
                        : 'bg-blue-600/25 border-blue-500/50 text-white'
                  : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:text-white'
              }`}
            >
              {p === 'all' ? 'All Shelters' : p}
            </button>
          ))}
        </div>
        <div className="relative">
          <Search className="h-4 w-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            className="glass-input pl-9 py-2 text-xs w-60"
            placeholder="Search shelter name or area..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {/* Shelters Grid */}
      {shelters.length === 0 ? (
        <EmptyState icon={Building2} title="No shelters match filter" description="Try clearing the search or selecting All Shelters." />
      ) : (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-5">
          {shelters.map((s) => {
            const barColor = s.priority_level === 'critical'
              ? 'from-red-500 to-orange-400'
              : s.priority_level === 'medium'
                ? 'from-orange-500 to-amber-300'
                : 'from-emerald-500 to-teal-300';
            const canEditThis = user?.role === 'admin' || (user?.role === 'shelter_manager' && (!user.assigned_shelter_id || user.assigned_shelter_id === s.id));

            return (
              <div key={s.id} className="glass-card-hover p-5 flex flex-col justify-between">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-mono text-[11px] text-slate-400">{s.code}</span>
                      <h3 className="font-display text-base font-bold text-white">{s.name}</h3>
                      <p className="mt-0.5 text-xs text-slate-400 flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                        {s.address}
                      </p>
                    </div>
                    <PriorityBadge priority={s.priority_level} />
                  </div>

                  {/* Need Matrix */}
                  <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-xl bg-slate-900/75 border border-slate-800 p-2.5">
                      <p className="text-[10px] uppercase tracking-wider text-slate-400">Required</p>
                      <p className="mt-1 text-sm font-bold text-white">{s.required_blankets}B · {s.required_jackets}J</p>
                    </div>
                    <div className="rounded-xl bg-teal-500/10 border border-teal-500/20 p-2.5">
                      <p className="text-[10px] uppercase tracking-wider text-teal-300">In Stock</p>
                      <p className="mt-1 text-sm font-bold text-teal-200">{s.available_blankets}B · {s.available_jackets}J</p>
                    </div>
                    <div className={`rounded-xl border p-2.5 ${
                      s.total_shortage > 0
                        ? s.priority_level === 'critical' ? 'bg-red-500/15 border-red-500/30' : 'bg-orange-500/15 border-orange-500/30'
                        : 'bg-emerald-500/15 border-emerald-500/30'
                    }`}>
                      <p className="text-[10px] uppercase tracking-wider text-slate-300">Shortage</p>
                      <p className={`mt-1 text-sm font-bold ${
                        s.total_shortage > 0
                          ? s.priority_level === 'critical' ? 'text-red-300' : 'text-orange-300'
                          : 'text-emerald-300'
                      }`}>
                        {s.shortage_blankets}B · {s.shortage_jackets}J
                      </p>
                    </div>
                  </div>

                  {/* Fulfillment Bar */}
                  <div className="mt-4">
                    <div className="flex justify-between text-[11px] mb-1">
                      <span className="text-slate-400">Fulfillment ({s.current_residents}/{s.capacity_residents} residents)</span>
                      <span className="font-semibold text-white">{s.fulfillment_percent}%</span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
                      <div className={`h-full rounded-full bg-gradient-to-r ${barColor} transition-all duration-500`} style={{ width: `${s.fulfillment_percent}%` }} />
                    </div>
                  </div>

                  {s.incoming_deliveries_count > 0 && (
                    <div className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-blue-500/15 border border-blue-500/25 px-2.5 py-1 text-[11px] font-medium text-sky-300">
                      <Truck className="h-3.5 w-3.5" />
                      {s.incoming_deliveries_count} incoming ({s.incoming_blankets}B · {s.incoming_jackets}J)
                    </div>
                  )}

                  {s.requirement_notes && (
                    <p className="mt-3 text-[11px] text-slate-400 italic line-clamp-2">“{s.requirement_notes}”</p>
                  )}
                </div>

                <div className="mt-4 pt-3 border-t border-slate-800/70 flex items-center justify-between gap-2">
                  <span className="text-[10px] text-slate-500">Updated {formatRelativeTime(s.requirement_updated_at)}</span>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => viewAlternatives(s)}
                      className="rounded-lg border border-slate-700 bg-slate-800/70 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 hover:border-teal-500/40 hover:text-teal-200 transition-colors"
                    >
                      Nearby Alt.
                    </button>
                    {canEdit && canEditThis && (
                      <button
                        onClick={() => openEditor(s)}
                        className="inline-flex items-center gap-1 rounded-lg bg-blue-600/20 border border-blue-500/35 px-2.5 py-1.5 text-[11px] font-semibold text-sky-300 hover:bg-blue-600/30 transition-colors"
                      >
                        <Edit3 className="h-3 w-3" />
                        Update Need
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Update Requirements Modal */}
      <Modal
        open={Boolean(editingShelter)}
        onClose={() => setEditingShelter(null)}
        title={`Update Live Needs · ${editingShelter?.name || ''}`}
        subtitle="Recalculates shortages, prevents over-delivery, and immediately alerts en-route volunteers."
      >
        <form onSubmit={handleSaveRequirements} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Required Blankets</label>
              <input type="number" min="0" className="glass-input" value={reqForm.required_blankets} onChange={(e) => setReqForm({ ...reqForm, required_blankets: Number(e.target.value) })} />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Required Jackets</label>
              <input type="number" min="0" className="glass-input" value={reqForm.required_jackets} onChange={(e) => setReqForm({ ...reqForm, required_jackets: Number(e.target.value) })} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Available Blankets On-Site</label>
              <input type="number" min="0" className="glass-input" value={reqForm.available_blankets} onChange={(e) => setReqForm({ ...reqForm, available_blankets: Number(e.target.value) })} />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Available Jackets On-Site</label>
              <input type="number" min="0" className="glass-input" value={reqForm.available_jackets} onChange={(e) => setReqForm({ ...reqForm, available_jackets: Number(e.target.value) })} />
            </div>
          </div>
          <div className="rounded-xl border border-slate-700/60 bg-slate-900/70 p-3 flex items-center justify-between text-xs">
            <span className="text-slate-400">Preview New Shortage:</span>
            <span className="font-bold text-orange-300">
              {Math.max(0, reqForm.required_blankets - reqForm.available_blankets)} Blankets · {Math.max(0, reqForm.required_jackets - reqForm.available_jackets)} Jackets
            </span>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Priority Level</label>
            <select className="glass-input" value={reqForm.priority_level} onChange={(e) => setReqForm({ ...reqForm, priority_level: e.target.value })}>
              <option value="critical">Critical (Red)</option>
              <option value="medium">Medium (Orange)</option>
              <option value="normal">Normal (Green)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Operational Notes</label>
            <textarea rows="2" className="glass-input" value={reqForm.notes} onChange={(e) => setReqForm({ ...reqForm, notes: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setEditingShelter(null)} className="btn-secondary">Cancel</button>
            <button type="submit" disabled={saving} className="btn-primary">{saving ? 'Broadcasting...' : 'Save & Notify Volunteers'}</button>
          </div>
        </form>
      </Modal>

      {/* Nearby Alternative Shelters Modal */}
      <Modal
        open={Boolean(altModal)}
        onClose={() => setAltModal(null)}
        title={`Smart Alternative Shelters near ${altModal?.name || ''}`}
        subtitle="Ranked by Haversine distance, severity, and remaining capacity to absorb surplus."
      >
        <div className="space-y-3">
          {alternatives.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">No alternative shelters with open shortage found.</p>
          ) : (
            alternatives.map((alt) => (
              <div key={alt.id} className="rounded-xl border border-slate-700/60 bg-slate-900/65 p-4 flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="text-sm font-bold text-white">{alt.name}</h4>
                    <PriorityBadge priority={alt.priority_level} />
                  </div>
                  <p className="mt-1 text-xs text-slate-400">{alt.address}</p>
                  <p className="mt-2 text-xs text-teal-300">
                    Can absorb: <strong>{alt.shortage_blankets}B · {alt.shortage_jackets}J</strong> · Fulfillment {alt.fulfillment_percent}%
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="font-mono text-sm font-bold text-sky-400">{alt.distance_km} km</p>
                  <p className="text-[11px] text-slate-400">~{alt.estimated_minutes} min</p>
                </div>
              </div>
            ))
          )}
        </div>
      </Modal>
    </AppLayout>
  );
}
