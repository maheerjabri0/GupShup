import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Toaster, toast } from 'sonner';
import { AuthPage } from './components/auth/AuthPage.tsx';
import { CompleteProfilePage } from './components/auth/CompleteProfilePage.tsx';
import { ChatView } from './components/chat/ChatView.tsx';
import { WelcomeView } from './components/chat/WelcomeView.tsx';
import { DsaLabLayout } from './components/dsa/DsaLabLayout.tsx';
import { RightProfilePanel } from './components/layout/RightProfilePanel.tsx';
import { Sidebar } from './components/layout/Sidebar.tsx';
import { ProjectInfoView } from './components/project/ProjectInfoView.tsx';
import { UserSearchView } from './components/search/UserSearchView.tsx';
import { SettingsView } from './components/settings/SettingsView.tsx';
import { AuthProvider, useAuth } from './hooks/useAuth.tsx';
import { useMessagingDsa } from './hooks/useMessagingDsa.ts';
import { useRealtime } from './hooks/useRealtime.ts';
import { ThemeProvider, useTheme } from './hooks/useTheme.tsx';
import { api } from './lib/api.ts';
import type {
  AppRoute,
  ChatMessage,
  ConversationSummary,
  DsaLabTab,
  OwnProfile,
  PublicProfile,
  SharedMediaItem,
  SortingAlgorithmKey,
  WsServerEvent,
} from './types/index.ts';

function routeLabel(route: AppRoute, conversations: ConversationSummary[]): string {
  switch (route.section) {
    case 'chats': {
      if (!route.conversationId) return 'Chats';
      const conv = conversations.find((c) => c.id === route.conversationId);
      return conv ? `Chat with @${conv.peer.username}` : 'Chat';
    }
    case 'search':
      return 'Search users';
    case 'dsa':
      return `DSA Lab: ${route.tab}`;
    case 'settings':
      return 'Settings';
    case 'project':
      return 'Project info';
  }
}

function routesEqual(a: AppRoute, b: AppRoute): boolean {
  if (a.section !== b.section) return false;
  if (a.section === 'chats' && b.section === 'chats') {
    return (a.conversationId ?? null) === (b.conversationId ?? null);
  }
  if (a.section === 'dsa' && b.section === 'dsa') {
    return a.tab === b.tab;
  }
  return true;
}

function AuthenticatedWorkspace({ profile }: { profile: OwnProfile }) {
  const { setProfile, logout } = useAuth();
  const [route, setRoute] = useState<AppRoute>({ section: 'chats', conversationId: null });
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [showRightPanel, setShowRightPanel] = useState(true);
  const [mobileRightPanelOpen, setMobileRightPanelOpen] = useState(false);
  const [sortAlgorithm, setSortAlgorithm] = useState<SortingAlgorithmKey>('merge');

  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [conversationsLoading, setConversationsLoading] = useState(true);
  const [directory, setDirectory] = useState<PublicProfile[]>([]);

  const [messagesByConv, setMessagesByConv] = useState<Record<string, ChatMessage[]>>({});
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [sharedMedia, setSharedMedia] = useState<SharedMediaItem[]>([]);
  const [mediaLoading, setMediaLoading] = useState(false);
  const [typingByConv, setTypingByConv] = useState<Record<string, boolean>>({});

  const typingTimersRef = useRef<Map<string, number>>(new Map());
  const activeRouteRef = useRef(route);
  activeRouteRef.current = route;
  const messagesByConvRef = useRef(messagesByConv);
  messagesByConvRef.current = messagesByConv;

  const activeConversationId = route.section === 'chats' ? (route.conversationId ?? null) : null;

  const loadConversations = useCallback(async (showLoader = false) => {
    if (showLoader) setConversationsLoading(true);
    try {
      const res = await api.getConversations();
      setConversations(res.conversations);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load conversations.');
    } finally {
      if (showLoader) setConversationsLoading(false);
    }
  }, []);

  const loadDirectory = useCallback(async () => {
    try {
      const res = await api.getDirectory();
      setDirectory(res.users);
    } catch {
      // Non-fatal; search endpoint still queries PostgreSQL directly.
    }
  }, []);

  const loadMessages = useCallback(async (conversationId: string) => {
    setMessagesLoading(true);
    try {
      const res = await api.getMessages(conversationId);
      setMessagesByConv((prev) => ({ ...prev, [conversationId]: res.messages }));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load messages.');
    } finally {
      setMessagesLoading(false);
    }
  }, []);

  const loadSharedMedia = useCallback(async (conversationId: string) => {
    setMediaLoading(true);
    try {
      const res = await api.getSharedMedia(conversationId);
      setSharedMedia(res.media);
    } catch {
      setSharedMedia([]);
    } finally {
      setMediaLoading(false);
    }
  }, []);

  // Initial load on sign-in
  useEffect(() => {
    void loadConversations(true);
    void loadDirectory();
  }, [loadConversations, loadDirectory]);

  // Load thread messages, shared media, and send read receipt whenever a chat opens
  useEffect(() => {
    if (!activeConversationId) {
      setSharedMedia([]);
      return;
    }
    void loadMessages(activeConversationId);
    void loadSharedMedia(activeConversationId);
    void api
      .markRead(activeConversationId)
      .then(() => {
        setConversations((prev) =>
          prev.map((c) => (c.id === activeConversationId ? { ...c, unreadCount: 0 } : c)),
        );
      })
      .catch(() => undefined);
  }, [activeConversationId, loadMessages, loadSharedMedia]);

  // Idempotent helper to append/merge a message into local thread cache & sidebar
  const upsertMessage = useCallback(
    (msg: ChatMessage) => {
      setMessagesByConv((prev) => {
        const list = prev[msg.conversationId];
        if (!list) return prev;
        if (list.some((m) => m.id === msg.id)) return prev;
        return { ...prev, [msg.conversationId]: [...list, msg] };
      });

      const isViewing =
        activeRouteRef.current.section === 'chats' &&
        activeRouteRef.current.conversationId === msg.conversationId;
      const isIncoming = msg.senderId !== profile.id;

      let foundConversation = false;
      setConversations((prev) =>
        prev.map((conv) => {
          if (conv.id !== msg.conversationId) return conv;
          foundConversation = true;
          const alreadyLatest = conv.lastMessage?.id === msg.id;
          return {
            ...conv,
            updatedAt: msg.createdAt,
            lastMessage: {
              id: msg.id,
              senderId: msg.senderId,
              content: msg.content,
              messageType: msg.messageType,
              attachmentName: msg.attachmentName,
              createdAt: msg.createdAt,
              readAt: isViewing && isIncoming ? new Date().toISOString() : msg.readAt,
            },
            unreadCount:
              isIncoming && !isViewing && !alreadyLatest ? conv.unreadCount + 1 : conv.unreadCount,
          };
        }),
      );

      if (!foundConversation) {
        void loadConversations(false);
      }
      if (isViewing && (msg.messageType === 'image' || msg.messageType === 'file')) {
        void loadSharedMedia(msg.conversationId);
      }
    },
    [profile.id, loadConversations, loadSharedMedia],
  );

  // Live DSA hook wired directly to real users, conversations, FIFO queue, and LIFO stack
  const dsa = useMessagingDsa(directory, conversations, sortAlgorithm);
  const enqueueRef = useRef(dsa.enqueueLiveEvent);
  enqueueRef.current = dsa.enqueueLiveEvent;

  const navigate = useCallback(
    (next: AppRoute, _label?: string) => {
      setRoute((prev) => {
        if (!routesEqual(prev, next)) {
          dsa.pushNavigation(routeLabel(prev, conversations), prev);
        }
        return next;
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [conversations, dsa.pushNavigation],
  );

  const handlePopNavigation = useCallback(() => {
    const previous = dsa.popNavigation();
    if (previous) {
      setRoute(previous.route);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dsa.popNavigation]);

  // Real-time WebSocket event handler
  const handleWsEvent = useCallback(
    (event: WsServerEvent) => {
      switch (event.type) {
        case 'message:new': {
          const { message, sender } = event;
          upsertMessage(message);

          const isViewing =
            activeRouteRef.current.section === 'chats' &&
            activeRouteRef.current.conversationId === message.conversationId;

          if (message.senderId !== profile.id) {
            const preview =
              message.content ||
              (message.messageType === 'image' ? 'Sent a photo' : message.attachmentName ?? 'Sent a file');
            enqueueRef.current({
              direction: 'incoming',
              conversationId: message.conversationId,
              label: `@${sender.username}`,
              preview,
            });
            if (isViewing) {
              void api.markRead(message.conversationId).catch(() => undefined);
            } else {
              toast(sender.fullName, {
                description: preview.slice(0, 90),
                action: {
                  label: 'Open',
                  onClick: () =>
                    navigate(
                      { section: 'chats', conversationId: message.conversationId },
                      `Chat with @${sender.username}`,
                    ),
                },
              });
            }
          }
          break;
        }
        case 'message:read': {
          const idSet = new Set(event.messageIds);
          setMessagesByConv((prev) => {
            const list = prev[event.conversationId];
            if (!list) return prev;
            return {
              ...prev,
              [event.conversationId]: list.map((m) =>
                idSet.has(m.id) ? { ...m, readAt: event.readAt } : m,
              ),
            };
          });
          setConversations((prev) =>
            prev.map((c) => {
              if (c.id !== event.conversationId) return c;
              if (c.lastMessage && idSet.has(c.lastMessage.id)) {
                return { ...c, lastMessage: { ...c.lastMessage, readAt: event.readAt } };
              }
              return c;
            }),
          );
          break;
        }
        case 'message:deleted': {
          setMessagesByConv((prev) => {
            const list = prev[event.conversationId];
            if (!list) return prev;
            return {
              ...prev,
              [event.conversationId]: list.filter((m) => m.id !== event.messageId),
            };
          });
          void loadConversations(false);
          if (
            activeRouteRef.current.section === 'chats' &&
            activeRouteRef.current.conversationId === event.conversationId
          ) {
            void loadSharedMedia(event.conversationId);
          }
          break;
        }
        case 'typing:update': {
          if (event.userId === profile.id) return;
          setTypingByConv((prev) => ({ ...prev, [event.conversationId]: event.isTyping }));
          const existingTimer = typingTimersRef.current.get(event.conversationId);
          if (existingTimer) window.clearTimeout(existingTimer);
          if (event.isTyping) {
            const timer = window.setTimeout(() => {
              setTypingByConv((prev) => ({ ...prev, [event.conversationId]: false }));
            }, 6000);
            typingTimersRef.current.set(event.conversationId, timer);
          }
          break;
        }
        case 'conversation:updated':
        case 'block:updated': {
          void loadConversations(false);
          void loadDirectory();
          break;
        }
        case 'presence:update': {
          setConversations((prev) =>
            prev.map((c) =>
              c.peer.id === event.userId
                ? {
                    ...c,
                    peer: { ...c.peer, isOnline: event.isOnline, lastSeen: event.lastSeen },
                  }
                : c,
            ),
          );
          break;
        }
        default:
          break;
      }
    },
    [profile.id, upsertMessage, loadConversations, loadDirectory, loadSharedMedia, navigate],
  );

  const handleReconnect = useCallback(() => {
    void loadConversations(false);
    if (activeRouteRef.current.section === 'chats' && activeRouteRef.current.conversationId) {
      void loadMessages(activeRouteRef.current.conversationId);
    }
  }, [loadConversations, loadMessages]);

  const handleSyncConversations = useCallback((rawList: ConversationSummary[]) => {
    const viewingId =
      activeRouteRef.current.section === 'chats' ? activeRouteRef.current.conversationId : null;
    const nextList = viewingId
      ? rawList.map((c) => (c.id === viewingId && c.unreadCount > 0 ? { ...c, unreadCount: 0 } : c))
      : rawList;
    setConversations((prev) => {
      if (
        prev.length === nextList.length &&
        prev.every((c, i) => {
          const n = nextList[i];
          return (
            c.id === n.id &&
            c.updatedAt === n.updatedAt &&
            c.unreadCount === n.unreadCount &&
            c.lastMessage?.id === n.lastMessage?.id &&
            c.lastMessage?.readAt === n.lastMessage?.readAt &&
            c.peer.isOnline === n.peer.isOnline &&
            c.peer.lastSeen === n.peer.lastSeen &&
            c.peer.isBlocked === n.peer.isBlocked &&
            c.peer.isBlockedBy === n.peer.isBlockedBy &&
            c.peer.fullName === n.peer.fullName &&
            c.peer.avatarUrl === n.peer.avatarUrl
          );
        })
      ) {
        return prev;
      }
      return nextList;
    });
  }, []);

  const handleSyncMessages = useCallback(
    (conversationId: string, nextMessages: ChatMessage[]) => {
      const existing = messagesByConvRef.current[conversationId];
      if (
        existing &&
        existing.length === nextMessages.length &&
        existing.every((m, i) => m.id === nextMessages[i].id && m.readAt === nextMessages[i].readAt)
      ) {
        return;
      }
      if (existing) {
        const prevIds = new Set(existing.map((m) => m.id));
        const nextIds = new Set(nextMessages.map((m) => m.id));
        const mediaChanged =
          nextMessages.some(
            (m) => !prevIds.has(m.id) && (m.messageType === 'image' || m.messageType === 'file'),
          ) ||
          existing.some(
            (m) => !nextIds.has(m.id) && (m.messageType === 'image' || m.messageType === 'file'),
          );
        if (mediaChanged) {
          void loadSharedMedia(conversationId);
        }
      }
      setMessagesByConv((prev) => ({ ...prev, [conversationId]: nextMessages }));
    },
    [loadSharedMedia],
  );

  const { onlineUserIds, sendEvent } = useRealtime({
    enabled: true,
    currentUserId: profile.id,
    activeConversationId,
    onEvent: handleWsEvent,
    onReconnect: handleReconnect,
    onSyncConversations: handleSyncConversations,
    onSyncMessages: handleSyncMessages,
  });

  // Merge live WebSocket presence into the DSA-sorted conversations list
  const conversationsWithPresence = useMemo(
    () =>
      dsa.sortedConversations.map((c) => ({
        ...c,
        peer: {
          ...c.peer,
          isOnline: onlineUserIds.has(c.peer.id),
        },
      })),
    [dsa.sortedConversations, onlineUserIds],
  );

  const activeConversation = useMemo(
    () => conversationsWithPresence.find((c) => c.id === activeConversationId) ?? null,
    [conversationsWithPresence, activeConversationId],
  );

  const handleStartConversation = async (targetUserId: string) => {
    try {
      const res = await api.openConversation(targetUserId);
      await loadConversations(false);
      navigate(
        { section: 'chats', conversationId: res.conversationId },
        res.conversation ? `Chat with @${res.conversation.peer.username}` : 'Chat',
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not open conversation.');
    }
  };

  const handleToggleBlock = async (userId: string, currentlyBlocked: boolean) => {
    try {
      if (currentlyBlocked) {
        await api.unblockUser(userId);
        toast.success('User unblocked.');
      } else {
        await api.blockUser(userId);
        toast.success('User blocked.');
      }
      await Promise.all([loadConversations(false), loadDirectory()]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Action failed.');
    }
  };

  const handleLogout = async () => {
    dsa.clearNavigationHistory();
    await logout();
    toast.success('Signed out.');
  };

  return (
    <div className="flex h-screen w-full overflow-hidden bg-[#F8FAFC] dark:bg-[#0B1020]">
      {/* Desktop left sidebar */}
      <div className="hidden lg:flex h-full">
        <Sidebar
          profile={profile}
          route={route}
          conversations={conversationsWithPresence}
          conversationsLoading={conversationsLoading}
          sortAlgorithm={sortAlgorithm}
          sortComparisons={dsa.conversationSortMetrics.comparisons}
          typingByConversation={typingByConv}
          canUndoNav={dsa.navHistory.length > 0}
          onChangeSortAlgorithm={setSortAlgorithm}
          onNavigate={navigate}
          onPopNavigation={handlePopNavigation}
          onLogout={() => void handleLogout()}
        />
      </div>

      {/* Mobile slide-over left sidebar */}
      {mobileSidebarOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <button
            type="button"
            aria-label="Close navigation backdrop"
            onClick={() => setMobileSidebarOpen(false)}
            className="fixed inset-0 bg-slate-950/60"
          />
          <div className="relative z-10 h-full">
            <Sidebar
              profile={profile}
              route={route}
              conversations={conversationsWithPresence}
              conversationsLoading={conversationsLoading}
              sortAlgorithm={sortAlgorithm}
              sortComparisons={dsa.conversationSortMetrics.comparisons}
              typingByConversation={typingByConv}
              canUndoNav={dsa.navHistory.length > 0}
              onChangeSortAlgorithm={setSortAlgorithm}
              onNavigate={navigate}
              onPopNavigation={handlePopNavigation}
              onLogout={() => void handleLogout()}
              onCloseMobile={() => setMobileSidebarOpen(false)}
            />
          </div>
        </div>
      )}

      {/* Center workspace */}
      <main className="flex h-full min-w-0 flex-1 overflow-hidden">
        {route.section === 'chats' &&
          (activeConversation ? (
            <>
              <ChatView
                profile={profile}
                conversation={activeConversation}
                messages={messagesByConv[activeConversation.id] ?? []}
                messagesLoading={messagesLoading && !messagesByConv[activeConversation.id]}
                peerIsTyping={Boolean(typingByConv[activeConversation.id])}
                showRightPanel={showRightPanel || mobileRightPanelOpen}
                onToggleRightPanel={() => {
                  if (window.matchMedia('(min-width: 1280px)').matches) {
                    setShowRightPanel((v) => !v);
                  } else {
                    setMobileRightPanelOpen((v) => !v);
                  }
                }}
                onOpenMobileMenu={() => setMobileSidebarOpen(true)}
                onTypingChange={(isTyping) =>
                  sendEvent({ type: 'typing', conversationId: activeConversation.id, isTyping })
                }
                onMessageSent={upsertMessage}
                onMessageDeleted={(messageId) => {
                  setMessagesByConv((prev) => ({
                    ...prev,
                    [activeConversation.id]: (prev[activeConversation.id] ?? []).filter(
                      (m) => m.id !== messageId,
                    ),
                  }));
                  void loadConversations(false);
                  void loadSharedMedia(activeConversation.id);
                }}
                onUnblockPeer={(peerId) => handleToggleBlock(peerId, true)}
                onEnqueueOutgoing={(preview) =>
                  dsa.enqueueLiveEvent({
                    direction: 'outgoing',
                    conversationId: activeConversation.id,
                    label: `To @${activeConversation.peer.username}`,
                    preview,
                  })
                }
              />

              {/* Desktop right sidebar */}
              {showRightPanel && (
                <div className="hidden xl:flex h-full">
                  <RightProfilePanel
                    peer={activeConversation.peer}
                    sharedMedia={sharedMedia}
                    mediaLoading={mediaLoading}
                    onToggleBlock={handleToggleBlock}
                    onClose={() => setShowRightPanel(false)}
                  />
                </div>
              )}

              {/* Tablet/mobile slide-over right panel */}
              {mobileRightPanelOpen && (
                <div className="fixed inset-0 z-40 flex justify-end xl:hidden">
                  <button
                    type="button"
                    aria-label="Close contact panel backdrop"
                    onClick={() => setMobileRightPanelOpen(false)}
                    className="fixed inset-0 bg-slate-950/60"
                  />
                  <div className="relative z-10 h-full">
                    <RightProfilePanel
                      peer={activeConversation.peer}
                      sharedMedia={sharedMedia}
                      mediaLoading={mediaLoading}
                      onToggleBlock={handleToggleBlock}
                      onClose={() => setMobileRightPanelOpen(false)}
                    />
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="flex-1 min-w-0">
              <WelcomeView
                firstName={profile.fullName.split(' ')[0]}
                onSearchUsers={() => navigate({ section: 'search' }, 'Search users')}
                onOpenDsaLab={() => navigate({ section: 'dsa', tab: 'hashmap' }, 'DSA Lab')}
                onOpenProjectInfo={() => navigate({ section: 'project' }, 'Project info')}
                onOpenMobileMenu={() => setMobileSidebarOpen(true)}
              />
            </div>
          ))}

        {route.section === 'search' && (
          <UserSearchView
            usernameTrie={dsa.usernameTrie}
            autocompleteUsernames={dsa.autocompleteUsernames}
            lookupUserInMemory={dsa.lookupUserInMemory}
            onlineUserIds={onlineUserIds}
            onStartConversation={handleStartConversation}
            onToggleBlock={handleToggleBlock}
            onOpenMobileMenu={() => setMobileSidebarOpen(true)}
          />
        )}

        {route.section === 'dsa' && (
          <DsaLabLayout
            activeTab={route.tab}
            onSelectTab={(tab: DsaLabTab, label: string) =>
              navigate({ section: 'dsa', tab }, label)
            }
            onOpenMobileMenu={() => setMobileSidebarOpen(true)}
            profile={profile}
            directory={directory}
            conversations={conversationsWithPresence}
            liveQueueSnapshot={dsa.liveQueueSnapshot}
            processedQueueLog={dsa.processedQueueLog}
            onDequeueLiveEvent={dsa.dequeueLiveEvent}
            navHistory={dsa.navHistory}
            onPopNavigation={handlePopNavigation}
          />
        )}

        {route.section === 'settings' && (
          <SettingsView
            profile={profile}
            onProfileUpdated={setProfile}
            onUnblockUser={(userId) => handleToggleBlock(userId, true)}
            onOpenMobileMenu={() => setMobileSidebarOpen(true)}
          />
        )}

        {route.section === 'project' && (
          <ProjectInfoView
            onOpenVisualizer={(tab, label) => navigate({ section: 'dsa', tab }, label)}
            onOpenMobileMenu={() => setMobileSidebarOpen(true)}
          />
        )}
      </main>
    </div>
  );
}

function AppGate() {
  const { profile, pendingProfile, loading } = useAuth();
  const { theme } = useTheme();

  if (loading) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-[#F8FAFC] dark:bg-[#0B1020]">
        <div className="flex items-center gap-2.5 text-sm text-slate-600 dark:text-slate-400">
          <Loader2 className="h-4 w-4 animate-spin text-indigo-500" />
          <span>Loading AlgoChat...</span>
        </div>
      </div>
    );
  }

  return (
    <>
      {profile ? (
        <AuthenticatedWorkspace profile={profile} />
      ) : pendingProfile ? (
        <CompleteProfilePage />
      ) : (
        <AuthPage />
      )}
      <Toaster theme={theme} position="bottom-right" richColors closeButton />
    </>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <AppGate />
      </AuthProvider>
    </ThemeProvider>
  );
}
