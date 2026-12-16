import {
  ArrowUpDown,
  BookOpen,
  FlaskConical,
  LogOut,
  MessageSquare,
  Moon,
  Search,
  Settings,
  Sun,
  Undo2,
  X,
} from 'lucide-react';
import { SORTING_ALGORITHMS } from '../../dsa/sorting.ts';
import { useTheme } from '../../hooks/useTheme.tsx';
import { cn, formatConversationTime } from '../../lib/utils.ts';
import type {
  AppRoute,
  ConversationSummary,
  OwnProfile,
  SortingAlgorithmKey,
} from '../../types/index.ts';
import { AlgoChatLogo } from '../brand/AlgoChatLogo.tsx';
import { Button } from '../ui/button.tsx';
import { UserAvatar } from '../ui/user-avatar.tsx';

interface SidebarProps {
  profile: OwnProfile;
  route: AppRoute;
  conversations: ConversationSummary[];
  conversationsLoading: boolean;
  sortAlgorithm: SortingAlgorithmKey;
  sortComparisons: number;
  typingByConversation: Record<string, boolean>;
  canUndoNav: boolean;
  onChangeSortAlgorithm: (algo: SortingAlgorithmKey) => void;
  onNavigate: (route: AppRoute, label: string) => void;
  onPopNavigation: () => void;
  onLogout: () => void;
  onCloseMobile?: () => void;
}

export function Sidebar({
  profile,
  route,
  conversations,
  conversationsLoading,
  sortAlgorithm,
  sortComparisons,
  typingByConversation,
  canUndoNav,
  onChangeSortAlgorithm,
  onNavigate,
  onPopNavigation,
  onLogout,
  onCloseMobile,
}: SidebarProps) {
  const { theme, toggleTheme } = useTheme();
  const totalUnread = conversations.reduce((sum, c) => sum + c.unreadCount, 0);

  const navItems: Array<{
    key: AppRoute['section'];
    label: string;
    icon: typeof MessageSquare;
    target: AppRoute;
    badge?: number;
  }> = [
    {
      key: 'chats',
      label: 'Chats',
      icon: MessageSquare,
      target: {
        section: 'chats',
        conversationId: route.section === 'chats' ? route.conversationId : null,
      },
      badge: totalUnread,
    },
    { key: 'search', label: 'Search users', icon: Search, target: { section: 'search' } },
    {
      key: 'dsa',
      label: 'DSA Lab',
      icon: FlaskConical,
      target: { section: 'dsa', tab: route.section === 'dsa' ? route.tab : 'hashmap' },
    },
    { key: 'project', label: 'Project info', icon: BookOpen, target: { section: 'project' } },
    { key: 'settings', label: 'Settings', icon: Settings, target: { section: 'settings' } },
  ];

  const handleNav = (target: AppRoute, label: string) => {
    onNavigate(target, label);
    onCloseMobile?.();
  };

  const activeConversationId = route.section === 'chats' ? route.conversationId : null;

  return (
    <aside className="flex h-full w-[292px] shrink-0 flex-col border-r border-slate-200 bg-white text-slate-900 dark:border-slate-800 dark:bg-[#111827] dark:text-slate-100">
      {/* Top brand bar */}
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-slate-200 px-4 dark:border-slate-800">
        <button
          type="button"
          onClick={() => handleNav({ section: 'chats', conversationId: null }, 'Chats')}
          className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded-md"
        >
          <AlgoChatLogo />
        </button>
        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={toggleTheme}
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </Button>
          {onCloseMobile && (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={onCloseMobile}
              aria-label="Close sidebar"
              className="lg:hidden"
            >
              <X className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>

      {/* Signed-in user profile card */}
      <div className="px-3 pt-3 pb-2">
        <button
          type="button"
          onClick={() => handleNav({ section: 'settings' }, 'Settings')}
          className="flex w-full items-center gap-3 rounded-lg p-2 text-left transition-colors hover:bg-slate-100 dark:hover:bg-slate-800/70"
        >
          <UserAvatar
            name={profile.fullName}
            avatarUrl={profile.avatarUrl}
            size="md"
            showPresence
            isOnline
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-50">
              {profile.fullName}
            </p>
            <p className="truncate font-mono text-xs text-slate-500 dark:text-slate-400">
              @{profile.username}
            </p>
          </div>
        </button>
      </div>

      {/* Primary navigation */}
      <nav aria-label="Main navigation" className="space-y-0.5 px-3 pb-3">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = route.section === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => handleNav(item.target, item.label)}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'flex w-full items-center justify-between gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap',
                active
                  ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300'
                  : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800/60',
              )}
            >
              <span className="flex items-center gap-2.5 truncate">
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              {typeof item.badge === 'number' && item.badge > 0 && (
                <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-md bg-indigo-600 px-1.5 font-mono text-[11px] font-medium tabular-nums text-white">
                  {item.badge > 99 ? '99+' : item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Conversations header + custom DSA sorting picker */}
      <div className="border-t border-slate-200 px-4 pt-3 pb-2 dark:border-slate-800">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            Recent conversations
          </h2>
          <label className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
            <ArrowUpDown className="h-3 w-3 shrink-0" aria-hidden="true" />
            <select
              aria-label="Sort conversations algorithm"
              value={sortAlgorithm}
              onChange={(e) => onChangeSortAlgorithm(e.target.value as SortingAlgorithmKey)}
              className="rounded bg-transparent py-0.5 text-[11px] font-medium text-slate-700 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:bg-[#111827] dark:text-slate-300"
            >
              {SORTING_ALGORITHMS.map((algo) => (
                <option key={algo.key} value={algo.key}>
                  {algo.name.replace(' Sort', '')}
                </option>
              ))}
            </select>
          </label>
        </div>
        {conversations.length > 1 && (
          <p className="mt-0.5 font-mono text-[10px] tabular-nums text-slate-400 dark:text-slate-500">
            {SORTING_ALGORITHMS.find((a) => a.key === sortAlgorithm)?.name} · {sortComparisons}{' '}
            comparisons
          </p>
        )}
      </div>

      {/* Scrollable conversation list */}
      <div className="algo-scroll flex-1 overflow-y-auto px-2 pb-2">
        {conversationsLoading ? (
          <div className="space-y-1.5 px-1 pt-1">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="flex items-center gap-3 rounded-lg p-2">
                <div className="h-10 w-10 shrink-0 rounded-full bg-slate-200 dark:bg-slate-800" />
                <div className="flex-1 space-y-2">
                  <div className="h-3 w-28 rounded bg-slate-200 dark:bg-slate-800" />
                  <div className="h-2.5 w-40 rounded bg-slate-100 dark:bg-slate-800/60" />
                </div>
              </div>
            ))}
          </div>
        ) : conversations.length === 0 ? (
          <div className="px-3 py-8 text-center">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No conversations yet.
            </p>
            <button
              type="button"
              onClick={() => handleNav({ section: 'search' }, 'Search users')}
              className="mt-2 text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
            >
              Find someone to message
            </button>
          </div>
        ) : (
          <ul className="space-y-0.5">
            {conversations.map((conv) => {
              const isSelected = activeConversationId === conv.id;
              const isTyping = Boolean(typingByConversation[conv.id]);
              const last = conv.lastMessage;
              let preview = 'No messages yet';
              if (isTyping) {
                preview = 'Typing...';
              } else if (last) {
                const prefix = last.senderId === profile.id ? 'You: ' : '';
                if (last.content) preview = `${prefix}${last.content}`;
                else if (last.messageType === 'image') preview = `${prefix}Photo`;
                else preview = `${prefix}${last.attachmentName ?? 'Attachment'}`;
              }

              return (
                <li key={conv.id}>
                  <button
                    type="button"
                    onClick={() =>
                      handleNav(
                        { section: 'chats', conversationId: conv.id },
                        `Chat with @${conv.peer.username}`,
                      )
                    }
                    className={cn(
                      'flex w-full items-center gap-3 rounded-lg px-2.5 py-2.5 text-left transition-colors',
                      isSelected
                        ? 'bg-slate-100 dark:bg-slate-800/90'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/45',
                    )}
                  >
                    <UserAvatar
                      name={conv.peer.fullName}
                      avatarUrl={conv.peer.avatarUrl}
                      size="md"
                      showPresence
                      isOnline={Boolean(conv.peer.isOnline)}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                          {conv.peer.fullName}
                        </span>
                        <span className="shrink-0 font-mono text-[10px] tabular-nums text-slate-400 dark:text-slate-500">
                          {formatConversationTime(last?.createdAt ?? conv.updatedAt)}
                        </span>
                      </div>
                      <div className="mt-0.5 flex items-center justify-between gap-2">
                        <span
                          className={cn(
                            'truncate text-xs',
                            isTyping
                              ? 'font-medium text-cyan-600 dark:text-cyan-400'
                              : conv.unreadCount > 0
                                ? 'font-medium text-slate-800 dark:text-slate-200'
                                : 'text-slate-500 dark:text-slate-400',
                          )}
                        >
                          {preview}
                        </span>
                        {conv.unreadCount > 0 && (
                          <span className="inline-flex h-[18px] min-w-[18px] shrink-0 items-center justify-center rounded-md bg-indigo-600 px-1 font-mono text-[10px] font-medium tabular-nums text-white">
                            {conv.unreadCount > 99 ? '99+' : conv.unreadCount}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Footer actions: Stack Back + Logout */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-t border-slate-200 px-3 py-2.5 dark:border-slate-800">
        {canUndoNav ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onPopNavigation}
            className="text-slate-600 dark:text-slate-400"
            title="Pop previous view from navigation stack"
          >
            <Undo2 className="h-3.5 w-3.5" />
            Back
          </Button>
        ) : (
          <span />
        )}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onLogout}
          className="text-slate-600 hover:text-red-600 dark:text-slate-400 dark:hover:text-red-400"
        >
          <LogOut className="h-3.5 w-3.5" />
          Log out
        </Button>
      </div>
    </aside>
  );
}
