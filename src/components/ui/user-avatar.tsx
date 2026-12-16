import { useEffect, useState } from 'react';
import { cn, getInitials, isSafeMediaUrl } from '../../lib/utils.ts';

interface UserAvatarProps {
  name: string;
  avatarUrl?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  /** Displays a live online/offline presence dot strictly for real user presence. */
  isOnline?: boolean;
  showPresence?: boolean;
  className?: string;
}

const SIZE_CLASSES = {
  xs: 'h-7 w-7 text-[11px]',
  sm: 'h-8 w-8 text-xs',
  md: 'h-10 w-10 text-sm',
  lg: 'h-14 w-14 text-base',
  xl: 'h-20 w-20 text-xl',
};

const DOT_CLASSES = {
  xs: 'h-2 w-2 border',
  sm: 'h-2.5 w-2.5 border-[1.5px]',
  md: 'h-2.5 w-2.5 border-2',
  lg: 'h-3.5 w-3.5 border-2',
  xl: 'h-4 w-4 border-2',
};

const TONES = [
  'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/90 dark:text-indigo-200',
  'bg-cyan-100 text-cyan-800 dark:bg-cyan-950/90 dark:text-cyan-200',
  'bg-violet-100 text-violet-800 dark:bg-violet-950/90 dark:text-violet-200',
  'bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-200',
];

function toneForName(name: string): string {
  let sum = 0;
  for (let i = 0; i < name.length; i += 1) sum += name.charCodeAt(i);
  return TONES[sum % TONES.length];
}

export function UserAvatar({
  name,
  avatarUrl,
  size = 'md',
  isOnline = false,
  showPresence = false,
  className,
}: UserAvatarProps) {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
  }, [avatarUrl]);
  const validSrc = !failed && isSafeMediaUrl(avatarUrl) ? avatarUrl! : null;

  return (
    <div className={cn('relative inline-flex shrink-0', className)}>
      {validSrc ? (
        <img
          src={validSrc}
          alt={`${name}'s profile picture`}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className={cn(
            'rounded-full object-cover border border-slate-200 dark:border-slate-700/80',
            SIZE_CLASSES[size],
          )}
        />
      ) : (
        <div
          aria-label={name}
          className={cn(
            'flex items-center justify-center rounded-full font-display font-semibold select-none border border-slate-200/80 dark:border-slate-700/60',
            SIZE_CLASSES[size],
            toneForName(name),
          )}
        >
          {getInitials(name)}
        </div>
      )}

      {showPresence && (
        <span
          aria-label={isOnline ? 'Online' : 'Offline'}
          title={isOnline ? 'Online' : 'Offline'}
          className={cn(
            'absolute bottom-0 right-0 rounded-full border-white dark:border-[#111827]',
            DOT_CLASSES[size],
            isOnline ? 'bg-emerald-500' : 'bg-slate-400 dark:bg-slate-600',
          )}
        />
      )}
    </div>
  );
}
