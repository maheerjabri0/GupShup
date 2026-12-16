import { useEffect, useMemo, useState } from 'react';
import { Pause, Play, RotateCcw, Shuffle, SkipForward } from 'lucide-react';
import { SAMPLE_SORT_ARRAY, SAMPLE_SORT_USERNAMES } from '../../dsa/sampleData.ts';
import {
  SORTING_ALGORITHMS,
  benchmarkAllSorts,
  generateSortingTrace,
  sortByAlgorithm,
} from '../../dsa/sorting.ts';
import { formatConversationTime } from '../../lib/utils.ts';
import type {
  ConversationSummary,
  OwnProfile,
  PublicProfile,
  SortingAlgorithmKey,
} from '../../types/index.ts';
import { Button } from '../ui/button.tsx';

interface SortingVisualizerProps {
  profile: OwnProfile;
  directory: PublicProfile[];
  conversations: ConversationSummary[];
}

function makeRandomArray(size: number): number[] {
  const arr: number[] = [];
  for (let i = 0; i < size; i += 1) {
    arr.push(Math.floor(Math.random() * 88) + 12);
  }
  return arr;
}

export function SortingVisualizer({
  profile,
  directory,
  conversations,
}: SortingVisualizerProps) {
  const [algorithm, setAlgorithm] = useState<SortingAlgorithmKey>('merge');
  const [arraySize, setArraySize] = useState(14);
  const [speedMs, setSpeedMs] = useState(140);
  const [baseArray, setBaseArray] = useState<number[]>([...SAMPLE_SORT_ARRAY]);
  const [stepIdx, setStepIdx] = useState(0);
  const [playing, setPlaying] = useState(false);

  // Username & conversation sorting demo mode
  const [demoMode, setDemoMode] = useState<'conversations' | 'usernames'>('usernames');
  const [usernameOrder, setUsernameOrder] = useState<'asc' | 'desc'>('asc');

  const trace = useMemo(
    () => generateSortingTrace(algorithm, baseArray),
    [algorithm, baseArray],
  );

  const benchmarks = useMemo(() => benchmarkAllSorts(baseArray), [baseArray]);
  const algoInfo = SORTING_ALGORITHMS.find((a) => a.key === algorithm) ?? SORTING_ALGORITHMS[0];

  useEffect(() => {
    setStepIdx(0);
    setPlaying(false);
  }, [algorithm, baseArray]);

  useEffect(() => {
    if (!playing) return;
    if (stepIdx >= trace.steps.length - 1) {
      setPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => setStepIdx((i) => i + 1), speedMs);
    return () => window.clearTimeout(timer);
  }, [playing, stepIdx, trace.steps.length, speedMs]);

  const currentStep = trace.steps[stepIdx] ?? trace.steps[0];
  const maxVal = Math.max(100, ...baseArray);
  const comparingSet = new Set(currentStep?.comparing ?? []);
  const swappingSet = new Set(currentStep?.swapping ?? []);
  const sortedSet = new Set(currentStep?.sortedIndices ?? []);

  const handleShuffle = (size = arraySize) => {
    setPlaying(false);
    setBaseArray(makeRandomArray(size));
  };

  const handleReset = () => {
    setPlaying(false);
    setStepIdx(0);
  };

  // Real username list (or isolated Lab sample if user is the only registered account)
  const usernameSource = useMemo(() => {
    if (directory.length >= 2) {
      return {
        isLive: true,
        items: [
          { username: profile.username, fullName: profile.fullName },
          ...directory.map((u) => ({ username: u.username, fullName: u.fullName })),
        ],
      };
    }
    return { isLive: false, items: SAMPLE_SORT_USERNAMES };
  }, [directory, profile]);

  const sortedUsernames = useMemo(
    () =>
      sortByAlgorithm(usernameSource.items, algorithm, (a, b) =>
        usernameOrder === 'asc'
          ? a.username.localeCompare(b.username)
          : b.username.localeCompare(a.username),
      ),
    [usernameSource, algorithm, usernameOrder],
  );

  const sortedConversations = useMemo(
    () =>
      sortByAlgorithm(conversations, algorithm, (a, b) => {
        const ta = new Date(a.lastMessage?.createdAt ?? a.updatedAt).getTime();
        const tb = new Date(b.lastMessage?.createdAt ?? b.updatedAt).getTime();
        return tb - ta;
      }),
    [conversations, algorithm],
  );

  return (
    <div className="space-y-6 animate-algo-enter">
      <div className="space-y-1 max-w-3xl">
        <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-50">
          Sorting Algorithms Visualizer
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          All five algorithms are implemented from scratch in TypeScript without calling{' '}
          <code className="font-mono text-xs">Array.prototype.sort()</code>. Compare step-by-step
          bar movements, execution time, comparisons, and swaps on identical input.
        </p>
      </div>

      {/* Algorithm selector */}
      <div className="flex flex-wrap items-center gap-1.5">
        {SORTING_ALGORITHMS.map((info) => (
          <button
            key={info.key}
            type="button"
            onClick={() => setAlgorithm(info.key)}
            className={`rounded-lg px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
              algorithm === info.key
                ? 'bg-indigo-600 text-white'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-[#111827] dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            {info.name}
          </button>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr] items-start">
        {/* Bars canvas */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 dark:border-slate-800 dark:bg-[#111827]">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-mono tabular-nums">
              Step {stepIdx + 1}/{trace.steps.length} · Comparisons:{' '}
              {currentStep?.comparisons ?? 0} · {algorithm === 'merge' ? 'Writes' : 'Swaps'}:{' '}
              {currentStep?.swaps ?? 0}
            </span>
            <span>Cyan = compare · Amber = swap · Violet = pivot · Emerald = sorted</span>
          </div>

          <div className="flex h-64 items-end justify-center gap-1.5 rounded-lg border border-slate-100 bg-[#F8FAFC] px-4 pb-4 pt-6 dark:border-slate-800/80 dark:bg-[#0B1020]">
            {(currentStep?.array ?? baseArray).map((value, idx) => {
              const heightPct = Math.max(8, Math.round((value / maxVal) * 100));
              let barColor = 'bg-indigo-500/80 dark:bg-indigo-500/75';
              if (currentStep?.pivot === idx) barColor = 'bg-violet-500';
              if (swappingSet.has(idx)) barColor = 'bg-amber-500';
              else if (comparingSet.has(idx)) barColor = 'bg-cyan-500';
              else if (sortedSet.has(idx)) barColor = 'bg-emerald-500';

              return (
                <div
                  key={idx}
                  className="flex h-full flex-1 max-w-[44px] flex-col items-center justify-end gap-1"
                >
                  <span className="font-mono text-[10px] tabular-nums text-slate-500 dark:text-slate-400">
                    {value}
                  </span>
                  <div
                    className={`w-full rounded-t-md transition-all duration-100 ${barColor}`}
                    style={{ height: `${heightPct}%` }}
                    aria-label={`Index ${idx}, value ${value}`}
                  />
                </div>
              );
            })}
          </div>

          <p className="rounded-lg bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700 dark:bg-[#0B1020] dark:text-slate-300">
            {currentStep?.description}
          </p>
        </div>

        {/* Playback controls & info */}
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 dark:border-slate-800 dark:bg-[#111827]">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Playback controls
            </h3>

            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  if (stepIdx >= trace.steps.length - 1) setStepIdx(0);
                  setPlaying((p) => !p);
                }}
              >
                {playing ? (
                  <>
                    <Pause className="h-3.5 w-3.5" /> Pause
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5" /> Start
                  </>
                )}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={stepIdx >= trace.steps.length - 1}
                onClick={() => {
                  setPlaying(false);
                  setStepIdx((i) => Math.min(trace.steps.length - 1, i + 1));
                }}
              >
                <SkipForward className="h-3.5 w-3.5" />
                Step
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={() => handleShuffle()}>
                <Shuffle className="h-3.5 w-3.5" />
                New array
              </Button>
              <Button type="button" size="sm" variant="ghost" onClick={handleReset}>
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </Button>
            </div>

            <div className="space-y-3 border-t border-slate-200 pt-3 dark:border-slate-800">
              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <label htmlFor="sort-size" className="text-slate-600 dark:text-slate-300">
                    Array size
                  </label>
                  <span className="font-mono tabular-nums text-slate-500">{arraySize} items</span>
                </div>
                <input
                  id="sort-size"
                  type="range"
                  min={6}
                  max={24}
                  value={arraySize}
                  onChange={(e) => {
                    const next = Number(e.target.value);
                    setArraySize(next);
                    handleShuffle(next);
                  }}
                  className="w-full accent-indigo-600"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <label htmlFor="sort-speed" className="text-slate-600 dark:text-slate-300">
                    Step delay
                  </label>
                  <span className="font-mono tabular-nums text-slate-500">{speedMs} ms</span>
                </div>
                <input
                  id="sort-speed"
                  type="range"
                  min={25}
                  max={450}
                  step={25}
                  value={speedMs}
                  onChange={(e) => setSpeedMs(Number(e.target.value))}
                  className="w-full accent-indigo-600"
                />
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-2 text-xs dark:border-slate-800 dark:bg-[#111827]">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              {algoInfo.name}
            </h3>
            <p className="leading-relaxed text-slate-600 dark:text-slate-400">{algoInfo.summary}</p>
            <div className="pt-1 space-y-1 font-mono text-slate-700 dark:text-slate-300">
              <p>
                Best: {algoInfo.best} · Avg: {algoInfo.average} · Worst: {algoInfo.worst}
              </p>
              <p className="text-slate-500 dark:text-slate-400">
                Space: {algoInfo.space} · {algoInfo.stable ? 'Stable' : 'Unstable'}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Live benchmark comparison table */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            Algorithm comparison on current array ({baseArray.length} elements)
          </h3>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Measured live in your browser (averaged across repeated runs)
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <th className="py-2 pr-4 font-medium">Algorithm</th>
                <th className="py-2 pr-4 text-right font-medium">Avg time (ms)</th>
                <th className="py-2 pr-4 text-right font-medium">Comparisons</th>
                <th className="py-2 pr-4 text-right font-medium">Swaps / Writes</th>
                <th className="py-2 pr-4 font-medium">Avg complexity</th>
                <th className="py-2 font-medium">Space</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 font-mono tabular-nums dark:divide-slate-800/70">
              {benchmarks.map((row) => (
                <tr
                  key={row.algorithm}
                  className={
                    row.algorithm === algorithm
                      ? 'bg-indigo-50/60 text-slate-900 dark:bg-indigo-500/10 dark:text-slate-100'
                      : 'text-slate-700 dark:text-slate-300'
                  }
                >
                  <td className="py-2.5 pr-4 font-sans font-medium">{row.name}</td>
                  <td className="py-2.5 pr-4 text-right">{row.durationMs.toFixed(4)}</td>
                  <td className="py-2.5 pr-4 text-right">{row.comparisons}</td>
                  <td className="py-2.5 pr-4 text-right">{row.swaps}</td>
                  <td className="py-2.5 pr-4">{row.averageComplexity}</td>
                  <td className="py-2.5">{row.spaceComplexity}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Applied sorting: usernames & live conversations */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 dark:border-slate-800 dark:bg-[#111827]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Applied sorting with {algoInfo.name}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              See the selected sorting algorithm applied directly to usernames or your real
              conversations.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-lg border border-slate-200 p-0.5 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setDemoMode('usernames')}
                className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                  demoMode === 'usernames'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Usernames
              </button>
              <button
                type="button"
                onClick={() => setDemoMode('conversations')}
                className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                  demoMode === 'conversations'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Conversations ({conversations.length})
              </button>
            </div>
            {demoMode === 'usernames' && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setUsernameOrder((o) => (o === 'asc' ? 'desc' : 'asc'))}
              >
                {usernameOrder === 'asc' ? 'A → Z' : 'Z → A'}
              </Button>
            )}
          </div>
        </div>

        {demoMode === 'usernames' ? (
          <div className="space-y-2">
            <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
              Source: {usernameSource.isLive ? 'Live registered users' : 'DSA Lab sample usernames'}{' '}
              · {sortedUsernames.comparisons} comparisons · {sortedUsernames.swaps}{' '}
              {algorithm === 'merge' ? 'writes' : 'swaps'}
            </p>
            <div className="grid gap-2 sm:grid-cols-2 md:grid-cols-3">
              {sortedUsernames.sorted.map((u, idx) => (
                <div
                  key={u.username}
                  className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-slate-800"
                >
                  <span className="font-mono font-medium text-indigo-600 dark:text-indigo-400">
                    {idx + 1}. @{u.username}
                  </span>
                  <span className="truncate pl-2 text-slate-600 dark:text-slate-400">
                    {u.fullName}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : conversations.length === 0 ? (
          <p className="py-4 text-xs text-slate-500 dark:text-slate-400">
            No live conversations yet. Once you message another user, their threads are sorted here
            and in the sidebar using whichever algorithm you choose.
          </p>
        ) : (
          <div className="space-y-2">
            <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
              Sorted by most recent message · {sortedConversations.comparisons} comparisons ·{' '}
              {sortedConversations.swaps} {algorithm === 'merge' ? 'writes' : 'swaps'}
            </p>
            <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200 text-xs dark:divide-slate-800 dark:border-slate-800">
              {sortedConversations.sorted.map((c, idx) => (
                <li key={c.id} className="flex items-center justify-between px-3 py-2">
                  <span>
                    {idx + 1}. <span className="font-medium">{c.peer.fullName}</span>{' '}
                    <span className="font-mono text-slate-500">@{c.peer.username}</span>
                  </span>
                  <span className="font-mono tabular-nums text-slate-500">
                    {formatConversationTime(c.lastMessage?.createdAt ?? c.updatedAt)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
