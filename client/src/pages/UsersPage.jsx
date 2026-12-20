import { useCallback, useEffect, useState } from 'react';
import { Search, Users } from 'lucide-react';
import { AppLayout } from '../components/AppLayout.jsx';
import { LoadingState } from '../components/ui/LoadingState.jsx';
import { EmptyState } from '../components/ui/EmptyState.jsx';
import { api } from '../lib/api.js';
import { useToast } from '../context/ToastContext.jsx';
import { getInitials, roleLabel } from '../lib/utils.js';

export default function UsersPage() {
  const { pushToast } = useToast();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [roleFilter, setRoleFilter] = useState('all');
  const [search, setSearch] = useState('');

  const loadUsers = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (roleFilter !== 'all') params.set('role', roleFilter);
      if (search.trim()) params.set('search', search.trim());
      const res = await api.get(`/users?${params.toString()}`);
      setUsers(res.users || []);
    } finally {
      setLoading(false);
    }
  }, [roleFilter, search]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const updateUser = async (id, patch) => {
    try {
      await api.patch(`/users/${id}`, patch);
      pushToast({ type: 'success', title: 'User Updated', message: 'Permissions synchronized immediately.' });
      loadUsers();
    } catch (err) {
      pushToast({ type: 'error', title: 'Update Failed', message: err.message });
    }
  };

  return (
    <AppLayout title="Users & Role Management" subtitle="Manage administrators, volunteers, and shelter managers">
      <div className="glass-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative">
            <Search className="h-4 w-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              className="glass-input pl-9 py-2 text-xs w-64"
              placeholder="Search name or email..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select className="glass-input py-2 text-xs w-auto" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
            <option value="all">All Roles</option>
            <option value="admin">Admins</option>
            <option value="volunteer">Volunteers</option>
            <option value="shelter_manager">Shelter Managers</option>
          </select>
        </div>

        {loading ? (
          <LoadingState />
        ) : users.length === 0 ? (
          <EmptyState icon={Users} title="No users found" description="Try clearing filters." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
                  <th className="py-3 pr-3">Member</th>
                  <th className="py-3 px-3">Role</th>
                  <th className="py-3 px-3 text-center">Completed</th>
                  <th className="py-3 px-3 text-center">Active Runs</th>
                  <th className="py-3 px-3">GPS Opt-In</th>
                  <th className="py-3 pl-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/50">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-800/35">
                    <td className="py-3 pr-3">
                      <div className="flex items-center gap-3">
                        <div className="h-8 w-8 rounded-lg flex items-center justify-center text-[11px] font-bold text-white" style={{ backgroundColor: u.avatar_color }}>
                          {getInitials(u.full_name)}
                        </div>
                        <div>
                          <p className="font-semibold text-white">{u.full_name}</p>
                          <p className="font-mono text-[10px] text-slate-400">{u.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <select
                        value={u.role}
                        onChange={(e) => updateUser(u.id, { role: e.target.value })}
                        className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-slate-200 focus:outline-none focus:border-blue-500"
                      >
                        <option value="admin">{roleLabel('admin')}</option>
                        <option value="volunteer">{roleLabel('volunteer')}</option>
                        <option value="shelter_manager">{roleLabel('shelter_manager')}</option>
                      </select>
                    </td>
                    <td className="py-3 px-3 text-center font-bold text-teal-300">{u.completed_deliveries_count}</td>
                    <td className="py-3 px-3 text-center text-sky-300">{u.active_deliveries || 0}</td>
                    <td className="py-3 px-3 text-slate-400">{u.location_sharing_enabled ? 'Enabled' : 'Off'}</td>
                    <td className="py-3 pl-3 text-right">
                      <button
                        onClick={() => updateUser(u.id, { is_active: !u.is_active })}
                        className={`rounded-full px-3 py-1 text-[11px] font-semibold border transition-colors ${
                          u.is_active
                            ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300 hover:bg-emerald-500/25'
                            : 'bg-red-500/15 border-red-500/35 text-red-300 hover:bg-red-500/25'
                        }`}
                      >
                        {u.is_active ? 'Active' : 'Suspended'}
                      </button>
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
