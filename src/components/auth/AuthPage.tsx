import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Camera,
  Check,
  Eye,
  EyeOff,
  Loader2,
  Moon,
  Sun,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../../hooks/useAuth.tsx';
import { useTheme } from '../../hooks/useTheme.tsx';
import { api } from '../../lib/api.ts';
import { USERNAME_REGEX, normalizeUsername } from '../../lib/utils.ts';
import { AlgoChatLogo } from '../brand/AlgoChatLogo.tsx';
import { Button } from '../ui/button.tsx';
import { Input } from '../ui/input.tsx';

type AuthMode = 'login' | 'register' | 'forgot';

const HERO_IMAGE = '/src/assets/images/auth_network_visual_1797449156382.jpg';

export function AuthPage() {
  const { loginWithCredentials, loginWithGoogle, registerAccount, requestPasswordReset } =
    useAuth();
  const { theme, toggleTheme } = useTheme();

  const [mode, setMode] = useState<AuthMode>('login');
  const [heroFailed, setHeroFailed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  // Login state
  const [identifier, setIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);

  // Register state
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  const [usernameStatus, setUsernameStatus] = useState<
    'idle' | 'checking' | 'available' | 'taken' | 'invalid'
  >('idle');

  // Forgot password state
  const [resetEmail, setResetEmail] = useState('');

  useEffect(() => {
    return () => {
      if (avatarPreview) URL.revokeObjectURL(avatarPreview);
    };
  }, [avatarPreview]);

  // Debounced live username uniqueness validation on the register screen.
  useEffect(() => {
    if (mode !== 'register') return;
    const normalized = normalizeUsername(username);
    if (!normalized) {
      setUsernameStatus('idle');
      return;
    }
    if (!USERNAME_REGEX.test(normalized)) {
      setUsernameStatus('invalid');
      return;
    }
    setUsernameStatus('checking');
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const res = await api.checkUsername(normalized);
        if (!cancelled) setUsernameStatus(res.available ? 'available' : 'taken');
      } catch {
        if (!cancelled) setUsernameStatus('idle');
      }
    }, 350);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [username, mode]);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setErrorMessage(null);
    setInfoMessage(null);
  };

  const handleAvatarChange = (file: File | undefined) => {
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type)) {
      setErrorMessage('Profile picture must be a PNG, JPEG, WebP, or GIF image.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setErrorMessage('Profile picture must be 2 MB or smaller.');
      return;
    }
    setErrorMessage(null);
    if (avatarPreview) URL.revokeObjectURL(avatarPreview);
    setAvatarFile(file);
    setAvatarPreview(URL.createObjectURL(file));
  };

  const handleGoogle = async () => {
    setErrorMessage(null);
    setInfoMessage(null);
    setGoogleBusy(true);
    try {
      await loginWithGoogle();
      toast.success('Signed in with Google.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setGoogleBusy(false);
    }
  };

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setInfoMessage(null);
    if (!identifier.trim() || !loginPassword) {
      setErrorMessage('Enter both your email/username and password.');
      return;
    }
    setSubmitting(true);
    try {
      await loginWithCredentials(identifier, loginPassword);
      toast.success('Welcome back.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegister = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setInfoMessage(null);

    const normalizedUsername = normalizeUsername(username);
    if (fullName.trim().length < 2) {
      setErrorMessage('Please enter your full name.');
      return;
    }
    if (!USERNAME_REGEX.test(normalizedUsername)) {
      setErrorMessage('Username must be 3–24 lowercase letters, numbers, or underscores.');
      return;
    }
    if (!email.includes('@')) {
      setErrorMessage('Please enter a valid email address.');
      return;
    }
    if (password.length < 8) {
      setErrorMessage('Password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMessage('Passwords do not match.');
      return;
    }
    if (usernameStatus === 'taken') {
      setErrorMessage('That username is already taken.');
      return;
    }

    setSubmitting(true);
    try {
      const { verificationSent } = await registerAccount({
        fullName: fullName.trim(),
        username: normalizedUsername,
        email: email.trim().toLowerCase(),
        password,
        avatarFile,
      });
      toast.success(
        verificationSent
          ? 'Account created. A verification email has been sent.'
          : 'Account created. Welcome to AlgoChat.',
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgot = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setInfoMessage(null);
    if (!resetEmail.includes('@')) {
      setErrorMessage('Please enter a valid email address.');
      return;
    }
    setSubmitting(true);
    try {
      const message = await requestPasswordReset(resetEmail);
      setInfoMessage(message);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to send reset email.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid min-h-screen w-full lg:grid-cols-[1.06fr_1fr] bg-[#F8FAFC] dark:bg-[#0B1020]">
      {/* Left architectural artwork panel */}
      <aside className="relative hidden lg:flex flex-col justify-between overflow-hidden bg-[#0B1020] p-10 text-slate-50 border-r border-slate-800/80">
        {!heroFailed && (
          <img
            src={HERO_IMAGE}
            alt="Geometric graph network illustration"
            referrerPolicy="no-referrer"
            onError={() => setHeroFailed(true)}
            className="absolute inset-0 h-full w-full object-cover object-center opacity-90"
          />
        )}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#0B1020] via-[#0B1020]/55 to-[#0B1020]/30"
        />

        <div className="relative z-10">
          <span className="inline-flex items-center gap-2.5">
            <AlgoChatLogo compact />
            <span className="font-display text-lg font-bold tracking-tight text-white">
              AlgoChat
            </span>
          </span>
        </div>

        <div className="relative z-10 max-w-lg space-y-4">
          <h1 className="font-display text-3xl xl:text-4xl font-semibold tracking-tight leading-[1.16] text-white">
            Real-time messaging, built on classic data structures.
          </h1>
          <p className="text-[15px] leading-relaxed text-slate-300">
            Exchange private messages backed by PostgreSQL and WebSockets, and inspect every
            underlying algorithm inside the interactive DSA Lab.
          </p>
          <p className="pt-1 font-mono text-xs text-slate-400">
            Hash Map · Trie · Graph · Queue · Stack · Sorting
          </p>
        </div>
      </aside>

      {/* Right form column */}
      <main className="relative flex flex-col justify-center px-6 py-10 sm:px-10">
        <div className="absolute left-6 top-6 lg:hidden">
          <AlgoChatLogo />
        </div>
        <div className="absolute right-6 top-6">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={toggleTheme}
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </Button>
        </div>

        <div className="mx-auto w-full max-w-[420px] pt-10 lg:pt-0 animate-algo-enter">
          {mode === 'forgot' ? (
            <div className="space-y-6">
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="inline-flex items-center gap-1.5 text-sm text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
              >
                <ArrowLeft className="h-4 w-4" />
                Back to sign in
              </button>

              <div className="space-y-1.5">
                <h2 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                  Reset your password
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  Enter the email address associated with your AlgoChat account.
                </p>
              </div>

              {errorMessage && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
                >
                  {errorMessage}
                </div>
              )}
              {infoMessage && (
                <div className="rounded-lg border border-cyan-200 bg-cyan-50 px-3.5 py-2.5 text-sm text-cyan-800 dark:border-cyan-900/60 dark:bg-cyan-950/40 dark:text-cyan-200">
                  {infoMessage}
                </div>
              )}

              <form onSubmit={handleForgot} className="space-y-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="reset-email"
                    className="block text-sm font-medium text-slate-700 dark:text-slate-200"
                  >
                    Email address
                  </label>
                  <Input
                    id="reset-email"
                    type="email"
                    autoComplete="email"
                    placeholder="you@university.edu"
                    value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                    required
                  />
                </div>
                <Button type="submit" className="w-full" disabled={submitting}>
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  Send reset instructions
                </Button>
              </form>
            </div>
          ) : (
            <div className="space-y-6">
              <div className="space-y-1.5">
                <h2 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                  {mode === 'login' ? 'Sign in to AlgoChat' : 'Create your account'}
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  {mode === 'login'
                    ? 'Use your email, username, or Google account to continue.'
                    : 'Choose a unique username to message others and explore the DSA Lab.'}
                </p>
              </div>

              {/* Segmented mode switcher */}
              <div
                role="tablist"
                aria-label="Authentication mode"
                className="grid grid-cols-2 gap-1 rounded-lg bg-slate-200/70 p-1 dark:bg-[#111827] dark:border dark:border-slate-800"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'login'}
                  onClick={() => switchMode('login')}
                  className={`rounded-md py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                    mode === 'login'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-indigo-600 dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  Sign in
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'register'}
                  onClick={() => switchMode('register')}
                  className={`rounded-md py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                    mode === 'register'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-indigo-600 dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  Create account
                </button>
              </div>

              {errorMessage && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
                >
                  {errorMessage}
                </div>
              )}

              {mode === 'login' ? (
                <form onSubmit={handleLogin} className="space-y-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="login-identifier"
                      className="block text-sm font-medium text-slate-700 dark:text-slate-200"
                    >
                      Email or username
                    </label>
                    <Input
                      id="login-identifier"
                      type="text"
                      autoComplete="username"
                      placeholder="you@university.edu or @username"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      required
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="login-password"
                        className="block text-sm font-medium text-slate-700 dark:text-slate-200"
                      >
                        Password
                      </label>
                      <button
                        type="button"
                        onClick={() => switchMode('forgot')}
                        className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                      >
                        Forgot password?
                      </button>
                    </div>
                    <div className="relative">
                      <Input
                        id="login-password"
                        type={showLoginPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        placeholder="Enter your password"
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        className="pr-10"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowLoginPassword((v) => !v)}
                        aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100"
                      >
                        {showLoginPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <Button type="submit" className="w-full" disabled={submitting || googleBusy}>
                    {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                    Sign in
                  </Button>
                </form>
              ) : (
                <form onSubmit={handleRegister} className="space-y-3.5">
                  {/* Optional profile picture upload */}
                  <div className="flex items-center gap-3.5 pb-1">
                    <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-full border border-slate-300 bg-slate-100 dark:border-slate-700 dark:bg-[#111827] flex items-center justify-center">
                      {avatarPreview ? (
                        <img
                          src={avatarPreview}
                          alt="Selected profile preview"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <Camera className="h-5 w-5 text-slate-400" />
                      )}
                    </div>
                    <div className="flex flex-col gap-1">
                      <span className="text-xs text-slate-600 dark:text-slate-400">
                        Profile picture (optional, up to 2 MB)
                      </span>
                      <div className="flex items-center gap-2">
                        <input
                          ref={avatarInputRef}
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/gif"
                          className="hidden"
                          onChange={(e) => handleAvatarChange(e.target.files?.[0])}
                        />
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => avatarInputRef.current?.click()}
                        >
                          Upload photo
                        </Button>
                        {avatarFile && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setAvatarFile(null);
                              if (avatarPreview) URL.revokeObjectURL(avatarPreview);
                              setAvatarPreview(null);
                              if (avatarInputRef.current) avatarInputRef.current.value = '';
                            }}
                          >
                            Remove
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="reg-fullname"
                      className="block text-sm font-medium text-slate-700 dark:text-slate-200"
                    >
                      Full name
                    </label>
                    <Input
                      id="reg-fullname"
                      type="text"
                      autoComplete="name"
                      placeholder="Ada Lovelace"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      required
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="reg-username"
                        className="block text-sm font-medium text-slate-700 dark:text-slate-200"
                      >
                        Username
                      </label>
                      {usernameStatus === 'checking' && (
                        <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                          <Loader2 className="h-3 w-3 animate-spin" /> Checking
                        </span>
                      )}
                      {usernameStatus === 'available' && (
                        <span className="inline-flex items-center gap-1 text-xs text-emerald-600 dark:text-emerald-400">
                          <Check className="h-3.5 w-3.5" /> Available
                        </span>
                      )}
                      {usernameStatus === 'taken' && (
                        <span className="inline-flex items-center gap-1 text-xs text-red-600 dark:text-red-400">
                          <X className="h-3.5 w-3.5" /> Already taken
                        </span>
                      )}
                      {usernameStatus === 'invalid' && (
                        <span className="text-xs text-amber-600 dark:text-amber-400">
                          3–24 letters, numbers, or _
                        </span>
                      )}
                    </div>
                    <div className="relative">
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-sm text-slate-400"
                      >
                        @
                      </span>
                      <Input
                        id="reg-username"
                        type="text"
                        autoComplete="username"
                        placeholder="ada_lovelace"
                        value={username}
                        onChange={(e) => setUsername(normalizeUsername(e.target.value))}
                        className="pl-7 font-mono text-[13px]"
                        required
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="reg-email"
                      className="block text-sm font-medium text-slate-700 dark:text-slate-200"
                    >
                      Email address
                    </label>
                    <Input
                      id="reg-email"
                      type="email"
                      autoComplete="email"
                      placeholder="you@university.edu"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                    />
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <label
                        htmlFor="reg-password"
                        className="block text-sm font-medium text-slate-700 dark:text-slate-200"
                      >
                        Password
                      </label>
                      <div className="relative">
                        <Input
                          id="reg-password"
                          type={showPassword ? 'text' : 'password'}
                          autoComplete="new-password"
                          placeholder="Min. 8 characters"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          className="pr-9"
                          required
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((v) => !v)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100"
                        >
                          {showPassword ? (
                            <EyeOff className="h-4 w-4" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label
                        htmlFor="reg-confirm"
                        className="block text-sm font-medium text-slate-700 dark:text-slate-200"
                      >
                        Confirm password
                      </label>
                      <div className="relative">
                        <Input
                          id="reg-confirm"
                          type={showConfirmPassword ? 'text' : 'password'}
                          autoComplete="new-password"
                          placeholder="Repeat password"
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          className="pr-9"
                          required
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirmPassword((v) => !v)}
                          aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                          className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100"
                        >
                          {showConfirmPassword ? (
                            <EyeOff className="h-4 w-4" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>

                  <Button type="submit" className="w-full" disabled={submitting || googleBusy}>
                    {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                    Create account
                  </Button>
                </form>
              )}

              <div className="relative flex items-center py-0.5">
                <div className="flex-1 border-t border-slate-200 dark:border-slate-800" />
                <span className="px-3 text-xs text-slate-500 dark:text-slate-400">or</span>
                <div className="flex-1 border-t border-slate-200 dark:border-slate-800" />
              </div>

              <Button
                type="button"
                variant="outline"
                className="w-full"
                onClick={handleGoogle}
                disabled={googleBusy || submitting}
              >
                {googleBusy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                    />
                  </svg>
                )}
                Continue with Google
              </Button>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
