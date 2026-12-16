import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Ban,
  GitBranch,
  Hash,
  Loader2,
  Menu,
  MessageSquare,
  Search,
  User as UserIcon,
} from 'lucide-react';
import { toast } from 'sonner';
import type { Trie, TrieSnapshotNode } from '../../dsa/trie.ts';
import { api } from '../../lib/api.ts';
import { formatLastSeen, normalizeUsername } from '../../lib/utils.ts';
import type { PublicProfile } from '../../types/index.ts';
import { Button } from '../ui/button.tsx';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog.tsx';
import { Input } from '../ui/input.tsx';
import { UserAvatar } from '../ui/user-avatar.tsx';

interface UserSearchViewProps {
  usernameTrie: Trie;
  autocompleteUsernames: (prefix: string) => {
    usernames: string[];
    users: PublicProfile[];
    durationMs: number;
  };
  lookupUserInMemory: (key: string) => {
    user: PublicProfile | undefined;
    durationMs: number;
    bucketIndex: number;
  };
  onlineUserIds: Set<string>;
  onStartConversation: (userId: string) => Promise<void>;
  onToggleBlock: (userId: string, currentlyBlocked: boolean) => Promise<void>;
  onOpenMobileMenu: () => void;
}

/** Compact inline SVG rendering of the active Trie prefix path during live search. */
function MiniTriePreview({ root, activePrefix }: { root: TrieSnapshotNode; activePrefix: string }) {
  const { nodes, edges, width, height } = useMemo(() => {
    interface Positioned {
      id: string;
      char: string;
      x: number;
      y: number;
      isEnd: boolean;
      word: string | null;
    }
    const positioned: Positioned[] = [];
    const linkList: Array<{ from: Positioned; to: Positioned }> = [];
    let leafCursor = 0;
    const xGap = 44;
    const yGap = 52;
    const maxNodes = 48;

    const layout = (node: TrieSnapshotNode): Positioned | null => {
      if (positioned.length >= maxNodes) return null;
      const childNodes = node.children.slice(0, 6).map(layout).filter(Boolean) as Positioned[];
      let x: number;
      if (childNodes.length === 0) {
        x = leafCursor * xGap + 28;
        leafCursor += 1;
      } else {
        x = (childNodes[0].x + childNodes[childNodes.length - 1].x) / 2;
      }
      const current: Positioned = {
        id: node.id,
        char: node.char,
        x,
        y: node.depth * yGap + 24,
        isEnd: node.isEndOfWord,
        word: node.word,
      };
      positioned.push(current);
      for (const child of childNodes) {
        linkList.push({ from: current, to: child });
      }
      return current;
    };

    layout(root);
    const maxX = positioned.reduce((m, n) => Math.max(m, n.x), 120);
    const maxY = positioned.reduce((m, n) => Math.max(m, n.y), 60);
    return { nodes: positioned, edges: linkList, width: maxX + 40, height: maxY + 34 };
  }, [root]);

  const prefixPathIds = useMemo(() => {
    const ids = new Set<string>(['root']);
    const clean = normalizeUsername(activePrefix);
    let path = 'root';
    for (const ch of clean) {
      path = `${path}/${ch}`;
      ids.add(path);
    }
    return ids;
  }, [activePrefix]);

  if (nodes.length <= 1) {
    return (
      <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
        No other registered usernames are indexed yet. As users register, their usernames populate
        this Trie automatically.
      </p>
    );
  }

  return (
    <div className="algo-scroll overflow-x-auto">
      <svg width={width} height={height} className="mx-auto block">
        {edges.map((edge) => {
          const onPath = prefixPathIds.has(edge.from.id) && prefixPathIds.has(edge.to.id);
          return (
            <line
              key={`${edge.from.id}-${edge.to.id}`}
              x1={edge.from.x}
              y1={edge.from.y}
              x2={edge.to.x}
              y2={edge.to.y}
              strokeWidth={onPath ? 2.2 : 1.2}
              className={
                onPath
                  ? 'stroke-cyan-500 dark:stroke-cyan-400'
                  : 'stroke-slate-300 dark:stroke-slate-700'
              }
            />
          );
        })}
        {nodes.map((node) => {
          const onPath = prefixPathIds.has(node.id);
          return (
            <g key={node.id} transform={`translate(${node.x}, ${node.y})`}>
              <circle
                r={13}
                strokeWidth={node.isEnd ? 2.2 : 1.4}
                className={
                  onPath && node.id !== 'root'
                    ? 'fill-indigo-600 stroke-cyan-300'
                    : node.isEnd
                      ? 'fill-emerald-50 stroke-emerald-500 dark:fill-emerald-950/80 dark:stroke-emerald-400'
                      : 'fill-white stroke-slate-300 dark:fill-[#111827] dark:stroke-slate-600'
                }
              />
              <text
                textAnchor="middle"
                dy="0.35em"
                className={`font-mono text-[11px] font-medium select-none ${
                  onPath && node.id !== 'root'
                    ? 'fill-white'
                    : 'fill-slate-800 dark:fill-slate-200'
                }`}
              >
                {node.char}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function UserSearchView({
  usernameTrie,
  autocompleteUsernames,
  lookupUserInMemory,
  onlineUserIds,
  onStartConversation,
  onToggleBlock,
  onOpenMobileMenu,
}: UserSearchViewProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<PublicProfile[]>([]);
  const [dbDurationMs, setDbDurationMs] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [showTrie, setShowTrie] = useState(true);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [selectedUser, setSelectedUser] = useState<PublicProfile | null>(null);

  // Instant HashMap exact lookup box
  const [hashKey, setHashKey] = useState('');
  const [hashResult, setHashResult] = useState<{
    key: string;
    user: PublicProfile | undefined;
    durationMs: number;
    bucketIndex: number;
  } | null>(null);

  // Debounced PostgreSQL search
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await api.searchUsers(query);
        if (!cancelled) {
          setResults(res.users);
          setDbDurationMs(res.durationMs);
        }
      } catch (err) {
        if (!cancelled) toast.error(err instanceof Error ? err.message : 'User search failed.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 220);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query]);

  // Instant client-side Trie autocomplete when typing a username prefix (not an email)
  const trieSuggestion = useMemo(() => {
    const clean = query.trim();
    if (!clean || clean.includes('@') && !clean.startsWith('@')) return null;
    if (clean.includes(' ')) return null;
    return autocompleteUsernames(clean);
  }, [query, autocompleteUsernames]);

  const trieSnapshot = useMemo(() => usernameTrie.toSnapshot(), [usernameTrie]);

  const handleHashLookup = (e: FormEvent) => {
    e.preventDefault();
    if (!hashKey.trim()) return;
    const res = lookupUserInMemory(hashKey);
    setHashResult({ key: hashKey.trim(), ...res });
  };

  const handleMessage = async (userId: string) => {
    setOpeningId(userId);
    try {
      await onStartConversation(userId);
    } finally {
      setOpeningId(null);
    }
  };

  return (
    <div className="flex h-full min-w-0 flex-1 flex-col bg-[#F8FAFC] dark:bg-[#0B1020]">
      <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 sm:px-6 dark:border-slate-800 dark:bg-[#111827]">
        <div className="flex items-center gap-2.5">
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
            Search users
          </h1>
        </div>
        <Button
          type="button"
          variant={showTrie ? 'secondary' : 'outline'}
          size="sm"
          onClick={() => setShowTrie((v) => !v)}
        >
          <GitBranch className="h-3.5 w-3.5" />
          {showTrie ? 'Hide Trie view' : 'Show Trie view'}
        </Button>
      </header>

      <div className="algo-scroll flex-1 overflow-y-auto px-4 py-6 sm:px-6">
        <div className="mx-auto max-w-4xl space-y-6">
          {/* Primary search bar */}
          <div className="space-y-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by username, full name, or exact email address..."
                className="h-11 pl-10 text-sm bg-white dark:bg-[#111827]"
              />
            </div>

            {/* Instant Trie autocomplete suggestions */}
            {trieSuggestion && trieSuggestion.users.length > 0 && (
              <div className="rounded-lg border border-slate-200 bg-white p-2.5 dark:border-slate-800 dark:bg-[#111827]">
                <div className="mb-1.5 flex items-center justify-between px-1 text-xs text-slate-500 dark:text-slate-400">
                  <span>Trie autocomplete suggestions</span>
                  <span className="font-mono tabular-nums">
                    O(L) · {trieSuggestion.durationMs} ms
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {trieSuggestion.users.map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => setQuery(u.username)}
                      className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-mono text-slate-800 transition-colors hover:border-indigo-400 hover:bg-indigo-50 dark:border-slate-700 dark:bg-[#0B1020] dark:text-slate-200 dark:hover:border-indigo-500"
                    >
                      <span>@{u.username}</span>
                      <span className="font-sans text-slate-500 dark:text-slate-400">
                        · {u.fullName}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Live Trie visualization */}
          {showTrie && (
            <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111827]">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Live Username Trie
                </h2>
                <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                  {usernameTrie.size} indexed · Prefix:{' '}
                  {normalizeUsername(query) || '∅'}
                </span>
              </div>
              <MiniTriePreview root={trieSnapshot} activePrefix={query} />
            </div>
          )}

          {/* HashMap O(1) exact lookup tool */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111827]">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <form onSubmit={handleHashLookup} className="flex flex-1 items-end gap-2">
                <div className="flex-1 space-y-1">
                  <label
                    htmlFor="hashmap-lookup"
                    className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300"
                  >
                    <Hash className="h-3.5 w-3.5 text-indigo-500" />
                    In-memory Hash Map lookup (exact username or UUID)
                  </label>
                  <Input
                    id="hashmap-lookup"
                    value={hashKey}
                    onChange={(e) => setHashKey(e.target.value)}
                    placeholder="e.g. username"
                    className="h-9 font-mono text-xs"
                  />
                </div>
                <Button type="submit" size="sm" variant="outline" className="h-9">
                  Lookup O(1)
                </Button>
              </form>
            </div>
            {hashResult && (
              <p className="mt-2.5 text-xs text-slate-600 dark:text-slate-300">
                {hashResult.user ? (
                  <>
                    Hit in bucket <span className="font-mono">{hashResult.bucketIndex}</span>:{' '}
                    <span className="font-medium text-slate-900 dark:text-slate-100">
                      {hashResult.user.fullName}
                    </span>{' '}
                    (<span className="font-mono">@{hashResult.user.username}</span>) ·{' '}
                    <span className="font-mono tabular-nums">{hashResult.durationMs} ms</span>
                  </>
                ) : (
                  <>
                    Miss for <span className="font-mono">{hashResult.key}</span> in bucket{' '}
                    <span className="font-mono">{hashResult.bucketIndex}</span> ·{' '}
                    <span className="font-mono tabular-nums">{hashResult.durationMs} ms</span>
                  </>
                )}
              </p>
            )}
          </div>

          {/* Database search results */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                {query.trim() ? 'Search results' : 'Registered users'}
              </h2>
              <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                {results.length} found
                {dbDurationMs !== null ? ` · PostgreSQL ${dbDurationMs} ms` : ''}
              </span>
            </div>

            {loading ? (
              <div className="space-y-2">
                {[0, 1, 2].map((i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-[#111827]"
                  >
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 rounded-full bg-slate-200 dark:bg-slate-800" />
                      <div className="space-y-2">
                        <div className="h-3.5 w-32 rounded bg-slate-200 dark:bg-slate-800" />
                        <div className="h-2.5 w-24 rounded bg-slate-100 dark:bg-slate-800/60" />
                      </div>
                    </div>
                    <div className="h-8 w-20 rounded-lg bg-slate-200 dark:bg-slate-800" />
                  </div>
                ))}
              </div>
            ) : results.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center dark:border-slate-800 dark:bg-[#111827]">
                <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                  {query.trim()
                    ? `No registered users matched "${query}".`
                    : 'No other users have registered yet.'}
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  AlgoChat never seeds fake user accounts. Register a second account in another
                  window to test live private messaging, or explore the DSA Lab for sample datasets.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-[#111827]">
                {results.map((user) => {
                  const online = onlineUserIds.has(user.id) || Boolean(user.isOnline);
                  return (
                    <li
                      key={user.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <UserAvatar
                          name={user.fullName}
                          avatarUrl={user.avatarUrl}
                          size="md"
                          showPresence
                          isOnline={online}
                        />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-50">
                            {user.fullName}
                          </p>
                          <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                            <span className="font-mono">@{user.username}</span>
                            <span aria-hidden="true"> · </span>
                            <span
                              className={
                                online ? 'text-emerald-600 dark:text-emerald-400' : undefined
                              }
                            >
                              {online ? 'Online' : 'Offline'}
                            </span>
                            {user.isBlocked && (
                              <>
                                <span aria-hidden="true"> · </span>
                                <span className="text-red-600 dark:text-red-400">Blocked</span>
                              </>
                            )}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setSelectedUser({ ...user, isOnline: online })}
                        >
                          <UserIcon className="h-3.5 w-3.5" />
                          Profile
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          disabled={openingId === user.id || Boolean(user.isBlocked)}
                          onClick={() => void handleMessage(user.id)}
                        >
                          {openingId === user.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <MessageSquare className="h-3.5 w-3.5" />
                          )}
                          Message
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Academic explanation: DB search vs In-Memory DSA */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Database-backed search vs. in-memory DSA
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              Private emails and password hashes are never sent in search results; exact email
              matching happens strictly on the PostgreSQL server.
            </p>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    <th className="py-2 pr-4 font-medium">Dimension</th>
                    <th className="py-2 pr-4 font-medium">PostgreSQL Query</th>
                    <th className="py-2 pr-4 font-medium">Trie (Prefix Tree)</th>
                    <th className="py-2 font-medium">Hash Map</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 text-slate-700 dark:divide-slate-800/70 dark:text-slate-300">
                  <tr>
                    <td className="py-2 pr-4 font-medium">Primary role</td>
                    <td className="py-2 pr-4">Authoritative search &amp; exact email match</td>
                    <td className="py-2 pr-4">Instant username autocomplete</td>
                    <td className="py-2">Exact lookup by username or UUID</td>
                  </tr>
                  <tr>
                    <td className="py-2 pr-4 font-medium">Complexity</td>
                    <td className="py-2 pr-4 font-mono">O(log n) B-Tree / O(n) ILIKE</td>
                    <td className="py-2 pr-4 font-mono">O(L + K)</td>
                    <td className="py-2 font-mono">O(1) avg</td>
                  </tr>
                  <tr>
                    <td className="py-2 pr-4 font-medium">Where it runs</td>
                    <td className="py-2 pr-4">Server &amp; disk/buffer pool (network hop)</td>
                    <td className="py-2 pr-4">Browser RAM (zero network latency)</td>
                    <td className="py-2">Browser RAM (zero network latency)</td>
                  </tr>
                  <tr>
                    <td className="py-2 pr-4 font-medium">Scale limit</td>
                    <td className="py-2 pr-4">Millions of rows via indexes</td>
                    <td className="py-2 pr-4">Loaded directory subset</td>
                    <td className="py-2">Loaded directory subset</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      {/* View user profile dialog */}
      <Dialog open={Boolean(selectedUser)} onOpenChange={(open) => !open && setSelectedUser(null)}>
        <DialogContent>
          {selectedUser && (
            <>
              <DialogHeader>
                <div className="flex items-center gap-3.5">
                  <UserAvatar
                    name={selectedUser.fullName}
                    avatarUrl={selectedUser.avatarUrl}
                    size="lg"
                    showPresence
                    isOnline={Boolean(selectedUser.isOnline)}
                  />
                  <div>
                    <DialogTitle>{selectedUser.fullName}</DialogTitle>
                    <DialogDescription className="mt-1 font-mono text-xs">
                      @{selectedUser.username} ·{' '}
                      {selectedUser.isOnline ? 'Online' : formatLastSeen(selectedUser.lastSeen)}
                    </DialogDescription>
                  </div>
                </div>
              </DialogHeader>
              <div className="space-y-3 py-2 text-sm">
                <div>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Bio</p>
                  <p className="mt-0.5 text-slate-800 dark:text-slate-200">
                    {selectedUser.bio || 'No bio added yet.'}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Member since
                  </p>
                  <p className="mt-0.5 text-xs text-slate-700 dark:text-slate-300">
                    {new Date(selectedUser.createdAt).toLocaleDateString([], {
                      month: 'long',
                      day: 'numeric',
                      year: 'numeric',
                    })}
                  </p>
                </div>
              </div>
              <DialogFooter className="gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={async () => {
                    const nextBlocked = !selectedUser.isBlocked;
                    await onToggleBlock(selectedUser.id, Boolean(selectedUser.isBlocked));
                    setSelectedUser((prev) =>
                      prev ? { ...prev, isBlocked: nextBlocked } : null,
                    );
                    setResults((prev) =>
                      prev.map((u) =>
                        u.id === selectedUser.id ? { ...u, isBlocked: nextBlocked } : u,
                      ),
                    );
                  }}
                >
                  <Ban className="h-4 w-4" />
                  {selectedUser.isBlocked ? 'Unblock' : 'Block'}
                </Button>
                <Button
                  type="button"
                  disabled={Boolean(selectedUser.isBlocked)}
                  onClick={async () => {
                    const id = selectedUser.id;
                    setSelectedUser(null);
                    await handleMessage(id);
                  }}
                >
                  <MessageSquare className="h-4 w-4" />
                  Message
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
