import { motion } from 'framer-motion';

export function StatCard({ title, value, subtitle, icon: Icon, accent = 'blue', badge, delay = 0 }) {
  const accentMap = {
    blue: { ring: 'from-blue-500/25 to-sky-500/10 border-blue-500/25', icon: 'text-sky-400', glow: 'bg-blue-500/10' },
    teal: { ring: 'from-teal-500/25 to-emerald-500/10 border-teal-500/25', icon: 'text-teal-400', glow: 'bg-teal-500/10' },
    orange: { ring: 'from-orange-500/25 to-amber-500/10 border-orange-500/25', icon: 'text-orange-400', glow: 'bg-orange-500/10' },
    red: { ring: 'from-red-500/25 to-rose-500/10 border-red-500/25', icon: 'text-red-400', glow: 'bg-red-500/10' }
  };
  const a = accentMap[accent] || accentMap.blue;

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay }}
      className="glass-card-hover relative overflow-hidden p-5"
    >
      <div className={`pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full blur-2xl ${a.glow}`} />
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-slate-400">{title}</p>
          <p className="mt-2 font-display text-3xl font-bold tracking-tight text-white">{value}</p>
          {subtitle && <p className="mt-1.5 text-xs text-slate-400">{subtitle}</p>}
        </div>
        {Icon && (
          <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border bg-gradient-to-br ${a.ring}`}>
            <Icon className={`h-5 w-5 ${a.icon}`} />
          </div>
        )}
      </div>
      {badge && <div className="mt-3 pt-3 border-t border-slate-800/70">{badge}</div>}
    </motion.div>
  );
}
