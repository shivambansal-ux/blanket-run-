export function LoadingState({ label = 'Loading live data...' }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-16">
      <div className="relative h-10 w-10">
        <div className="absolute inset-0 rounded-full border-2 border-slate-700/60" />
        <div className="absolute inset-0 rounded-full border-2 border-transparent border-t-sky-400 border-r-teal-400 animate-spin" />
      </div>
      <p className="text-xs font-medium tracking-wide text-slate-400">{label}</p>
    </div>
  );
}
