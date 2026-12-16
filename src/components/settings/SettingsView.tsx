import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Camera, Check, Loader2, MailCheck, Menu, Moon, ShieldCheck, Sun, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../../hooks/useAuth.tsx';
import { useTheme } from '../../hooks/useTheme.tsx';
import { api } from '../../lib/api.ts';
import { USERNAME_REGEX, normalizeUsername } from '../../lib/utils.ts';
import type { OwnProfile, PublicProfile } from '../../types/index.ts';
import { Button } from '../ui/button.tsx';
import { Input } from '../ui/input.tsx';
import { Switch } from '../ui/switch.tsx';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../ui/tabs.tsx';
import { Textarea } from '../ui/textarea.tsx';
import { UserAvatar } from '../ui/user-avatar.tsx';

interface SettingsViewProps {
  profile: OwnProfile;
  onProfileUpdated: (profile: OwnProfile) => void;
  onUnblockUser: (userId: string) => Promise<void>;
  onOpenMobileMenu: () => void;
}

export function SettingsView({
  profile,
  onProfileUpdated,
  onUnblockUser,
  onOpenMobileMenu,
}: SettingsViewProps) {
  const { resendVerificationEmail } = useAuth();
  const { theme, setTheme } = useTheme();

  const [fullName, setFullName] = useState(profile.fullName);
  const [username, setUsername] = useState(profile.username);
  const [bio, setBio] = useState(profile.bio);
  const [saving, setSaving] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [blockedUsers, setBlockedUsers] = useState<PublicProfile[]>([]);
  const [blockedLoading, setBlockedLoading] = useState(false);
  const [unblockingId, setUnblockingId] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setFullName(profile.fullName);
    setUsername(profile.username);
    setBio(profile.bio);
  }, [profile]);

  const loadBlocked = async () => {
    setBlockedLoading(true);
    try {
      const res = await api.getBlockedUsers();
      setBlockedUsers(res.users);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not load blocked users.');
    } finally {
      setBlockedLoading(false);
    }
  };

  useEffect(() => {
    void loadBlocked();
  }, []);

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    const cleanUsername = normalizeUsername(username);
    if (fullName.trim().length < 2) {
      toast.error('Full name must be at least 2 characters.');
      return;
    }
    if (!USERNAME_REGEX.test(cleanUsername)) {
      toast.error('Username must be 3–24 lowercase letters, numbers, or underscores.');
      return;
    }
    setSaving(true);
    try {
      const { profile: updated } = await api.updateProfile({
        fullName: fullName.trim(),
        username: cleanUsername,
        bio: bio.trim(),
      });
      onProfileUpdated(updated);
      toast.success('Profile updated.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleAvatarUpload = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      toast.error('Avatar image must be 2 MB or smaller.');
      return;
    }
    setAvatarBusy(true);
    try {
      const { profile: updated } = await api.uploadAvatar(file);
      onProfileUpdated(updated);
      toast.success('Profile picture updated.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Avatar upload failed.');
    } finally {
      setAvatarBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleAvatarRemove = async () => {
    setAvatarBusy(true);
    try {
      const { profile: updated } = await api.removeAvatar();
      onProfileUpdated(updated);
      toast.success('Profile picture removed.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not remove picture.');
    } finally {
      setAvatarBusy(false);
    }
  };

  const handleResendVerification = async () => {
    setVerifyBusy(true);
    try {
      const msg = await resendVerificationEmail();
      toast.info(msg);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not send verification email.');
    } finally {
      setVerifyBusy(false);
    }
  };

  return (
    <div className="flex h-full min-w-0 flex-1 flex-col bg-[#F8FAFC] dark:bg-[#0B1020]">
      <header className="flex h-14 shrink-0 items-center gap-2.5 border-b border-slate-200 bg-white px-4 sm:px-6 dark:border-slate-800 dark:bg-[#111827]">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation"
          className="lg:hidden"
        >
          <Menu className="h-5 w-5" />
        </Button>
        <h1 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
          Settings
        </h1>
      </header>

      <div className="algo-scroll flex-1 overflow-y-auto px-4 py-6 sm:px-6">
        <div className="mx-auto max-w-2xl">
          <Tabs defaultValue="profile" className="space-y-6">
            <TabsList>
              <TabsTrigger value="profile">Profile</TabsTrigger>
              <TabsTrigger value="account">Appearance &amp; Account</TabsTrigger>
              <TabsTrigger value="blocked" onClick={() => void loadBlocked()}>
                Blocked users ({blockedUsers.length})
              </TabsTrigger>
            </TabsList>

            <TabsContent value="profile">
              <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-6 dark:border-slate-800 dark:bg-[#111827]">
                {/* Avatar controls */}
                <div className="flex flex-wrap items-center gap-4">
                  <UserAvatar
                    name={profile.fullName}
                    avatarUrl={profile.avatarUrl}
                    size="xl"
                  />
                  <div className="space-y-2">
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      Profile picture
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      PNG, JPEG, WebP, or GIF up to 2 MB.
                    </p>
                    <div className="flex items-center gap-2">
                      <input
                        ref={fileRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        className="hidden"
                        onChange={(e) => void handleAvatarUpload(e.target.files?.[0])}
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={avatarBusy}
                        onClick={() => fileRef.current?.click()}
                      >
                        {avatarBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Camera className="h-3.5 w-3.5" />
                        )}
                        Change photo
                      </Button>
                      {profile.avatarUrl && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={avatarBusy}
                          onClick={() => void handleAvatarRemove()}
                          className="text-red-600 dark:text-red-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Remove
                        </Button>
                      )}
                    </div>
                  </div>
                </div>

                <form onSubmit={handleSaveProfile} className="space-y-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="set-name"
                      className="block text-sm font-medium text-slate-700 dark:text-slate-200"
                    >
                      Full name
                    </label>
                    <Input
                      id="set-name"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      maxLength={80}
                      required
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="set-username"
                      className="block text-sm font-medium text-slate-700 dark:text-slate-200"
                    >
                      Username
                    </label>
                    <div className="relative">
                      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-sm text-slate-400">
                        @
                      </span>
                      <Input
                        id="set-username"
                        value={username}
                        onChange={(e) => setUsername(normalizeUsername(e.target.value))}
                        className="pl-7 font-mono text-[13px]"
                        maxLength={24}
                        required
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="set-bio"
                        className="block text-sm font-medium text-slate-700 dark:text-slate-200"
                      >
                        Bio
                      </label>
                      <span className="font-mono text-xs tabular-nums text-slate-400">
                        {bio.length}/240
                      </span>
                    </div>
                    <Textarea
                      id="set-bio"
                      rows={3}
                      maxLength={240}
                      placeholder="Write a short bio about yourself..."
                      value={bio}
                      onChange={(e) => setBio(e.target.value)}
                    />
                  </div>

                  <div className="grid gap-4 border-t border-slate-200 pt-4 sm:grid-cols-2 dark:border-slate-800">
                    <div>
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        Email address
                      </p>
                      <p className="mt-0.5 truncate text-sm text-slate-800 dark:text-slate-200">
                        {profile.email}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        Unique UUID
                      </p>
                      <p className="mt-0.5 truncate font-mono text-xs text-slate-600 dark:text-slate-400">
                        {profile.id}
                      </p>
                    </div>
                  </div>

                  <div className="flex justify-end pt-2">
                    <Button type="submit" disabled={saving}>
                      {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                      Save changes
                    </Button>
                  </div>
                </form>
              </div>
            </TabsContent>

            <TabsContent value="account">
              <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-[#111827]">
                <div className="flex items-center justify-between gap-4 p-5">
                  <div className="space-y-0.5">
                    <p className="flex items-center gap-2 text-sm font-medium text-slate-900 dark:text-slate-100">
                      {theme === 'dark' ? (
                        <Moon className="h-4 w-4 text-indigo-500" />
                      ) : (
                        <Sun className="h-4 w-4 text-amber-500" />
                      )}
                      Dark mode
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Switch between AlgoChat&apos;s dark slate workspace and light theme.
                    </p>
                  </div>
                  <Switch
                    checked={theme === 'dark'}
                    onCheckedChange={(checked) => setTheme(checked ? 'dark' : 'light')}
                    aria-label="Toggle dark mode"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4 p-5">
                  <div className="space-y-0.5">
                    <p className="flex items-center gap-2 text-sm font-medium text-slate-900 dark:text-slate-100">
                      <MailCheck className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
                      Email verification
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {profile.emailVerified
                        ? 'Your email address is verified.'
                        : 'Your email address is currently unverified.'}
                    </p>
                  </div>
                  {profile.emailVerified ? (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                      <Check className="h-4 w-4" /> Verified
                    </span>
                  ) : (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={verifyBusy}
                      onClick={() => void handleResendVerification()}
                    >
                      {verifyBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      Resend verification
                    </Button>
                  )}
                </div>

                <div className="p-5 space-y-1">
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    Authentication method
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {profile.authProvider === 'firebase'
                      ? 'Firebase Authentication (ID token verified on the server).'
                      : profile.authProvider === 'both'
                        ? 'Linked Firebase Authentication and salted scrypt password.'
                        : 'Salted scrypt password hash stored in PostgreSQL with an HttpOnly session cookie.'}
                  </p>
                </div>
              </div>
            </TabsContent>

            <TabsContent value="blocked">
              <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111827]">
                {blockedLoading ? (
                  <div className="p-6 text-center text-sm text-slate-500">Loading...</div>
                ) : blockedUsers.length === 0 ? (
                  <div className="p-10 text-center">
                    <ShieldCheck className="mx-auto h-7 w-7 text-slate-400" />
                    <p className="mt-2 text-sm font-medium text-slate-800 dark:text-slate-200">
                      No blocked users
                    </p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Users you block from a chat or profile dialog will appear here.
                    </p>
                  </div>
                ) : (
                  <ul className="divide-y divide-slate-200 dark:divide-slate-800">
                    {blockedUsers.map((user) => (
                      <li
                        key={user.id}
                        className="flex items-center justify-between gap-3 px-4 py-3.5"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <UserAvatar
                            name={user.fullName}
                            avatarUrl={user.avatarUrl}
                            size="md"
                          />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                              {user.fullName}
                            </p>
                            <p className="truncate font-mono text-xs text-slate-500">
                              @{user.username}
                            </p>
                          </div>
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={unblockingId === user.id}
                          onClick={async () => {
                            setUnblockingId(user.id);
                            try {
                              await onUnblockUser(user.id);
                              setBlockedUsers((prev) => prev.filter((u) => u.id !== user.id));
                            } finally {
                              setUnblockingId(null);
                            }
                          }}
                        >
                          {unblockingId === user.id && (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          )}
                          Unblock
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </div>
  );
}
