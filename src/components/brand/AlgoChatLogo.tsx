import { cn } from '../../lib/utils.ts';

interface AlgoChatLogoProps {
  className?: string;
  compact?: boolean;
}

/**
 * Minimalist geometric mark representing connected graph nodes inside a speech frame.
 */
export function AlgoChatLogo({ className, compact = false }: AlgoChatLogoProps) {
  return (
    <span className={cn('inline-flex items-center gap-2.5 select-none whitespace-nowrap shrink-0', className)}>
      <svg
        width="28"
        height="28"
        viewBox="0 0 28 28"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          width="28"
          height="28"
          rx="8"
          className="fill-indigo-600 dark:fill-indigo-500"
        />
        <path
          d="M9 17.5L14 9.5L19 15.5M9 17.5L19 15.5M14 9.5L14 18.5"
          stroke="#FFFFFF"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeOpacity="0.9"
        />
        <circle cx="14" cy="9.5" r="2.2" fill="#FFFFFF" />
        <circle cx="9" cy="17.5" r="2.2" fill="#FFFFFF" />
        <circle cx="19" cy="15.5" r="2.2" fill="#67E8F9" />
        <circle cx="14" cy="18.5" r="1.7" fill="#E0E7FF" />
      </svg>
      {!compact && (
        <span className="font-display text-[17px] font-bold tracking-tight text-slate-900 dark:text-slate-50">
          AlgoChat
        </span>
      )}
    </span>
  );
}
