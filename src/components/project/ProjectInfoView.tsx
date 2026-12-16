import { ArrowRight, Menu } from 'lucide-react';
import type { DsaLabTab } from '../../types/index.ts';
import { Button } from '../ui/button.tsx';

interface ProjectInfoViewProps {
  onOpenVisualizer: (tab: DsaLabTab, label: string) => void;
  onOpenMobileMenu: () => void;
}

const COMPLEXITY_ROWS = [
  {
    name: 'Hash Map (Separate Chaining)',
    operation: 'set / get / delete / has',
    best: 'O(1)',
    average: 'O(1)',
    worst: 'O(n)',
    space: 'O(n + m)',
    application: 'Fast in-memory user lookup by username or UUID',
    tab: 'hashmap' as DsaLabTab,
  },
  {
    name: 'Trie (Prefix Tree)',
    operation: 'insert / search / startsWith',
    best: 'O(L)',
    average: 'O(L)',
    worst: 'O(L)',
    space: 'O(N × L)',
    application: 'Instant username prefix autocomplete',
    tab: 'trie' as DsaLabTab,
  },
  {
    name: 'Trie (Autocomplete)',
    operation: 'autocomplete(prefix)',
    best: 'O(L)',
    average: 'O(L + K)',
    worst: 'O(L + K)',
    space: 'O(N × L)',
    application: 'Collecting matching usernames beneath a prefix',
    tab: 'trie' as DsaLabTab,
  },
  {
    name: 'Graph (Adjacency List)',
    operation: 'BFS / DFS traversal',
    best: 'O(V + E)',
    average: 'O(V + E)',
    worst: 'O(V + E)',
    space: 'O(V + E)',
    application: 'Shortest connection path and mutual connections',
    tab: 'graph' as DsaLabTab,
  },
  {
    name: 'Queue (Linked List)',
    operation: 'enqueue / dequeue / peek',
    best: 'O(1)',
    average: 'O(1)',
    worst: 'O(1)',
    space: 'O(n)',
    application: 'FIFO message/notification pipeline and BFS frontier',
    tab: 'queue' as DsaLabTab,
  },
  {
    name: 'Stack (Linked List)',
    operation: 'push / pop / peek',
    best: 'O(1)',
    average: 'O(1)',
    worst: 'O(1)',
    space: 'O(n)',
    application: 'LIFO navigation history, Back/Undo, and DFS stack',
    tab: 'stack' as DsaLabTab,
  },
  {
    name: 'Bubble Sort',
    operation: 'Sort n items (early exit)',
    best: 'O(n)',
    average: 'O(n²)',
    worst: 'O(n²)',
    space: 'O(1)',
    application: 'Educational baseline comparison',
    tab: 'sorting' as DsaLabTab,
  },
  {
    name: 'Selection Sort',
    operation: 'Sort n items',
    best: 'O(n²)',
    average: 'O(n²)',
    worst: 'O(n²)',
    space: 'O(1)',
    application: 'Minimizes total swaps during sorting',
    tab: 'sorting' as DsaLabTab,
  },
  {
    name: 'Insertion Sort',
    operation: 'Sort n items',
    best: 'O(n)',
    average: 'O(n²)',
    worst: 'O(n²)',
    space: 'O(1)',
    application: 'Efficient for small or nearly sorted chat lists',
    tab: 'sorting' as DsaLabTab,
  },
  {
    name: 'Merge Sort',
    operation: 'Sort n items (stable)',
    best: 'O(n log n)',
    average: 'O(n log n)',
    worst: 'O(n log n)',
    space: 'O(n)',
    application: 'Guaranteed stable conversation ordering',
    tab: 'sorting' as DsaLabTab,
  },
  {
    name: 'Quick Sort',
    operation: 'Sort n items (median-of-3)',
    best: 'O(n log n)',
    average: 'O(n log n)',
    worst: 'O(n²)',
    space: 'O(log n)',
    application: 'Fast in-place sorting of conversations & usernames',
    tab: 'sorting' as DsaLabTab,
  },
];

export function ProjectInfoView({
  onOpenVisualizer,
  onOpenMobileMenu,
}: ProjectInfoViewProps) {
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
          Project information
        </h1>
      </header>

      <div className="algo-scroll flex-1 overflow-y-auto px-4 py-8 sm:px-6">
        <article className="mx-auto max-w-4xl space-y-8 animate-algo-enter">
          {/* Title section */}
          <div className="space-y-3 border-b border-slate-200 pb-6 dark:border-slate-800">
            <p className="text-xs font-medium text-indigo-600 dark:text-indigo-400">
              Data Structures and Algorithms Semester Project
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
              AlgoChat — Smart Messaging System Using Data Structures and Algorithms
            </h2>
            <p className="max-w-3xl text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              A full-stack real-time private messaging application combined with an interactive
              algorithm visualization laboratory, bridging textbook Data Structures and Algorithms
              with production web engineering.
            </p>
          </div>

          {/* 01. Introduction & 02. Problem Statement */}
          <div className="grid gap-6 md:grid-cols-2">
            <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-2.5 dark:border-slate-800 dark:bg-[#111827]">
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                01. Project Introduction
              </h3>
              <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                Modern chat platforms rely heavily on foundational data structures for instant user
                lookup, prefix autocomplete, message ordering, connection discovery, and undoable
                navigation. AlgoChat implements these structures from scratch in TypeScript without
                external DSA libraries and wires them directly into a working PostgreSQL-backed
                messaging platform.
              </p>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-2.5 dark:border-slate-800 dark:bg-[#111827]">
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                02. Problem Statement
              </h3>
              <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                University DSA projects are often isolated console programs detached from real
                applications, leaving students unsure how abstract concepts like separate chaining,
                prefix trees, or linked-list queues perform inside user-facing systems. AlgoChat
                solves this by unifying genuine real-time messaging with transparent, step-by-step
                visual inspection.
              </p>
            </section>
          </div>

          {/* 03. Objectives */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-3 dark:border-slate-800 dark:bg-[#111827]">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              03. Project Objectives
            </h3>
            <ul className="grid gap-2.5 sm:grid-cols-2 text-sm text-slate-600 dark:text-slate-300 list-disc pl-5">
              <li>
                Deliver secure authentication supporting unique usernames, unique emails, Google
                sign-in, password visibility toggles, and persistent sessions.
              </li>
              <li>
                Enable real-time private messaging with text, emoji, image and file attachments,
                replies, read receipts, typing indicators, and unread counts.
              </li>
              <li>
                Implement Hash Map, Trie, Graph, Queue (without <code className="font-mono text-xs">Array.shift()</code>),
                Stack, and five Sorting algorithms purely from scratch in TypeScript.
              </li>
              <li>
                Connect each algorithm to real application workflows alongside an interactive DSA
                Lab with isolated sample datasets and live benchmarking.
              </li>
              <li>
                Enforce strict PostgreSQL foreign keys, unique constraints, indexes, parameterized
                queries, and server-side membership checks.
              </li>
              <li>
                Clearly distinguish authoritative database queries from fast in-memory data
                structures.
              </li>
            </ul>
          </section>

          {/* 04. Technologies Used */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 dark:border-slate-800 dark:bg-[#111827]">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              04. Technologies Used
            </h3>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 text-sm">
              <div>
                <p className="font-medium text-slate-900 dark:text-slate-100">Frontend</p>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  React 19, TypeScript, Vite, Tailwind CSS v4, shadcn/ui (Radix UI primitives),
                  Lucide React icons, and Sonner notifications.
                </p>
              </div>
              <div>
                <p className="font-medium text-slate-900 dark:text-slate-100">
                  Backend &amp; Real-Time
                </p>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  Node.js, Express, native WebSockets (<code className="font-mono">ws</code>) with
                  single-use auth tickets, Zod validation, and Multer file validation.
                </p>
              </div>
              <div>
                <p className="font-medium text-slate-900 dark:text-slate-100">
                  Database &amp; Authentication
                </p>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  Cloud SQL for PostgreSQL, Drizzle ORM, Firebase Authentication (Google &amp;
                  email verification), salted <code className="font-mono">scrypt</code> password
                  hashing, and SHA-256 hashed <code className="font-mono">HttpOnly</code> sessions.
                </p>
              </div>
            </div>
          </section>

          {/* 05. Data Structures, Algorithms & Applications */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 dark:border-slate-800 dark:bg-[#111827]">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              05. Data Structures, Algorithms &amp; Applications
            </h3>
            <div className="grid gap-4 sm:grid-cols-2">
              {[
                {
                  title: 'Hash Map (src/dsa/hashmap.ts)',
                  body: 'Polynomial rolling hash (base 31) with singly linked-list separate chaining. Indexes loaded users by username and UUID for O(1) average lookup.',
                  tab: 'hashmap' as DsaLabTab,
                },
                {
                  title: 'Trie (src/dsa/trie.ts)',
                  body: 'Character-indexed prefix tree supporting insert, search, startsWith, delete with branch pruning, and ordered autocomplete.',
                  tab: 'trie' as DsaLabTab,
                },
                {
                  title: 'Graph — BFS & DFS (src/dsa/graph.ts)',
                  body: 'Undirected adjacency list modeling users and connections. Implements BFS (shortest path & level order), DFS, and mutual connection discovery.',
                  tab: 'graph' as DsaLabTab,
                },
                {
                  title: 'Queue (src/dsa/queue.ts)',
                  body: 'Head/tail pointer linked list avoiding O(n) Array.shift(). Processes incoming/outgoing messaging events in FIFO order and drives BFS.',
                  tab: 'queue' as DsaLabTab,
                },
                {
                  title: 'Stack (src/dsa/stack.ts)',
                  body: 'Top-pointer linked list delivering O(1) LIFO push and pop. Backs the sidebar Back navigation stack and iterative DFS.',
                  tab: 'stack' as DsaLabTab,
                },
                {
                  title: 'Sorting Suite (src/dsa/sorting.ts)',
                  body: 'Bubble, Selection, Insertion, Merge, and Quick Sort written without Array.prototype.sort(). Orders real conversation lists and usernames.',
                  tab: 'sorting' as DsaLabTab,
                },
              ].map((item) => (
                <div
                  key={item.title}
                  className="flex flex-col justify-between gap-3 border-t border-slate-200 pt-3.5 dark:border-slate-800"
                >
                  <div className="space-y-1">
                    <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {item.title}
                    </h4>
                    <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                      {item.body}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenVisualizer(item.tab, `DSA Lab: ${item.tab}`)}
                    className="inline-flex items-center gap-1 self-start text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                  >
                    Open visualizer
                    <ArrowRight className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          </section>

          {/* 06. Dedicated DSA Complexity Comparison Table */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-3 dark:border-slate-800 dark:bg-[#111827]">
            <div className="space-y-1">
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                06. DSA Time &amp; Space Complexity Comparison Table
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Notation: <code className="font-mono">n</code> = items,{' '}
                <code className="font-mono">m</code> = hash buckets,{' '}
                <code className="font-mono">L</code> = string/prefix length,{' '}
                <code className="font-mono">K</code> = matching subtree characters,{' '}
                <code className="font-mono">N</code> = total stored words,{' '}
                <code className="font-mono">V</code> = vertices,{' '}
                <code className="font-mono">E</code> = edges.
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    <th className="py-2.5 pr-4 font-medium">Structure / Algorithm</th>
                    <th className="py-2.5 pr-4 font-medium">Operation</th>
                    <th className="py-2.5 pr-3 font-medium">Best</th>
                    <th className="py-2.5 pr-3 font-medium">Average</th>
                    <th className="py-2.5 pr-3 font-medium">Worst</th>
                    <th className="py-2.5 pr-4 font-medium">Space</th>
                    <th className="py-2.5 font-medium">AlgoChat Usage</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                  {COMPLEXITY_ROWS.map((row) => (
                    <tr
                      key={`${row.name}-${row.operation}`}
                      className="text-slate-700 dark:text-slate-300"
                    >
                      <td className="py-2.5 pr-4 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {row.name}
                      </td>
                      <td className="py-2.5 pr-4 whitespace-nowrap">{row.operation}</td>
                      <td className="py-2.5 pr-3 font-mono tabular-nums whitespace-nowrap">
                        {row.best}
                      </td>
                      <td className="py-2.5 pr-3 font-mono tabular-nums whitespace-nowrap text-indigo-600 dark:text-indigo-400">
                        {row.average}
                      </td>
                      <td className="py-2.5 pr-3 font-mono tabular-nums whitespace-nowrap">
                        {row.worst}
                      </td>
                      <td className="py-2.5 pr-4 font-mono tabular-nums whitespace-nowrap">
                        {row.space}
                      </td>
                      <td className="py-2.5 text-slate-600 dark:text-slate-400">
                        {row.application}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* 07. Complexity Analysis & Future Scope */}
          <div className="grid gap-6 md:grid-cols-2 pb-6">
            <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-2.5 dark:border-slate-800 dark:bg-[#111827]">
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                07. Time &amp; Space Trade-Offs
              </h3>
              <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                Tries and Hash Maps trade additional RAM for predictable latency—eliminating linear
                scans during autocomplete and lookups. Merge Sort guarantees{' '}
                <code className="font-mono text-xs">O(n log n)</code> stability using{' '}
                <code className="font-mono text-xs">O(n)</code> auxiliary memory, whereas Quick Sort
                runs in <code className="font-mono text-xs">O(log n)</code> stack space and
                Insertion Sort excels when a single new message slightly reorders an already-sorted
                conversation list.
              </p>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-2.5 dark:border-slate-800 dark:bg-[#111827]">
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                08. Future Scope
              </h3>
              <ul className="list-disc space-y-1.5 pl-5 text-sm text-slate-600 dark:text-slate-300">
                <li>Group chats with role-based permissions and Priority Queue pinned threads.</li>
                <li>End-to-end encryption using Web Crypto ECDH key exchange.</li>
                <li>Weighted Dijkstra / A* graph analysis for contact-strength recommendations.</li>
                <li>Cursor-based keyset pagination and full-text GIN indexes for large histories.</li>
              </ul>
            </section>
          </div>
        </article>
      </div>
    </div>
  );
}
