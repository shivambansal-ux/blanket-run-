import { useCallback, useEffect, useState } from 'react';
import { Boxes, Edit3, MapPin, Plus, Search, Trash2 } from 'lucide-react';
import { AppLayout } from '../components/AppLayout.jsx';
import { StatusBadge } from '../components/ui/StatusBadge.jsx';
import { PriorityBadge } from '../components/ui/PriorityBadge.jsx';
import { Modal } from '../components/ui/Modal.jsx';
import { LoadingState } from '../components/ui/LoadingState.jsx';
import { EmptyState } from '../components/ui/EmptyState.jsx';
import { api } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useRealtime } from '../context/RealtimeContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { formatRelativeTime } from '../lib/utils.js';

export default function InventoryPage() {
  const { user } = useAuth();
  const { tick } = useRealtime();
  const { pushToast } = useToast();
  const isAdmin = user?.role === 'admin';

  const [collectionPoints, setCollectionPoints] = useState([]);
  const [donations, setDonations] = useState([]);
  const [shelters, setShelters] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [cpFilter, setCpFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  const [addDonationOpen, setAddDonationOpen] = useState(false);
  const [addCPOpen, setAddCPOpen] = useState(false);
  const [editStockCP, setEditStockCP] = useState(null);
  const [saving, setSaving] = useState(false);

  const [donForm, setDonForm] = useState({
    collection_point_id: '',
    donor_name: '',
    donor_phone: '',
    blankets_qty: 15,
    jackets_qty: 10,
    condition: 'good',
    priority_level: 'medium',
    target_shelter_id: '',
    notes: ''
  });

  const [cpForm, setCpForm] = useState({
    name: '',
    address: '',
    contact_person: '',
    contact_phone: '',
    operating_hours: '08:00 - 20:00',
    capacity_items: 250
  });

  const [stockForm, setStockForm] = useState({ available_blankets: 0, available_jackets: 0, low_stock_threshold: 15 });

  const loadData = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (cpFilter !== 'all') params.set('collection_point_id', cpFilter);
      if (statusFilter !== 'all') params.set('status', statusFilter);
      if (search.trim()) params.set('search', search.trim());

      const [cpRes, donRes, shRes] = await Promise.all([
        api.get('/inventory/collection-points'),
        api.get(`/inventory/donations?${params.toString()}`),
        api.get('/shelters')
      ]);
      setCollectionPoints(cpRes.collection_points || []);
      setDonations(donRes.donations || []);
      setShelters(shRes.shelters || []);
      setDonForm((f) => ({
        ...f,
        collection_point_id: f.collection_point_id || cpRes.collection_points?.[0]?.id || '',
        target_shelter_id: f.target_shelter_id || shRes.shelters?.[0]?.id || ''
      }));
    } finally {
      setLoading(false);
    }
  }, [cpFilter, statusFilter, search]);

  useEffect(() => {
    loadData();
  }, [loadData, tick.inventory]);

  const handleAddDonation = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.post('/inventory/donations', donForm);
      pushToast({
        type: 'success',
        title: `Donation Logged: ${res.bundle_code}`,
        message: `Inventory updated & pickup task ${res.task_code} published live to volunteers!`
      });
      setAddDonationOpen(false);
      setDonForm((f) => ({ ...f, donor_name: '', donor_phone: '', blankets_qty: 15, jackets_qty: 10, notes: '' }));
      loadData();
    } catch (err) {
      pushToast({ type: 'error', title: 'Could not log donation', message: err.message });
    } finally {
      setSaving(false);
    }
  };

  const handleAddCP = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.post('/inventory/collection-points', cpForm);
      pushToast({ type: 'success', title: 'Collection Point Created', message: `${cpForm.name} (${res.code}) is now active.` });
      setAddCPOpen(false);
      setCpForm({ name: '', address: '', contact_person: '', contact_phone: '', operating_hours: '08:00 - 20:00', capacity_items: 250 });
      loadData();
    } catch (err) {
      pushToast({ type: 'error', title: 'Error', message: err.message });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveStock = async (e) => {
    e.preventDefault();
    if (!editStockCP) return;
    setSaving(true);
    try {
      await api.patch(`/inventory/collection-points/${editStockCP.id}/stock`, stockForm);
      pushToast({ type: 'success', title: 'Stock Updated', message: `${editStockCP.name} stock synchronized across all views.` });
      setEditStockCP(null);
      loadData();
    } catch (err) {
      pushToast({ type: 'error', title: 'Update Failed', message: err.message });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteDonation = async (don) => {
    if (!confirm(`Remove donation bundle ${don.bundle_code} and deduct ${don.blankets_qty} blankets & ${don.jackets_qty} jackets from inventory?`)) return;
    try {
      await api.delete(`/inventory/donations/${don.id}`);
      pushToast({ type: 'info', title: 'Entry Removed', message: `${don.bundle_code} deleted and inventory reconciled.` });
      loadData();
    } catch (err) {
      pushToast({ type: 'error', title: 'Cannot Delete Bundle', message: err.message });
    }
  };

  if (loading) {
    return (
      <AppLayout title="Inventory Management" subtitle="Live collection point stock and donation ledger">
        <LoadingState />
      </AppLayout>
    );
  }

  return (
    <AppLayout
      title="Inventory Management"
      subtitle="Real-time blankets & jackets stock across all collection points"
    >
      {/* Action Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm text-slate-300">
            Tracking <strong className="text-white">{collectionPoints.length}</strong> collection points and{' '}
            <strong className="text-white">{donations.length}</strong> donation bundles.
          </p>
        </div>
        {isAdmin && (
          <div className="flex flex-wrap gap-2.5">
            <button onClick={() => setAddCPOpen(true)} className="btn-secondary text-xs">
              <MapPin className="h-4 w-4 text-teal-400" />
              New Collection Point
            </button>
            <button onClick={() => setAddDonationOpen(true)} className="btn-primary text-xs">
              <Plus className="h-4 w-4" />
              Add Donation Bundle
            </button>
          </div>
        )}
      </div>

      {/* Collection Points Grid */}
      <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
        {collectionPoints.map((cp) => (
          <div key={cp.id} className="glass-card-hover p-5 flex flex-col justify-between">
            <div>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="font-mono text-[11px] text-sky-400">{cp.code}</span>
                  <h3 className="font-display text-base font-bold text-white">{cp.name}</h3>
                  <p className="mt-0.5 text-xs text-slate-400 flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                    {cp.address}
                  </p>
                </div>
                <StatusBadge status={cp.stock_status} />
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-blue-500/10 border border-blue-500/20 p-3">
                  <p className="text-[10px] uppercase tracking-wider text-sky-300">Available Blankets</p>
                  <p className="mt-1 font-display text-2xl font-bold text-white">{cp.available_blankets}</p>
                  <p className="text-[10px] text-slate-400">{cp.reserved_blankets} reserved</p>
                </div>
                <div className="rounded-xl bg-teal-500/10 border border-teal-500/20 p-3">
                  <p className="text-[10px] uppercase tracking-wider text-teal-300">Available Jackets</p>
                  <p className="mt-1 font-display text-2xl font-bold text-white">{cp.available_jackets}</p>
                  <p className="text-[10px] text-slate-400">{cp.reserved_jackets} reserved</p>
                </div>
              </div>

              <div className="mt-4">
                <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                  <span>Capacity utilization</span>
                  <span>{cp.utilization_percent}% ({cp.available_total + cp.reserved_total}/{cp.capacity_items})</span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-blue-500 via-teal-400 to-orange-400 transition-all duration-500"
                    style={{ width: `${cp.utilization_percent}%` }}
                  />
                </div>
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-slate-800/70 flex items-center justify-between text-[11px] text-slate-400">
              <span>Updated {formatRelativeTime(cp.stock_updated_at)}</span>
              {isAdmin && (
                <button
                  onClick={() => {
                    setEditStockCP(cp);
                    setStockForm({
                      available_blankets: cp.available_blankets,
                      available_jackets: cp.available_jackets,
                      low_stock_threshold: cp.low_stock_threshold
                    });
                  }}
                  className="inline-flex items-center gap-1 text-sky-400 hover:text-sky-300 font-medium"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  Update Stock
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Donation History Table */}
      <div className="glass-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-lg font-bold text-white">Donation Bundle History</h3>
            <p className="text-xs text-slate-400">Search, filter, and audit every donated bundle</p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="h-4 w-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                className="glass-input pl-9 py-2 text-xs w-52"
                placeholder="Search bundle or donor..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <select className="glass-input py-2 text-xs w-auto" value={cpFilter} onChange={(e) => setCpFilter(e.target.value)}>
              <option value="all">All Collection Points</option>
              {collectionPoints.map((cp) => (
                <option key={cp.id} value={cp.id}>{cp.name}</option>
              ))}
            </select>
            <select className="glass-input py-2 text-xs w-auto" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="all">All Statuses</option>
              <option value="available">Available</option>
              <option value="reserved">Reserved</option>
              <option value="picked_up">Picked Up</option>
              <option value="delivered">Delivered</option>
            </select>
          </div>
        </div>

        {donations.length === 0 ? (
          <EmptyState icon={Boxes} title="No matching donations" description="Try adjusting your search or filter criteria." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
                  <th className="py-3 pr-4">Bundle</th>
                  <th className="py-3 px-3">Donor</th>
                  <th className="py-3 px-3">Collection Point</th>
                  <th className="py-3 px-3 text-center">Blankets</th>
                  <th className="py-3 px-3 text-center">Jackets</th>
                  <th className="py-3 px-3">Priority</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3">Logged</th>
                  {isAdmin && <th className="py-3 pl-3 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/50">
                {donations.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-800/35 transition-colors">
                    <td className="py-3 pr-4 font-mono font-semibold text-sky-300">{d.bundle_code}</td>
                    <td className="py-3 px-3">
                      <p className="font-medium text-white">{d.donor_name}</p>
                      <p className="text-[10px] text-slate-500 capitalize">Condition: {d.condition}</p>
                    </td>
                    <td className="py-3 px-3 text-slate-300">{d.collection_point_name}</td>
                    <td className="py-3 px-3 text-center font-semibold text-sky-300">{d.blankets_qty}</td>
                    <td className="py-3 px-3 text-center font-semibold text-teal-300">{d.jackets_qty}</td>
                    <td className="py-3 px-3"><PriorityBadge priority={d.priority_level || 'medium'} /></td>
                    <td className="py-3 px-3"><StatusBadge status={d.status} /></td>
                    <td className="py-3 px-3 text-slate-400">{formatRelativeTime(d.created_at)}</td>
                    {isAdmin && (
                      <td className="py-3 pl-3 text-right">
                        <button
                          disabled={d.status !== 'available'}
                          onClick={() => handleDeleteDonation(d)}
                          title={d.status === 'available' ? 'Remove incorrect entry' : 'Release active pickup before removing'}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-red-500/15 hover:text-red-300 disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-slate-400 transition-colors"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add Donation Modal */}
      <Modal
        open={addDonationOpen}
        onClose={() => setAddDonationOpen(false)}
        title="Add New Donation Bundle"
        subtitle="Automatically updates inventory and publishes an atomic pickup task for volunteers."
      >
        <form onSubmit={handleAddDonation} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Collection Point</label>
              <select
                required
                className="glass-input"
                value={donForm.collection_point_id}
                onChange={(e) => setDonForm({ ...donForm, collection_point_id: e.target.value })}
              >
                {collectionPoints.map((cp) => (
                  <option key={cp.id} value={cp.id}>{cp.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Suggested Shelter</label>
              <select
                className="glass-input"
                value={donForm.target_shelter_id}
                onChange={(e) => setDonForm({ ...donForm, target_shelter_id: e.target.value })}
              >
                {shelters.map((s) => (
                  <option key={s.id} value={s.id}>{s.name} ({s.priority_level})</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Donor Name</label>
              <input
                required
                className="glass-input"
                placeholder="Organization or donor name"
                value={donForm.donor_name}
                onChange={(e) => setDonForm({ ...donForm, donor_name: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Donor Phone</label>
              <input
                className="glass-input"
                placeholder="+91 98..."
                value={donForm.donor_phone}
                onChange={(e) => setDonForm({ ...donForm, donor_phone: e.target.value })}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Blankets</label>
              <input
                type="number"
                min="0"
                className="glass-input"
                value={donForm.blankets_qty}
                onChange={(e) => setDonForm({ ...donForm, blankets_qty: Number(e.target.value) })}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Jackets</label>
              <input
                type="number"
                min="0"
                className="glass-input"
                value={donForm.jackets_qty}
                onChange={(e) => setDonForm({ ...donForm, jackets_qty: Number(e.target.value) })}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Condition</label>
              <select className="glass-input" value={donForm.condition} onChange={(e) => setDonForm({ ...donForm, condition: e.target.value })}>
                <option value="new">New</option>
                <option value="good">Good</option>
                <option value="fair">Fair</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Priority</label>
              <select className="glass-input" value={donForm.priority_level} onChange={(e) => setDonForm({ ...donForm, priority_level: e.target.value })}>
                <option value="critical">Critical</option>
                <option value="medium">Medium</option>
                <option value="normal">Normal</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Notes</label>
            <textarea
              rows="2"
              className="glass-input"
              placeholder="Packaging details or special handling..."
              value={donForm.notes}
              onChange={(e) => setDonForm({ ...donForm, notes: e.target.value })}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setAddDonationOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? 'Logging...' : 'Log Donation & Publish Task'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Add Collection Point Modal */}
      <Modal open={addCPOpen} onClose={() => setAddCPOpen(false)} title="Create Collection Point">
        <form onSubmit={handleAddCP} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Point Name</label>
            <input required className="glass-input" value={cpForm.name} onChange={(e) => setCpForm({ ...cpForm, name: e.target.value })} />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Address</label>
            <input required className="glass-input" value={cpForm.address} onChange={(e) => setCpForm({ ...cpForm, address: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Contact Person</label>
              <input className="glass-input" value={cpForm.contact_person} onChange={(e) => setCpForm({ ...cpForm, contact_person: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Phone</label>
              <input className="glass-input" value={cpForm.contact_phone} onChange={(e) => setCpForm({ ...cpForm, contact_phone: e.target.value })} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Hours</label>
              <input className="glass-input" value={cpForm.operating_hours} onChange={(e) => setCpForm({ ...cpForm, operating_hours: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Capacity (items)</label>
              <input type="number" min="10" className="glass-input" value={cpForm.capacity_items} onChange={(e) => setCpForm({ ...cpForm, capacity_items: Number(e.target.value) })} />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setAddCPOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" disabled={saving} className="btn-primary">{saving ? 'Saving...' : 'Create Point'}</button>
          </div>
        </form>
      </Modal>

      {/* Edit Stock Modal */}
      <Modal
        open={Boolean(editStockCP)}
        onClose={() => setEditStockCP(null)}
        title={`Adjust Stock · ${editStockCP?.name || ''}`}
        subtitle="Changes broadcast immediately to every connected dashboard."
      >
        <form onSubmit={handleSaveStock} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Available Blankets</label>
              <input
                type="number"
                min="0"
                className="glass-input"
                value={stockForm.available_blankets}
                onChange={(e) => setStockForm({ ...stockForm, available_blankets: Number(e.target.value) })}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Available Jackets</label>
              <input
                type="number"
                min="0"
                className="glass-input"
                value={stockForm.available_jackets}
                onChange={(e) => setStockForm({ ...stockForm, available_jackets: Number(e.target.value) })}
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Low Stock Alert Threshold</label>
            <input
              type="number"
              min="1"
              className="glass-input"
              value={stockForm.low_stock_threshold}
              onChange={(e) => setStockForm({ ...stockForm, low_stock_threshold: Number(e.target.value) })}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setEditStockCP(null)} className="btn-secondary">Cancel</button>
            <button type="submit" disabled={saving} className="btn-primary">{saving ? 'Saving...' : 'Save Stock'}</button>
          </div>
        </form>
      </Modal>
    </AppLayout>
  );
}
