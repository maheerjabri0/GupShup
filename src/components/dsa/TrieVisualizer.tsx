import { useEffect, useMemo, useRef, useState } from 'react';
import { Play, Plus, RotateCcw, Search, SkipForward, Trash2 } from 'lucide-react';
import { SAMPLE_TRIE_USERNAMES } from '../../dsa/sampleData.ts';
import { Trie, type TrieSnapshotNode, type TrieTraceStep } from '../../dsa/trie.ts';
import type { OwnProfile, PublicProfile } from '../../types/index.ts';
import { Button } from '../ui/button.tsx';
import { Input } from '../ui/input.tsx';

interface TrieVisualizerProps {
  profile: OwnProfile;
  directory: PublicProfile[];
}

function buildSampleTrie(): Trie {
  const trie = new Trie();
  for (const word of SAMPLE_TRIE_USERNAMES) trie.insert(word);
  return trie;
}

export function TrieVisualizer({ profile, directory }: TrieVisualizerProps) {
  const trieRef = useRef<Trie>(buildSampleTrie());
  const [source, setSource] = useState<'sample' | 'live'>('sample');
  const [snapshot, setSnapshot] = useState<TrieSnapshotNode>(() => trieRef.current.toSnapshot());
  const [wordCount, setWordCount] = useState(() => trieRef.current.size);

  const [input, setInput] = useState('');
  const [matches, setMatches] = useState<string[]>([]);
  const [steps, setSteps] = useState<TrieTraceStep[]>([]);
  const [stepIdx, setStepIdx] = useState(-1);
  const [playing, setPlaying] = useState(false);

  const sync = () => {
    setSnapshot(trieRef.current.toSnapshot());
    setWordCount(trieRef.current.size);
  };

  const loadSource = (next: 'sample' | 'live') => {
    setSource(next);
    setPlaying(false);
    setSteps([]);
    setStepIdx(-1);
    setMatches([]);
    const trie = new Trie();
    if (next === 'sample') {
      for (const word of SAMPLE_TRIE_USERNAMES) trie.insert(word);
    } else {
      trie.insert(profile.username);
      for (const u of directory.slice(0, 20)) trie.insert(u.username);
    }
    trieRef.current = trie;
    sync();
  };

  useEffect(() => {
    if (!playing || steps.length === 0) return;
    if (stepIdx >= steps.length - 1) {
      setPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => setStepIdx((i) => i + 1), 420);
    return () => window.clearTimeout(timer);
  }, [playing, stepIdx, steps.length]);

  const startTrace = (trace: TrieTraceStep[]) => {
    setSteps(trace);
    setStepIdx(trace.length > 0 ? 0 : -1);
    setPlaying(trace.length > 1);
    sync();
  };

  const handleInsert = () => {
    const word = input.trim().toLowerCase().replace(/^@+/, '');
    if (!word) return;
    setMatches([]);
    const { steps: trace } = trieRef.current.insertWithTrace(word);
    startTrace(trace);
  };

  const handleSearch = () => {
    const word = input.trim().toLowerCase().replace(/^@+/, '');
    if (!word) return;
    const { found, steps: trace } = trieRef.current.searchWithTrace(word);
    setMatches(found ? [word] : []);
    startTrace(trace);
  };

  const handleAutocomplete = () => {
    const prefix = input.trim().toLowerCase().replace(/^@+/, '');
    const { matches: found, steps: trace } = trieRef.current.autocompleteWithTrace(prefix);
    setMatches(found);
    startTrace(trace);
  };

  const handleDelete = () => {
    const word = input.trim().toLowerCase().replace(/^@+/, '');
    if (!word) return;
    const removed = trieRef.current.delete(word);
    setMatches([]);
    startTrace([
      {
        action: removed ? 'delete' : 'miss',
        nodeId: 'root',
        visitedIds: ['root'],
        matchedIds: [],
        message: removed
          ? `Deleted "@${word}" and pruned any unused leaf nodes.`
          : `"@${word}" was not found in the Trie.`,
      },
    ]);
  };

  const handleClear = () => {
    trieRef.current = new Trie();
    setSteps([]);
    setStepIdx(-1);
    setMatches([]);
    setPlaying(false);
    sync();
  };

  const activeStep = stepIdx >= 0 ? steps[stepIdx] : null;
  const visitedSet = useMemo(() => new Set(activeStep?.visitedIds ?? []), [activeStep]);
  const matchedSet = useMemo(() => new Set(activeStep?.matchedIds ?? []), [activeStep]);

  const layout = useMemo(() => {
    interface NodePos {
      id: string;
      char: string;
      x: number;
      y: number;
      isEnd: boolean;
      word: string | null;
    }
    const nodes: NodePos[] = [];
    const edges: Array<{ from: NodePos; to: NodePos }> = [];
    let leafCursor = 0;
    const xGap = 52;
    const yGap = 62;

    const place = (node: TrieSnapshotNode): NodePos => {
      const placedChildren = node.children.map(place);
      const x =
        placedChildren.length === 0
          ? leafCursor++ * xGap + 36
          : (placedChildren[0].x + placedChildren[placedChildren.length - 1].x) / 2;
      const pos: NodePos = {
        id: node.id,
        char: node.char,
        x,
        y: node.depth * yGap + 32,
        isEnd: node.isEndOfWord,
        word: node.word,
      };
      nodes.push(pos);
      for (const c of placedChildren) edges.push({ from: pos, to: c });
      return pos;
    };

    place(snapshot);
    const maxX = nodes.reduce((m, n) => Math.max(m, n.x), 240);
    const maxY = nodes.reduce((m, n) => Math.max(m, n.y), 140);
    return { nodes, edges, width: maxX + 48, height: maxY + 48 };
  }, [snapshot]);

  return (
    <div className="space-y-6 animate-algo-enter">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl space-y-1">
          <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-50">
            Trie — Username Prefix Tree
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Each edge represents one character of a username. Shared prefixes are stored once,
            enabling autocomplete in time proportional to prefix length L rather than user count.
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
            Live usernames ({directory.length + 1})
          </button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.65fr_1fr] items-start">
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 dark:border-slate-800 dark:bg-[#111827]">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-mono tabular-nums">
              Words: {wordCount} · Nodes: {layout.nodes.length}
            </span>
            <span>Green ring = end of username · Cyan = traversed path</span>
          </div>

          <div className="algo-scroll min-h-[340px] overflow-auto rounded-lg border border-slate-100 bg-[#F8FAFC] p-3 dark:border-slate-800/80 dark:bg-[#0B1020]">
            <svg width={layout.width} height={layout.height} className="mx-auto block">
              {layout.edges.map((edge) => {
                const visited = visitedSet.has(edge.from.id) && visitedSet.has(edge.to.id);
                return (
                  <line
                    key={`${edge.from.id}->${edge.to.id}`}
                    x1={edge.from.x}
                    y1={edge.from.y}
                    x2={edge.to.x}
                    y2={edge.to.y}
                    strokeWidth={visited ? 2.4 : 1.3}
                    className={
                      visited
                        ? 'stroke-cyan-500 dark:stroke-cyan-400'
                        : 'stroke-slate-300 dark:stroke-slate-700'
                    }
                  />
                );
              })}

              {layout.nodes.map((node) => {
                const isActive = activeStep?.nodeId === node.id;
                const isMatched = matchedSet.has(node.id);
                const isVisited = visitedSet.has(node.id);

                let circleClass =
                  'fill-white stroke-slate-300 dark:fill-[#111827] dark:stroke-slate-600';
                let textClass = 'fill-slate-800 dark:fill-slate-100';

                if (isActive) {
                  circleClass = 'fill-indigo-600 stroke-cyan-300';
                  textClass = 'fill-white';
                } else if (isMatched) {
                  circleClass = 'fill-emerald-600 stroke-emerald-300';
                  textClass = 'fill-white';
                } else if (isVisited && node.id !== 'root') {
                  circleClass =
                    'fill-cyan-50 stroke-cyan-500 dark:fill-cyan-950/80 dark:stroke-cyan-400';
                  textClass = 'fill-cyan-900 dark:fill-cyan-100';
                } else if (node.isEnd) {
                  circleClass =
                    'fill-emerald-50 stroke-emerald-500 dark:fill-emerald-950/70 dark:stroke-emerald-400';
                }

                return (
                  <g key={node.id} transform={`translate(${node.x}, ${node.y})`}>
                    <title>{node.word ? `Complete username: @${node.word}` : node.char}</title>
                    <circle
                      r={16}
                      strokeWidth={node.isEnd || isActive ? 2.4 : 1.5}
                      className={`transition-colors duration-150 ${circleClass}`}
                    />
                    <text
                      textAnchor="middle"
                      dy="0.35em"
                      className={`font-mono text-xs font-semibold select-none ${textClass}`}
                    >
                      {node.char}
                    </text>
                    {node.isEnd && (
                      <text
                        y={28}
                        textAnchor="middle"
                        className="font-mono text-[10px] fill-slate-500 dark:fill-slate-400 select-none"
                      >
                        {node.word}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 dark:border-slate-800 dark:bg-[#111827]">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Operations
            </h3>
            <div className="space-y-1">
              <label htmlFor="trie-input" className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Username or prefix
              </label>
              <Input
                id="trie-input"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="e.g. al or amir"
                className="font-mono text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <Button type="button" size="sm" onClick={handleAutocomplete}>
                <Search className="h-3.5 w-3.5" />
                Autocomplete
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleInsert}
                disabled={!input.trim()}
              >
                <Plus className="h-3.5 w-3.5" />
                Insert
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleSearch}
                disabled={!input.trim()}
              >
                Exact search
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleDelete}
                disabled={!input.trim()}
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete
              </Button>
            </div>

            <div className="flex items-center justify-between border-t border-slate-200 pt-3 dark:border-slate-800">
              <Button type="button" size="sm" variant="ghost" onClick={() => loadSource(source)}>
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </Button>
              <Button type="button" size="sm" variant="ghost" onClick={handleClear}>
                Clear all
              </Button>
            </div>
          </div>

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
                : 'Type a prefix like "al" or "a" and click Autocomplete to watch character-by-character traversal.'}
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

            {matches.length > 0 && (
              <div className="border-t border-slate-200 pt-3 dark:border-slate-800">
                <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  Matching usernames ({matches.length})
                </p>
                <p className="mt-1 font-mono text-xs text-indigo-600 dark:text-indigo-400">
                  {matches.map((m) => `@${m}`).join(' · ')}
                </p>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-2 text-xs dark:border-slate-800 dark:bg-[#111827]">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Complexity
            </h3>
            <p className="font-mono text-slate-700 dark:text-slate-300">
              Insert: O(L) · Search: O(L) · Prefix: O(L)
            </p>
            <p className="font-mono text-slate-500 dark:text-slate-400">
              Autocomplete: O(L + K) · Space: O(N × L)
            </p>
            <p className="pt-1 leading-relaxed text-slate-600 dark:text-slate-400">
              Powers instant autocomplete suggestions inside AlgoChat&apos;s Search Users view.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
