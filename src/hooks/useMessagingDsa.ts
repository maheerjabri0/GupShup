import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { HashMap } from '../dsa/hashmap.ts';
import { Queue } from '../dsa/queue.ts';
import { sortByAlgorithm } from '../dsa/sorting.ts';
import { Stack } from '../dsa/stack.ts';
import { Trie } from '../dsa/trie.ts';
import type {
  AppRoute,
  ConversationSummary,
  NavigationHistoryEntry,
  PublicProfile,
  QueuedMessageEvent,
  SortingAlgorithmKey,
} from '../types/index.ts';

/**
 * Connects AlgoChat's real live data directly to our custom from-scratch DSA
 * implementations:
 *  - HashMap: O(1) in-memory lookup of loaded users by username or UUID.
 *  - Trie: O(L) username prefix autocomplete index rebuilt when directory changes.
 *  - Queue: O(1) linked-list FIFO buffer for live outgoing/incoming messaging events.
 *  - Stack: O(1) LIFO navigation history & undo stack for moving back across views.
 *  - Sorting: Sorts real conversations using the user's chosen sorting algorithm.
 */
export function useMessagingDsa(
  directory: PublicProfile[],
  conversations: ConversationSummary[],
  sortAlgorithm: SortingAlgorithmKey,
) {
  // 1. Custom HashMap (username & ID -> PublicProfile) and Trie (username prefixes)
  const { userByUsername, userById, usernameTrie } = useMemo(() => {
    const byUsername = new HashMap<PublicProfile>(32, true);
    const byId = new HashMap<PublicProfile>(32, true);
    const trie = new Trie();

    const register = (user: PublicProfile) => {
      byUsername.set(user.username.toLowerCase(), user);
      byId.set(user.id, user);
      trie.insert(user.username);
    };

    for (const user of directory) register(user);
    for (const conv of conversations) register(conv.peer);

    return { userByUsername: byUsername, userById: byId, usernameTrie: trie };
  }, [directory, conversations]);

  const lookupUserInMemory = useCallback(
    (usernameOrId: string): { user: PublicProfile | undefined; durationMs: number; bucketIndex: number } => {
      const normalized = usernameOrId.trim().toLowerCase().replace(/^@+/, '');
      const t0 = performance.now();
      const byName = userByUsername.get(normalized);
      const found = byName ?? userById.get(usernameOrId.trim());
      const durationMs = Number((performance.now() - t0).toFixed(4));
      const bucketIndex = userByUsername.computeHash(normalized).bucketIndex;
      return { user: found, durationMs, bucketIndex };
    },
    [userByUsername, userById],
  );

  const autocompleteUsernames = useCallback(
    (prefix: string, limit = 8): { usernames: string[]; users: PublicProfile[]; durationMs: number } => {
      const t0 = performance.now();
      const usernames = usernameTrie.autocomplete(prefix, limit);
      const users: PublicProfile[] = [];
      for (const uname of usernames) {
        const match = userByUsername.get(uname);
        if (match) users.push(match);
      }
      const durationMs = Number((performance.now() - t0).toFixed(4));
      return { usernames, users, durationMs };
    },
    [usernameTrie, userByUsername],
  );

  // 2. Custom FIFO Queue for live message & notification processing (no Array.shift!)
  const queueRef = useRef(new Queue<QueuedMessageEvent>());
  const [liveQueueSnapshot, setLiveQueueSnapshot] = useState<QueuedMessageEvent[]>([]);
  const [processedQueueLog, setProcessedQueueLog] = useState<QueuedMessageEvent[]>([]);

  const enqueueLiveEvent = useCallback((event: Omit<QueuedMessageEvent, 'id' | 'timestamp'>) => {
    const entry: QueuedMessageEvent = {
      ...event,
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
    };
    queueRef.current.enqueue(entry);
    setLiveQueueSnapshot(queueRef.current.toArray());
  }, []);

  const dequeueLiveEvent = useCallback((): QueuedMessageEvent | undefined => {
    const item = queueRef.current.dequeue();
    if (item) {
      setLiveQueueSnapshot(queueRef.current.toArray());
      setProcessedQueueLog((prev) => [item, ...prev].slice(0, 12));
    }
    return item;
  }, []);

  // Automatically drain queued events in FIFO order after a brief visual beat
  // so students can also observe real messages flowing through the Queue visualizer.
  useEffect(() => {
    if (liveQueueSnapshot.length === 0) return;
    const timer = window.setTimeout(() => {
      dequeueLiveEvent();
    }, 1800);
    return () => window.clearTimeout(timer);
  }, [liveQueueSnapshot.length, dequeueLiveEvent]);

  // 3. Custom LIFO Stack for real app navigation history
  const navStackRef = useRef(new Stack<NavigationHistoryEntry>());
  const [navHistory, setNavHistory] = useState<NavigationHistoryEntry[]>([]);

  const pushNavigation = useCallback((label: string, route: AppRoute) => {
    const entry: NavigationHistoryEntry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      label,
      route,
      timestamp: new Date().toISOString(),
      kind: 'navigation',
    };
    navStackRef.current.push(entry);
    setNavHistory(navStackRef.current.toArray());
  }, []);

  const popNavigation = useCallback((): NavigationHistoryEntry | undefined => {
    const popped = navStackRef.current.pop();
    setNavHistory(navStackRef.current.toArray());
    return popped;
  }, []);

  const clearNavigationHistory = useCallback(() => {
    navStackRef.current.clear();
    setNavHistory([]);
  }, []);

  // 4. Custom Sorting algorithm on the live conversation list (newest activity first)
  const sortedConversationsResult = useMemo(() => {
    return sortByAlgorithm(conversations, sortAlgorithm, (a, b) => {
      const timeA = new Date(a.lastMessage?.createdAt ?? a.updatedAt).getTime();
      const timeB = new Date(b.lastMessage?.createdAt ?? b.updatedAt).getTime();
      return timeB - timeA;
    });
  }, [conversations, sortAlgorithm]);

  return {
    userByUsername,
    usernameTrie,
    lookupUserInMemory,
    autocompleteUsernames,
    liveQueueSnapshot,
    processedQueueLog,
    enqueueLiveEvent,
    dequeueLiveEvent,
    navHistory,
    pushNavigation,
    popNavigation,
    clearNavigationHistory,
    sortedConversations: sortedConversationsResult.sorted,
    conversationSortMetrics: sortedConversationsResult,
  };
}
