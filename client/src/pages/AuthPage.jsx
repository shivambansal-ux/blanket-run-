import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, Building2, Lock, ShieldCheck, UserCheck, Users } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo.jsx';
import { api } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { roleHomePath, roleLabel } from '../lib/utils.js';

export default function AuthPage() {
  const [params] = useSearchParams();
  const [mode, setMode] = useState(params.get('mode') === 'register' ? 'register' : 'login');
  const [demoAccounts, setDemoAccounts] = useState([]);
  const [form, setForm] = useState({ full_name: '', email: '', password: '', phone: '', role: 'volunteer' });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const { login, register } = useAuth();
  const { pushToast } = useToast();
  const navigate = useNavigate();

  useEffect(() => {
    api.get('/auth/demo-accounts').then((res) => setDemoAccounts(res.accounts || [])).catch(() => {});
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const user = mode === 'login'
        ? await login(form.email, form.password)
        : await register(form);
      pushToast({ type: 'success', title: `Welcome, ${user.full_name}!`, message: `Signed in as ${roleLabel(user.role)}.` });
      navigate(roleHomePath(user.role));
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const quickLogin = async (account) => {
    setError('');
    setSubmitting(true);
    try {
      const user = await login(account.email, account.demo_password);
      pushToast({ type: 'success', title: `Demo Session Active`, message: `Signed in as ${user.full_name} (${roleLabel(user.role)}).` });
      navigate(roleHomePath(user.role));
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const roleIcon = (role) => {
    if (role === 'admin') return ShieldCheck;
    if (role === 'shelter_manager') return Building2;
    return Users;
  };

  return (
    <div className="min-h-screen bg-[#060B16] ambient-bg grid-pattern flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-5xl grid lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: Auth Form */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          className="lg:col-span-6 glass-card p-7 sm:p-9 flex flex-col justify-between"
        >
          <div>
            <div className="flex items-center justify-between mb-6">
              <Link to="/"><BrandLogo /></Link>
              <Link to="/" className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-white transition-colors">
                <ArrowLeft className="h-3.5 w-3.5" />
                Home
              </Link>
            </div>

            <div className="flex rounded-xl bg-slate-900/80 p-1 border border-slate-800 mb-6">
              <button
                type="button"
                onClick={() => { setMode('login'); setError(''); }}
                className={`flex-1 rounded-lg py-2 text-xs font-semibold transition-all ${mode === 'login' ? 'bg-blue-600 text-white shadow' : 'text-slate-400 hover:text-white'}`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => { setMode('register'); setError(''); }}
                className={`flex-1 rounded-lg py-2 text-xs font-semibold transition-all ${mode === 'register' ? 'bg-blue-600 text-white shadow' : 'text-slate-400 hover:text-white'}`}
              >
                Create Account
              </button>
            </div>

            <h2 className="font-display text-2xl font-bold text-white">
              {mode === 'login' ? 'Welcome back' : 'Join Blanket Run'}
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              {mode === 'login'
                ? 'Sign in to coordinate donations, claims, and shelter deliveries.'
                : 'Register as a volunteer or shelter manager to get started.'}
            </p>

            {error && (
              <div className="mt-4 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-xs text-red-300">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              {mode === 'register' && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">Full Name</label>
                    <input
                      className="glass-input"
                      placeholder="e.g., Alex Fernandes"
                      required
                      value={form.full_name}
                      onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1.5">Phone</label>
                      <input
                        className="glass-input"
                        placeholder="+91 98450..."
                        value={form.phone}
                        onChange={(e) => setForm({ ...form, phone: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1.5">Role</label>
                      <select
                        className="glass-input"
                        value={form.role}
                        onChange={(e) => setForm({ ...form, role: e.target.value })}
                      >
                        <option value="volunteer">Volunteer</option>
                        <option value="shelter_manager">Shelter Manager</option>
                      </select>
                    </div>
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Email Address</label>
                <input
                  type="email"
                  className="glass-input"
                  placeholder="you@organization.org"
                  required
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Password</label>
                <input
                  type="password"
                  className="glass-input"
                  placeholder="••••••••"
                  required
                  minLength={6}
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                />
              </div>

              <button type="submit" disabled={submitting} className="btn-primary w-full py-3 mt-2">
                <Lock className="h-4 w-4" />
                {submitting ? 'Authenticating...' : mode === 'login' ? 'Sign In Securely' : 'Create Account'}
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          </div>
        </motion.div>

        {/* Right: Quick Demo Accounts */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.08 }}
          className="lg:col-span-6 glass-card p-7 sm:p-9 bg-[#091224]/80 flex flex-col justify-between"
        >
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-orange-500/30 bg-orange-500/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-orange-300 mb-4">
              <UserCheck className="h-3.5 w-3.5" />
              Sample Demo Accounts — One-Click Login
            </div>
            <h3 className="font-display text-xl font-bold text-white">Test Every Role &amp; Double-Booking Lock</h3>
            <p className="mt-1.5 text-xs text-slate-400 leading-relaxed">
              Open a second browser window and sign in as <strong className="text-teal-300">Maya</strong> and <strong className="text-orange-300">Rohan</strong> to test live atomic pickup conflict prevention across two real sessions!
            </p>

            <div className="mt-6 space-y-3">
              {demoAccounts.map((acc) => {
                const Icon = roleIcon(acc.role);
                return (
                  <button
                    key={acc.id}
                    type="button"
                    disabled={submitting}
                    onClick={() => quickLogin(acc)}
                    className="w-full text-left flex items-center gap-3.5 rounded-2xl border border-slate-700/50 bg-slate-900/65 p-4 hover:border-blue-500/50 hover:bg-slate-800/75 transition-all group"
                  >
                    <div
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white shadow-lg"
                      style={{ backgroundColor: acc.avatar_color }}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-bold text-white">{acc.full_name}</p>
                        <span className="rounded-md bg-slate-800 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-sky-300 border border-slate-700">
                          {roleLabel(acc.role)}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-[11px] font-mono text-slate-400">
                        {acc.email} · {acc.demo_password}
                      </p>
                      {acc.shelter_name && (
                        <p className="mt-0.5 text-[10px] text-teal-400">Assigned: {acc.shelter_name}</p>
                      )}
                    </div>
                    <ArrowRight className="h-4 w-4 text-slate-500 group-hover:text-sky-400 group-hover:translate-x-0.5 transition-all shrink-0" />
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-6 rounded-xl border border-slate-800 bg-[#060C18]/80 p-4 text-[11px] text-slate-400">
            <strong className="text-slate-200">Real Security &amp; RBAC:</strong> Passwords are hashed with <code className="text-sky-300">scrypt</code>, sessions use signed JWT tokens, and API routes enforce role-based access control.
          </div>
        </motion.div>
      </div>
    </div>
  );
}
