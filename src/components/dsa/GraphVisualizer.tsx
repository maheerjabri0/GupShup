import { useEffect, useMemo, useRef, useState } from 'react';
import { Link2, Play, Plus, RotateCcw, SkipForward, Unlink } from 'lucide-react';
import { toast } from 'sonner';
import {
  type GraphTraversalStep,
  type GraphUserNode,
  UserGraph,
} from '../../dsa/graph.ts';
import { SAMPLE_GRAPH_EDGES, SAMPLE_GRAPH_USERS } from '../../dsa/sampleData.ts';
import { api } from '../../lib/api.ts';
import { Button } from '../ui/button.tsx';
import { Input } from '../ui/input.tsx';

function buildSampleGraph(): UserGraph {
  const g = new UserGraph();
  for (const u of SAMPLE_GRAPH_USERS) g.addUser(u.id, u.label);
  for (const [a, b] of SAMPLE_GRAPH_EDGES) g.addConnection(a, b);
  return g;
}

export function GraphVisualizer() {
  const graphRef = useRef<UserGraph>(buildSampleGraph());
  const [source, setSource] = useState<'sample' | 'live'>('sample');
  const [users, setUsers] = useState<GraphUserNode[]>(() => graphRef.current.getUsers());
  const [edges, setEdges] = useState<Array<[string, string]>>(() => graphRef.current.getEdges());

  const [newUser, setNewUser] = useState('');
  const [nodeA, setNodeA] = useState('aisha');
  const [nodeB, setNodeB] = useState('hamza');
  const [mutuals, setMutuals] = useState<string[] | null>(null);

  const [steps, setSteps] = useState<GraphTraversalStep[]>([]);
  const [stepIdx, setStepIdx] = useState(-1);
  const [playing, setPlaying] = useState(false);

  const sync = () => {
    const uList = graphRef.current.getUsers();
    setUsers(uList);
    setEdges(graphRef.current.getEdges());
    if (uList.length > 0 && !uList.some((u) => u.id === nodeA)) setNodeA(uList[0].id);
    if (uList.length > 1 && !uList.some((u) => u.id === nodeB)) setNodeB(uList[1].id);
  };

  const loadSource = async (next: 'sample' | 'live') => {
    setSource(next);
    setSteps([]);
    setStepIdx(-1);
    setPlaying(false);
    setMutuals(null);
    if (next === 'sample') {
      graphRef.current = buildSampleGraph();
      sync();
      setNodeA('aisha');
      setNodeB('hamza');
      return;
    }
    try {
      const payload = await api.getNetworkGraph();
      const g = new UserGraph();
      for (const n of payload.nodes) g.addUser(n.username, n.fullName.split(' ')[0]);
      for (const [u, v] of payload.edges) g.addConnection(u, v);
      graphRef.current = g;
      sync();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not load live graph.');
    }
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

  const startTrace = (trace: GraphTraversalStep[]) => {
    setMutuals(null);
    setSteps(trace);
    setStepIdx(trace.length > 0 ? 0 : -1);
    setPlaying(trace.length > 1);
  };

  const handleAddUser = () => {
    const clean = newUser.trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
    if (!clean) return;
    graphRef.current.addUser(clean, clean.charAt(0).toUpperCase() + clean.slice(1));
    setNewUser('');
    sync();
  };

  const handleAddEdge = () => {
    if (!nodeA || !nodeB || nodeA === nodeB) return;
    graphRef.current.addConnection(nodeA, nodeB);
    sync();
  };

  const handleRemoveEdge = () => {
    if (!nodeA || !nodeB) return;
    graphRef.current.removeConnection(nodeA, nodeB);
    sync();
  };

  const runBfs = () => startTrace(graphRef.current.bfsWithTrace(nodeA).steps);
  const runDfs = () => startTrace(graphRef.current.dfsWithTrace(nodeA).steps);
  const runShortestPath = () => startTrace(graphRef.current.findShortestPath(nodeA, nodeB).steps);
  const runMutuals = () => {
    setSteps([]);
    setStepIdx(-1);
    setPlaying(false);
    setMutuals(graphRef.current.findMutualConnections(nodeA, nodeB));
  };

  // Circular layout centered inside a responsive 560x380 viewBox.
  const positions = useMemo(() => {
    const map = new Map<string, { x: number; y: number }>();
    const cx = 280;
    const cy = 190;
    const radius = users.length <= 1 ? 0 : Math.min(142, 85 + users.length * 8);
    users.forEach((u, i) => {
      const angle = (2 * Math.PI * i) / Math.max(1, users.length) - Math.PI / 2;
      map.set(u.id, {
        x: cx + radius * Math.cos(angle),
        y: cy + radius * Math.sin(angle),
      });
    });
    return map;
  }, [users]);

  const activeStep = stepIdx >= 0 ? steps[stepIdx] : null;
  const visitedSet = new Set(activeStep?.visited ?? []);
  const frontierSet = new Set(activeStep?.frontier ?? []);
  const pathSet = new Set(activeStep?.path ?? []);
  const mutualSet = new Set(mutuals ?? []);

  const isEdgeInPath = (u: string, v: string) => {
    const p = activeStep?.path ?? [];
    for (let i = 0; i < p.length - 1; i += 1) {
      if ((p[i] === u && p[i + 1] === v) || (p[i] === v && p[i + 1] === u)) return true;
    }
    return false;
  };

  const isActiveEdge = (u: string, v: string) => {
    const ae = activeStep?.activeEdge;
    if (!ae) return false;
    return (ae[0] === u && ae[1] === v) || (ae[0] === v && ae[1] === u);
  };

  return (
    <div className="space-y-6 animate-algo-enter">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl space-y-1">
          <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-50">
            Graph — User Connection Network
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Undirected adjacency list where vertices are users and edges are direct messaging links.
            BFS runs on our custom Queue; DFS runs on our custom Stack.
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 dark:border-slate-800 dark:bg-[#111827]">
          <button
            type="button"
            onClick={() => void loadSource('sample')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              source === 'sample'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Lab sample graph
          </button>
          <button
            type="button"
            onClick={() => void loadSource('live')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              source === 'live'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            My real connections
          </button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr] items-start">
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 dark:border-slate-800 dark:bg-[#111827]">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-mono tabular-nums">
              Vertices (V): {users.length} · Edges (E): {edges.length}
            </span>
            <span>Indigo = active · Cyan = visited · Emerald = path / mutual</span>
          </div>

          <div className="rounded-lg border border-slate-100 bg-[#F8FAFC] dark:border-slate-800/80 dark:bg-[#0B1020]">
            <svg viewBox="0 0 560 380" className="h-auto w-full max-h-[400px]">
              {edges.map(([u, v]) => {
                const pu = positions.get(u);
                const pv = positions.get(v);
                if (!pu || !pv) return null;
                const onPath = isEdgeInPath(u, v);
                const active = isActiveEdge(u, v);
                return (
                  <line
                    key={`${u}-${v}`}
                    x1={pu.x}
                    y1={pu.y}
                    x2={pv.x}
                    y2={pv.y}
                    strokeWidth={onPath ? 3.2 : active ? 2.6 : 1.5}
                    className={
                      onPath
                        ? 'stroke-emerald-500'
                        : active
                          ? 'stroke-cyan-500'
                          : 'stroke-slate-300 dark:stroke-slate-700'
                    }
                  />
                );
              })}

              {users.map((user) => {
                const pos = positions.get(user.id);
                if (!pos) return null;
                const isCurrent = activeStep?.currentNode === user.id;
                const onPath = pathSet.has(user.id) || mutualSet.has(user.id);
                const isVisited = visitedSet.has(user.id);
                const isFrontier = frontierSet.has(user.id);

                let fill =
                  'fill-white stroke-slate-300 dark:fill-[#111827] dark:stroke-slate-600';
                let text = 'fill-slate-800 dark:fill-slate-100';

                if (isCurrent) {
                  fill = 'fill-indigo-600 stroke-indigo-300';
                  text = 'fill-white';
                } else if (onPath) {
                  fill = 'fill-emerald-600 stroke-emerald-300';
                  text = 'fill-white';
                } else if (isFrontier) {
                  fill =
                    'fill-amber-50 stroke-amber-500 dark:fill-amber-950/70 dark:stroke-amber-400';
                } else if (isVisited) {
                  fill =
                    'fill-cyan-50 stroke-cyan-500 dark:fill-cyan-950/80 dark:stroke-cyan-400';
                }

                return (
                  <g
                    key={user.id}
                    transform={`translate(${pos.x}, ${pos.y})`}
                    onClick={() => setNodeA(user.id)}
                    className="cursor-pointer"
                  >
                    <circle r={24} strokeWidth={2.2} className={`transition-colors ${fill}`} />
                    <text
                      textAnchor="middle"
                      dy="0.35em"
                      className={`text-[11px] font-medium select-none ${text}`}
                    >
                      {user.label.slice(0, 7)}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Adjacency list readout */}
          <div className="space-y-1.5">
            <h3 className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Adjacency list representation
            </h3>
            <div className="grid gap-1.5 sm:grid-cols-2 font-mono text-[11px]">
              {users.map((u) => {
                const neighbors = graphRef.current.getNeighbors(u.id);
                return (
                  <div
                    key={u.id}
                    className="truncate rounded-md bg-slate-50 px-2.5 py-1.5 text-slate-700 dark:bg-[#0B1020] dark:text-slate-300"
                  >
                    <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                      @{u.id}
                    </span>
                    <span className="text-slate-400"> → </span>
                    <span>
                      {neighbors.length > 0 ? `[${neighbors.join(', ')}]` : '[]'}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 dark:border-slate-800 dark:bg-[#111827]">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Traversals &amp; edits
            </h3>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label htmlFor="g-a" className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  Start / User A
                </label>
                <select
                  id="g-a"
                  value={nodeA}
                  onChange={(e) => setNodeA(e.target.value)}
                  className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-mono dark:border-slate-700 dark:bg-[#0B1020] dark:text-slate-100"
                >
                  {users.map((u) => (
                    <option key={u.id} value={u.id}>
                      @{u.id}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label htmlFor="g-b" className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  Target / User B
                </label>
                <select
                  id="g-b"
                  value={nodeB}
                  onChange={(e) => setNodeB(e.target.value)}
                  className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-mono dark:border-slate-700 dark:bg-[#0B1020] dark:text-slate-100"
                >
                  {users.map((u) => (
                    <option key={u.id} value={u.id}>
                      @{u.id}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <Button type="button" size="sm" onClick={runBfs} disabled={!nodeA}>
                Run BFS
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={runDfs} disabled={!nodeA}>
                Run DFS
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={runShortestPath}
                disabled={!nodeA || !nodeB}
              >
                Shortest path
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={runMutuals}
                disabled={!nodeA || !nodeB}
              >
                Mutual links
              </Button>
            </div>

            <div className="flex gap-2 border-t border-slate-200 pt-3 dark:border-slate-800">
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="flex-1"
                onClick={handleAddEdge}
                disabled={!nodeA || !nodeB || nodeA === nodeB}
              >
                <Link2 className="h-3.5 w-3.5" />
                Connect
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="flex-1"
                onClick={handleRemoveEdge}
                disabled={!nodeA || !nodeB || nodeA === nodeB}
              >
                <Unlink className="h-3.5 w-3.5" />
                Remove
              </Button>
            </div>

            <div className="flex gap-2">
              <Input
                value={newUser}
                onChange={(e) => setNewUser(e.target.value)}
                placeholder="Add user node..."
                className="h-9 font-mono text-xs"
              />
              <Button type="button" size="sm" variant="outline" onClick={handleAddUser}>
                <Plus className="h-3.5 w-3.5" />
                Add
              </Button>
            </div>

            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => void loadSource(source)}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset graph
            </Button>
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
              {mutuals !== null
                ? mutuals.length > 0
                  ? `Mutual connections between @${nodeA} and @${nodeB}: ${mutuals.map((m) => `@${m}`).join(', ')}.`
                  : `@${nodeA} and @${nodeB} share no mutual direct connections.`
                : activeStep
                  ? activeStep.message
                  : 'Select User A and User B, then run BFS, DFS, Shortest path, or Mutual links.'}
            </p>

            {activeStep && (
              <div className="space-y-1 font-mono text-[11px] text-slate-600 dark:text-slate-400">
                <p>
                  {activeStep.algorithm === 'DFS' ? 'Stack' : 'Queue'}: [
                  {activeStep.frontier.join(', ')}]
                </p>
                <p>Visited order: [{activeStep.order.join(' → ')}]</p>
              </div>
            )}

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
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-1.5 text-xs dark:border-slate-800 dark:bg-[#111827]">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Complexity
            </h3>
            <p className="font-mono text-slate-700 dark:text-slate-300">
              BFS: O(V + E) · DFS: O(V + E) · Space: O(V + E)
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
