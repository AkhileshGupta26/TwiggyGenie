import { useState } from 'react';
import { ShieldCheck, Sparkles, UtensilsCrossed, ArrowRight, Loader2 } from 'lucide-react';
import { api, setStoredToken } from '../api';
import type { UserProfile } from '../types';

const CITIES = ['Bengaluru', 'Mumbai', 'Delhi', 'Hyderabad', 'Pune', 'Chennai'];
const ALLERGENS = ['peanut', 'tree_nut', 'dairy', 'gluten', 'soy', 'shellfish', 'egg'];

interface AuthScreenProps {
  onAuthenticated: (user: UserProfile, token: string) => void;
}

const DEMO_ACCOUNTS = [
  { email: 'demo@twiggy.dev', label: 'Aarav · Veg · No Peanuts', city: 'Bengaluru', badge: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  { email: 'jain@twiggy.dev', label: 'Diya · Jain · No Gluten', city: 'Mumbai', badge: 'bg-amber-50 text-amber-700 border-amber-200' },
  { email: 'foodie@twiggy.dev', label: 'Rohan · Non-Veg · No Shellfish', city: 'Hyderabad', badge: 'bg-orange-50 text-orange-700 border-orange-200' },
];

export function AuthScreen({ onAuthenticated }: AuthScreenProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [city, setCity] = useState('Bengaluru');
  const [diet, setDiet] = useState('veg');
  const [budget, setBudget] = useState(500);
  const [allergens, setAllergens] = useState<string[]>(['peanut']);
  const [address, setAddress] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const toggleAllergen = (a: string) => {
    setAllergens((prev) => (prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (mode === 'login') {
        const res = await api.login(email, password);
        setStoredToken(res.token);
        onAuthenticated(res.user, res.token);
      } else {
        const res = await api.register({
          email,
          password,
          name,
          city,
          address: address || undefined,
          diet,
          allergens,
          budget: Number(budget) || 500,
        });
        setStoredToken(res.token);
        onAuthenticated(res.user, res.token);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = async (demoEmail: string) => {
    setError('');
    setLoading(true);
    try {
      const res = await api.login(demoEmail, 'Password123!');
      setStoredToken(res.token);
      onAuthenticated(res.user, res.token);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Demo login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center p-4 lg:p-8">
      <div className="w-full max-w-5xl grid lg:grid-cols-12 bg-white rounded-3xl border border-[#EAE4DB] shadow-xl shadow-stone-200/50 overflow-hidden">
        {/* Left Hero Panel */}
        <div className="lg:col-span-5 bg-gradient-to-br from-[#1C1917] via-[#292524] to-[#431407] text-white p-8 lg:p-10 flex flex-col justify-between">
          <div>
            <div className="inline-flex items-center gap-2.5 bg-white/10 backdrop-blur px-3 py-1.5 rounded-full border border-white/10 mb-8">
              <div className="w-6 h-6 rounded-full bg-orange-500 flex items-center justify-center">
                <UtensilsCrossed className="w-3.5 h-3.5 text-white" />
              </div>
              <span className="text-sm font-bold tracking-tight">Twiggy Genie</span>
              <span className="text-[10px] font-mono bg-orange-500/30 text-orange-200 px-1.5 py-0.5 rounded">MCP</span>
            </div>

            <h1 className="text-3xl lg:text-4xl font-extrabold leading-tight tracking-tight mb-4">
              Order food from any AI assistant, safely.
            </h1>
            <p className="text-stone-300 text-sm leading-relaxed mb-8">
              120 restaurants · 3,000 dishes across 6 Indian cities · Remote Streamable HTTP MCP server with code-enforced allergen, diet, and confirmation guardrails.
            </p>

            <div className="space-y-3.5">
              {[
                { icon: ShieldCheck, title: 'Guardrails in code, not just prompts', desc: 'Allergens, Jain/veg rules, closed restaurants & prompt injections blocked server-side.' },
                { icon: Sparkles, title: 'Visible streaming tool-call trace', desc: 'Watch Genie search, filter, preview with a confirmation ID, and track live orders.' },
              ].map((f) => (
                <div key={f.title} className="flex gap-3 items-start">
                  <div className="w-8 h-8 rounded-lg bg-orange-500/20 text-orange-400 flex items-center justify-center shrink-0 mt-0.5">
                    <f.icon className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold">{f.title}</div>
                    <div className="text-xs text-stone-400 mt-0.5 leading-relaxed">{f.desc}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-8 pt-6 border-t border-white/10 text-xs text-stone-400 flex items-center justify-between">
            <span>MCP Endpoint: <code className="text-orange-300">/mcp</code></span>
            <span>Round 2 · AI Engineer</span>
          </div>
        </div>

        {/* Right Form Panel */}
        <div className="lg:col-span-7 p-6 lg:p-10">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="text-2xl font-bold text-stone-900">
                {mode === 'login' ? 'Welcome back' : 'Create your food profile'}
              </h2>
              <p className="text-sm text-stone-500 mt-0.5">
                {mode === 'login'
                  ? 'Sign in or try one of the pre-seeded demo profiles.'
                  : 'Your diet and allergens are enforced on every cart & MCP call.'}
              </p>
            </div>
            <div className="flex bg-stone-100 p-1 rounded-xl shrink-0">
              <button
                type="button"
                onClick={() => { setMode('login'); setError(''); }}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition ${mode === 'login' ? 'bg-white shadow-sm text-stone-900' : 'text-stone-500'}`}
              >
                Sign in
              </button>
              <button
                type="button"
                onClick={() => { setMode('register'); setError(''); }}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition ${mode === 'register' ? 'bg-white shadow-sm text-stone-900' : 'text-stone-500'}`}
              >
                Sign up
              </button>
            </div>
          </div>

          {/* One-click Demo Logins */}
          <div className="mb-6">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-stone-400 mb-2">
              Quick Demo Logins (no setup needed)
            </div>
            <div className="grid sm:grid-cols-3 gap-2">
              {DEMO_ACCOUNTS.map((d) => (
                <button
                  key={d.email}
                  type="button"
                  disabled={loading}
                  onClick={() => handleDemoLogin(d.email)}
                  className={`text-left px-3 py-2 rounded-xl border text-xs font-semibold transition hover:shadow-sm cursor-pointer disabled:opacity-50 ${d.badge}`}
                >
                  <div className="truncate">{d.label}</div>
                  <div className="text-[10px] opacity-75 font-normal mt-0.5">{d.city}</div>
                </button>
              ))}
            </div>
          </div>

          {error && (
            <div className="mb-4 px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">Full name</label>
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Akhilesh"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">City</label>
                  <select
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
                  >
                    {CITIES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
              </div>
            )}

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">Password</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
                />
              </div>
            </div>

            {mode === 'register' && (
              <>
                <div className="grid sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1">Diet</label>
                    <select
                      value={diet}
                      onChange={(e) => setDiet(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
                    >
                      <option value="veg">Vegetarian</option>
                      <option value="jain">Jain</option>
                      <option value="eggetarian">Eggetarian</option>
                      <option value="nonveg">Non-Veg</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1">Budget (₹)</label>
                    <input
                      type="number"
                      min={100}
                      max={10000}
                      value={budget}
                      onChange={(e) => setBudget(Number(e.target.value))}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1">Delivery address</label>
                    <input
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="Optional"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1.5">Allergens to strictly block</label>
                  <div className="flex flex-wrap gap-1.5">
                    {ALLERGENS.map((a) => {
                      const active = allergens.includes(a);
                      return (
                        <button
                          key={a}
                          type="button"
                          onClick={() => toggleAllergen(a)}
                          className={`px-2.5 py-1 rounded-full text-xs font-medium border transition cursor-pointer ${
                            active
                              ? 'bg-red-50 border-red-300 text-red-700'
                              : 'bg-stone-50 border-stone-200 text-stone-600 hover:bg-stone-100'
                          }`}
                        >
                          {active ? '✕ ' : '+ '}
                          {a.replace('_', ' ')}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 px-4 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold text-sm flex items-center justify-center gap-2 transition shadow-lg shadow-orange-500/20 cursor-pointer disabled:opacity-60"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              {mode === 'login' ? 'Sign in to Twiggy Genie' : 'Create account & start ordering'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
