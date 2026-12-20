import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Compass,
  Lock,
  MapPin,
  Package,
  RotateCcw,
  Search,
  ShieldAlert,
  Truck
} from 'lucide-react';
import { AppLayout } from '../components/AppLayout.jsx';
import { PriorityBadge } from '../components/ui/PriorityBadge.jsx';
import { StatusBadge } from '../components/ui/StatusBadge.jsx';
import { Modal } from '../components/ui/Modal.jsx';
import { LoadingState } from '../components/ui/LoadingState.jsx';
import { EmptyState } from '../components/ui/EmptyState.jsx';
import { api } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useRealtime } from '../context/RealtimeContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { formatRelativeTime } from '../lib/utils.js';

const STEPS = ['claimed', 'picked_up', 'in_transit', 'delivered'];

export default function VolunteerDashboard() {
  const { user } = useAuth();
  const { tick } = useRealtime();
  const { pushToast } = useToast();

  const [tab, setTab] = useState('available');
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [busyId, setBusyId] = useState(null);
  const [conflictBanner, setConflictBanner] = useState(null);

  const [deliverModal, setDeliverModal] = useState(null);
  const [dropQty, setDropQty] = useState({ blankets: 0, jackets: 0, proof_notes: '' });
  const [overDeliveryInfo, setOverDeliveryInfo] = useState(null);

  const [rerouteTask, setRerouteTask] = useState(null);
  const [altShelters, setAltShelters] = useState([]);

  const loadTasks = useCallback(async () => {
    try {
      const res = await api.get('/tasks');
      setTasks(res.tasks || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTasks();
  }, [loadTasks, tick.pickup, tick.shelter]);

  const availableTasks = tasks.filter((t) => {
    if (t.status !== 'available') return false;
    if (priorityFilter !== 'all' && t.priority_level !== priorityFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        t.task_code.toLowerCase().includes(q) ||
        t.collection_point_name.toLowerCase().includes(q) ||
        (t.shelter_name || '').toLowerCase().includes(q) ||
        t.bundle_code.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const myActive = tasks.filter((t) =>
    ['claimed', 'picked_up', 'in_transit'].includes(t.status) &&
    (user?.role === 'admin' ? true : t.claimed_by === user?.id)
  );

  const myHistory = tasks.filter((t) =>
    t.status === 'delivered' &&
    (user?.role === 'admin' ? true : t.claimed_by === user?.id)
  );

  const handleClaim = async (task) => {
    setBusyId(task.id);
    setConflictBanner(null);
    try {
      const res = await api.post(`/tasks/${task.id}/claim`);
      pushToast({
        type: 'success',
        title: `Atomically Claimed ${res.task_code}!`,
        message: `Head to ${res.collection_point_name} → ${res.shelter_name} (${res.distance_km} km).`
      });
      setTab('active');
      loadTasks();
    } catch (err) {
      if (err.status === 409) {
        setConflictBanner({
          taskCode: task.task_code,
          message: err.message,
          claimedBy: err.data?.claimed_by_name
        });
        pushToast({
          type: 'conflict',
          title: 'Already Claimed by Another Volunteer',
          message: err.message
        });
      } else {
        pushToast({ type: 'error', title: 'Claim Failed', message: err.message });
      }
      loadTasks();
    } finally {
      setBusyId(null);
    }
  };

  const handleCancel = async (task) => {
    if (!confirm(`Cancel ${task.task_code}? This will immediately release the bundle back to available inventory.`)) return;
    setBusyId(task.id);
    try {
      await api.post(`/tasks/${task.id}/cancel`, { reason: 'Volunteer cancelled assignment' });
      pushToast({
        type: 'warning',
        title: `Released ${task.task_code}`,
        message: 'Bundle returned to available pool so another volunteer can claim it.'
      });
      loadTasks();
    } catch (err) {
      pushToast({ type: 'error', title: 'Cancel Failed', message: err.message });
    } finally {
      setBusyId(null);
    }
  };

  const handleAdvanceStatus = async (task, nextStatus) => {
    if (nextStatus === 'delivered') {
      setDeliverModal(task);
      setOverDeliveryInfo(null);
      setDropQty({
        blankets: task.shelter_shortage_blankets !== null ? Math.min(task.blankets_qty, task.shelter_shortage_blankets) : task.blankets_qty,
        jackets: task.shelter_shortage_jackets !== null ? Math.min(task.jackets_qty, task.shelter_shortage_jackets) : task.jackets_qty,
        proof_notes: ''
      });
      return;
    }

    setBusyId(task.id);
    try {
      await api.patch(`/tasks/${task.id}/status`, { status: nextStatus });
      pushToast({
        type: 'success',
        title: `Updated ${task.task_code}`,
        message: `Delivery status is now ${nextStatus.replace('_', ' ').toUpperCase()}.`
      });
      loadTasks();
    } catch (err) {
      pushToast({ type: 'error', title: 'Status Update Failed', message: err.message });
    } finally {
      setBusyId(null);
    }
  };

  const submitDelivery = async (e) => {
    e.preventDefault();
    if (!deliverModal) return;
    setBusyId(deliverModal.id);
    setOverDeliveryInfo(null);
    try {
      await api.patch(`/tasks/${deliverModal.id}/status`, {
        status: 'delivered',
        blankets_delivered: dropQty.blankets,
        jackets_delivered: dropQty.jackets,
        proof_notes: dropQty.proof_notes || 'Delivered by volunteer.'
      });
      pushToast({
        type: 'success',
        title: `Delivery Completed: ${deliverModal.task_code}`,
        message: `Inventory & shelter stock automatically updated!`
      });
      setDeliverModal(null);
      setTab('history');
      loadTasks();
    } catch (err) {
      if (err.code === 'OVER_DELIVERY_PREVENTED') {
        setOverDeliveryInfo(err.data);
      } else {
        pushToast({ type: 'error', title: 'Delivery Failed', message: err.message });
      }
    } finally {
      setBusyId(null);
    }
  };

  const openReroute = async (task) => {
    setRerouteTask(task);
    setAltShelters([]);
    try {
      const res = await api.get(`/tasks/${task.id}/alternatives`);
      setAltShelters(res.alternatives || []);
    } catch {
      setAltShelters([]);
    }
  };

  const confirmReroute = async (deliveryId, newShelterId, shelterName) => {
    try {
      await api.post(`/shelters/deliveries/${deliveryId}/reroute`, {
        new_shelter_id: newShelterId,
        reason: 'Volunteer rerouted bundle due to changing shelter demand'
      });
      pushToast({ type: 'success', title: 'Route Updated', message: `Delivery redirected to ${shelterName}.` });
      setRerouteTask(null);
      setDeliverModal(null);
      loadTasks();
    } catch (err) {
      pushToast({ type: 'error', title: 'Reroute Failed', message: err.message });
    }
  };

  if (loading) {
    return (
      <AppLayout title="Volunteer Dispatch Hub" subtitle="Claim pickups atomically and manage deliveries">
        <LoadingState />
      </AppLayout>
    );
  }

  return (
    <AppLayout
      title="Volunteer Dispatch Hub"
      subtitle="Atomic double-booking protection · Live shelter sync · Real-time route status"
    >
      {/* Conflict Alert Banner */}
      {conflictBanner && (
        <div className="flex items-start justify-between gap-3 rounded-2xl border border-red-500/50 bg-red-500/12 p-4">
          <div className="flex items-start gap-3">
            <ShieldAlert className="h-5 w-5 text-red-400 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-bold text-red-200">Duplicate Booking Prevented — {conflictBanner.taskCode}</p>
              <p className="text-xs text-red-200/80 mt-0.5">
                {conflictBanner.message} The available list has been refreshed automatically.
              </p>
            </div>
          </div>
          <button onClick={() => setConflictBanner(null)} className="text-xs text-red-300 hover:text-white">Dismiss</button>
        </div>
      )}

      {/* Tabs + Stats */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex rounded-xl bg-slate-900/80 p-1 border border-slate-800">
          {[
            { id: 'available', label: `Available Pickups (${availableTasks.length})` },
            { id: 'active', label: `Assigned Deliveries (${myActive.length})` },
            { id: 'history', label: `Completed History (${myHistory.length})` }
          ].map((item) => (
            <button
              key={item.id}
              onClick={() => setTab(item.id)}
              className={`rounded-lg px-4 py-2 text-xs font-semibold transition-all ${
                tab === item.id
                  ? 'bg-gradient-to-r from-blue-600 to-teal-500 text-white shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {tab === 'available' && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="h-4 w-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                className="glass-input pl-9 py-2 text-xs w-48"
                placeholder="Search hub or bundle..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <select className="glass-input py-2 text-xs w-auto" value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)}>
              <option value="all">All Priorities</option>
              <option value="critical">Critical</option>
              <option value="medium">Medium</option>
              <option value="normal">Normal</option>
            </select>
          </div>
        )}
      </div>

      {/* AVAILABLE PICKUPS */}
      {tab === 'available' && (
        availableTasks.length === 0 ? (
          <EmptyState icon={Package} title="No available bundles right now" description="Check back soon or ask an admin to log a new donation bundle." />
        ) : (
          <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
            {availableTasks.map((t) => (
              <div key={t.id} className="glass-card-hover p-5 flex flex-col justify-between">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-sky-400">{t.task_code}</span>
                        <span className="font-mono text-[10px] text-slate-500">({t.bundle_code})</span>
                      </div>
                      <h3 className="mt-1 font-display text-base font-bold text-white">{t.collection_point_name}</h3>
                    </div>
                    <PriorityBadge priority={t.priority_level} />
                  </div>

                  <p className="mt-1 text-xs text-slate-400 flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                    {t.collection_point_address}
                  </p>

                  {/* Bundle Qty */}
                  <div className="mt-4 grid grid-cols-2 gap-2.5">
                    <div className="rounded-xl bg-blue-500/10 border border-blue-500/20 px-3 py-2">
                      <p className="text-[10px] uppercase tracking-wider text-sky-300">Blankets</p>
                      <p className="font-display text-xl font-bold text-white">{t.blankets_qty}</p>
                    </div>
                    <div className="rounded-xl bg-teal-500/10 border border-teal-500/20 px-3 py-2">
                      <p className="text-[10px] uppercase tracking-wider text-teal-300">Jackets</p>
                      <p className="font-display text-xl font-bold text-white">{t.jackets_qty}</p>
                    </div>
                  </div>

                  <div className="mt-3 rounded-xl bg-slate-900/70 border border-slate-800 p-3 text-xs">
                    <div className="flex items-center justify-between text-slate-300">
                      <span className="inline-flex items-center gap-1">
                        <ArrowRight className="h-3.5 w-3.5 text-orange-400" />
                        <strong className="text-white">{t.shelter_name || 'Auto-assigned'}</strong>
                      </span>
                      <span className="font-mono text-[11px] text-sky-400">{t.distance_km} km</span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-400">
                      Est. ~{t.estimated_minutes} min · Donor: {t.donor_name}
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between gap-2 pt-3 border-t border-slate-800/70">
                  <span className="text-[10px] text-slate-500 inline-flex items-center gap-1">
                    <Lock className="h-3 w-3 text-emerald-400" />
                    Atomic lock v{t.lock_version}
                  </span>
                  <button
                    disabled={busyId === t.id}
                    onClick={() => handleClaim(t)}
                    className="btn-primary py-2 px-4 text-xs"
                  >
                    <Lock className="h-3.5 w-3.5" />
                    {busyId === t.id ? 'Locking...' : 'Claim Pickup'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      )}

      {/* ASSIGNED ACTIVE DELIVERIES */}
      {tab === 'active' && (
        myActive.length === 0 ? (
          <EmptyState
            icon={Truck}
            title="No active deliveries assigned"
            description="Switch to Available Pickups to claim a donation bundle."
            action={<button onClick={() => setTab('available')} className="btn-primary text-xs">Browse Available Pickups</button>}
          />
        ) : (
          <div className="space-y-4">
            {myActive.map((t) => {
              const currentIdx = STEPS.indexOf(t.status);
              const nextStatus = STEPS[currentIdx + 1];
              const nextLabel = nextStatus === 'picked_up' ? 'Mark Picked Up' : nextStatus === 'in_transit' ? 'Start Transit' : 'Complete Delivery';

              return (
                <div key={t.id} className="glass-card p-5 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-bold text-sky-400">{t.task_code}</span>
                        <StatusBadge status={t.status} />
                        <PriorityBadge priority={t.priority_level} />
                        {user?.role === 'admin' && t.claimed_by_name && (
                          <span className="text-xs text-slate-400">· Assigned to <strong className="text-white">{t.claimed_by_name}</strong></span>
                        )}
                      </div>
                      <h3 className="mt-1.5 font-display text-lg font-bold text-white">
                        {t.collection_point_name} <span className="text-orange-400 mx-1">→</span> {t.shelter_name}
                      </h3>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Bundle: <strong className="text-sky-300">{t.blankets_qty} Blankets</strong> &amp; <strong className="text-teal-300">{t.jackets_qty} Jackets</strong> · {t.distance_km} km (~{t.estimated_minutes} min)
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        onClick={() => openReroute(t)}
                        className="btn-secondary py-2 px-3 text-xs"
                      >
                        <Compass className="h-3.5 w-3.5 text-teal-400" />
                        Reroute
                      </button>
                      <button
                        disabled={busyId === t.id}
                        onClick={() => handleCancel(t)}
                        className="btn-danger py-2 px-3 text-xs"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Cancel &amp; Release
                      </button>
                      {nextStatus && (
                        <button
                          disabled={busyId === t.id}
                          onClick={() => handleAdvanceStatus(t, nextStatus)}
                          className="btn-primary py-2 px-4 text-xs"
                        >
                          {nextLabel}
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Over-delivery warning if shelter need shrank while en route! */}
                  {t.over_delivery_risk && (
                    <div className="rounded-xl border border-orange-500/45 bg-orange-500/12 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-orange-200">
                      <div className="flex items-center gap-2">
                        <AlertTriangle className="h-4 w-4 text-orange-400 shrink-0" />
                        <span>
                          <strong>Shelter Requirement Changed!</strong> {t.shelter_name} now only needs{' '}
                          <strong>{t.shelter_shortage_blankets}B / {t.shelter_shortage_jackets}J</strong>. Avoid over-delivery by adjusting drop count or rerouting.
                        </span>
                      </div>
                      <button onClick={() => openReroute(t)} className="font-semibold underline hover:text-white">
                        View Nearby Shelters
                      </button>
                    </div>
                  )}

                  {/* Stepper */}
                  <div className="grid grid-cols-4 gap-2">
                    {STEPS.map((step, idx) => {
                      const done = idx <= currentIdx;
                      return (
                        <div key={step} className="space-y-1.5">
                          <div className={`h-1.5 rounded-full transition-all ${done ? 'bg-gradient-to-r from-blue-500 to-teal-400' : 'bg-slate-800'}`} />
                          <p className={`text-[10px] font-semibold uppercase tracking-wider ${done ? 'text-sky-300' : 'text-slate-500'}`}>
                            {step.replace('_', ' ')}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )
      )}

      {/* COMPLETED HISTORY */}
      {tab === 'history' && (
        myHistory.length === 0 ? (
          <EmptyState icon={CheckCircle2} title="No completed deliveries yet" description="Deliveries you complete will appear here with verification status." />
        ) : (
          <div className="glass-card overflow-x-auto p-5">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
                  <th className="py-3 pr-3">Task</th>
                  <th className="py-3 px-3">Route</th>
                  <th className="py-3 px-3 text-center">Delivered</th>
                  <th className="py-3 px-3">Volunteer</th>
                  <th className="py-3 px-3">Shelter Confirmation</th>
                  <th className="py-3 pl-3 text-right">Completed</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/50">
                {myHistory.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-800/35">
                    <td className="py-3 pr-3 font-mono font-semibold text-teal-300">{t.task_code}</td>
                    <td className="py-3 px-3 text-slate-200">{t.collection_point_name} → <strong>{t.shelter_name}</strong></td>
                    <td className="py-3 px-3 text-center font-semibold text-white">{t.blankets_delivered || t.blankets_qty}B · {t.jackets_delivered || t.jackets_qty}J</td>
                    <td className="py-3 px-3 text-slate-300">{t.claimed_by_name}</td>
                    <td className="py-3 px-3">
                      {t.confirmed_by_shelter ? (
                        <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Confirmed
                        </span>
                      ) : (
                        <span className="text-amber-300">Pending Verification</span>
                      )}
                    </td>
                    <td className="py-3 pl-3 text-right text-slate-400">{formatRelativeTime(t.delivered_at || t.completed_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}

      {/* Complete Delivery Modal (with Over-Delivery Guard!) */}
      <Modal
        open={Boolean(deliverModal)}
        onClose={() => setDeliverModal(null)}
        title={`Confirm Delivery · ${deliverModal?.task_code || ''}`}
        subtitle={`Delivering to ${deliverModal?.shelter_name || ''} (remaining shortage: ${deliverModal?.shelter_shortage_blankets ?? '—'}B / ${deliverModal?.shelter_shortage_jackets ?? '—'}J)`}
      >
        <form onSubmit={submitDelivery} className="space-y-4">
          {overDeliveryInfo && (
            <div className="rounded-xl border border-red-500/45 bg-red-500/10 p-3.5 text-xs text-red-200 space-y-2">
              <p className="font-bold">Over-Delivery Blocked!</p>
              <p>Shelter now only needs {overDeliveryInfo.shortage_blankets} blankets &amp; {overDeliveryInfo.shortage_jackets} jackets. Any leftover stays reserved/returns to available stock automatically.</p>
              {overDeliveryInfo.alternatives?.length > 0 && (
                <div className="pt-1 flex flex-wrap gap-2">
                  {overDeliveryInfo.alternatives.map((alt) => (
                    <button
                      type="button"
                      key={alt.id}
                      onClick={() => confirmReroute(deliverModal.delivery_id, alt.id, alt.name)}
                      className="rounded-lg bg-teal-500/20 border border-teal-500/40 px-2.5 py-1 text-[11px] font-semibold text-teal-200"
                    >
                      Reroute → {alt.name} ({alt.distance_km} km)
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Blankets Handed Over (max {deliverModal?.blankets_qty})</label>
              <input
                type="number"
                min="0"
                max={deliverModal?.blankets_qty}
                className="glass-input"
                value={dropQty.blankets}
                onChange={(e) => setDropQty({ ...dropQty, blankets: Number(e.target.value) })}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Jackets Handed Over (max {deliverModal?.jackets_qty})</label>
              <input
                type="number"
                min="0"
                max={deliverModal?.jackets_qty}
                className="glass-input"
                value={dropQty.jackets}
                onChange={(e) => setDropQty({ ...dropQty, jackets: Number(e.target.value) })}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Handover Notes</label>
            <textarea
              rows="2"
              className="glass-input"
              placeholder="Received by night desk supervisor..."
              value={dropQty.proof_notes}
              onChange={(e) => setDropQty({ ...dropQty, proof_notes: e.target.value })}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setDeliverModal(null)} className="btn-secondary">Cancel</button>
            <button type="submit" disabled={busyId === deliverModal?.id} className="btn-primary">
              <CheckCircle2 className="h-4 w-4" />
              Confirm Drop-off
            </button>
          </div>
        </form>
      </Modal>

      {/* Reroute Modal */}
      <Modal
        open={Boolean(rerouteTask)}
        onClose={() => setRerouteTask(null)}
        title={`Smart Reroute · ${rerouteTask?.task_code || ''}`}
        subtitle="Redirect bundle to a nearby shelter with active shortage."
      >
        <div className="space-y-3">
          {altShelters.length === 0 ? (
            <p className="text-xs text-slate-400 py-4 text-center">No alternative shelters found.</p>
          ) : (
            altShelters.map((alt) => (
              <div key={alt.id} className="rounded-xl border border-slate-700/60 bg-slate-900/70 p-4 flex items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-bold text-white">{alt.name}</p>
                    <PriorityBadge priority={alt.priority_level} />
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5">{alt.distance_km} km · ~{alt.estimated_minutes} min · Needs {alt.shortage_blankets}B / {alt.shortage_jackets}J</p>
                </div>
                <button
                  onClick={() => confirmReroute(rerouteTask.delivery_id, alt.id, alt.name)}
                  className="btn-primary py-1.5 px-3 text-xs shrink-0"
                >
                  Select
                </button>
              </div>
            ))
          )}
        </div>
      </Modal>
    </AppLayout>
  );
}
