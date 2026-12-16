import { useState } from 'react';
import { Ban, Download, FileText, ShieldCheck, X } from 'lucide-react';
import { formatFileSize, formatLastSeen, isSafeMediaUrl } from '../../lib/utils.ts';
import type { PublicProfile, SharedMediaItem } from '../../types/index.ts';
import { Button } from '../ui/button.tsx';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog.tsx';
import { UserAvatar } from '../ui/user-avatar.tsx';

interface RightProfilePanelProps {
  peer: PublicProfile;
  sharedMedia: SharedMediaItem[];
  mediaLoading: boolean;
  onToggleBlock: (userId: string, currentlyBlocked: boolean) => Promise<void>;
  onClose: () => void;
}

export function RightProfilePanel({
  peer,
  sharedMedia,
  mediaLoading,
  onToggleBlock,
  onClose,
}: RightProfilePanelProps) {
  const [mediaTab, setMediaTab] = useState<'image' | 'file'>('image');
  const [confirmBlockOpen, setConfirmBlockOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [previewImage, setPreviewImage] = useState<SharedMediaItem | null>(null);

  const photos = sharedMedia.filter((m) => m.messageType === 'image');
  const files = sharedMedia.filter((m) => m.messageType === 'file');

  const handleConfirmBlock = async () => {
    setBusy(true);
    try {
      await onToggleBlock(peer.id, Boolean(peer.isBlocked));
      setConfirmBlockOpen(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <aside className="flex h-full w-[300px] shrink-0 flex-col border-l border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111827]">
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-slate-200 px-4 dark:border-slate-800">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            Contact details
          </h2>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={onClose}
            aria-label="Close contact panel"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="algo-scroll flex-1 overflow-y-auto px-5 py-6 space-y-6">
          {/* Identity */}
          <div className="flex flex-col items-center text-center">
            <UserAvatar
              name={peer.fullName}
              avatarUrl={peer.avatarUrl}
              size="xl"
              showPresence
              isOnline={Boolean(peer.isOnline)}
            />
            <h3 className="mt-3.5 font-display text-base font-semibold text-slate-900 dark:text-slate-50">
              {peer.fullName}
            </h3>
            <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
              @{peer.username}
            </p>
            <p
              className={`mt-1.5 text-xs font-medium ${
                peer.isOnline
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {peer.isOnline ? 'Online' : formatLastSeen(peer.lastSeen)}
            </p>
          </div>

          {/* Bio & joined */}
          <div className="space-y-3 border-t border-slate-200 pt-5 dark:border-slate-800">
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Bio</p>
              <p className="mt-1 text-sm leading-relaxed text-slate-800 dark:text-slate-200">
                {peer.bio || 'No bio added yet.'}
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Member since</p>
              <p className="mt-0.5 text-xs text-slate-700 dark:text-slate-300">
                {new Date(peer.createdAt).toLocaleDateString([], {
                  month: 'long',
                  year: 'numeric',
                })}
              </p>
            </div>
          </div>

          {/* Shared media */}
          <div className="space-y-3 border-t border-slate-200 pt-5 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Shared media</p>
              <span className="font-mono text-[11px] tabular-nums text-slate-400">
                {sharedMedia.length}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-0.5 dark:bg-[#0B1020] dark:border dark:border-slate-800">
              <button
                type="button"
                onClick={() => setMediaTab('image')}
                className={`rounded-md py-1 text-xs font-medium transition-colors ${
                  mediaTab === 'image'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-slate-100'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Photos ({photos.length})
              </button>
              <button
                type="button"
                onClick={() => setMediaTab('file')}
                className={`rounded-md py-1 text-xs font-medium transition-colors ${
                  mediaTab === 'file'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-slate-100'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Files ({files.length})
              </button>
            </div>

            {mediaLoading ? (
              <div className="grid grid-cols-3 gap-1.5">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="aspect-square rounded-md bg-slate-100 dark:bg-slate-800" />
                ))}
              </div>
            ) : mediaTab === 'image' ? (
              photos.length === 0 ? (
                <p className="py-4 text-center text-xs text-slate-500 dark:text-slate-400">
                  No photos shared yet.
                </p>
              ) : (
                <div className="grid grid-cols-3 gap-1.5">
                  {photos.map((item) =>
                    isSafeMediaUrl(item.attachmentUrl) ? (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setPreviewImage(item)}
                        className="group aspect-square overflow-hidden rounded-md border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-[#0B1020]"
                      >
                        <img
                          src={item.attachmentUrl}
                          alt={item.attachmentName}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover transition-transform duration-150 group-hover:scale-105"
                        />
                      </button>
                    ) : null,
                  )}
                </div>
              )
            ) : files.length === 0 ? (
              <p className="py-4 text-center text-xs text-slate-500 dark:text-slate-400">
                No files shared yet.
              </p>
            ) : (
              <ul className="space-y-1.5">
                {files.map((item) => (
                  <li key={item.id}>
                    {isSafeMediaUrl(item.attachmentUrl) && (
                      <a
                        href={item.attachmentUrl}
                        download={item.attachmentName}
                        className="flex items-center gap-2.5 rounded-lg border border-slate-200 px-2.5 py-2 transition-colors hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/60"
                      >
                        <FileText className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-medium text-slate-800 dark:text-slate-200">
                            {item.attachmentName}
                          </p>
                          <p className="font-mono text-[10px] tabular-nums text-slate-500">
                            {formatFileSize(item.attachmentSize)}
                          </p>
                        </div>
                        <Download className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Safety control */}
          <div className="border-t border-slate-200 pt-5 dark:border-slate-800">
            <Button
              type="button"
              variant="outline"
              className={`w-full justify-start ${
                peer.isBlocked
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-red-600 hover:bg-red-50 hover:text-red-700 dark:text-red-400 dark:hover:bg-red-950/40'
              }`}
              onClick={() => setConfirmBlockOpen(true)}
            >
              {peer.isBlocked ? (
                <>
                  <ShieldCheck className="h-4 w-4" />
                  Unblock @{peer.username}
                </>
              ) : (
                <>
                  <Ban className="h-4 w-4" />
                  Block @{peer.username}
                </>
              )}
            </Button>
          </div>
        </div>
      </aside>

      {/* Block confirmation dialog */}
      <Dialog open={confirmBlockOpen} onOpenChange={setConfirmBlockOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {peer.isBlocked ? `Unblock @${peer.username}?` : `Block @${peer.username}?`}
            </DialogTitle>
            <DialogDescription>
              {peer.isBlocked
                ? 'You will be able to send and receive private messages again.'
                : 'Blocked users cannot find you in search or send you new messages until you unblock them.'}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setConfirmBlockOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant={peer.isBlocked ? 'default' : 'destructive'}
              onClick={() => void handleConfirmBlock()}
              disabled={busy}
            >
              {peer.isBlocked ? 'Unblock user' : 'Block user'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Shared image lightbox */}
      <Dialog open={Boolean(previewImage)} onOpenChange={(open) => !open && setPreviewImage(null)}>
        <DialogContent className="max-w-2xl p-4">
          <DialogHeader>
            <DialogTitle className="truncate pr-8 text-sm">
              {previewImage?.attachmentName}
            </DialogTitle>
          </DialogHeader>
          {previewImage && isSafeMediaUrl(previewImage.attachmentUrl) && (
            <img
              src={previewImage.attachmentUrl}
              alt={previewImage.attachmentName}
              referrerPolicy="no-referrer"
              className="max-h-[70vh] w-full rounded-lg object-contain bg-slate-950"
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
