import { statusMeta } from '../../lib/utils.js';

export function StatusBadge({ status, className = '' }) {
  const m = statusMeta(status);
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide ${m.bg} ${m.text} ${m.border} ${className}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${m.dot} ${status === 'in_transit' ? 'animate-pulse' : ''}`} />
      {m.label}
    </span>
  );
}
