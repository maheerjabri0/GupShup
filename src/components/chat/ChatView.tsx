import {
  Fragment,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import {
  Check,
  CheckCheck,
  Download,
  FileText,
  Info,
  Loader2,
  Menu,
  Paperclip,
  Reply,
  Search,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { api } from '../../lib/api.ts';
import {
  cn,
  formatDateDivider,
  formatFileSize,
  formatLastSeen,
  formatMessageTime,
  isSafeMediaUrl,
} from '../../lib/utils.ts';
import type { ChatMessage, ConversationSummary, OwnProfile } from '../../types/index.ts';
import { Button } from '../ui/button.tsx';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog.tsx';
import { Input } from '../ui/input.tsx';
import { UserAvatar } from '../ui/user-avatar.tsx';
import { EmojiPicker } from './EmojiPicker.tsx';

interface ChatViewProps {
  profile: OwnProfile;
  conversation: ConversationSummary;
  messages: ChatMessage[];
  messagesLoading: boolean;
  peerIsTyping: boolean;
  showRightPanel: boolean;
  onToggleRightPanel: () => void;
  onOpenMobileMenu: () => void;
  onTypingChange: (isTyping: boolean) => void;
  onMessageSent: (message: ChatMessage) => void;
  onMessageDeleted: (messageId: string) => void;
  onUnblockPeer: (peerId: string) => Promise<void>;
  onEnqueueOutgoing: (preview: string) => void;
}

export function ChatView({
  profile,
  conversation,
  messages,
  messagesLoading,
  peerIsTyping,
  showRightPanel,
  onToggleRightPanel,
  onOpenMobileMenu,
  onTypingChange,
  onMessageSent,
  onMessageDeleted,
  onUnblockPeer,
  onEnqueueOutgoing,
}: ChatViewProps) {
  const { peer } = conversation;
  const [draft, setDraft] = useState('');
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [pendingFilePreview, setPendingFilePreview] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<{ url: string; name: string } | null>(null);

  // In-conversation message search
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<ChatMessage[] | null>(null);
  const [searching, setSearching] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const typingTimerRef = useRef<number | null>(null);
  const isTypingSentRef = useRef(false);

  const isBlocked = Boolean(peer.isBlocked || peer.isBlockedBy);

  // Reset draft attachments and search when switching conversations.
  useEffect(() => {
    setReplyTo(null);
    setPendingFile(null);
    if (pendingFilePreview) URL.revokeObjectURL(pendingFilePreview);
    setPendingFilePreview(null);
    setSearchOpen(false);
    setSearchQuery('');
    setSearchResults(null);
    if (isTypingSentRef.current) {
      isTypingSentRef.current = false;
      onTypingChange(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversation.id]);

  // Auto-scroll to latest message when not actively filtering.
  useEffect(() => {
    if (searchResults === null) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length, peerIsTyping, conversation.id, searchResults]);

  // Debounced server-side message search within this conversation.
  useEffect(() => {
    if (!searchOpen) return;
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setSearchResults(null);
      setSearching(false);
      return;
    }
    let cancelled = false;
    setSearching(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await api.getMessages(conversation.id, trimmed);
        if (!cancelled) setSearchResults(res.messages);
      } catch (err) {
        if (!cancelled) toast.error(err instanceof Error ? err.message : 'Search failed.');
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 300);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [searchOpen, searchQuery, conversation.id]);

  const stopTyping = () => {
    if (typingTimerRef.current) {
      window.clearTimeout(typingTimerRef.current);
      typingTimerRef.current = null;
    }
    if (isTypingSentRef.current) {
      isTypingSentRef.current = false;
      onTypingChange(false);
    }
  };

  const handleDraftChange = (value: string) => {
    setDraft(value);
    if (isBlocked) return;
    if (value.trim().length > 0 && !isTypingSentRef.current) {
      isTypingSentRef.current = true;
      onTypingChange(true);
    }
    if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
    typingTimerRef.current = window.setTimeout(() => {
      stopTyping();
    }, 2400);
  };

  const handleFilePick = (file: File | undefined) => {
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      toast.error('Attachments must be 4 MB or smaller.');
      return;
    }
    if (pendingFilePreview) URL.revokeObjectURL(pendingFilePreview);
    setPendingFile(file);
    if (file.type.startsWith('image/')) {
      setPendingFilePreview(URL.createObjectURL(file));
    } else {
      setPendingFilePreview(null);
    }
  };

  const clearPendingFile = () => {
    setPendingFile(null);
    if (pendingFilePreview) URL.revokeObjectURL(pendingFilePreview);
    setPendingFilePreview(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const submitMessage = async () => {
    const text = draft.trim();
    if ((!text && !pendingFile) || sending || isBlocked) return;

    setSending(true);
    stopTyping();
    onEnqueueOutgoing(text || pendingFile?.name || 'Attachment');

    try {
      let attachmentPayload:
        | {
            attachmentUrl: string;
            attachmentName: string;
            attachmentMime: string;
            attachmentSize: number;
            messageType: 'image' | 'file';
          }
        | undefined;

      if (pendingFile) {
        attachmentPayload = await api.uploadAttachment(conversation.id, pendingFile);
      }

      const { message } = await api.sendMessage(conversation.id, {
        content: text,
        messageType: attachmentPayload?.messageType ?? 'text',
        attachmentUrl: attachmentPayload?.attachmentUrl ?? null,
        attachmentName: attachmentPayload?.attachmentName ?? null,
        attachmentMime: attachmentPayload?.attachmentMime ?? null,
        attachmentSize: attachmentPayload?.attachmentSize ?? null,
        replyToMessageId: replyTo?.id ?? null,
      });

      onMessageSent(message);
      setDraft('');
      setReplyTo(null);
      clearPendingFile();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to send message.');
    } finally {
      setSending(false);
    }
  };

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    void submitMessage();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void submitMessage();
    }
  };

  const handleDelete = async (messageId: string) => {
    setDeletingId(messageId);
    try {
      await api.deleteMessage(messageId);
      onMessageDeleted(messageId);
      if (searchResults) {
        setSearchResults((prev) => (prev ? prev.filter((m) => m.id !== messageId) : null));
      }
      toast.success('Message deleted.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not delete message.');
    } finally {
      setDeletingId(null);
    }
  };

  const displayedMessages = searchResults !== null ? searchResults : messages;

  return (
    <>
      <section className="flex h-full min-w-0 flex-1 flex-col bg-[#F8FAFC] dark:bg-[#0B1020]">
        {/* Chat header */}
        <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 dark:border-slate-800 dark:bg-[#111827]">
          <div className="flex min-w-0 items-center gap-3">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={onOpenMobileMenu}
              aria-label="Open conversations"
              className="lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </Button>
            <button
              type="button"
              onClick={onToggleRightPanel}
              className="flex min-w-0 items-center gap-3 rounded-lg py-1 pr-2 text-left transition-colors hover:bg-slate-100 dark:hover:bg-slate-800/60"
            >
              <UserAvatar
                name={peer.fullName}
                avatarUrl={peer.avatarUrl}
                size="sm"
                showPresence
                isOnline={Boolean(peer.isOnline)}
              />
              <div className="min-w-0">
                <h1 className="truncate font-display text-sm font-semibold text-slate-900 dark:text-slate-50">
                  {peer.fullName}
                </h1>
                <p
                  className={cn(
                    'truncate text-xs',
                    peerIsTyping
                      ? 'font-medium text-cyan-600 dark:text-cyan-400'
                      : peer.isOnline
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-slate-500 dark:text-slate-400',
                  )}
                >
                  {peerIsTyping
                    ? 'Typing...'
                    : peer.isOnline
                      ? 'Online'
                      : formatLastSeen(peer.lastSeen)}
                </p>
              </div>
            </button>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <Button
              type="button"
              variant={searchOpen ? 'secondary' : 'ghost'}
              size="icon-sm"
              onClick={() => {
                setSearchOpen((v) => !v);
                if (searchOpen) {
                  setSearchQuery('');
                  setSearchResults(null);
                }
              }}
              aria-label="Search messages in conversation"
            >
              <Search className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              variant={showRightPanel ? 'secondary' : 'ghost'}
              size="icon-sm"
              onClick={onToggleRightPanel}
              aria-label="Toggle contact details"
            >
              <Info className="h-4 w-4" />
            </Button>
          </div>
        </header>

        {/* Optional in-thread search bar */}
        {searchOpen && (
          <div className="flex items-center gap-2 border-b border-slate-200 bg-white px-4 py-2 dark:border-slate-800 dark:bg-[#111827]">
            <Search className="h-4 w-4 shrink-0 text-slate-400" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search messages or filenames..."
              className="h-8 border-0 bg-transparent px-1 shadow-none focus-visible:ring-0 dark:bg-transparent"
              autoFocus
            />
            {searching && <Loader2 className="h-4 w-4 animate-spin text-slate-400" />}
            {searchResults !== null && !searching && (
              <span className="shrink-0 font-mono text-xs tabular-nums text-slate-500">
                {searchResults.length} match{searchResults.length === 1 ? '' : 'es'}
              </span>
            )}
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => {
                setSearchOpen(false);
                setSearchQuery('');
                setSearchResults(null);
              }}
              aria-label="Close message search"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        )}

        {/* Messages stream */}
        <div className="algo-scroll flex-1 overflow-y-auto px-4 py-5 sm:px-6">
          {messagesLoading ? (
            <div className="mx-auto max-w-3xl space-y-4">
              {[false, true, false, true].map((mine, idx) => (
                <div key={idx} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                  <div
                    className={`h-12 rounded-2xl ${
                      mine
                        ? 'w-52 bg-indigo-500/20'
                        : 'w-64 bg-slate-200 dark:bg-slate-800/80'
                    }`}
                  />
                </div>
              ))}
            </div>
          ) : displayedMessages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center px-4">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                {searchResults !== null
                  ? `No messages matching "${searchQuery}".`
                  : `Start chatting with ${peer.fullName}`}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {searchResults !== null
                  ? 'Try another keyword or clear the search filter.'
                  : 'Messages are saved in PostgreSQL and delivered in real time over WebSockets.'}
              </p>
            </div>
          ) : (
            <div className="mx-auto max-w-3xl space-y-2">
              {displayedMessages.map((msg, idx) => {
                const isMine = msg.senderId === profile.id;
                const prev = displayedMessages[idx - 1];
                const prevDay = prev ? new Date(prev.createdAt).toDateString() : null;
                const currDay = new Date(msg.createdAt).toDateString();
                const showDivider = prevDay !== currDay;

                return (
                  <Fragment key={msg.id}>
                    {showDivider && (
                      <div className="flex items-center justify-center py-3">
                        <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          {formatDateDivider(msg.createdAt)}
                        </span>
                      </div>
                    )}

                    <div
                      className={cn(
                        'group flex items-end gap-2',
                        isMine ? 'justify-end' : 'justify-start',
                      )}
                    >
                      {!isMine && (
                        <div className="w-7 shrink-0">
                          {(!prev || prev.senderId !== msg.senderId || showDivider) && (
                            <UserAvatar
                              name={peer.fullName}
                              avatarUrl={peer.avatarUrl}
                              size="xs"
                            />
                          )}
                        </div>
                      )}

                      {/* Hover actions (left of outgoing bubble) */}
                      {isMine && !isBlocked && (
                        <div className="flex items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                          <button
                            type="button"
                            onClick={() => setReplyTo(msg)}
                            aria-label="Reply to message"
                            className="rounded-md p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                          >
                            <Reply className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDelete(msg.id)}
                            disabled={deletingId === msg.id}
                            aria-label="Delete message"
                            className="rounded-md p-1 text-slate-400 hover:bg-red-100 hover:text-red-600 dark:hover:bg-red-950/60 dark:hover:text-red-400"
                          >
                            {deletingId === msg.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Trash2 className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                      )}

                      <div
                        className={cn(
                          'max-w-[78%] sm:max-w-[68%] rounded-2xl px-3.5 py-2 text-sm leading-relaxed break-words',
                          isMine
                            ? 'rounded-br-sm bg-indigo-600 text-white'
                            : 'rounded-bl-sm border border-slate-200 bg-white text-slate-900 dark:border-slate-800 dark:bg-[#161F33] dark:text-slate-100',
                        )}
                      >
                        {/* Quoted reply preview */}
                        {msg.replyTo && (
                          <div
                            className={cn(
                              'mb-1.5 rounded-lg px-2.5 py-1.5 text-xs',
                              isMine
                                ? 'bg-indigo-700/70 text-indigo-100'
                                : 'bg-slate-100 text-slate-600 dark:bg-[#0B1020]/70 dark:text-slate-300',
                            )}
                          >
                            <p className="font-mono text-[11px] font-medium">
                              @{msg.replyTo.senderUsername}
                            </p>
                            <p className="truncate opacity-90">
                              {msg.replyTo.content ||
                                (msg.replyTo.messageType === 'image'
                                  ? 'Photo'
                                  : msg.replyTo.attachmentName ?? 'Attachment')}
                            </p>
                          </div>
                        )}

                        {/* Image attachment */}
                        {msg.messageType === 'image' && isSafeMediaUrl(msg.attachmentUrl) && (
                          <button
                            type="button"
                            onClick={() =>
                              setLightbox({
                                url: msg.attachmentUrl!,
                                name: msg.attachmentName ?? 'Image',
                              })
                            }
                            className="mb-1.5 block overflow-hidden rounded-lg"
                          >
                            <img
                              src={msg.attachmentUrl!}
                              alt={msg.attachmentName ?? 'Shared image'}
                              referrerPolicy="no-referrer"
                              className="max-h-64 w-auto rounded-lg object-cover"
                            />
                          </button>
                        )}

                        {/* File attachment */}
                        {msg.messageType === 'file' && isSafeMediaUrl(msg.attachmentUrl) && (
                          <a
                            href={msg.attachmentUrl!}
                            download={msg.attachmentName ?? 'attachment'}
                            className={cn(
                              'mb-1.5 flex items-center gap-2.5 rounded-lg px-2.5 py-2 transition-colors',
                              isMine
                                ? 'bg-indigo-700/70 text-white hover:bg-indigo-700'
                                : 'bg-slate-100 text-slate-800 hover:bg-slate-200/80 dark:bg-[#0B1020]/70 dark:text-slate-100',
                            )}
                          >
                            <FileText className="h-4 w-4 shrink-0" />
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-xs font-medium">
                                {msg.attachmentName ?? 'Attachment'}
                              </p>
                              {msg.attachmentSize !== null && (
                                <p className="font-mono text-[10px] tabular-nums opacity-80">
                                  {formatFileSize(msg.attachmentSize)}
                                </p>
                              )}
                            </div>
                            <Download className="h-3.5 w-3.5 shrink-0 opacity-85" />
                          </a>
                        )}

                        {msg.content && <p className="whitespace-pre-wrap">{msg.content}</p>}

                        {/* Timestamp + read receipt */}
                        <div
                          className={cn(
                            'mt-1 flex items-center justify-end gap-1 font-mono text-[10px] tabular-nums',
                            isMine ? 'text-indigo-100/85' : 'text-slate-400 dark:text-slate-500',
                          )}
                        >
                          <span>{formatMessageTime(msg.createdAt)}</span>
                          {isMine &&
                            (msg.readAt ? (
                              <CheckCheck
                                className="h-3.5 w-3.5 text-cyan-300"
                                aria-label="Read"
                              />
                            ) : (
                              <Check className="h-3.5 w-3.5 opacity-80" aria-label="Sent" />
                            ))}
                        </div>
                      </div>

                      {/* Hover reply action (right of incoming bubble) */}
                      {!isMine && !isBlocked && (
                        <button
                          type="button"
                          onClick={() => setReplyTo(msg)}
                          aria-label="Reply to message"
                          className="rounded-md p-1 text-slate-400 opacity-0 transition-opacity hover:bg-slate-200/70 hover:text-slate-700 group-hover:opacity-100 focus:opacity-100 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                        >
                          <Reply className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </Fragment>
                );
              })}

              {peerIsTyping && (
                <div className="flex items-center gap-2 pt-1 pl-9 text-xs text-cyan-600 dark:text-cyan-400">
                  <span>{peer.fullName.split(' ')[0]} is typing...</span>
                </div>
              )}
              <div ref={bottomRef} />
            </div>
          )}
        </div>

        {/* Composer or blocked notice */}
        <footer className="shrink-0 border-t border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-[#111827]">
          {isBlocked ? (
            <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 rounded-lg bg-slate-100 px-4 py-2.5 text-sm text-slate-700 dark:bg-[#0B1020] dark:text-slate-300">
              <span>
                {peer.isBlocked
                  ? `You blocked @${peer.username}. Unblock to resume messaging.`
                  : 'You cannot send messages to this account.'}
              </span>
              {peer.isBlocked && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void onUnblockPeer(peer.id)}
                >
                  Unblock
                </Button>
              )}
            </div>
          ) : (
            <div className="mx-auto max-w-3xl space-y-2">
              {/* Reply preview strip */}
              {replyTo && (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs dark:border-slate-800 dark:bg-[#0B1020]">
                  <div className="min-w-0">
                    <span className="font-medium text-indigo-600 dark:text-indigo-400">
                      Replying to @{replyTo.senderId === profile.id ? profile.username : peer.username}
                    </span>
                    <p className="truncate text-slate-600 dark:text-slate-400">
                      {replyTo.content ||
                        (replyTo.messageType === 'image'
                          ? 'Photo'
                          : replyTo.attachmentName ?? 'Attachment')}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => setReplyTo(null)}
                    aria-label="Cancel reply"
                  >
                    <X className="h-3.5 w-3.5" />
                  </Button>
                </div>
              )}

              {/* Staged attachment strip */}
              {pendingFile && (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs dark:border-slate-800 dark:bg-[#0B1020]">
                  <div className="flex min-w-0 items-center gap-2.5">
                    {pendingFilePreview ? (
                      <img
                        src={pendingFilePreview}
                        alt="Attachment preview"
                        className="h-9 w-9 rounded object-cover"
                      />
                    ) : (
                      <FileText className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
                    )}
                    <div className="min-w-0">
                      <p className="truncate font-medium text-slate-800 dark:text-slate-200">
                        {pendingFile.name}
                      </p>
                      <p className="font-mono text-[10px] tabular-nums text-slate-500">
                        {formatFileSize(pendingFile.size)}
                      </p>
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={clearPendingFile}
                    aria-label="Remove attachment"
                  >
                    <X className="h-3.5 w-3.5" />
                  </Button>
                </div>
              )}

              <form onSubmit={handleFormSubmit} className="flex items-end gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif,.pdf,.txt,.md,.csv,.json,.zip,.docx"
                  className="hidden"
                  onChange={(e) => handleFilePick(e.target.files?.[0])}
                />
                <div className="flex items-center shrink-0 pb-0.5">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={sending}
                    aria-label="Attach image or file"
                    className="text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                  >
                    <Paperclip className="h-[18px] w-[18px]" />
                  </Button>
                  <EmojiPicker
                    disabled={sending}
                    onSelect={(emoji) => handleDraftChange(`${draft}${emoji}`)}
                  />
                </div>

                <textarea
                  rows={1}
                  value={draft}
                  onChange={(e) => handleDraftChange(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder={`Message ${peer.fullName}...`}
                  disabled={sending}
                  maxLength={4000}
                  className="algo-scroll max-h-32 min-h-[42px] flex-1 resize-none rounded-xl border border-slate-300 bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 dark:border-slate-700 dark:bg-[#0B1020] dark:text-slate-50 dark:placeholder:text-slate-500"
                />

                <Button
                  type="submit"
                  size="icon"
                  disabled={sending || (!draft.trim() && !pendingFile)}
                  aria-label="Send message"
                  className="h-[42px] w-[42px] shrink-0 rounded-xl"
                >
                  {sending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                </Button>
              </form>
            </div>
          )}
        </footer>
      </section>

      {/* Lightbox dialog */}
      <Dialog open={Boolean(lightbox)} onOpenChange={(open) => !open && setLightbox(null)}>
        <DialogContent className="max-w-3xl p-4">
          <DialogHeader>
            <DialogTitle className="truncate pr-8 text-sm">{lightbox?.name}</DialogTitle>
          </DialogHeader>
          {lightbox && isSafeMediaUrl(lightbox.url) && (
            <img
              src={lightbox.url}
              alt={lightbox.name}
              referrerPolicy="no-referrer"
              className="max-h-[75vh] w-full rounded-lg object-contain bg-slate-950"
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
