import { useState } from 'react';
import { BookOpen, FlaskConical, Menu, Search } from 'lucide-react';
import { Button } from '../ui/button.tsx';

interface WelcomeViewProps {
  firstName: string;
  onSearchUsers: () => void;
  onOpenDsaLab: () => void;
  onOpenProjectInfo: () => void;
  onOpenMobileMenu: () => void;
}

const WELCOME_ART = '/src/assets/images/welcome_canvas_art_1797449157869.jpg';

export function WelcomeView({
  firstName,
  onSearchUsers,
  onOpenDsaLab,
  onOpenProjectInfo,
  onOpenMobileMenu,
}: WelcomeViewProps) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className="flex h-full flex-col bg-[#F8FAFC] dark:bg-[#0B1020]">
      <div className="flex h-14 items-center border-b border-slate-200 px-4 lg:hidden dark:border-slate-800">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
        >
          <Menu className="h-5 w-5" />
        </Button>
        <span className="ml-2 font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
          Chats
        </span>
      </div>

      <div className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center animate-algo-enter">
        <div className="w-full max-w-md space-y-6">
          {!imgFailed && (
            <div className="mx-auto aspect-[16/9] w-full max-w-[380px] overflow-hidden rounded-xl border border-slate-200 bg-[#0B1020] dark:border-slate-800">
              <img
                src={WELCOME_ART}
                alt="Concentric node and tree lattice"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="h-full w-full object-cover"
              />
            </div>
          )}

          <div className="space-y-2">
            <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
              Welcome, {firstName}
            </h1>
            <p className="mx-auto max-w-sm text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              Select a conversation from the sidebar or search for a registered user by username,
              name, or email to start messaging in real time.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <Button type="button" onClick={onSearchUsers}>
              <Search className="h-4 w-4" />
              Find users
            </Button>
            <Button type="button" variant="outline" onClick={onOpenDsaLab}>
              <FlaskConical className="h-4 w-4" />
              Open DSA Lab
            </Button>
          </div>

          <div>
            <button
              type="button"
              onClick={onOpenProjectInfo}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 transition-colors hover:text-indigo-600 dark:text-slate-400 dark:hover:text-indigo-400"
            >
              <BookOpen className="h-3.5 w-3.5" />
              Read Project Info &amp; Complexity Analysis
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
