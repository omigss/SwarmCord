import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Edit3,
  FileText,
  Headphones,
  Link2,
  Menu,
  Mic,
  MicOff,
  MonitorUp,
  Paperclip,
  PhoneCall,
  PhoneOff,
  Radio,
  Reply,
  Search,
  Send,
  ShieldCheck,
  Smile,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { buildPeerInviteUrl, DM_CHANNEL_ID } from '../domain/directMessages';
import { SOUNDBOARD_CLIPS, type SoundboardClipId } from '../domain/soundboard';
import type { Attachment, ChatMessage, DirectConversation, Member } from '../domain/types';
import type { PeerMediaFeeds } from '../p2p/p2pEngine';
import { Avatar } from './Avatar';
import { BannerBackdrop } from './BannerBackdrop';
import type { SoundboardActivity } from './VoiceStage';

interface DirectChatViewportProps {
  conversation: DirectConversation;
  localMember: Member;
  isPeerConnected: boolean;
  typingPeerName: string | null;
  isCallActive: boolean;
  isMuted: boolean;
  isDeafened: boolean;
  isScreenSharing: boolean;
  localSpeaking: boolean;
  localScreenStream: MediaStream | null;
  remoteFeeds?: PeerMediaFeeds;
  voiceNotice: string | null;
  soundboardActivity: SoundboardActivity | null;
  onOpenMobileMenu: () => void;
  onStartCall: () => void;
  onEndCall: () => void;
  onToggleMute: () => void;
  onToggleDeafen: () => void;
  onStartDisplayShare: () => void;
  onStartCanvasShare: () => void;
  onStopScreenShare: () => void;
  onTriggerSoundboard: (clipId: SoundboardClipId) => void;
  onDismissNotice: () => void;
  onSendMessage: (
    content: string,
    options?: { replyTo?: ChatMessage; attachments?: Attachment[] }
  ) => void;
  onEditMessage: (messageId: string, content: string) => void;
  onDeleteMessage: (messageId: string) => void;
  onToggleReaction: (messageId: string, emoji: string) => void;
  onTypingChange: (isTyping: boolean) => void;
}

const QUICK_EMOJIS = ['👍', '❤️', '😂', '🔥', '🚀', '👀', '🎉', '🔒'];
const MAX_ATTACHMENT_BYTES = 1.5 * 1024 * 1024;

function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const VideoSurface: React.FC<{ stream: MediaStream; muted?: boolean }> = ({ stream, muted }) => {
  const ref = useRef<HTMLVideoElement | null>(null);
  useEffect(() => {
    if (ref.current) {
      ref.current.srcObject = stream;
    }
  }, [stream]);

  return (
    <video
      ref={ref}
      autoPlay
      playsInline
      muted={muted}
      className="w-full h-full object-contain bg-[#0B0D10] rounded-xl"
    />
  );
};

export const DirectChatViewport: React.FC<DirectChatViewportProps> = ({
  conversation,
  localMember,
  isPeerConnected,
  typingPeerName,
  isCallActive,
  isMuted,
  isDeafened,
  isScreenSharing,
  localSpeaking,
  localScreenStream,
  remoteFeeds,
  voiceNotice,
  soundboardActivity,
  onOpenMobileMenu,
  onStartCall,
  onEndCall,
  onToggleMute,
  onToggleDeafen,
  onStartDisplayShare,
  onStartCanvasShare,
  onStopScreenShare,
  onTriggerSoundboard,
  onDismissNotice,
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
  const [soundboardOpen, setSoundboardOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const feedEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const typingTimeoutRef = useRef<number | null>(null);

  const remotePeer = conversation.remotePeer;
  const remoteVoice = conversation.voiceParticipants[remotePeer.peerId];
  const activeStreamToDisplay = remoteFeeds?.screenStream || localScreenStream;

  const messages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return conversation.messages;
    return conversation.messages.filter(
      (m) => m.content.toLowerCase().includes(q) || m.authorName.toLowerCase().includes(q)
    );
  }, [conversation.messages, searchQuery]);

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [conversation.id, conversation.messages.length]);

  const handleCopyInviteLink = () => {
    if (typeof window === 'undefined') return;
    const link = buildPeerInviteUrl(window.location.origin, localMember);
    navigator.clipboard?.writeText(link).catch(() => {});
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 1800);
  };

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
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_ATTACHMENT_BYTES) {
      setFileError('File exceeds 1.5 MB P2P WebRTC attachment cap.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) return;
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
      {/* Top Bar */}
      <header className="h-12 px-2.5 sm:px-4 border-b border-white/[0.06] flex items-center justify-between gap-2 shrink-0 bg-[#161A22]">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open Direct Messages Drawer"
            className="md:hidden p-1.5 rounded-lg text-slate-300 hover:bg-white/[0.08] shrink-0"
          >
            <Menu className="w-5 h-5" />
          </button>
          <Avatar
            name={remotePeer.name}
            src={remotePeer.avatar}
            size="sm"
            status={isPeerConnected ? 'online' : remotePeer.status}
          />
          <div className="min-w-0">
            <h1 className="font-display font-semibold text-sm text-white truncate">
              {remotePeer.name}
            </h1>
          </div>
          <span
            className={`hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium shrink-0 ${
              isPeerConnected
                ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                : 'bg-amber-500/10 text-amber-300 border border-amber-500/25'
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                isPeerConnected ? 'bg-emerald-400' : 'bg-amber-400 animate-pulse'
              }`}
            />
            <span>{isPeerConnected ? 'P2P Connected' : 'Awaiting Peer'}</span>
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {isCallActive ? (
            <button
              type="button"
              onClick={onEndCall}
              className="px-2.5 sm:px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <PhoneOff className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">End Call</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onStartCall}
              className="px-2.5 sm:px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <PhoneCall className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Voice Call</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleCopyInviteLink}
            aria-label="Copy Personal Invite Link"
            className={`${
              searchOpen ? 'hidden sm:flex' : 'flex'
            } px-2.5 py-1.5 rounded-lg bg-[#4F6DF5]/15 hover:bg-[#4F6DF5] text-[#8FA5FF] hover:text-white text-xs font-medium items-center gap-1.5 transition-colors whitespace-nowrap`}
          >
            {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Link2 className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{copiedLink ? 'Copied Link' : 'My Link'}</span>
          </button>

          {searchOpen ? (
            <div className="flex items-center bg-[#0E1116] border border-white/[0.1] rounded-lg px-2 py-1 min-w-0">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter..."
                aria-label="Filter DM messages"
                className="bg-transparent text-xs text-slate-100 placeholder-slate-500 focus:outline-none w-24 sm:w-40 min-w-0"
                autoFocus
              />
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSearchOpen(false);
                }}
                aria-label="Clear DM search"
                className="text-slate-400 hover:text-white ml-1"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Search DM messages"
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06]"
            >
              <Search className="w-4 h-4" />
            </button>
          )}
        </div>
      </header>

      {/* Active 1-on-1 Voice / Screen Stage */}
      {(isCallActive || activeStreamToDisplay || remoteVoice) && (
        <div className="bg-[#0E1116] border-b border-white/[0.06] p-3 sm:p-4 space-y-3 shrink-0">
          {voiceNotice && (
            <div className="px-3 py-2 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 flex items-center justify-between gap-2">
              <span>{voiceNotice}</span>
              <button type="button" onClick={onDismissNotice} aria-label="Dismiss notice">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {soundboardActivity && (
            <div className="px-3 py-1.5 rounded-lg bg-[#161A22] border border-white/[0.08] text-xs text-slate-200 flex items-center gap-2">
              <Volume2 className="w-3.5 h-3.5 text-[#7D95FF]" />
              <span>
                <strong>{soundboardActivity.peerName}</strong> played{' '}
                <strong>{soundboardActivity.clipLabel}</strong>
              </span>
            </div>
          )}

          {activeStreamToDisplay && (
            <div className="h-[180px] sm:h-[260px] rounded-xl overflow-hidden border border-white/[0.08]">
              <VideoSurface stream={activeStreamToDisplay} muted={localScreenStream === activeStreamToDisplay} />
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-[#161A22] border border-white/[0.06]">
                <Avatar
                  name={localMember.name}
                  src={localMember.avatar}
                  size="sm"
                  speaking={localSpeaking && !isMuted}
                />
                <span className="text-xs font-medium text-white truncate max-w-[100px]">
                  {localMember.name}
                </span>
              </div>
              <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-[#161A22] border border-white/[0.06]">
                <Avatar
                  name={remotePeer.name}
                  src={remotePeer.avatar}
                  size="sm"
                  speaking={Boolean(remoteVoice?.speaking && !remoteVoice?.muted)}
                  status={isPeerConnected ? 'online' : 'idle'}
                />
                <span className="text-xs font-medium text-slate-200 truncate max-w-[100px]">
                  {remotePeer.name}
                </span>
              </div>
            </div>

            {isCallActive && (
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={onToggleMute}
                  aria-label={isMuted ? 'Unmute call' : 'Mute call'}
                  className={`p-2 rounded-lg text-xs ${
                    isMuted ? 'bg-rose-600 text-white' : 'bg-[#1E232E] text-slate-200 hover:bg-white/[0.1]'
                  }`}
                >
                  {isMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={onToggleDeafen}
                  aria-label={isDeafened ? 'Undeafen call' : 'Deafen call'}
                  className={`p-2 rounded-lg text-xs ${
                    isDeafened ? 'bg-rose-600 text-white' : 'bg-[#1E232E] text-slate-200 hover:bg-white/[0.1]'
                  }`}
                >
                  <Headphones className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={isScreenSharing ? onStopScreenShare : onStartDisplayShare}
                  aria-label={isScreenSharing ? 'Stop Screen Share' : 'Share Screen'}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 ${
                    isScreenSharing
                      ? 'bg-[#4F6DF5] text-white'
                      : 'bg-[#1E232E] text-slate-200 hover:bg-white/[0.1]'
                  }`}
                >
                  <MonitorUp className="w-3.5 h-3.5" />
                  <span>{isScreenSharing ? 'Stop' : 'Share'}</span>
                </button>
                {!isScreenSharing && (
                  <button
                    type="button"
                    onClick={onStartCanvasShare}
                    aria-label="Broadcast Canvas Feed"
                    className="px-2.5 py-1.5 rounded-lg bg-[#1E232E] hover:bg-white/[0.1] text-slate-200 text-xs font-medium flex items-center gap-1.5"
                  >
                    <Radio className="w-3.5 h-3.5 text-emerald-400" />
                    <span className="hidden sm:inline">Canvas</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSoundboardOpen((v) => !v)}
                  aria-label="Toggle DM Soundboard"
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium ${
                    soundboardOpen
                      ? 'bg-[#4F6DF5] text-white'
                      : 'bg-[#1E232E] text-slate-200 hover:bg-white/[0.1]'
                  }`}
                >
                  Soundboard
                </button>
              </div>
            )}
          </div>

          {isCallActive && soundboardOpen && (
            <div className="pt-2 border-t border-white/[0.06] grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {SOUNDBOARD_CLIPS.map((clip) => (
                <button
                  key={clip.id}
                  type="button"
                  onClick={() => onTriggerSoundboard(clip.id)}
                  className="px-2.5 py-1.5 rounded-lg bg-[#161A22] hover:bg-white/[0.08] border border-white/[0.07] text-xs font-medium text-slate-200 truncate text-left"
                >
                  {clip.label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Feed */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-2">
        {/* Peer Intro Banner Card */}
        <div className="rounded-2xl bg-[#12151B] border border-white/[0.06] overflow-hidden mb-4">
          <div className="h-16 w-full">
            <BannerBackdrop
              banner={remotePeer.banner}
              alt={`${remotePeer.name} banner`}
              className="w-full h-full"
            />
          </div>
          <div className="p-4 pt-0 flex flex-wrap items-end justify-between gap-3">
            <div className="flex items-end gap-3 -mt-6 min-w-0">
              <div className="p-1 rounded-full bg-[#12151B] shrink-0">
                <Avatar
                  name={remotePeer.name}
                  src={remotePeer.avatar}
                  size="lg"
                  status={isPeerConnected ? 'online' : remotePeer.status}
                />
              </div>
              <div className="min-w-0 pb-0.5">
                <h2 className="font-display font-semibold text-base text-white truncate">
                  {remotePeer.name}
                </h2>
                <p className="text-xs text-slate-400 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span className="truncate">
                    Private 1-on-1 WebRTC tunnel · Zero server logging
                  </span>
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0 sm:pt-3">
              <span className="text-[11px] font-mono text-slate-400 px-2 py-1 rounded-md bg-[#0E1116] border border-white/[0.06]">
                Room {conversation.infoHash.slice(0, 8)}
              </span>
            </div>
          </div>
        </div>

        {messages.map((msg) => {
          const isOwn = msg.authorId === localMember.id;
          const isEditing = editingId === msg.id;

          return (
            <div
              key={msg.id}
              onClick={(e) => {
                const target = e.target as HTMLElement;
                if (target.closest('button, a, input')) return;
                setActiveMobileMessageId((prevId) => (prevId === msg.id ? null : msg.id));
              }}
              className={`group relative rounded-lg px-2.5 py-1.5 hover:bg-white/[0.03] transition-colors ${
                activeMobileMessageId === msg.id ? 'bg-white/[0.04]' : ''
              }`}
            >
              {/* Desktop Hover Toolbar */}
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
                    <>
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
                    </>
                  )}
                </div>
              )}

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
                <Avatar
                  name={isOwn ? localMember.name : remotePeer.name}
                  src={isOwn ? localMember.avatar : remotePeer.avatar}
                  size="md"
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-baseline gap-2 mb-0.5">
                    <span className={`text-sm font-semibold ${isOwn ? 'text-[#8FA5FF]' : 'text-emerald-300'}`}>
                      {isOwn ? localMember.name : remotePeer.name}
                    </span>
                    <span className="text-[11px] font-mono tabular-nums text-slate-500">
                      {formatTime(msg.timestamp)}
                    </span>
                  </div>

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
                        className="w-full bg-[#0E1116] border border-[#4F6DF5]/60 rounded-lg px-3 py-1.5 text-sm text-slate-100 focus:outline-none"
                        autoFocus
                      />
                    </form>
                  ) : (
                    <div className="text-[14px] leading-relaxed text-slate-100 whitespace-pre-wrap break-words">
                      {msg.content}
                      {msg.editedAt && (
                        <span className="ml-1.5 text-[10px] text-slate-500">(edited)</span>
                      )}
                    </div>
                  )}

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
                            <img src={att.dataUrl} alt={att.name} className="max-h-64 object-contain" />
                          </a>
                        ) : (
                          <a
                            key={att.id}
                            href={att.dataUrl}
                            download={att.name}
                            className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#1E232E] border border-white/[0.08]"
                          >
                            <FileText className="w-4 h-4 text-[#7D95FF] shrink-0" />
                            <div className="min-w-0">
                              <div className="text-xs font-medium text-slate-200 truncate max-w-[180px]">
                                {att.name}
                              </div>
                              <div className="text-[11px] font-mono text-slate-400">
                                {formatBytes(att.size)}
                              </div>
                            </div>
                          </a>
                        )
                      )}
                    </div>
                  )}

                  {msg.reactions.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {msg.reactions.map((r) => {
                        const reacted = r.userIds.includes(localMember.id);
                        return (
                          <button
                            key={r.emoji}
                            type="button"
                            onClick={() => onToggleReaction(msg.id, r.emoji)}
                            className={`px-2 py-0.5 rounded-md text-xs flex items-center gap-1 border ${
                              reacted
                                ? 'bg-[#4F6DF5]/20 border-[#4F6DF5]/50 text-white'
                                : 'bg-[#1E232E] border-white/[0.07] text-slate-300'
                            }`}
                          >
                            <span>{r.emoji}</span>
                            <span className="font-mono tabular-nums text-[11px]">{r.userIds.length}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}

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
                        <>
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
                        </>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}
        <div ref={feedEndRef} />
      </div>

      {/* Composer */}
      <div className="px-3 sm:px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-1 shrink-0 relative">
        {typingPeerName && (
          <div className="text-[11px] text-slate-400 px-2 pb-1">
            <span className="font-medium text-slate-200">{typingPeerName}</span> is typing...
          </div>
        )}

        {fileError && (
          <div className="mb-2 px-3 py-1.5 rounded-lg bg-rose-500/15 border border-rose-500/30 text-xs text-rose-300 flex items-center justify-between">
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
            <button type="button" onClick={() => setReplyTo(null)} aria-label="Cancel reply">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {pendingAttachments.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-2">
            {pendingAttachments.map((att) => (
              <div
                key={att.id}
                className="px-2.5 py-1 rounded-lg bg-[#1E232E] border border-white/[0.08] text-xs text-slate-200 flex items-center gap-2"
              >
                <span className="truncate max-w-[140px]">{att.name}</span>
                <button
                  type="button"
                  onClick={() => setPendingAttachments((prev) => prev.filter((a) => a.id !== att.id))}
                >
                  <X className="w-3.5 h-3.5 text-slate-400" />
                </button>
              </div>
            ))}
          </div>
        )}

        {composerEmojiOpen && (
          <div className="absolute bottom-16 right-4 z-20 bg-[#1E232E] border border-white/[0.1] rounded-xl p-2 shadow-xl flex items-center gap-1 max-w-[calc(100vw-32px)] overflow-x-auto">
            {QUICK_EMOJIS.map((em) => (
              <button
                key={em}
                type="button"
                onClick={() => {
                  setDraft((d) => `${d}${em}`);
                  setComposerEmojiOpen(false);
                }}
                className="w-8 h-8 rounded-lg hover:bg-white/[0.1] flex items-center justify-center text-base shrink-0"
              >
                {em}
              </button>
            ))}
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          data-channel={DM_CHANNEL_ID}
          className={`flex items-center gap-1.5 sm:gap-2 bg-[#1E232E] border border-white/[0.08] px-2.5 sm:px-3 py-2 ${
            replyTo ? 'rounded-b-xl' : 'rounded-xl'
          }`}
        >
          <input ref={fileInputRef} type="file" onChange={handleFileSelect} className="hidden" />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            aria-label="Attach P2P file"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] shrink-0"
          >
            <Paperclip className="w-4 h-4" />
          </button>

          <input
            type="text"
            value={draft}
            onChange={(e) => handleDraftChange(e.target.value)}
            placeholder={`Message @${remotePeer.name} (P2P)`}
            aria-label={`Message ${remotePeer.name}`}
            className="flex-1 min-w-0 bg-transparent text-sm text-slate-100 placeholder-slate-500 focus:outline-none"
          />

          <button
            type="button"
            onClick={() => setComposerEmojiOpen((v) => !v)}
            aria-label="Insert emoji"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] shrink-0"
          >
            <Smile className="w-4 h-4" />
          </button>

          <button
            type="submit"
            disabled={!draft.trim() && pendingAttachments.length === 0}
            aria-label="Send direct message"
            className="p-2 rounded-lg bg-[#4F6DF5] hover:bg-[#3D5BE0] disabled:bg-white/[0.05] disabled:text-slate-500 text-white transition-colors shrink-0"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
};
