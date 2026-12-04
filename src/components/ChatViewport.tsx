import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Edit3,
  FileText,
  Hash,
  Link2,
  Menu,
  Paperclip,
  Reply,
  Search,
  SendHorizontal,
  Smile,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { getMemberDisplayRole, hasPermission } from '../domain/permissions';
import type { Attachment, Channel, ChatMessage, Member, Server } from '../domain/types';
import { Avatar } from './Avatar';

interface ChatViewportProps {
  server: Server;
  channel: Channel;
  localMember: Member;
  connectedPeerCount: number;
  typingPeers: string[];
  showMembers: boolean;
  onToggleMembers: () => void;
  onOpenMobileMenu: () => void;
  onOpenMagnetModal: () => void;
  onSendMessage: (content: string, options?: { replyTo?: ChatMessage; attachments?: Attachment[] }) => void;
  onEditMessage: (messageId: string, newContent: string) => void;
  onDeleteMessage: (messageId: string) => void;
  onToggleReaction: (messageId: string, emoji: string) => void;
  onTypingChange: (isTyping: boolean) => void;
}

const QUICK_EMOJIS = ['👍', '🔥', '🔒', '🚀', '👀', '❤️', '😂', '🎉'];

function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatDateHeading(ts: number): string {
  const d = new Date(ts);
  const today = new Date();
  if (d.toDateString() === today.toDateString()) return 'Today';
  return d.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const ChatViewport: React.FC<ChatViewportProps> = ({
  server,
  channel,
  localMember,
  connectedPeerCount,
  typingPeers,
  showMembers,
  onToggleMembers,
  onOpenMobileMenu,
  onOpenMagnetModal,
  onSendMessage,
  onEditMessage,
  onDeleteMessage,
  onToggleReaction,
  onTypingChange,
}) => {
  const [draft, setDraft] = useState('');
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingDraft, setEditingDraft] = useState('');
  const [emojiMenuFor, setEmojiMenuFor] = useState<string | null>(null);
  const [composerEmojiOpen, setComposerEmojiOpen] = useState(false);
  const [pendingAttachments, setPendingAttachments] = useState<Attachment[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [activeMobileMessageId, setActiveMobileMessageId] = useState<string | null>(null);

  const feedEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const typingTimeoutRef = useRef<number | null>(null);

  const canSend = hasPermission(server, localMember.id, 'SEND_MESSAGES');
  const canDeleteAny = hasPermission(server, localMember.id, 'DELETE_MESSAGES');

  const rawMessages = server.messages[channel.id] || [];
  const messages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return rawMessages;
    return rawMessages.filter(
      (m) => m.content.toLowerCase().includes(q) || m.authorName.toLowerCase().includes(q)
    );
  }, [rawMessages, searchQuery]);

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [channel.id, rawMessages.length]);

  const handleDraftChange = (val: string) => {
    setDraft(val);
    onTypingChange(val.trim().length > 0);
    if (typingTimeoutRef.current !== null) {
      window.clearTimeout(typingTimeoutRef.current);
    }
    typingTimeoutRef.current = window.setTimeout(() => {
      onTypingChange(false);
    }, 2200);
  };

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!canSend) return;
    const text = draft.trim();
    if (!text && pendingAttachments.length === 0) return;

    onSendMessage(text, {
      replyTo: replyTo || undefined,
      attachments: pendingAttachments.length > 0 ? pendingAttachments : undefined,
    });

    setDraft('');
    setReplyTo(null);
    setPendingAttachments([]);
    setComposerEmojiOpen(false);
    onTypingChange(false);
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFileError(null);
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const file = files[0];
    if (file.size > 2 * 1024 * 1024) {
      setFileError('P2P direct attachments are capped at 2 MB per file.');
      e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      setPendingAttachments((prev) => [
        ...prev,
        {
          id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: file.name,
          size: file.size,
          mimeType: file.type || 'application/octet-stream',
          dataUrl,
        },
      ]);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  return (
    <div className="flex-1 flex flex-col min-w-0 h-full bg-[#161A22]">
      {/* Channel Top Bar */}
      <header className="h-12 px-2.5 sm:px-4 border-b border-white/[0.06] flex items-center justify-between gap-2 sm:gap-4 shrink-0 bg-[#161A22]">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open Server and Channel Drawer"
            className="md:hidden p-1.5 rounded-lg text-slate-300 hover:bg-white/[0.08] shrink-0"
          >
            <Menu className="w-5 h-5" />
          </button>
          <Hash className="w-4 h-4 sm:w-5 sm:h-5 text-slate-400 shrink-0" />
          <h1 className="font-display font-semibold text-sm text-white truncate">
            {channel.name}
          </h1>
          {channel.topic && (
            <>
              <span aria-hidden="true" className="hidden lg:inline text-slate-600">
                /
              </span>
              <span className="hidden lg:inline text-xs text-slate-400 truncate max-w-md">
                {channel.topic}
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
          <span className="hidden md:inline text-xs text-slate-400 font-mono tabular-nums whitespace-nowrap">
            {connectedPeerCount} P2P peer{connectedPeerCount === 1 ? '' : 's'}
          </span>

          <button
            type="button"
            onClick={onOpenMagnetModal}
            aria-label="Magnet Invite"
            className={`${
              searchOpen ? 'hidden sm:flex' : 'flex'
            } px-2.5 sm:px-3 py-1.5 rounded-lg bg-[#4F6DF5]/15 hover:bg-[#4F6DF5] text-[#8FA5FF] hover:text-white text-xs font-medium items-center gap-1.5 transition-colors whitespace-nowrap shrink-0`}
          >
            <Link2 className="w-3.5 h-3.5 shrink-0" />
            <span className="sm:hidden">Invite</span>
            <span className="hidden sm:inline">Magnet Invite</span>
          </button>

          {searchOpen ? (
            <div className="flex items-center bg-[#0E1116] border border-white/[0.1] rounded-lg px-2 py-1 min-w-0">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter..."
                aria-label="Filter messages"
                className="bg-transparent text-xs text-slate-100 placeholder-slate-500 focus:outline-none w-24 sm:w-44 min-w-0"
                autoFocus
              />
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSearchOpen(false);
                }}
                aria-label="Clear search"
                className="text-slate-400 hover:text-white ml-1 shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Search channel messages"
              title="Search messages"
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] transition-colors"
            >
              <Search className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={onToggleMembers}
            aria-label={showMembers ? 'Hide Member List' : 'Show Member List'}
            title={showMembers ? 'Hide Member List' : 'Show Member List'}
            className={`p-2 rounded-lg transition-colors ${
              showMembers
                ? 'text-white bg-white/[0.08]'
                : 'text-slate-400 hover:text-white hover:bg-white/[0.06]'
            }`}
          >
            <Users className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Message Feed */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-1">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center max-w-md mx-auto py-12">
            <div className="w-14 h-14 rounded-2xl bg-[#1E232E] border border-white/[0.08] flex items-center justify-center mb-4">
              <Hash className="w-7 h-7 text-[#7D95FF]" />
            </div>
            <h2 className="font-display font-semibold text-lg text-white mb-1">
              Welcome to #{channel.name}
            </h2>
            <p className="text-sm text-slate-400 leading-relaxed mb-4">
              {searchQuery
                ? 'No messages match your current filter.'
                : 'Messages sent here travel directly peer-to-peer over WebRTC DataChannels with zero server logging.'}
            </p>
            {!searchQuery && (
              <button
                type="button"
                onClick={onOpenMagnetModal}
                className="px-4 py-2 rounded-lg bg-[#4F6DF5] hover:bg-[#3D5BE0] text-white text-xs font-medium transition-colors"
              >
                Copy Magnet Link to Invite Peers
              </button>
            )}
          </div>
        ) : (
          messages.map((msg, idx) => {
            const prev = idx > 0 ? messages[idx - 1] : null;
            const sameDay =
              prev && new Date(prev.timestamp).toDateString() === new Date(msg.timestamp).toDateString();
            const isGrouped =
              Boolean(prev) &&
              sameDay &&
              prev!.authorId === msg.authorId &&
              msg.timestamp - prev!.timestamp < 5 * 60 * 1000 &&
              !msg.replyPreview;

            const authorMember = server.members[msg.authorId];
            const displayRole = authorMember ? getMemberDisplayRole(server, authorMember.id) : undefined;
            const authorColor = displayRole?.color || msg.authorColor || '#F1F5F9';
            const authorName = authorMember?.name || msg.authorName;
            const authorAvatar = authorMember?.avatar || msg.authorAvatar;
            const isOwn = msg.authorId === localMember.id;
            const canDelete = isOwn || canDeleteAny;
            const isEditing = editingId === msg.id;

            return (
              <React.Fragment key={msg.id}>
                {!sameDay && (
                  <div className="flex items-center gap-3 my-4 select-none">
                    <div className="flex-1 h-px bg-white/[0.06]" />
                    <span className="text-[11px] font-medium text-slate-500">
                      {formatDateHeading(msg.timestamp)}
                    </span>
                    <div className="flex-1 h-px bg-white/[0.06]" />
                  </div>
                )}

                <div
                  onClick={(e) => {
                    const target = e.target as HTMLElement;
                    if (target.closest('button, a, input')) return;
                    setActiveMobileMessageId((prevId) => (prevId === msg.id ? null : msg.id));
                  }}
                  className={`group relative rounded-lg px-2 sm:px-2.5 py-1 hover:bg-white/[0.03] transition-colors ${
                    isGrouped ? 'mt-0' : 'mt-3 pt-1.5'
                  } ${activeMobileMessageId === msg.id ? 'bg-white/[0.04]' : ''}`}
                >
                  {/* Desktop Hover Action Toolbar */}
                  {!isEditing && (
                    <div
                      className={`${
                        emojiMenuFor === msg.id ? 'hidden md:flex' : 'hidden md:group-hover:flex'
                      } items-center gap-0.5 absolute -top-3 right-3 z-10 bg-[#1E232E] border border-white/[0.09] rounded-lg px-1 py-0.5 shadow-lg`}
                    >
                      <button
                        type="button"
                        onClick={() => setEmojiMenuFor(emojiMenuFor === msg.id ? null : msg.id)}
                        aria-label="Add Reaction"
                        className="p-1.5 rounded text-slate-400 hover:text-white hover:bg-white/[0.08]"
                      >
                        <Smile className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setReplyTo(msg);
                          setActiveMobileMessageId(null);
                        }}
                        aria-label="Reply to message"
                        className="p-1.5 rounded text-slate-400 hover:text-white hover:bg-white/[0.08]"
                      >
                        <Reply className="w-3.5 h-3.5" />
                      </button>
                      {isOwn && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(msg.id);
                            setEditingDraft(msg.content);
                            setActiveMobileMessageId(null);
                          }}
                          aria-label="Edit message"
                          className="p-1.5 rounded text-slate-400 hover:text-white hover:bg-white/[0.08]"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteMessage(msg.id);
                            setActiveMobileMessageId(null);
                          }}
                          aria-label="Delete message"
                          className="p-1.5 rounded text-slate-400 hover:text-rose-400 hover:bg-rose-500/10"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  )}

                  {/* Quick Emoji Picker Popover */}
                  {emojiMenuFor === msg.id && (
                    <div className="absolute right-2 sm:right-3 top-6 z-20 max-w-[calc(100vw-48px)] overflow-x-auto bg-[#1E232E] border border-white/[0.1] rounded-xl p-1.5 shadow-xl flex items-center gap-1">
                      {QUICK_EMOJIS.map((em) => (
                        <button
                          key={em}
                          type="button"
                          onClick={() => {
                            onToggleReaction(msg.id, em);
                            setEmojiMenuFor(null);
                          }}
                          className="w-7 h-7 rounded-md hover:bg-white/[0.1] flex items-center justify-center text-sm shrink-0"
                        >
                          {em}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Reply Context */}
                  {msg.replyPreview && (
                    <div className="ml-12 mb-1 px-2.5 py-1 rounded-md bg-white/[0.03] border border-white/[0.06] text-xs text-slate-400 flex items-center gap-2 max-w-xl truncate">
                      <Reply className="w-3 h-3 text-slate-500 shrink-0" />
                      <span className="font-medium text-slate-300 shrink-0">
                        {msg.replyPreview.authorName}
                      </span>
                      <span className="truncate">{msg.replyPreview.content}</span>
                    </div>
                  )}

                  <div className="flex items-start gap-3">
                    {isGrouped ? (
                      <span className="w-10 shrink-0 text-[9px] font-mono tabular-nums tracking-tighter whitespace-nowrap text-slate-600 opacity-0 md:group-hover:opacity-100 text-right pt-1 select-none">
                        {formatTime(msg.timestamp)}
                      </span>
                    ) : (
                      <Avatar name={authorName} src={authorAvatar} size="md" className="mt-0.5" />
                    )}

                    <div className="flex-1 min-w-0">
                      {!isGrouped && (
                        <div className="flex items-baseline gap-2 mb-0.5 flex-wrap">
                          <span className="text-sm font-semibold" style={{ color: authorColor }}>
                            {authorName}
                          </span>
                          {displayRole && !displayRole.isDefault && (
                            <span className="text-[11px] text-slate-400">
                              · {displayRole.name}
                            </span>
                          )}
                          <span className="text-[11px] font-mono tabular-nums text-slate-500">
                            · {formatTime(msg.timestamp)}
                          </span>
                        </div>
                      )}

                      {isEditing ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            if (editingDraft.trim()) {
                              onEditMessage(msg.id, editingDraft.trim());
                            }
                            setEditingId(null);
                          }}
                          className="space-y-1.5 my-1"
                        >
                          <input
                            type="text"
                            value={editingDraft}
                            onChange={(e) => setEditingDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Escape') setEditingId(null);
                            }}
                            aria-label="Edit message text"
                            className="w-full bg-[#0E1116] border border-[#4F6DF5]/60 rounded-lg px-3 py-1.5 text-sm text-white focus:outline-none"
                            autoFocus
                          />
                          <div className="flex items-center gap-2 text-xs">
                            <button
                              type="submit"
                              className="px-2.5 py-1 rounded bg-[#4F6DF5] text-white font-medium flex items-center gap-1"
                            >
                              <Check className="w-3 h-3" />
                              <span>Save</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="px-2.5 py-1 rounded text-slate-400 hover:text-white"
                            >
                              Cancel
                            </button>
                          </div>
                        </form>
                      ) : (
                        msg.content && (
                          <p className="text-[15px] leading-relaxed text-slate-200 whitespace-pre-wrap break-words">
                            {msg.content}
                            {msg.editedAt && (
                              <span className="ml-1.5 text-[11px] text-slate-500">(edited)</span>
                            )}
                          </p>
                        )
                      )}

                      {/* Attachments */}
                      {msg.attachments && msg.attachments.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-2">
                          {msg.attachments.map((att) =>
                            att.mimeType.startsWith('image/') ? (
                              <a
                                key={att.id}
                                href={att.dataUrl}
                                download={att.name}
                                className="block max-w-sm rounded-xl overflow-hidden border border-white/[0.08] bg-[#0E1116]"
                              >
                                <img
                                  src={att.dataUrl}
                                  alt={att.name}
                                  className="max-h-64 object-contain"
                                />
                              </a>
                            ) : (
                              <a
                                key={att.id}
                                href={att.dataUrl}
                                download={att.name}
                                className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-[#1E232E] border border-white/[0.08] hover:border-[#4F6DF5]/50 transition-colors"
                              >
                                <FileText className="w-4 h-4 text-[#7D95FF] shrink-0" />
                                <div className="min-w-0">
                                  <div className="text-xs font-medium text-slate-200 truncate max-w-[200px]">
                                    {att.name}
                                  </div>
                                  <div className="text-[11px] font-mono tabular-nums text-slate-400">
                                    {formatBytes(att.size)}
                                  </div>
                                </div>
                              </a>
                            )
                          )}
                        </div>
                      )}

                      {/* Reactions */}
                      {msg.reactions.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {msg.reactions.map((r) => {
                            const reacted = r.userIds.includes(localMember.id);
                            return (
                              <button
                                key={r.emoji}
                                type="button"
                                onClick={() => onToggleReaction(msg.id, r.emoji)}
                                className={`px-2 py-0.5 rounded-md text-xs flex items-center gap-1 border transition-colors ${
                                  reacted
                                    ? 'bg-[#4F6DF5]/20 border-[#4F6DF5]/50 text-white'
                                    : 'bg-[#1E232E] border-white/[0.07] text-slate-300 hover:border-white/[0.2]'
                                }`}
                              >
                                <span>{r.emoji}</span>
                                <span className="font-mono tabular-nums text-[11px]">
                                  {r.userIds.length}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {/* Mobile Tap Action Bar */}
                      {!isEditing && (activeMobileMessageId === msg.id || emojiMenuFor === msg.id) && (
                        <div className="md:hidden mt-2 inline-flex items-center gap-1 bg-[#1E232E] border border-white/[0.09] rounded-lg px-1.5 py-1 shadow-md">
                          <button
                            type="button"
                            onClick={() => setEmojiMenuFor(emojiMenuFor === msg.id ? null : msg.id)}
                            aria-label="Add Reaction"
                            className="p-1.5 rounded text-slate-300 hover:text-white hover:bg-white/[0.08]"
                          >
                            <Smile className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setReplyTo(msg);
                              setActiveMobileMessageId(null);
                            }}
                            aria-label="Reply to message"
                            className="p-1.5 rounded text-slate-300 hover:text-white hover:bg-white/[0.08]"
                          >
                            <Reply className="w-4 h-4" />
                          </button>
                          {isOwn && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(msg.id);
                                setEditingDraft(msg.content);
                                setActiveMobileMessageId(null);
                              }}
                              aria-label="Edit message"
                              className="p-1.5 rounded text-slate-300 hover:text-white hover:bg-white/[0.08]"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteMessage(msg.id);
                                setActiveMobileMessageId(null);
                              }}
                              aria-label="Delete message"
                              className="p-1.5 rounded text-slate-300 hover:text-rose-400 hover:bg-rose-500/10"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </React.Fragment>
            );
          })
        )}
        <div ref={feedEndRef} />
      </div>

      {/* Composer */}
      <div className="px-3 sm:px-6 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-4 pt-1 shrink-0">
        {typingPeers.length > 0 && (
          <div className="text-xs text-slate-400 mb-1.5 px-1">
            {typingPeers.join(', ')} {typingPeers.length === 1 ? 'is' : 'are'} typing…
          </div>
        )}

        {fileError && (
          <div className="mb-2 px-3 py-1.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300 flex items-center justify-between">
            <span>{fileError}</span>
            <button type="button" onClick={() => setFileError(null)} aria-label="Dismiss error">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {replyTo && (
          <div className="mb-1.5 px-3 py-1.5 rounded-t-xl bg-[#1E232E] border border-b-0 border-white/[0.08] flex items-center justify-between text-xs text-slate-300">
            <span className="truncate">
              Replying to <strong className="text-white">{replyTo.authorName}</strong>
            </span>
            <button
              type="button"
              onClick={() => setReplyTo(null)}
              aria-label="Cancel reply"
              className="text-slate-400 hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {pendingAttachments.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-2">
            {pendingAttachments.map((att) => (
              <div
                key={att.id}
                className="px-2.5 py-1.5 rounded-lg bg-[#1E232E] border border-white/[0.08] flex items-center gap-2 text-xs text-slate-200"
              >
                <FileText className="w-3.5 h-3.5 text-[#7D95FF]" />
                <span className="truncate max-w-[160px]">{att.name}</span>
                <button
                  type="button"
                  onClick={() => setPendingAttachments((p) => p.filter((x) => x.id !== att.id))}
                  aria-label={`Remove ${att.name}`}
                  className="text-slate-400 hover:text-rose-400"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          className={`relative bg-[#1E232E] border border-white/[0.08] ${
            replyTo ? 'rounded-b-xl' : 'rounded-xl'
          } px-2.5 sm:px-3 py-2 flex items-center gap-1.5 sm:gap-2 focus-within:border-[#4F6DF5]/60 transition-colors`}
        >
          <input
            ref={fileInputRef}
            type="file"
            onChange={handleFileSelect}
            className="hidden"
            aria-label="Attach P2P file"
          />

          <button
            type="button"
            disabled={!canSend}
            onClick={() => fileInputRef.current?.click()}
            aria-label="Attach file"
            title="Send direct P2P file (max 2 MB)"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] disabled:opacity-40 shrink-0"
          >
            <Paperclip className="w-4 h-4" />
          </button>

          <input
            type="text"
            value={draft}
            disabled={!canSend}
            onChange={(e) => handleDraftChange(e.target.value)}
            placeholder={
              canSend
                ? `Message #${channel.name}`
                : 'Your role does not allow sending messages.'
            }
            aria-label={`Message #${channel.name}`}
            className="flex-1 min-w-0 bg-transparent text-sm text-slate-100 placeholder-slate-500 focus:outline-none disabled:cursor-not-allowed"
          />

          <div className="relative">
            <button
              type="button"
              disabled={!canSend}
              onClick={() => setComposerEmojiOpen((v) => !v)}
              aria-label="Insert emoji"
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] disabled:opacity-40"
            >
              <Smile className="w-4 h-4" />
            </button>
            {composerEmojiOpen && (
              <div className="absolute bottom-10 right-0 z-20 bg-[#1E232E] border border-white/[0.1] rounded-xl p-1.5 shadow-xl flex items-center gap-1">
                {QUICK_EMOJIS.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => {
                      setDraft((d) => `${d}${em}`);
                      setComposerEmojiOpen(false);
                    }}
                    className="w-7 h-7 rounded-md hover:bg-white/[0.1] flex items-center justify-center text-sm"
                  >
                    {em}
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={!canSend || (!draft.trim() && pendingAttachments.length === 0)}
            aria-label="Send message"
            className="p-2 rounded-lg bg-[#4F6DF5] hover:bg-[#3D5BE0] disabled:bg-white/[0.05] disabled:text-slate-500 text-white transition-colors"
          >
            <SendHorizontal className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
};
