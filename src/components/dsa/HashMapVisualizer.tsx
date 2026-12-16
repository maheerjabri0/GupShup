import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Play, Plus, RotateCcw, Search, SkipForward, Trash2 } from 'lucide-react';
import {
  type HashBucketEntry,
  HashMap,
  type HashMapStats,
  type HashTraceStep,
} from '../../dsa/hashmap.ts';
import { SAMPLE_HASHMAP_ENTRIES } from '../../dsa/sampleData.ts';
import type { OwnProfile, PublicProfile } from '../../types/index.ts';
import { Button } from '../ui/button.tsx';
import { Input } from '../ui/input.tsx';

interface HashMapVisualizerProps {
  profile: OwnProfile;
  directory: PublicProfile[];
}

const BUCKET_CAPACITY = 8;

function buildSampleMap(): HashMap<string> {
  // autoResize = false so collisions and separate chaining remain clearly visible.
  const map = new HashMap<string>(BUCKET_CAPACITY, false);
  for (const item of SAMPLE_HASHMAP_ENTRIES) {
    map.setWithTrace(item.key, item.value);
  }
  return map;
}

export function HashMapVisualizer({ profile, directory }: HashMapVisualizerProps) {
  const mapRef = useRef<HashMap<string>>(buildSampleMap());
  const [source, setSource] = useState<'sample' | 'live'>('sample');
  const [buckets, setBuckets] = useState<Array<Array<HashBucketEntry<string>>>>(() =>
    mapRef.current.getBuckets(),
  );
  const [stats, setStats] = useState<HashMapStats>(() => mapRef.current.getStats());

  const [keyInput, setKeyInput] = useState('');
  const [valueInput, setValueInput] = useState('');
  const [steps, setSteps] = useState<HashTraceStep[]>([]);
  const [stepIdx, setStepIdx] = useState(-1);
  const [playing, setPlaying] = useState(false);

  const syncSnapshot = () => {
    setBuckets(mapRef.current.getBuckets());
    setStats(mapRef.current.getStats());
  };

  const loadSource = (nextSource: 'sample' | 'live') => {
    setSource(nextSource);
    setPlaying(false);
    setSteps([]);
    setStepIdx(-1);
    const map = new HashMap<string>(BUCKET_CAPACITY, false);
    if (nextSource === 'sample') {
      for (const item of SAMPLE_HASHMAP_ENTRIES) {
        map.setWithTrace(item.key, item.value);
      }
    } else {
      map.setWithTrace(profile.username, `${profile.fullName} (you)`);
      for (const user of directory.slice(0, 16)) {
        map.setWithTrace(user.username, user.fullName);
      }
    }
    mapRef.current = map;
    syncSnapshot();
  };

  useEffect(() => {
    if (!playing || steps.length === 0) return;
    if (stepIdx >= steps.length - 1) {
      setPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => setStepIdx((i) => i + 1), 650);
    return () => window.clearTimeout(timer);
  }, [playing, stepIdx, steps.length]);

  const startTrace = (trace: HashTraceStep[]) => {
    setSteps(trace);
    setStepIdx(trace.length > 0 ? 0 : -1);
    setPlaying(trace.length > 1);
    syncSnapshot();
  };

  const handleInsert = () => {
    const k = keyInput.trim().toLowerCase().replace(/^@+/, '');
    if (!k) return;
    const v = valueInput.trim() || `User @${k}`;
    const trace = mapRef.current.setWithTrace(k, v);
    startTrace(trace);
  };

  const handleSearch = () => {
    const k = keyInput.trim().toLowerCase().replace(/^@+/, '');
    if (!k) return;
    const { steps: trace } = mapRef.current.getWithTrace(k);
    startTrace(trace);
  };

  const handleDelete = () => {
    const k = keyInput.trim().toLowerCase().replace(/^@+/, '');
    if (!k) return;
    const { steps: trace } = mapRef.current.deleteWithTrace(k);
    startTrace(trace);
  };

  const handleClear = () => {
    mapRef.current = new HashMap<string>(BUCKET_CAPACITY, false);
    setSteps([]);
    setStepIdx(-1);
    setPlaying(false);
    syncSnapshot();
  };

  const activeStep = stepIdx >= 0 ? steps[stepIdx] : null;
  const hashComp = useMemo(
    () => steps.find((s) => s.hashComputation)?.hashComputation ?? null,
    [steps],
  );

  return (
    <div className="space-y-6 animate-algo-enter">
      {/* Header row */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl space-y-1">
          <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-50">
            Hash Map — Separate Chaining
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Maps usernames to user profiles using a polynomial rolling hash (base 31) across{' '}
            {BUCKET_CAPACITY} fixed buckets. When two keys share an index, collisions are chained in
            a singly linked list.
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 dark:border-slate-800 dark:bg-[#111827]">
          <button
            type="button"
            onClick={() => loadSource('sample')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              source === 'sample'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Lab sample data
          </button>
          <button
            type="button"
            onClick={() => loadSource('live')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              source === 'live'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Live AlgoChat users ({directory.length + 1})
          </button>
        </div>
      </div>

      {/* Main two-zone sandbox */}
      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr] items-start">
        {/* Bucket array canvas */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 dark:border-slate-800 dark:bg-[#111827]">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-mono tabular-nums">
              Entries: {stats.size} · Capacity: {stats.capacity} · Load factor: {stats.loadFactor} ·
              Collisions: {stats.collisions}
            </span>
            <span className="font-mono">Longest chain: {stats.longestChain}</span>
          </div>

          <div className="space-y-2.5">
            {buckets.map((chain, index) => {
              const isActiveBucket = activeStep?.bucketIndex === index;
              return (
                <div key={index} className="flex items-center gap-2.5">
                  <div
                    className={`flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-lg border font-mono text-xs tabular-nums transition-colors ${
                      isActiveBucket
                        ? 'border-indigo-500 bg-indigo-600 text-white font-semibold'
                        : 'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700/80 dark:bg-[#0B1020] dark:text-slate-300'
                    }`}
                  >
                    <span>[{index}]</span>
                  </div>

                  <ArrowRight
                    className={`h-4 w-4 shrink-0 ${
                      isActiveBucket
                        ? 'text-indigo-500 dark:text-indigo-400'
                        : 'text-slate-300 dark:text-slate-700'
                    }`}
                  />

                  <div className="algo-scroll flex flex-1 items-center gap-2 overflow-x-auto py-0.5">
                    {chain.length === 0 ? (
                      <span className="font-mono text-xs text-slate-400 dark:text-slate-600">
                        null
                      </span>
                    ) : (
                      chain.map((entry, cIdx) => {
                        const isTargetNode =
                          isActiveBucket && activeStep?.chainIndex === cIdx;
                        const highlightClass =
                          isTargetNode &&
                          (activeStep?.action === 'found' ||
                            activeStep?.action === 'insert' ||
                            activeStep?.action === 'update')
                            ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/60'
                            : isTargetNode && activeStep?.action === 'collision'
                              ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/60'
                              : isTargetNode && activeStep?.action === 'probe'
                                ? 'border-cyan-500 bg-cyan-50 dark:bg-cyan-950/60'
                                : 'border-slate-200 bg-[#F8FAFC] dark:border-slate-700/80 dark:bg-[#0B1020]';

                        return (
                          <div key={entry.key} className="flex items-center gap-2 shrink-0">
                            <div
                              className={`min-w-[138px] rounded-lg border px-3 py-1.5 transition-colors ${highlightClass}`}
                            >
                              <p className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                                @{entry.key}
                              </p>
                              <p className="max-w-[160px] truncate text-[11px] text-slate-500 dark:text-slate-400">
                                {entry.value}
                              </p>
                            </div>
                            {cIdx < chain.length - 1 ? (
                              <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                            ) : (
                              <span className="font-mono text-[11px] text-slate-400 dark:text-slate-600">
                                → null
                              </span>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right controls & trace deck */}
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 dark:border-slate-800 dark:bg-[#111827]">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Operations
            </h3>
            <div className="space-y-2.5">
              <div className="space-y-1">
                <label htmlFor="hm-key" className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  Key (username)
                </label>
                <Input
                  id="hm-key"
                  value={keyInput}
                  onChange={(e) => setKeyInput(e.target.value)}
                  placeholder="e.g. nadia"
                  className="font-mono text-xs"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="hm-val" className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  Value (profile label, for insert)
                </label>
                <Input
                  id="hm-val"
                  value={valueInput}
                  onChange={(e) => setValueInput(e.target.value)}
                  placeholder="e.g. Nadia Noor · CS-305"
                  className="text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <Button type="button" size="sm" onClick={handleInsert} disabled={!keyInput.trim()}>
                <Plus className="h-3.5 w-3.5" />
                Set
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleSearch}
                disabled={!keyInput.trim()}
              >
                <Search className="h-3.5 w-3.5" />
                Get
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleDelete}
                disabled={!keyInput.trim()}
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete
              </Button>
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-slate-200 pt-3 dark:border-slate-800">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => loadSource(source)}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </Button>
              <Button type="button" size="sm" variant="ghost" onClick={handleClear}>
                Clear all
              </Button>
            </div>
          </div>

          {/* Step-by-step execution */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 dark:border-slate-800 dark:bg-[#111827]">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                Execution trace
              </h3>
              {steps.length > 0 && (
                <span className="font-mono text-xs tabular-nums text-slate-500">
                  Step {stepIdx + 1}/{steps.length}
                </span>
              )}
            </div>

            <p className="min-h-[44px] rounded-lg bg-slate-50 p-3 text-xs leading-relaxed text-slate-700 dark:bg-[#0B1020] dark:text-slate-300">
              {activeStep
                ? activeStep.message
                : 'Enter a username above and press Set, Get, or Delete to inspect the polynomial hash calculation and bucket chaining step by step.'}
            </p>

            {steps.length > 1 && (
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    if (stepIdx >= steps.length - 1) setStepIdx(0);
                    setPlaying((p) => !p);
                  }}
                >
                  <Play className="h-3.5 w-3.5" />
                  {playing ? 'Pause' : 'Replay'}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={stepIdx >= steps.length - 1}
                  onClick={() => {
                    setPlaying(false);
                    setStepIdx((i) => Math.min(steps.length - 1, i + 1));
                  }}
                >
                  <SkipForward className="h-3.5 w-3.5" />
                  Next step
                </Button>
              </div>
            )}

            {hashComp && hashComp.steps.length > 0 && (
              <div className="space-y-1.5 border-t border-slate-200 pt-3 dark:border-slate-800">
                <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  Hash calculation for &ldquo;{hashComp.key}&rdquo;
                </p>
                <div className="algo-scroll max-h-36 overflow-y-auto space-y-1 font-mono text-[11px] tabular-nums text-slate-600 dark:text-slate-400">
                  {hashComp.steps.map((s, i) => (
                    <div key={i} className="flex items-center justify-between gap-2">
                      <span>
                        &apos;{s.char}&apos; ({s.charCode}): {s.formula}
                      </span>
                      <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                        = {s.nextHash}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Complexity summary */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-2 text-xs dark:border-slate-800 dark:bg-[#111827]">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Complexity
            </h3>
            <p className="font-mono text-slate-700 dark:text-slate-300">
              Insert: O(1) avg · Search: O(1) avg · Delete: O(1) avg
            </p>
            <p className="font-mono text-slate-500 dark:text-slate-400">
              Worst case: O(n) · Space: O(n + m)
            </p>
            <p className="pt-1 leading-relaxed text-slate-600 dark:text-slate-400">
              In AlgoChat, loaded user records are indexed into a Hash Map so profile lookups by
              username or UUID avoid scanning the full list.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
