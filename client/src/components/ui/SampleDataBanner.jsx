import { FlaskConical } from 'lucide-react';

export function SampleDataBanner({ compact = false }) {
  if (compact) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-amber-300">
        <FlaskConical className="h-3 w-3" />
        Sample Demo Data
      </span>
    );
  }
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/25 bg-amber-500/10 px-4 py-2 text-xs text-amber-200/90">
      <div className="flex items-center gap-2">
        <FlaskConical className="h-4 w-4 text-amber-400 shrink-0" />
        <span>
          <strong className="font-semibold text-amber-300">Sample Data Active:</strong> Initial 5 collection points, 8 shelters, 15 volunteers, and 30 donation bundles are realistic demonstration records running on a live atomic database.
        </span>
      </div>
    </div>
  );
}
