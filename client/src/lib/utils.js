export function formatRelativeTime(ts) {
  if (!ts) return 'Just now';
  const normalized = ts.includes('T') ? ts : ts.replace(' ', 'T') + 'Z';
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return ts;
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

export function formatDateTime(ts) {
  if (!ts) return '—';
  const normalized = ts.includes('T') ? ts : ts.replace(' ', 'T') + 'Z';
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return ts;
  return d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function roleLabel(role) {
  if (role === 'admin') return 'Administrator';
  if (role === 'shelter_manager') return 'Shelter Manager';
  return 'Volunteer';
}

export function roleHomePath(role) {
  if (role === 'admin') return '/dashboard';
  if (role === 'shelter_manager') return '/shelter-portal';
  return '/volunteer';
}

export function statusMeta(status) {
  const map = {
    available: { label: 'Available', bg: 'bg-emerald-500/15', text: 'text-emerald-300', border: 'border-emerald-500/30', dot: 'bg-emerald-400' },
    claimed: { label: 'Claimed', bg: 'bg-blue-500/15', text: 'text-blue-300', border: 'border-blue-500/30', dot: 'bg-blue-400' },
    reserved: { label: 'Reserved', bg: 'bg-blue-500/15', text: 'text-blue-300', border: 'border-blue-500/30', dot: 'bg-blue-400' },
    picked_up: { label: 'Picked Up', bg: 'bg-cyan-500/15', text: 'text-cyan-300', border: 'border-cyan-500/30', dot: 'bg-cyan-400' },
    in_transit: { label: 'In Transit', bg: 'bg-orange-500/15', text: 'text-orange-300', border: 'border-orange-500/30', dot: 'bg-orange-400' },
    delivered: { label: 'Delivered', bg: 'bg-teal-500/15', text: 'text-teal-300', border: 'border-teal-500/30', dot: 'bg-teal-400' },
    cancelled: { label: 'Cancelled', bg: 'bg-slate-500/15', text: 'text-slate-400', border: 'border-slate-500/30', dot: 'bg-slate-400' },
    optimal: { label: 'Optimal', bg: 'bg-emerald-500/15', text: 'text-emerald-300', border: 'border-emerald-500/30', dot: 'bg-emerald-400' },
    high: { label: 'Well Stocked', bg: 'bg-blue-500/15', text: 'text-blue-300', border: 'border-blue-500/30', dot: 'bg-blue-400' },
    low: { label: 'Low Stock', bg: 'bg-amber-500/15', text: 'text-amber-300', border: 'border-amber-500/30', dot: 'bg-amber-400' },
    empty: { label: 'Empty', bg: 'bg-red-500/15', text: 'text-red-300', border: 'border-red-500/30', dot: 'bg-red-400' }
  };
  return map[status] || map.available;
}

export function priorityMeta(priority) {
  const map = {
    critical: { label: 'Critical', bg: 'bg-red-500/15', text: 'text-red-300', border: 'border-red-500/35', hex: '#EF4444' },
    medium: { label: 'Medium', bg: 'bg-orange-500/15', text: 'text-orange-300', border: 'border-orange-500/35', hex: '#F97316' },
    normal: { label: 'Normal', bg: 'bg-emerald-500/15', text: 'text-emerald-300', border: 'border-emerald-500/35', hex: '#10B981' }
  };
  return map[priority] || map.normal;
}

export function getInitials(name = 'U') {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');
}
