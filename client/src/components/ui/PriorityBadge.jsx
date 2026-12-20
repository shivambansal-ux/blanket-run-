import { priorityMeta } from '../../lib/utils.js';

export function PriorityBadge({ priority, className = '' }) {
  const m = priorityMeta(priority);
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider ${m.bg} ${m.text} ${m.border} ${className}`}>
      <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: m.hex }} />
      {m.label}
    </span>
  );
}
