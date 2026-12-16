import { useEffect, useState, type FormEvent } from 'react';
import { Check, Loader2, X } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../../hooks/useAuth.tsx';
import { api } from '../../lib/api.ts';
import { USERNAME_REGEX, normalizeUsername } from '../../lib/utils.ts';
import { AlgoChatLogo } from '../brand/AlgoChatLogo.tsx';
import { Button } from '../ui/button.tsx';
import { Input } from '../ui/input.tsx';
import { Textarea } from '../ui/textarea.tsx';

export function CompleteProfilePage() {
  const { pendingProfile, completeProfileSetup, logout } = useAuth();
  const [fullName, setFullName] = useState(pendingProfile?.fullName ?? '');
  const [username, setUsername] = useState(() => {
    const emailPrefix = (pendingProfile?.email ?? '').split('@')[0] ?? '';
    return emailPrefix.toLowerCase().replace(/[^a-z0-9_]/g, '_').slice(0, 20);
  });
  const [bio, setBio] = useState('');
  const [status, setStatus] = useState<'idle' | 'checking' | 'available' | 'taken' | 'invalid'>(
    'idle',
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const normalized = normalizeUsername(username);
    if (!normalized) {
      setStatus('idle');
      return;
    }
    if (!USERNAME_REGEX.test(normalized)) {
      setStatus('invalid');
      return;
    }
    setStatus('checking');
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const res = await api.checkUsername(normalized);
        if (!cancelled) setStatus(res.available ? 'available' : 'taken');
      } catch {
        if (!cancelled) setStatus('idle');
      }
    }, 300);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [username]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const normalized = normalizeUsername(username);
    if (fullName.trim().length < 2) {
      setError('Full name must be at least 2 characters.');
      return;
    }
    if (!USERNAME_REGEX.test(normalized)) {
      setError('Username must be 3–24 lowercase letters, numbers, or underscores.');
      return;
    }
    setSubmitting(true);
    try {
      await completeProfileSetup({ fullName: fullName.trim(), username: normalized, bio });
      toast.success('Profile ready. Welcome to AlgoChat.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save profile.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F8FAFC] px-6 py-12 dark:bg-[#0B1020]">
      <div className="w-full max-w-md space-y-6 rounded-xl border border-slate-200 bg-white p-7 dark:border-slate-800 dark:bg-[#111827] animate-algo-enter">
        <AlgoChatLogo />

        <div className="space-y-1">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            Finish setting up your profile
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Signed in as <span className="font-medium text-slate-900 dark:text-slate-200">{pendingProfile?.email}</span>. Pick a unique username so classmates can find you.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="cp-name" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
              Full name
            </label>
            <Input
              id="cp-name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="cp-username" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                Unique username
              </label>
              {status === 'checking' && (
                <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                  <Loader2 className="h-3 w-3 animate-spin" /> Checking
                </span>
              )}
              {status === 'available' && (
                <span className="inline-flex items-center gap-1 text-xs text-emerald-600 dark:text-emerald-400">
                  <Check className="h-3.5 w-3.5" /> Available
                </span>
              )}
              {status === 'taken' && (
                <span className="inline-flex items-center gap-1 text-xs text-red-600 dark:text-red-400">
                  <X className="h-3.5 w-3.5" /> Taken
                </span>
              )}
              {status === 'invalid' && (
                <span className="text-xs text-amber-600 dark:text-amber-400">
                  3–24 letters, numbers, or _
                </span>
              )}
            </div>
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-sm text-slate-400">
                @
              </span>
              <Input
                id="cp-username"
                value={username}
                onChange={(e) => setUsername(normalizeUsername(e.target.value))}
                className="pl-7 font-mono text-[13px]"
                required
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="cp-bio" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
              Bio (optional)
            </label>
            <Textarea
              id="cp-bio"
              rows={2}
              maxLength={240}
              placeholder="Computer Science student exploring graphs and distributed systems."
              value={bio}
              onChange={(e) => setBio(e.target.value)}
            />
          </div>

          <div className="flex items-center gap-2 pt-1">
            <Button type="button" variant="outline" onClick={() => void logout()} disabled={submitting}>
              Sign out
            </Button>
            <Button type="submit" className="flex-1" disabled={submitting || status === 'taken'}>
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Continue to AlgoChat
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
