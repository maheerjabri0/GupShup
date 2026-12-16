import {
  ArrowDownUp,
  GitBranch,
  Hash,
  Layers,
  ListOrdered,
  Menu,
  Network,
} from 'lucide-react';
import { cn } from '../../lib/utils.ts';
import type {
  ConversationSummary,
  DsaLabTab,
  NavigationHistoryEntry,
  OwnProfile,
  PublicProfile,
  QueuedMessageEvent,
} from '../../types/index.ts';
import { Button } from '../ui/button.tsx';
import { GraphVisualizer } from './GraphVisualizer.tsx';
import { HashMapVisualizer } from './HashMapVisualizer.tsx';
import { QueueVisualizer } from './QueueVisualizer.tsx';
import { SortingVisualizer } from './SortingVisualizer.tsx';
import { StackVisualizer } from './StackVisualizer.tsx';
import { TrieVisualizer } from './TrieVisualizer.tsx';

interface DsaLabLayoutProps {
  activeTab: DsaLabTab;
  onSelectTab: (tab: DsaLabTab, label: string) => void;
  onOpenMobileMenu: () => void;
  profile: OwnProfile;
  directory: PublicProfile[];
  conversations: ConversationSummary[];
  liveQueueSnapshot: QueuedMessageEvent[];
  processedQueueLog: QueuedMessageEvent[];
  onDequeueLiveEvent: () => QueuedMessageEvent | undefined;
  navHistory: NavigationHistoryEntry[];
  onPopNavigation: () => void;
}

const LAB_TABS: Array<{ key: DsaLabTab; label: string; icon: typeof Hash; complexity: string }> = [
  { key: 'hashmap', label: 'Hash Map', icon: Hash, complexity: 'O(1) avg' },
  { key: 'trie', label: 'Trie', icon: GitBranch, complexity: 'O(L)' },
  { key: 'graph', label: 'Graph', icon: Network, complexity: 'O(V + E)' },
  { key: 'queue', label: 'Queue', icon: ListOrdered, complexity: 'O(1)' },
  { key: 'stack', label: 'Stack', icon: Layers, complexity: 'O(1)' },
  { key: 'sorting', label: 'Sorting', icon: ArrowDownUp, complexity: 'O(n log n)' },
];

export function DsaLabLayout({
  activeTab,
  onSelectTab,
  onOpenMobileMenu,
  profile,
  directory,
  conversations,
  liveQueueSnapshot,
  processedQueueLog,
  onDequeueLiveEvent,
  navHistory,
  onPopNavigation,
}: DsaLabLayoutProps) {
  const current = LAB_TABS.find((t) => t.key === activeTab) ?? LAB_TABS[0];

  return (
    <div className="flex h-full min-w-0 flex-1 flex-col bg-[#F8FAFC] dark:bg-[#0B1020]">
      <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 sm:px-6 dark:border-slate-800 dark:bg-[#111827]">
        <div className="flex items-center gap-2.5 min-w-0">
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
          <h1 className="truncate font-display text-base font-semibold text-slate-900 dark:text-slate-50">
            DSA Lab
          </h1>
          <span aria-hidden="true" className="hidden sm:inline text-slate-300 dark:text-slate-700">
            /
          </span>
          <span className="hidden sm:inline truncate text-sm text-slate-600 dark:text-slate-400">
            {current.label}
          </span>
        </div>
        <span className="shrink-0 font-mono text-xs text-slate-500 dark:text-slate-400">
          {current.complexity}
        </span>
      </header>

      {/* Sub-navigation tabs for all 6 visualizers */}
      <div className="shrink-0 overflow-x-auto border-b border-slate-200 bg-white px-4 sm:px-6 dark:border-slate-800 dark:bg-[#111827]">
        <nav aria-label="DSA visualizers" className="flex items-center gap-1 py-2">
          {LAB_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = tab.key === activeTab;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => onSelectTab(tab.key, `DSA Lab: ${tab.label}`)}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
                  active
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/70 dark:hover:text-slate-50',
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Active visualizer body */}
      <div className="algo-scroll flex-1 overflow-y-auto px-4 py-6 sm:px-6">
        <div className="mx-auto max-w-6xl">
          {activeTab === 'hashmap' && (
            <HashMapVisualizer profile={profile} directory={directory} />
          )}
          {activeTab === 'trie' && (
            <TrieVisualizer profile={profile} directory={directory} />
          )}
          {activeTab === 'graph' && <GraphVisualizer />}
          {activeTab === 'queue' && (
            <QueueVisualizer
              liveQueueSnapshot={liveQueueSnapshot}
              processedQueueLog={processedQueueLog}
              onDequeueLiveEvent={onDequeueLiveEvent}
            />
          )}
          {activeTab === 'stack' && (
            <StackVisualizer navHistory={navHistory} onPopNavigation={onPopNavigation} />
          )}
          {activeTab === 'sorting' && (
            <SortingVisualizer
              profile={profile}
              directory={directory}
              conversations={conversations}
            />
          )}
        </div>
      </div>
    </div>
  );
}
