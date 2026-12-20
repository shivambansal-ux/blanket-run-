import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  BellRing,
  Boxes,
  CheckCircle2,
  HeartHandshake,
  Lock,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Truck,
  Users,
  Zap
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo.jsx';
import { SampleDataBanner } from '../components/ui/SampleDataBanner.jsx';
import { api } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { roleHomePath } from '../lib/utils.js';

export default function LandingPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [impact, setImpact] = useState({
    total_blankets: 540,
    total_jackets: 345,
    available_stock: 325,
    active_volunteers: 15,
    shelters_served: 8,
    collection_points: 5,
    completed_deliveries: 10
  });

  useEffect(() => {
    api.get('/dashboard/public-impact').then(setImpact).catch(() => {});
  }, []);

  const steps = [
    {
      num: '01',
      title: 'Log & Track Inventory',
      desc: 'Collection points record donated blankets and jackets in real time with automatic stock alerts and full audit trails.',
      icon: Boxes,
      accent: 'from-blue-500/20 to-sky-500/10 border-blue-500/30 text-sky-400'
    },
    {
      num: '02',
      title: 'Atomic Volunteer Claiming',
      desc: 'Volunteers browse prioritized bundles. Database-level locks ensure only one volunteer can claim a bundle—zero duplicates.',
      icon: Lock,
      accent: 'from-teal-500/20 to-emerald-500/10 border-teal-500/30 text-teal-400'
    },
    {
      num: '03',
      title: 'Dynamic Shelter Routing',
      desc: 'If a shelter’s requirement shifts en route, shortages recalculate live, preventing over-delivery and suggesting nearby shelters.',
      icon: MapPin,
      accent: 'from-orange-500/20 to-amber-500/10 border-orange-500/30 text-orange-400'
    }
  ];

  const features = [
    { icon: Lock, title: 'Smart Pickup Allocation', desc: 'Atomic transactions eliminate race conditions when two volunteers tap Claim simultaneously.' },
    { icon: RefreshCw, title: 'Live Shelter Need Sync', desc: 'Dynamic shortage recalculation, over-delivery guardrails, and instant alternative shelter routing.' },
    { icon: MapPin, title: 'Interactive Route Map', desc: 'Leaflet + OpenStreetMap visualization of collection points, shelter priorities, and volunteer paths.' },
    { icon: BellRing, title: 'Real-Time Notifications', desc: 'Instant push alerts for new urgent pickups, claim conflicts, cancellations, and shelter changes.' },
    { icon: ShieldCheck, title: 'Role-Based Access Control', desc: 'Dedicated tailored portals for Administrators, Volunteers, and Shelter Managers.' },
    { icon: Zap, title: 'Immutable Audit Trail', desc: 'Every donation, claim, release, reroute, and confirmation is recorded in Transaction History.' }
  ];

  return (
    <div className="min-h-screen bg-[#060B16] ambient-bg grid-pattern text-slate-100">
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-slate-800/60 bg-[#060B16]/75 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4">
          <BrandLogo />
          <nav className="hidden md:flex items-center gap-7 text-sm text-slate-300">
            <a href="#how-it-works" className="hover:text-white transition-colors">How It Works</a>
            <a href="#impact" className="hover:text-white transition-colors">Impact</a>
            <a href="#features" className="hover:text-white transition-colors">Features</a>
          </nav>
          <div className="flex items-center gap-3">
            {user ? (
              <button onClick={() => navigate(roleHomePath(user.role))} className="btn-primary">
                Open Dashboard
                <ArrowRight className="h-4 w-4" />
              </button>
            ) : (
              <>
                <Link to="/auth" className="btn-secondary py-2 px-4 text-sm">Log In</Link>
                <Link to="/auth?mode=register" className="btn-primary py-2 px-4 text-sm">
                  Get Started
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden">
        <div className="mx-auto max-w-7xl px-5 pt-16 pb-20 lg:pt-24 lg:pb-28">
          <div className="grid lg:grid-cols-12 gap-12 items-center">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55 }}
              className="lg:col-span-7 space-y-7"
            >
              <div className="inline-flex items-center gap-2 rounded-full border border-teal-500/30 bg-teal-500/10 px-3.5 py-1.5 text-xs font-semibold text-teal-300">
                <Sparkles className="h-3.5 w-3.5" />
                Real-Time Relief Logistics &amp; Volunteer Coordination
              </div>

              <h1 className="font-display text-4xl sm:text-6xl font-extrabold leading-[1.08] tracking-tight text-white">
                Every Blanket Counts,
                <span className="block mt-2 bg-gradient-to-r from-sky-400 via-teal-300 to-orange-400 bg-clip-text text-transparent">
                  Every Delivery Matters.
                </span>
              </h1>

              <p className="max-w-xl text-base sm:text-lg text-slate-300 leading-relaxed">
                BLANKET RUN connects NGOs, collection depots, shelters, and volunteers on one atomic real-time platform—preventing double-booked pickups, eliminating over-delivery, and getting warmth to the most critical shelters first.
              </p>

              <div className="flex flex-wrap items-center gap-4">
                <Link to="/auth?mode=register" className="btn-primary px-6 py-3 text-base">
                  Get Started Free
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link to="/auth" className="btn-orange px-6 py-3 text-base">
                  Try Live Demo Accounts
                  <Zap className="h-4 w-4" />
                </Link>
              </div>

              <div className="flex flex-wrap items-center gap-6 pt-2 text-xs text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  Zero Duplicate Bookings
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-sky-400" />
                  Live Shortage Recalculation
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-orange-400" />
                  Leaflet + OpenStreetMap
                </span>
              </div>
            </motion.div>

            {/* Hero Visual Card: Live Dispatch Preview */}
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.12 }}
              className="lg:col-span-5"
            >
              <div className="relative">
                <div className="absolute -inset-1 rounded-3xl bg-gradient-to-br from-blue-500/30 via-teal-500/20 to-orange-500/25 blur-2xl opacity-70" />
                <div className="relative glass-card p-6 border-slate-600/50 space-y-5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="h-2.5 w-2.5 rounded-full bg-emerald-400 animate-pulse" />
                      <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">Live Dispatch Preview</span>
                    </div>
                    <SampleDataBanner compact />
                  </div>

                  {/* Mock Atomic Route Card */}
                  <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-red-300">Critical Shelter Need</span>
                      <span className="font-mono text-[11px] text-red-200">SH-01</span>
                    </div>
                    <p className="mt-1 font-display text-base font-bold text-white">Hope Harbor Night Shelter</p>
                    <p className="mt-0.5 text-xs text-slate-300">Shortage: 78 blankets · 51 jackets</p>
                    <div className="mt-3 h-2 w-full rounded-full bg-slate-800/80 overflow-hidden">
                      <div className="h-full w-[34%] rounded-full bg-gradient-to-r from-red-500 to-orange-400" />
                    </div>
                  </div>

                  {/* Two active claim rows */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between rounded-xl border border-slate-700/60 bg-slate-900/70 p-3.5">
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-500/20 text-sky-400">
                          <Truck className="h-4 w-4" />
                        </div>
                        <div>
                          <p className="text-xs font-semibold text-white">PK-2019 · In Transit</p>
                          <p className="text-[11px] text-slate-400">20 blankets, 14 jackets → Hope Harbor</p>
                        </div>
                      </div>
                      <span className="rounded-full bg-orange-500/15 border border-orange-500/30 px-2.5 py-0.5 text-[10px] font-semibold text-orange-300">
                        18 min
                      </span>
                    </div>

                    <div className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5">
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-300">
                          <Lock className="h-4 w-4" />
                        </div>
                        <div>
                          <p className="text-xs font-semibold text-white">PK-2001 · Atomic Lock Ready</p>
                          <p className="text-[11px] text-slate-300">24 blankets, 14 jackets · Central Civic Hub</p>
                        </div>
                      </div>
                      <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                        Available
                      </span>
                    </div>
                  </div>

                  {/* Mini Stat Footer */}
                  <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-800/80 text-center">
                    <div>
                      <p className="font-display text-lg font-bold text-sky-400">{impact.total_blankets}</p>
                      <p className="text-[10px] text-slate-400 uppercase tracking-wider">Blankets</p>
                    </div>
                    <div>
                      <p className="font-display text-lg font-bold text-teal-400">{impact.total_jackets}</p>
                      <p className="text-[10px] text-slate-400 uppercase tracking-wider">Jackets</p>
                    </div>
                    <div>
                      <p className="font-display text-lg font-bold text-orange-400">{impact.active_volunteers}</p>
                      <p className="text-[10px] text-slate-400 uppercase tracking-wider">Volunteers</p>
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Impact Statistics Strip */}
      <section id="impact" className="border-y border-slate-800/70 bg-[#080F1E]/70 backdrop-blur-md">
        <div className="mx-auto max-w-7xl px-5 py-14">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
            {[
              { label: 'Blankets Collected', value: impact.total_blankets.toLocaleString(), color: 'text-sky-400', icon: HeartHandshake },
              { label: 'Jackets Collected', value: impact.total_jackets.toLocaleString(), color: 'text-teal-400', icon: Boxes },
              { label: 'Active Volunteers', value: impact.active_volunteers, color: 'text-orange-400', icon: Users },
              { label: 'Shelters Supported', value: impact.shelters_served, color: 'text-emerald-400', icon: ShieldCheck }
            ].map((stat) => (
              <div key={stat.label} className="glass-card p-6 text-center">
                <stat.icon className={`h-6 w-6 mx-auto mb-2.5 ${stat.color}`} />
                <p className={`font-display text-3xl sm:text-4xl font-extrabold ${stat.color}`}>{stat.value}</p>
                <p className="mt-1 text-xs font-medium uppercase tracking-wider text-slate-400">{stat.label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="mx-auto max-w-7xl px-5 py-20">
        <div className="text-center max-w-2xl mx-auto mb-14">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-teal-400">How It Works</p>
          <h2 className="mt-2 font-display text-3xl sm:text-4xl font-bold text-white">From Donation Drive to Doorstep Warmth</h2>
          <p className="mt-3 text-sm sm:text-base text-slate-400">Designed for speed, fairness, and absolute inventory accuracy during peak winter relief operations.</p>
        </div>

        <div className="grid md:grid-cols-3 gap-6">
          {steps.map((s) => (
            <div key={s.num} className="glass-card-hover p-7 flex flex-col">
              <div className="flex items-center justify-between mb-6">
                <div className={`flex h-12 w-12 items-center justify-center rounded-2xl border bg-gradient-to-br ${s.accent}`}>
                  <s.icon className="h-6 w-6" />
                </div>
                <span className="font-mono text-3xl font-bold text-slate-800">{s.num}</span>
              </div>
              <h3 className="font-display text-xl font-bold text-white">{s.title}</h3>
              <p className="mt-2.5 text-sm text-slate-400 leading-relaxed">{s.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Features Grid */}
      <section id="features" className="mx-auto max-w-7xl px-5 pb-20">
        <div className="text-center max-w-2xl mx-auto mb-14">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-sky-400">Platform Capabilities</p>
          <h2 className="mt-2 font-display text-3xl sm:text-4xl font-bold text-white">Engineered Like Modern Relief SaaS</h2>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {features.map((f) => (
            <div key={f.title} className="glass-card-hover p-6">
              <div className="mb-4 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/15 border border-blue-500/25 text-sky-400">
                <f.icon className="h-5 w-5" />
              </div>
              <h3 className="font-display text-base font-bold text-white">{f.title}</h3>
              <p className="mt-2 text-xs text-slate-400 leading-relaxed">{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* CTA Footer */}
      <section className="mx-auto max-w-5xl px-5 pb-20">
        <div className="relative overflow-hidden rounded-3xl border border-blue-500/30 bg-gradient-to-br from-[#0F1E3A] via-[#0B172C] to-[#12202E] p-10 sm:p-14 text-center shadow-2xl">
          <h2 className="font-display text-3xl sm:text-4xl font-bold text-white">Ready to Run Smarter Winter Relief?</h2>
          <p className="mt-3 max-w-xl mx-auto text-sm sm:text-base text-slate-300">
            Test our live atomic pickup locking, real-time shelter shortage engine, and interactive Leaflet map right now using pre-seeded demo accounts.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
            <Link to="/auth" className="btn-primary px-7 py-3 text-base">
              Launch Platform
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link to="/auth?mode=register" className="btn-secondary px-7 py-3 text-base">
              Register as Volunteer
            </Link>
          </div>
        </div>
      </section>

      <footer className="border-t border-slate-800/70 py-8 px-5">
        <div className="mx-auto max-w-7xl flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <BrandLogo />
          <p>Every Blanket Counts, Every Delivery Matters. · Built with React, Node.js, Leaflet &amp; Supabase-ready SQL.</p>
        </div>
      </footer>
    </div>
  );
}
