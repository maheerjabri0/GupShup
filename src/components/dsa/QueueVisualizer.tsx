import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Eye, Pause, Play, Plus, RotateCcw } from 'lucide-react';
import { Queue } from '../../dsa/queue.ts';
import { SAMPLE_QUEUE_MESSAGES } from '../../dsa/sampleData.ts';
import { formatMessageTime } from '../../lib/utils.ts';
import type { QueuedMessageEvent } from '../../types/index.ts';
import { Button } from '../ui/button.tsx';
import { Input } from '../ui/input.tsx';

interface QueueItem {
  id: number;
  sender: string;
  text: string;
  enqueuedAt: string;
}

interface QueueVisualizerProps {
  liveQueueSnapshot: QueuedMessageEvent[];
  processedQueueLog: QueuedMessageEvent[];
  onDequeueLiveEvent: () => QueuedMessageEvent | undefined;
}

export function QueueVisualizer({
  liveQueueSnapshot,
  processedQueueLog,
  onDequeueLiveEvent,
}: QueueVisualizerProps) {
  const nextIdRef = useRef(1);
  const queueRef = useRef(new Queue<QueueItem>());
  const [mode, setMode] = useState<'sample' | 'live'>('sample');
  const [items, setItems] = useState<QueueItem[]>([]);
  const [processed, setProcessed] = useState<QueueItem[]>([]);
  const [senderInput, setSenderInput] = useState('@student');
  const [textInput, setTextInput] = useState('');
  const [statusMessage, setStatusMessage] = useState(
    'Messages enter at the tail (rear) and leave from the head (front) in strict FIFO order.',
  );
  const [highlightFront, setHighlightFront] = useState(false);
  const [autoDraining, setAutoDraining] = useState(false);

  const resetSample = () => {
    setAutoDraining(false);
    const q = new Queue<QueueItem>();
    nextIdRef.current = 1;
    const now = new Date().toISOString();
    for (const msg of SAMPLE_QUEUE_MESSAGES) {
      q.enqueue({ id: nextIdRef.current++, sender: msg.sender, text: msg.text, enqueuedAt: now });
    }
    queueRef.current = q;
    setItems(q.toArray());
    setProcessed([]);
    setHighlightFront(false);
    setStatusMessage('Initialized linked-list FIFO queue with 3 sample message packets.');
  };

  useEffect(() => {
    resetSample();
  }, []);

  useEffect(() => {
    if (!autoDraining || mode !== 'sample') return;
    if (queueRef.current.isEmpty()) {
      setAutoDraining(false);
      setStatusMessage('Queue is empty. Auto-processing paused.');
      return;
    }
    const timer = window.setTimeout(() => {
      handleDequeue();
    }, 850);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoDraining, items.length, mode]);

  const handleEnqueue = () => {
    const text = textInput.trim();
    if (!text) return;
    const entry: QueueItem = {
      id: nextIdRef.current++,
      sender: senderInput.trim() || '@user',
      text,
      enqueuedAt: new Date().toISOString(),
    };
    queueRef.current.enqueue(entry);
    setItems(queueRef.current.toArray());
    setTextInput('');
    setHighlightFront(false);
    setStatusMessage(
      `Enqueued packet #${entry.id} at tail pointer in O(1). Queue size is now ${queueRef.current.size}.`,
    );
  };

  const handleDequeue = () => {
    if (mode === 'live') {
      const removed = onDequeueLiveEvent();
      setStatusMessage(
        removed
          ? `Processed live ${removed.direction} event: "${removed.preview}".`
          : 'Live message queue is currently empty. Send or receive a chat message to observe it here.',
      );
      return;
    }
    const removed = queueRef.current.dequeue();
    setHighlightFront(false);
    if (!removed) {
      setStatusMessage('Queue is empty (isEmpty() === true). Nothing to dequeue.');
      return;
    }
    setItems(queueRef.current.toArray());
    setProcessed((prev) => [removed, ...prev].slice(0, 8));
    setStatusMessage(
      `Dequeued packet #${removed.id} ("${removed.text}") by advancing head = head.next in O(1).`,
    );
  };

  const handlePeek = () => {
    if (mode === 'live') {
      const front = liveQueueSnapshot[0];
      setStatusMessage(
        front ? `Peek front: ${front.label} — "${front.preview}".` : 'Live queue is empty.',
      );
      return;
    }
    const front = queueRef.current.peek();
    if (!front) {
      setStatusMessage('Queue is empty. peek() returned undefined.');
      return;
    }
    setHighlightFront(true);
    setStatusMessage(`peek() inspected head packet #${front.id} without removing it (O(1)).`);
  };

  const visibleItems =
    mode === 'sample'
      ? items.map((it) => ({
          id: String(it.id),
          badge: `#${it.id}`,
          sender: it.sender,
          text: it.text,
          time: it.enqueuedAt,
        }))
      : liveQueueSnapshot.map((ev, idx) => ({
          id: ev.id,
          badge: ev.direction,
          sender: ev.label,
          text: `${idx + 1}. ${ev.preview}`,
          time: ev.timestamp,
        }));

  const visibleProcessed =
    mode === 'sample'
      ? processed.map((p) => ({ id: String(p.id), label: `${p.sender} (#${p.id})`, text: p.text }))
      : processedQueueLog.map((p) => ({
          id: p.id,
          label: `${p.label} · ${p.direction}`,
          text: p.preview,
        }));

  return (
    <div className="space-y-6 animate-algo-enter">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl space-y-1">
          <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-50">
            Queue — FIFO Message Processing
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Implemented with a singly linked list using explicit head and tail pointers instead of{' '}
            <code className="font-mono text-xs">Array.shift()</code>, guaranteeing O(1) enqueue and
            O(1) dequeue.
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
            Live message stream ({liveQueueSnapshot.length})
          </button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr] items-start">
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-5 dark:border-slate-800 dark:bg-[#111827]">
          <div className="flex items-center justify-between text-xs font-mono text-slate-500 dark:text-slate-400">
            <span>← Dequeue (HEAD / Front)</span>
            <span className="tabular-nums">Size: {visibleItems.length}</span>
            <span>Enqueue (TAIL / Rear) ←</span>
          </div>

          <div className="algo-scroll flex min-h-[180px] items-center gap-3 overflow-x-auto rounded-lg border border-slate-200 bg-[#F8FAFC] px-5 py-6 dark:border-slate-800 dark:bg-[#0B1020]">
            {visibleItems.length === 0 ? (
              <p className="mx-auto font-mono text-xs text-slate-400 dark:text-slate-500">
                head → null ← tail (queue is empty)
              </p>
            ) : (
              visibleItems.map((item, idx) => {
                const isFront = idx === 0;
                const isRear = idx === visibleItems.length - 1;
                return (
                  <div key={item.id} className="flex items-center gap-3 shrink-0 animate-algo-enter">
                    <div
                      className={`w-48 rounded-xl border p-3.5 transition-colors ${
                        isFront && highlightFront
                          ? 'border-cyan-500 bg-cyan-50 dark:bg-cyan-950/60'
                          : isFront
                            ? 'border-indigo-500 bg-white dark:bg-[#111827]'
                            : 'border-slate-200 bg-white dark:border-slate-700/80 dark:bg-[#111827]'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[10px] font-mono">
                        <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                          {isFront && isRear
                            ? 'HEAD / TAIL'
                            : isFront
                              ? 'HEAD'
                              : isRear
                                ? 'TAIL'
                                : `NODE ${idx}`}
                        </span>
                        <span className="text-slate-400">{item.badge}</span>
                      </div>
                      <p className="mt-1.5 truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {item.sender}
                      </p>
                      <p className="mt-0.5 line-clamp-2 text-xs text-slate-600 dark:text-slate-400">
                        {item.text}
                      </p>
                      <p className="mt-2 font-mono text-[10px] tabular-nums text-slate-400">
                        {formatMessageTime(item.time)}
                      </p>
                    </div>
                    {!isRear ? (
                      <ArrowRight className="h-4 w-4 shrink-0 text-slate-400" />
                    ) : (
                      <span className="font-mono text-xs text-slate-400 dark:text-slate-600">
                        → null
                      </span>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Processed log */}
          <div className="space-y-2">
            <h3 className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Recently dequeued (FIFO output)
            </h3>
            {visibleProcessed.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No items dequeued yet.
              </p>
            ) : (
              <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200 text-xs dark:divide-slate-800 dark:border-slate-800">
                {visibleProcessed.map((entry) => (
                  <li
                    key={entry.id}
                    className="flex items-center justify-between gap-3 px-3 py-2 text-slate-700 dark:text-slate-300"
                  >
                    <span className="truncate font-medium">{entry.label}</span>
                    <span className="truncate text-slate-500 dark:text-slate-400">
                      {entry.text}
                    </span>
                  </li>
                ))}
              </ul>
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
                    <label htmlFor="q-sender" className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      Sender label
                    </label>
                    <Input
                      id="q-sender"
                      value={senderInput}
                      onChange={(e) => setSenderInput(e.target.value)}
                      className="font-mono text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="q-text" className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      Message payload
                    </label>
                    <Input
                      id="q-text"
                      value={textInput}
                      onChange={(e) => setTextInput(e.target.value)}
                      placeholder="e.g. Send attachment receipt"
                      className="text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <Button type="button" size="sm" onClick={handleEnqueue} disabled={!textInput.trim()}>
                    <Plus className="h-3.5 w-3.5" />
                    Enqueue
                  </Button>
                  <Button type="button" size="sm" variant="outline" onClick={handleDequeue}>
                    Dequeue
                  </Button>
                  <Button type="button" size="sm" variant="outline" onClick={handlePeek}>
                    <Eye className="h-3.5 w-3.5" />
                    Peek
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setAutoDraining((v) => !v)}
                  >
                    {autoDraining ? (
                      <>
                        <Pause className="h-3.5 w-3.5" /> Pause
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5" /> Process all
                      </>
                    )}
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
                  Every message you send or receive in AlgoChat is enqueued into this real FIFO
                  queue and drained automatically in arrival order.
                </p>
                <div className="flex gap-2">
                  <Button type="button" size="sm" variant="outline" onClick={handleDequeue}>
                    Dequeue next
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
              Enqueue: O(1) · Dequeue: O(1) · Peek: O(1)
            </p>
            <p className="font-mono text-slate-500 dark:text-slate-400">Space: O(n)</p>
          </div>
        </div>
      </div>
    </div>
  );
}
