import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Eye, RotateCcw, Undo2 } from 'lucide-react';
import { SAMPLE_STACK_ACTIONS } from '../../dsa/sampleData.ts';
import { Stack } from '../../dsa/stack.ts';
import type { NavigationHistoryEntry } from '../../types/index.ts';
import { Button } from '../ui/button.tsx';
import { Input } from '../ui/input.tsx';

interface StackFrame {
  id: number;
  action: string;
  detail: string;
}

interface StackVisualizerProps {
  navHistory: NavigationHistoryEntry[];
  onPopNavigation: () => void;
}

export function StackVisualizer({ navHistory, onPopNavigation }: StackVisualizerProps) {
  const idRef = useRef(1);
  const stackRef = useRef(new Stack<StackFrame>());
  const [mode, setMode] = useState<'sample' | 'live'>('sample');
  const [frames, setFrames] = useState<StackFrame[]>([]);
  const [actionInput, setActionInput] = useState('Navigate');
  const [detailInput, setDetailInput] = useState('');
  const [peekHighlight, setPeekHighlight] = useState(false);
  const [statusMessage, setStatusMessage] = useState(
    'The most recently pushed item sits at TOP and is popped first (LIFO).',
  );

  const resetSample = () => {
    const s = new Stack<StackFrame>();
    idRef.current = 1;
    for (const item of SAMPLE_STACK_ACTIONS) {
      s.push({ id: idRef.current++, action: item.action, detail: item.detail });
    }
    stackRef.current = s;
    setFrames(s.toArray());
    setPeekHighlight(false);
    setStatusMessage('Initialized LIFO stack with 3 sample history frames.');
  };

  useEffect(() => {
    resetSample();
  }, []);

  const handlePush = () => {
    const detail = detailInput.trim();
    if (!detail) return;
    const frame: StackFrame = {
      id: idRef.current++,
      action: actionInput.trim() || 'Action',
      detail,
    };
    stackRef.current.push(frame);
    setFrames(stackRef.current.toArray());
    setDetailInput('');
    setPeekHighlight(false);
    setStatusMessage(
      `Pushed "${frame.action}: ${frame.detail}" onto TOP in O(1). Height is now ${stackRef.current.size}.`,
    );
  };

  const handlePop = () => {
    if (mode === 'live') {
      if (navHistory.length === 0) {
        setStatusMessage('Live navigation stack is empty.');
        return;
      }
      onPopNavigation();
      return;
    }
    const popped = stackRef.current.pop();
    setPeekHighlight(false);
    if (!popped) {
      setStatusMessage('Stack underflow prevented (isEmpty() === true).');
      return;
    }
    setFrames(stackRef.current.toArray());
    setStatusMessage(
      `Popped "${popped.action}: ${popped.detail}" from TOP in O(1).`,
    );
  };

  const handlePeek = () => {
    const top = mode === 'sample' ? stackRef.current.peek() : navHistory[0];
    if (!top) {
      setStatusMessage('Stack is empty. peek() returned undefined.');
      return;
    }
    setPeekHighlight(true);
    setStatusMessage(
      'action' in top
        ? `peek() returned TOP frame: "${top.action} — ${top.detail}" (O(1)).`
        : `peek() returned TOP route: "${top.label}" (O(1)).`,
    );
  };

  const visibleFrames =
    mode === 'sample'
      ? frames.map((f) => ({ id: String(f.id), tag: f.action, detail: f.detail }))
      : navHistory.map((h) => ({ id: h.id, tag: 'Route', detail: h.label }));

  return (
    <div className="space-y-6 animate-algo-enter">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl space-y-1">
          <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-50">
            Stack — LIFO Undo &amp; Navigation History
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Last-In, First-Out stack backed by a singly linked list with a{' '}
            <code className="font-mono text-xs">top</code> pointer. Powers the sidebar&apos;s Back
            navigation button and iterative DFS traversal.
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 dark:border-slate-800 dark:bg-[#111827]">
          <button
            type="button"
            onClick={() => setMode('sample')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              mode === 'sample'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Interactive sandbox
          </button>
          <button
            type="button"
            onClick={() => setMode('live')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              mode === 'live'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Live navigation stack ({navHistory.length})
          </button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr] items-start">
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 dark:border-slate-800 dark:bg-[#111827]">
          <div className="flex items-center justify-between font-mono text-xs text-slate-500 dark:text-slate-400">
            <span>TOP (Push / Pop end)</span>
            <span className="tabular-nums">Height: {visibleFrames.length}</span>
          </div>

          <div className="mx-auto flex min-h-[300px] max-w-md flex-col justify-end gap-2 rounded-b-xl border-x-2 border-b-2 border-slate-300 bg-[#F8FAFC] p-4 dark:border-slate-700 dark:bg-[#0B1020]">
            {visibleFrames.length === 0 ? (
              <p className="my-auto text-center font-mono text-xs text-slate-400 dark:text-slate-500">
                top → null (stack is empty)
              </p>
            ) : (
              visibleFrames.map((frame, idx) => {
                const isTop = idx === 0;
                return (
                  <div
                    key={frame.id}
                    className={`flex items-center justify-between gap-3 rounded-lg border px-4 py-3 transition-colors animate-algo-enter ${
                      isTop && peekHighlight
                        ? 'border-cyan-500 bg-cyan-50 dark:bg-cyan-950/60'
                        : isTop
                          ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-500/15'
                          : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111827]'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {frame.tag}
                      </p>
                      <p className="truncate text-xs text-slate-600 dark:text-slate-400">
                        {frame.detail}
                      </p>
                    </div>
                    <span className="shrink-0 font-mono text-[10px] font-semibold text-indigo-600 dark:text-indigo-400">
                      {isTop ? '← TOP' : `#${visibleFrames.length - idx}`}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 dark:border-slate-800 dark:bg-[#111827]">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Controls
            </h3>

            {mode === 'sample' ? (
              <>
                <div className="space-y-2.5">
                  <div className="space-y-1">
                    <label htmlFor="st-action" className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      Action type
                    </label>
                    <Input
                      id="st-action"
                      value={actionInput}
                      onChange={(e) => setActionInput(e.target.value)}
                      placeholder="Navigate, Edit, Reply..."
                      className="text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="st-detail" className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      Description
                    </label>
                    <Input
                      id="st-detail"
                      value={detailInput}
                      onChange={(e) => setDetailInput(e.target.value)}
                      placeholder="e.g. Opened chat with @aisha"
                      className="text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <Button type="button" size="sm" onClick={handlePush} disabled={!detailInput.trim()}>
                    <ArrowDown className="h-3.5 w-3.5" />
                    Push
                  </Button>
                  <Button type="button" size="sm" variant="outline" onClick={handlePop}>
                    <ArrowUp className="h-3.5 w-3.5" />
                    Pop
                  </Button>
                  <Button type="button" size="sm" variant="outline" onClick={handlePeek}>
                    <Eye className="h-3.5 w-3.5" />
                    Peek
                  </Button>
                </div>

                <Button type="button" size="sm" variant="ghost" onClick={resetSample}>
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset
                </Button>
              </>
            ) : (
              <div className="space-y-3">
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  Every time you switch between chats, Search Users, Settings, or DSA Lab tabs, the
                  previous route is pushed onto this live Stack.
                </p>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={navHistory.length === 0}
                    onClick={handlePop}
                  >
                    <Undo2 className="h-3.5 w-3.5" />
                    Pop &amp; go back
                  </Button>
                  <Button type="button" size="sm" variant="outline" onClick={handlePeek}>
                    Peek
                  </Button>
                </div>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-2 text-xs dark:border-slate-800 dark:bg-[#111827]">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Status &amp; complexity
            </h3>
            <p className="rounded-lg bg-slate-50 p-3 leading-relaxed text-slate-700 dark:bg-[#0B1020] dark:text-slate-300">
              {statusMessage}
            </p>
            <p className="pt-1 font-mono text-slate-700 dark:text-slate-300">
              Push: O(1) · Pop: O(1) · Peek: O(1)
            </p>
            <p className="font-mono text-slate-500 dark:text-slate-400">Space: O(n)</p>
          </div>
        </div>
      </div>
    </div>
  );
}
