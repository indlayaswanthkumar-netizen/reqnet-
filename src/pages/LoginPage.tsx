import { useState, type FormEvent } from 'react';
import { Lock, ShieldCheck, UserPlus } from 'lucide-react';
import { apiService } from '../services/api.service';
import { isSupabaseConfigured } from '../services/supabase';
import { validateEmail, validatePassword } from '../utils/validation';
import type { UserProfile } from '../types/resqnet';

interface LoginPageProps {
  onAuthenticated: (user: UserProfile, token: string) => void;
}

export function LoginPage({ onAuthenticated }: LoginPageProps) {
  const [tab, setTab] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [organization, setOrganization] = useState('Emergency Logistics Command');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const emailErr = validateEmail(email);
    if (emailErr) {
      setError(emailErr);
      return;
    }
    const passErr = validatePassword(password);
    if (passErr) {
      setError(passErr);
      return;
    }
    if (tab === 'register' && !fullName.trim()) {
      setError('Full name is required to register.');
      return;
    }

    setBusy(true);
    try {
      if (tab === 'login') {
        const result = await apiService.login(email.trim(), password);
        onAuthenticated(result.user, result.token);
        return;
      }

      const regResult = await apiService.register({
        email: email.trim(),
        password,
        fullName: fullName.trim(),
        organization: organization.trim(),
      });

      if (regResult.requiresEmailVerification || !regResult.user || !regResult.token) {
        setSuccess(regResult.message);
        setPassword('');
        setTab('login');
        return;
      }

      setSuccess(regResult.message);
      onAuthenticated(regResult.user, regResult.token);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleDemoLogin = async () => {
    setError(null);
    setSuccess(null);
    setBusy(true);
    try {
      const result = await apiService.startDemoSession();
      onAuthenticated(result.user, result.token);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start demo session.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col justify-center bg-[#070D19] px-4 py-12 text-slate-100">
      <div className="mx-auto w-full max-w-md">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-lg border border-cyan-500/30 bg-[#0F1A2E]">
            <ShieldCheck className="h-6 w-6 text-cyan-400" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-white">RESQNET AI</h1>
          <p className="mt-1.5 text-sm text-slate-400">
            Autonomous Emergency Response &amp; Supply Chain Logistics Swarm
          </p>
          <p className="mt-2 font-mono text-xs text-slate-500">
            {isSupabaseConfigured
              ? 'CONNECTED MODE · SUPABASE AUTHENTICATION'
              : 'DEMO & LOCAL SERVER MODE · HUMAN-IN-THE-LOOP COMMAND'}
          </p>
        </div>

        <div className="rounded-lg border border-[#1E3252] bg-[#0F1A2E] p-6">
          <div className="mb-6 grid grid-cols-2 gap-1 rounded-md bg-[#070D19] p-1">
            <button
              type="button"
              onClick={() => {
                setTab('login');
                setError(null);
                setSuccess(null);
              }}
              className={`flex items-center justify-center gap-2 rounded py-2 text-xs font-semibold transition-colors ${
                tab === 'login' ? 'bg-[#132038] text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Lock className="h-3.5 w-3.5" />
              <span>Sign In</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('register');
                setError(null);
                setSuccess(null);
              }}
              className={`flex items-center justify-center gap-2 rounded py-2 text-xs font-semibold transition-colors ${
                tab === 'register' ? 'bg-[#132038] text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>Register</span>
            </button>
          </div>

          {success && (
            <div
              role="status"
              className="mb-4 rounded-md border border-emerald-500/40 bg-emerald-950/30 px-3.5 py-2.5 text-xs text-emerald-200"
            >
              {success}
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="mb-4 rounded-md border border-red-500/40 bg-red-950/30 px-3.5 py-2.5 text-xs text-red-200"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {tab === 'register' && (
              <>
                <div>
                  <label className="block text-xs font-medium text-slate-300">Full Name</label>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Dr. Kavya Rao"
                    className="mt-1.5 w-full rounded-md border border-[#1E3252] bg-[#070D19] px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300">Organization</label>
                  <input
                    type="text"
                    value={organization}
                    onChange={(e) => setOrganization(e.target.value)}
                    className="mt-1.5 w-full rounded-md border border-[#1E3252] bg-[#070D19] px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
                  />
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-300">Operator Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="commander@agency.org"
                required
                className="mt-1.5 w-full rounded-md border border-[#1E3252] bg-[#070D19] px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300">
                Password (min. 8 characters)
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
                minLength={8}
                className="mt-1.5 w-full rounded-md border border-[#1E3252] bg-[#070D19] px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-md bg-cyan-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-cyan-500 transition-colors disabled:opacity-50"
            >
              {busy
                ? 'Authenticating...'
                : tab === 'login'
                ? 'Sign In to Command Center'
                : 'Create Operator Account'}
            </button>
          </form>

          <div className="my-5 flex items-center gap-3">
            <div className="h-px flex-1 bg-[#1E3252]" />
            <span className="text-[11px] text-slate-500">OR HACKATHON DEMO</span>
            <div className="h-px flex-1 bg-[#1E3252]" />
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={handleDemoLogin}
            className="w-full rounded-md border border-[#1E3252] bg-[#132038] px-4 py-2.5 text-xs font-semibold text-cyan-300 hover:bg-[#192A47] transition-colors disabled:opacity-50"
          >
            Enter Demo Coordinator Mode (Simulated Data)
          </button>

          <p className="mt-4 text-[11px] leading-relaxed text-slate-400">
            All mission proposals require explicit human approval before inventory or vehicle commitments. Simulated coordinates and seed records are clearly labeled.
          </p>
        </div>
      </div>
    </div>
  );
}
