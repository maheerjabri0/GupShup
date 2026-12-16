import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { ApiError, api } from '../lib/api.ts';
import {
  auth,
  registerWithFirebaseEmail,
  sendFirebasePasswordReset,
  sendFirebaseVerification,
  signInWithFirebaseEmail,
  signInWithGooglePopup,
  signOutFirebase,
  updateFirebaseDisplayName,
} from '../lib/firebase.ts';
import type { OwnProfile } from '../types/index.ts';

interface PendingProfilePrefill {
  email: string;
  fullName: string;
  avatarUrl: string | null;
}

interface RegisterInput {
  fullName: string;
  username: string;
  email: string;
  password: string;
  avatarFile?: File | null;
}

interface AuthContextValue {
  profile: OwnProfile | null;
  pendingProfile: PendingProfilePrefill | null;
  loading: boolean;
  isFirebaseSession: boolean;
  setProfile: (profile: OwnProfile | null) => void;
  refreshProfile: () => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  loginWithCredentials: (identifier: string, password: string) => Promise<void>;
  registerAccount: (input: RegisterInput) => Promise<{ verificationSent: boolean }>;
  completeProfileSetup: (input: {
    fullName: string;
    username: string;
    bio?: string;
    avatarFile?: File | null;
  }) => Promise<void>;
  requestPasswordReset: (email: string) => Promise<string>;
  resendVerificationEmail: () => Promise<string>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function getFirebaseCode(err: unknown): string {
  if (err && typeof err === 'object' && 'code' in err && typeof err.code === 'string') {
    return err.code;
  }
  return '';
}

function isEmailProviderDisabled(code: string): boolean {
  return (
    code === 'auth/operation-not-allowed' ||
    code === 'auth/configuration-not-found' ||
    code === 'auth/admin-restricted-operation' ||
    code === 'auth/unauthorized-domain'
  );
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<OwnProfile | null>(null);
  const [pendingProfile, setPendingProfile] = useState<PendingProfilePrefill | null>(null);
  const [loading, setLoading] = useState(true);
  const [isFirebaseSession, setIsFirebaseSession] = useState(false);
  const skipNextObserverSync = useRef(false);

  const syncFromServer = useCallback(async () => {
    try {
      const result = await api.getMe();
      if (result.needsProfile) {
        setProfile(null);
        setPendingProfile(result.prefill);
      } else {
        setProfile(result.profile);
        setPendingProfile(null);
      }
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        setProfile(null);
        setPendingProfile(null);
      } else {
        console.error('Failed to sync profile:', error);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (fbUser) => {
      setIsFirebaseSession(Boolean(fbUser));
      if (skipNextObserverSync.current) {
        skipNextObserverSync.current = false;
        return;
      }
      void syncFromServer();
    });
    return () => unsubscribe();
  }, [syncFromServer]);

  const loginWithGoogle = useCallback(async () => {
    try {
      await signInWithGooglePopup();
      await syncFromServer();
    } catch (error) {
      const code = getFirebaseCode(error);
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        throw new Error('Sign-in popup was closed before completing.');
      }
      if (code === 'auth/popup-blocked') {
        throw new Error('Please allow popups for this page to sign in with Google.');
      }
      if (code === 'auth/unauthorized-domain') {
        throw new Error(
          `Add "${window.location.hostname}" to Firebase Console → Authentication → Settings → Authorized domains, or sign in with email and password.`,
        );
      }
      throw error instanceof Error ? error : new Error('Google sign-in failed.');
    }
  }, [syncFromServer]);

  const loginWithCredentials = useCallback(
    async (identifier: string, password: string) => {
      const trimmed = identifier.trim();
      const looksLikeEmail = trimmed.includes('@');

      if (looksLikeEmail) {
        try {
          skipNextObserverSync.current = true;
          await signInWithFirebaseEmail(trimmed, password);
          await syncFromServer();
          return;
        } catch (error) {
          skipNextObserverSync.current = false;
          const code = getFirebaseCode(error);
          const canTryDb =
            isEmailProviderDisabled(code) ||
            code === 'auth/invalid-credential' ||
            code === 'auth/user-not-found' ||
            code === 'auth/wrong-password';
          if (!canTryDb) {
            if (code === 'auth/too-many-requests') {
              throw new Error('Too many failed attempts. Please wait a few minutes.');
            }
            throw error instanceof Error ? error : new Error('Sign-in failed.');
          }
          // Fall through to check PostgreSQL scrypt-hashed account.
        }
      }

      const result = await api.login({ identifier: trimmed, password });
      setPendingProfile(null);
      setProfile(result.profile);
    },
    [syncFromServer],
  );

  const registerAccount = useCallback(async (input: RegisterInput) => {
    const usernameCheck = await api.checkUsername(input.username);
    if (!usernameCheck.available) {
      throw new Error(usernameCheck.reason || 'That username is already taken.');
    }

    let verificationSent = false;
    let createdProfile: OwnProfile | null = null;

    try {
      skipNextObserverSync.current = true;
      await registerWithFirebaseEmail(input.email.trim(), input.password);
      await updateFirebaseDisplayName(input.fullName.trim()).catch(() => undefined);
      try {
        await sendFirebaseVerification();
        verificationSent = true;
      } catch {
        verificationSent = false;
      }
      const completed = await api.completeProfile({
        fullName: input.fullName.trim(),
        username: input.username.trim().toLowerCase(),
      });
      createdProfile = completed.profile;
    } catch (error) {
      skipNextObserverSync.current = false;
      const code = getFirebaseCode(error);
      if (isEmailProviderDisabled(code)) {
        const res = await api.register({
          fullName: input.fullName.trim(),
          username: input.username.trim().toLowerCase(),
          email: input.email.trim().toLowerCase(),
          password: input.password,
        });
        createdProfile = res.profile;
      } else if (code === 'auth/email-already-in-use') {
        throw new Error('An account with this email already exists.');
      } else if (code === 'auth/weak-password') {
        throw new Error('Password must be at least 8 characters long.');
      } else if (code === 'auth/invalid-email') {
        throw new Error('Please enter a valid email address.');
      } else {
        throw error instanceof Error ? error : new Error('Registration failed.');
      }
    }

    if (input.avatarFile && createdProfile) {
      try {
        const uploaded = await api.uploadAvatar(input.avatarFile);
        createdProfile = uploaded.profile;
      } catch {
        // Account succeeded; avatar can be retried in Settings.
      }
    }

    setPendingProfile(null);
    setProfile(createdProfile);
    return { verificationSent };
  }, []);

  const completeProfileSetup = useCallback(
    async (input: {
      fullName: string;
      username: string;
      bio?: string;
      avatarFile?: File | null;
    }) => {
      const res = await api.completeProfile({
        fullName: input.fullName.trim(),
        username: input.username.trim().toLowerCase(),
        bio: input.bio?.trim() ?? '',
      });
      let finalProfile = res.profile;
      if (input.avatarFile) {
        try {
          const uploaded = await api.uploadAvatar(input.avatarFile);
          finalProfile = uploaded.profile;
        } catch {
          // Non-fatal; user can update later in Settings.
        }
      }
      setPendingProfile(null);
      setProfile(finalProfile);
    },
    [],
  );

  const requestPasswordReset = useCallback(async (email: string) => {
    try {
      await sendFirebasePasswordReset(email.trim());
      return 'Password reset link sent. Check your inbox and spam folder.';
    } catch (error) {
      const code = getFirebaseCode(error);
      if (isEmailProviderDisabled(code) || code === 'auth/user-not-found') {
        const res = await api.forgotPassword(email.trim());
        return res.message;
      }
      if (code === 'auth/invalid-email') {
        throw new Error('Please enter a valid email address.');
      }
      throw new Error('Unable to process password reset right now.');
    }
  }, []);

  const resendVerificationEmail = useCallback(async () => {
    if (auth.currentUser) {
      await sendFirebaseVerification();
      return 'Verification email sent to your inbox.';
    }
    return 'Enable Email/Password in Firebase Console to deliver verification emails automatically, or sign in with Google for verified status.';
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } catch {
      // Clear local state regardless.
    }
    if (auth.currentUser) {
      await signOutFirebase().catch(() => undefined);
    }
    setProfile(null);
    setPendingProfile(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        profile,
        pendingProfile,
        loading,
        isFirebaseSession,
        setProfile,
        refreshProfile: syncFromServer,
        loginWithGoogle,
        loginWithCredentials,
        registerAccount,
        completeProfileSetup,
        requestPasswordReset,
        resendVerificationEmail,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider.');
  return ctx;
}
