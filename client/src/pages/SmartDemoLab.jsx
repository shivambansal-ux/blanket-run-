import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Lock, RotateCcw, ShieldAlert, Zap } from 'lucide-react';
import { AppLayout } from '../components/AppLayout.jsx';
import { PriorityBadge } from '../components/ui/PriorityBadge.jsx';
import { LoadingState } from '../components/ui/LoadingState.jsx';
import { api } from '../lib/api.js';
import { useRealtime } from '../context/RealtimeContext.jsx';
import { useToast } from '../context/ToastContext.jsx';

export default function SmartDemoLab() {
  const { tick } = useRealtime();
  const { pushToast } = useToast();
  const [tasks, setTasks] = useState([]);
  const [selectedTaskId, setSelectedTaskId] = useState('');
  const [result, setResult] = useState(null);
  const [running, setRunning] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadTasks = useCallback(async () => {
    try {
      const res = await api.get('/tasks?status=available');
      const avail = res.tasks || [];
      setTasks(avail);
      if (!selectedTaskId && avail.length > 0) setSelectedTaskId(avail[0].id);
    } finally {
      setLoading(false);
    }
  }, [selectedTaskId]);

  useEffect(() => {
    loadTasks();
  }, [loadTasks, tick.pickup]);

  const runRaceTest = async () => {
    if (!selectedTaskId) return;
    setRunning(true);
    setResult(null);
    try {
      const res = await api.post(`/tasks/${selectedTaskId}/simulate-race`);
      setResult(res);
      pushToast({
        type: 'success',
        title: 'Concurrency Test Passed!',
        message: `${res.winners_count} volunteer won the lock, ${res.blocked_count} duplicate claim blocked (HTTP 409).`
      });
      loadTasks();
    } catch (err) {
      pushToast({ type: 'error', title: 'Simulation Error', message: err.message });
    } finally {
      setRunning(false);
    }
  };

  const releaseTestTask = async () => {
    if (!result?.task_id) return;
    try {
      await api.post(`/tasks/${result.task_id}/cancel`, { reason: 'Released after atomic lock demo test' });
      pushToast({ type: 'info', title: 'Bundle Released Back to Pool', message: 'You can re-run the concurrency test now.' });
      setResult(null);
      setSelectedTaskId('');
      loadTasks();
    } catch (err) {
      pushToast({ type: 'warning', title: 'Could Not Release', message: err.message });
    }
  };

  if (loading) {
    return (
      <AppLayout title="Smart Pickup Allocation Lab" subtitle="Live double-booking prevention testbed">
        <LoadingState />
      </AppLayout>
    );
  }

  return (
    <AppLayout
      title="Smart Pickup Allocation Lab"
      subtitle="Verify real database-level atomic locking with two competing volunteers"
    >
      <div className="glass-card p-6 sm:p-8 border-blue-500/30 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-orange-500/35 bg-orange-500/15 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-orange-300 mb-3">
              <Zap className="h-3.5 w-3.5" />
              Live Atomic Transaction Verifier
            </div>
            <h2 className="font-display text-2xl font-bold text-white">Simulate Two Volunteers Claiming the Exact Same Bundle</h2>
            <p className="mt-2 text-sm text-slate-300 leading-relaxed">
              This tool runs two real claims back-to-back as <strong className="text-teal-300">Maya Sharma</strong> and{' '}
              <strong className="text-orange-300">Rohan Nair</strong> directly against the live database using{' '}
              <code className="rounded bg-slate-800 px-1.5 py-0.5 text-sky-300 font-mono text-xs">BEGIN IMMEDIATE</code> +{' '}
              <code className="rounded bg-slate-800 px-1.5 py-0.5 text-sky-300 font-mono text-xs">lock_version</code> (equivalent to PostgreSQL{' '}
              <code className="rounded bg-slate-800 px-1.5 py-0.5 text-teal-300 font-mono text-xs">SELECT ... FOR UPDATE</code> in{' '}
              <code className="text-slate-200 font-mono text-xs">supabase/schema.sql</code>).
            </p>
          </div>
        </div>

        {/* Selector & Trigger */}
        <div className="rounded-2xl border border-slate-700/60 bg-slate-900/70 p-5 flex flex-col md:flex-row items-stretch md:items-end gap-4">
          <div className="flex-1">
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
              Target Available Donation Bundle
            </label>
            {tasks.length === 0 ? (
              <p className="text-xs text-amber-300">All bundles are currently claimed. Release one from the Volunteer Hub or add a new donation.</p>
            ) : (
              <select
                className="glass-input"
                value={selectedTaskId}
                onChange={(e) => setSelectedTaskId(e.target.value)}
              >
                {tasks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.task_code} ({t.bundle_code}) — {t.blankets_qty}B / {t.jackets_qty}J at {t.collection_point_name} [{t.priority_level.toUpperCase()}]
                  </option>
                ))}
              </select>
            )}
          </div>
          <button
            disabled={!selectedTaskId || running}
            onClick={runRaceTest}
            className="btn-orange px-6 py-3 text-sm shrink-0"
          >
            <Zap className="h-4 w-4" />
            {running ? 'Executing Atomic Claims...' : 'Fire Simultaneous Claims'}
          </button>
        </div>

        {/* Results Visualizer */}
        {result && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
              <span>
                Mechanism: <strong className="font-mono text-sky-300">{result.concurrency_mechanism}</strong>
              </span>
              <button onClick={releaseTestTask} className="inline-flex items-center gap-1.5 text-amber-300 hover:text-white font-semibold">
                <RotateCcw className="h-3.5 w-3.5" />
                Release Bundle Back to Pool
              </button>
            </div>

            <div className="grid md:grid-cols-2 gap-4">
              {result.attempts.map((a) => {
                const won = a.status === 'WON_CLAIM';
                return (
                  <div
                    key={a.volunteer_id}
                    className={`rounded-2xl border p-5 space-y-3 ${
                      won
                        ? 'border-emerald-500/45 bg-emerald-500/10'
                        : 'border-red-500/45 bg-red-500/10'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        {won ? (
                          <CheckCircle2 className="h-6 w-6 text-emerald-400" />
                        ) : (
                          <ShieldAlert className="h-6 w-6 text-red-400" />
                        )}
                        <div>
                          <p className="font-display text-base font-bold text-white">{a.volunteer_name}</p>
                          <p className="font-mono text-[11px] text-slate-400">{a.email}</p>
                        </div>
                      </div>
                      <span className={`rounded-full px-3 py-1 font-mono text-xs font-bold ${
                        won ? 'bg-emerald-500/20 text-emerald-300' : 'bg-red-500/20 text-red-300'
                      }`}>
                        HTTP {a.http_status}
                      </span>
                    </div>

                    <div className="rounded-xl bg-[#070E1C]/80 border border-slate-800 p-3 text-xs">
                      <p className={won ? 'text-emerald-200 font-medium' : 'text-red-200 font-medium'}>{a.message}</p>
                      <p className="mt-1 font-mono text-[10px] text-slate-500">
                        Transaction latency: {a.latency_ms} ms · Result: {a.status}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Live Preview of Available Bundles Ready for Test */}
      <div className="glass-card p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Lock className="h-4 w-4 text-teal-400" />
          <h3 className="font-display text-base font-bold text-white">Currently Unlocked Bundles ({tasks.length})</h3>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {tasks.slice(0, 6).map((t) => (
            <div key={t.id} className="rounded-xl border border-slate-800 bg-slate-900/55 p-3.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-mono font-bold text-sky-400">{t.task_code}</span>
                <PriorityBadge priority={t.priority_level} />
              </div>
              <p className="mt-1 font-semibold text-white">{t.collection_point_name}</p>
              <p className="text-slate-400 mt-0.5">{t.blankets_qty} blankets · {t.jackets_qty} jackets · v{t.lock_version}</p>
            </div>
          ))}
        </div>
      </div>
    </AppLayout>
  );
}
