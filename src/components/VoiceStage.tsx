import React, { useEffect, useRef, useState } from 'react';
import {
  Headphones,
  HeadphoneOff,
  Maximize2,
  Menu,
  Mic,
  MicOff,
  Minimize2,
  MonitorOff,
  MonitorUp,
  Music2,
  PhoneOff,
  Radio,
  Users,
  Volume2,
} from 'lucide-react';
import { hasPermission } from '../domain/permissions';
import { SOUNDBOARD_CLIPS, type SoundboardClipId } from '../domain/soundboard';
import type { Channel, Member, Server } from '../domain/types';
import type { PeerMediaFeeds } from '../p2p/p2pEngine';
import { Avatar } from './Avatar';

export interface SoundboardActivity {
  peerId: string;
  peerName: string;
  clipId: SoundboardClipId;
  clipLabel: string;
  accent: string;
  timestamp: number;
}

interface VoiceStageProps {
  server: Server;
  channel: Channel;
  localMember: Member;
  activeVoiceChannelId: string | null;
  isMuted: boolean;
  isDeafened: boolean;
  isScreenSharing: boolean;
  localSpeaking: boolean;
  localScreenStream: MediaStream | null;
  remoteMedia: Record<string, PeerMediaFeeds>;
  voiceNotice: string | null;
  soundboardActivity: SoundboardActivity | null;
  showMembers: boolean;
  onToggleMembers: () => void;
  onOpenMobileMenu: () => void;
  onJoinVoice: (channelId: string) => void;
  onDisconnectVoice: () => void;
  onToggleMute: () => void;
  onToggleDeafen: () => void;
  onStartDisplayShare: () => void;
  onStartCanvasShare: () => void;
  onStopScreenShare: () => void;
  onTriggerSoundboard: (clipId: SoundboardClipId) => void;
  onDismissNotice: () => void;
}

const VideoFeedTile: React.FC<{
  stream: MediaStream;
  ownerName: string;
  isLocal: boolean;
  focused: boolean;
  onToggleFocus: () => void;
}> = ({ stream, ownerName, isLocal, focused, onToggleFocus }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    el.srcObject = stream;
    el.play().catch(() => {});
  }, [stream]);

  const toggleFullscreen = () => {
    const el = containerRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      el.requestFullscreen?.().catch(() => {});
    }
  };

  return (
    <div
      ref={containerRef}
      className={`relative rounded-2xl overflow-hidden bg-[#0B0D10] border border-white/[0.08] flex items-center justify-center ${
        focused ? 'w-full h-[240px] sm:h-[360px] md:h-[460px]' : 'w-full aspect-video'
      }`}
    >
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted={isLocal}
        className="w-full h-full object-contain"
      />
      <div className="absolute inset-x-0 bottom-0 p-3 bg-gradient-to-t from-black/85 via-black/40 to-transparent flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-white font-medium">
          <span className="w-2 h-2 rounded-full bg-rose-500" />
          <span>{ownerName} · Screen Share</span>
          {isLocal && <span className="text-slate-300">(Local Feed)</span>}
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleFocus}
            aria-label={focused ? 'Exit Theater View' : 'Theater View'}
            className="p-1.5 rounded-lg bg-black/50 hover:bg-black/80 text-white transition-colors"
          >
            {focused ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label="Fullscreen Stream"
            className="px-2.5 py-1 rounded-lg bg-black/50 hover:bg-black/80 text-white text-xs font-medium transition-colors"
          >
            Fullscreen
          </button>
        </div>
      </div>
    </div>
  );
};

export const VoiceStage: React.FC<VoiceStageProps> = ({
  server,
  channel,
  localMember,
  activeVoiceChannelId,
  isMuted,
  isDeafened,
  isScreenSharing,
  localSpeaking,
  localScreenStream,
  remoteMedia,
  voiceNotice,
  soundboardActivity,
  showMembers,
  onToggleMembers,
  onOpenMobileMenu,
  onJoinVoice,
  onDisconnectVoice,
  onToggleMute,
  onToggleDeafen,
  onStartDisplayShare,
  onStartCanvasShare,
  onStopScreenShare,
  onTriggerSoundboard,
  onDismissNotice,
}) => {
  const [focusedStreamPeerId, setFocusedStreamPeerId] = useState<string | null>(null);
  const [soundboardOpen, setSoundboardOpen] = useState(false);
  const [recentClipId, setRecentClipId] = useState<SoundboardClipId | null>(null);

  const isConnectedToThisChannel = activeVoiceChannelId === channel.id;
  const canConnect = hasPermission(server, localMember.id, 'CONNECT_VOICE');
  const canSpeak = hasPermission(server, localMember.id, 'SPEAK_VOICE');
  const canShareScreen = hasPermission(server, localMember.id, 'SHARE_SCREEN');

  const participants = Object.values(server.voiceParticipants).filter(
    (vp) => vp.channelId === channel.id
  );

  // Gather active screen share streams for this channel
  const screenFeeds: Array<{ peerId: string; ownerName: string; stream: MediaStream; isLocal: boolean }> = [];
  if (isConnectedToThisChannel && localScreenStream) {
    screenFeeds.push({
      peerId: localMember.id,
      ownerName: localMember.name,
      stream: localScreenStream,
      isLocal: true,
    });
  }
  for (const vp of participants) {
    if (vp.peerId === localMember.id) continue;
    const feed = remoteMedia[vp.peerId];
    if (feed?.screenStream) {
      const m = server.members[vp.peerId];
      screenFeeds.push({
        peerId: vp.peerId,
        ownerName: m?.name || 'Peer',
        stream: feed.screenStream,
        isLocal: false,
      });
    }
  }

  const handleClipClick = (clipId: SoundboardClipId) => {
    setRecentClipId(clipId);
    onTriggerSoundboard(clipId);
    window.setTimeout(() => {
      setRecentClipId((prev) => (prev === clipId ? null : prev));
    }, 450);
  };

  return (
    <div className="flex-1 flex flex-col min-w-0 h-full bg-[#161A22]">
      {/* Top Bar */}
      <header className="h-12 px-4 border-b border-white/[0.06] flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open Server and Channel Drawer"
            className="md:hidden p-1.5 rounded-lg text-slate-300 hover:bg-white/[0.08]"
          >
            <Menu className="w-5 h-5" />
          </button>
          <Volume2 className="w-5 h-5 text-emerald-400 shrink-0" />
          <h1 className="font-display font-semibold text-sm text-white whitespace-nowrap shrink-0">
            {channel.name}
          </h1>
          <span className="hidden sm:inline text-xs text-slate-400">
            · {participants.length} in voice
          </span>
        </div>

        <button
          type="button"
          onClick={onToggleMembers}
          aria-label={showMembers ? 'Hide Member List' : 'Show Member List'}
          className={`p-2 rounded-lg transition-colors ${
            showMembers
              ? 'text-white bg-white/[0.08]'
              : 'text-slate-400 hover:text-white hover:bg-white/[0.06]'
          }`}
        >
          <Users className="w-4 h-4" />
        </button>
      </header>

      {/* Main Stage */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 flex flex-col gap-4 sm:gap-6">
        {voiceNotice && (
          <div className="px-4 py-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 flex items-center justify-between gap-3">
            <span>{voiceNotice}</span>
            <div className="flex items-center gap-2 shrink-0">
              {isConnectedToThisChannel && canShareScreen && !isScreenSharing && (
                <button
                  type="button"
                  onClick={onStartCanvasShare}
                  className="px-2.5 py-1 rounded-md bg-amber-500/20 hover:bg-amber-500/30 text-amber-100 font-medium"
                >
                  Broadcast Canvas Feed
                </button>
              )}
              <button
                type="button"
                onClick={onDismissNotice}
                className="text-amber-300 hover:text-white font-medium"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {isConnectedToThisChannel && soundboardActivity && (
          <div
            role="status"
            className="px-4 py-2.5 rounded-xl bg-[#12151B] border border-white/[0.1] flex items-center justify-between gap-3 text-xs"
          >
            <div className="flex items-center gap-2.5 text-slate-200">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: soundboardActivity.accent }}
              />
              <span>
                <strong className="text-white">{soundboardActivity.peerName}</strong> played{' '}
                <strong className="text-white">{soundboardActivity.clipLabel}</strong> on the voice mesh
              </span>
            </div>
            <span className="font-mono text-[11px] text-slate-400 shrink-0">P2P Audio</span>
          </div>
        )}

        {!isConnectedToThisChannel ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center max-w-md mx-auto">
            <div className="w-16 h-16 rounded-2xl bg-[#1E232E] border border-white/[0.08] flex items-center justify-center mb-4">
              <Volume2 className="w-8 h-8 text-emerald-400" />
            </div>
            <h2 className="font-display font-semibold text-xl text-white mb-2">{channel.name}</h2>
            <p className="text-sm text-slate-400 mb-6 leading-relaxed">
              {channel.topic || 'Direct peer-to-peer WebRTC voice & screen sharing with zero server logging.'}
            </p>
            <button
              type="button"
              disabled={!canConnect}
              onClick={() => onJoinVoice(channel.id)}
              className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-white/[0.08] disabled:text-slate-500 text-white text-sm font-semibold transition-colors"
            >
              {canConnect ? 'Join Voice Channel' : 'Voice Connect Permission Required'}
            </button>
          </div>
        ) : (
          <>
            {/* Active Screen Share Stage */}
            {screenFeeds.length > 0 && (
              <div className="space-y-4">
                {screenFeeds
                  .filter((f) => !focusedStreamPeerId || f.peerId === focusedStreamPeerId)
                  .map((feed) => (
                    <VideoFeedTile
                      key={feed.peerId}
                      stream={feed.stream}
                      ownerName={feed.ownerName}
                      isLocal={feed.isLocal}
                      focused={focusedStreamPeerId === feed.peerId}
                      onToggleFocus={() =>
                        setFocusedStreamPeerId(
                          focusedStreamPeerId === feed.peerId ? null : feed.peerId
                        )
                      }
                    />
                  ))}
              </div>
            )}

            {/* Voice Participant Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {participants.map((vp) => {
                const member = server.members[vp.peerId];
                if (!member) return null;
                const isSelf = vp.peerId === localMember.id;
                const speaking = isSelf ? localSpeaking && !isMuted : vp.speaking && !vp.muted;
                const muted = isSelf ? isMuted : vp.muted;
                const deafened = isSelf ? isDeafened : vp.deafened;

                return (
                  <div
                    key={vp.peerId}
                    className={`rounded-2xl bg-[#12151B] border p-6 flex flex-col items-center justify-center gap-3 transition-colors ${
                      speaking ? 'border-emerald-500/70' : 'border-white/[0.06]'
                    }`}
                  >
                    <Avatar
                      name={member.name}
                      src={member.avatar}
                      size="xl"
                      speaking={speaking}
                    />
                    <div className="text-center">
                      <div className="text-sm font-semibold text-white">
                        {member.name} {isSelf ? '(You)' : ''}
                      </div>
                      <div className="text-xs text-slate-400 mt-0.5 flex items-center justify-center gap-2">
                        {muted && (
                          <span className="text-rose-400 flex items-center gap-1">
                            <MicOff className="w-3 h-3" /> Muted
                          </span>
                        )}
                        {deafened && (
                          <span className="text-rose-400 flex items-center gap-1">
                            <HeadphoneOff className="w-3 h-3" /> Deafened
                          </span>
                        )}
                        {!muted && !deafened && (
                          <span className={speaking ? 'text-emerald-400' : 'text-slate-400'}>
                            {speaking ? 'Speaking' : 'Connected'}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Soundboard Drawer */}
      {isConnectedToThisChannel && soundboardOpen && (
        <section
          aria-label="Channel Soundboard"
          className="px-4 sm:px-6 py-3 sm:py-4 border-t border-white/[0.06] bg-[#141820] shrink-0 max-h-[38dvh] overflow-y-auto"
        >
          <div className="max-w-3xl mx-auto space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Music2 className="w-4 h-4 text-[#7D95FF]" />
                <h2 className="font-display font-semibold text-xs text-white uppercase tracking-wider">
                  Soundboard
                </h2>
                <span className="hidden sm:inline text-xs text-slate-400">
                  · Broadcasts live to all peers in {channel.name}
                </span>
              </div>
              {!canSpeak && (
                <span className="text-xs text-rose-400">Speak permission required</span>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {SOUNDBOARD_CLIPS.map((clip) => {
                const isPlaying = recentClipId === clip.id;
                return (
                  <button
                    key={clip.id}
                    type="button"
                    disabled={!canSpeak}
                    onClick={() => handleClipClick(clip.id)}
                    className={`px-3 py-2.5 rounded-xl border text-left transition-all flex items-center justify-between gap-2 disabled:opacity-40 ${
                      isPlaying
                        ? 'bg-[#4F6DF5]/25 border-[#4F6DF5] text-white'
                        : 'bg-[#0E1116] border-white/[0.07] hover:bg-[#1E232E] hover:border-white/[0.15] text-slate-200'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: clip.accent }}
                      />
                      <span className="text-xs font-semibold truncate">{clip.label}</span>
                    </div>
                    <span className="text-[10px] font-mono text-slate-500 shrink-0">
                      {(clip.durationMs / 1000).toFixed(1)}s
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* Bottom Voice & Screen Control Bar */}
      {isConnectedToThisChannel && (
        <div className="px-3 sm:px-6 py-3 sm:py-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-white/[0.06] bg-[#12151B] flex flex-wrap items-center justify-center gap-2 sm:gap-3 shrink-0">
          <button
            type="button"
            disabled={!canSpeak}
            onClick={onToggleMute}
            className={`px-3 sm:px-4 py-2 sm:py-2.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 sm:gap-2 transition-colors ${
              isMuted
                ? 'bg-rose-600/20 text-rose-300 hover:bg-rose-600/30'
                : 'bg-[#1E232E] text-slate-100 hover:bg-white/[0.1]'
            } disabled:opacity-40`}
          >
            {isMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            <span>{isMuted ? 'Unmute' : 'Mute'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleDeafen}
            className={`px-3 sm:px-4 py-2 sm:py-2.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 sm:gap-2 transition-colors ${
              isDeafened
                ? 'bg-rose-600/20 text-rose-300 hover:bg-rose-600/30'
                : 'bg-[#1E232E] text-slate-100 hover:bg-white/[0.1]'
            }`}
          >
            {isDeafened ? <HeadphoneOff className="w-4 h-4" /> : <Headphones className="w-4 h-4" />}
            <span>{isDeafened ? 'Undeafen' : 'Deafen'}</span>
          </button>

          <button
            type="button"
            aria-expanded={soundboardOpen}
            onClick={() => setSoundboardOpen((v) => !v)}
            className={`px-3 sm:px-4 py-2 sm:py-2.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 sm:gap-2 transition-colors whitespace-nowrap shrink-0 ${
              soundboardOpen
                ? 'bg-[#4F6DF5] text-white hover:bg-[#3D5BE0]'
                : 'bg-[#1E232E] text-slate-100 hover:bg-white/[0.1]'
            }`}
          >
            <Music2 className="w-4 h-4" />
            <span>Soundboard</span>
          </button>

          {canShareScreen && (
            <>
              <button
                type="button"
                onClick={isScreenSharing ? onStopScreenShare : onStartDisplayShare}
                className={`px-3 sm:px-4 py-2 sm:py-2.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 sm:gap-2 transition-colors ${
                  isScreenSharing
                    ? 'bg-[#4F6DF5] text-white hover:bg-[#3D5BE0]'
                    : 'bg-[#1E232E] text-slate-100 hover:bg-white/[0.1]'
                }`}
              >
                {isScreenSharing ? (
                  <>
                    <MonitorOff className="w-4 h-4" />
                    <span>Stop Sharing</span>
                  </>
                ) : (
                  <>
                    <MonitorUp className="w-4 h-4" />
                    <span>Share Screen</span>
                  </>
                )}
              </button>

              {!isScreenSharing && (
                <button
                  type="button"
                  onClick={onStartCanvasShare}
                  title="Broadcast a live synthetic canvas stream for P2P testing"
                  className="px-3 sm:px-4 py-2 sm:py-2.5 rounded-xl text-xs font-semibold bg-[#1E232E] text-slate-300 hover:bg-white/[0.1] hover:text-white flex items-center gap-1.5 sm:gap-2 transition-colors"
                >
                  <Radio className="w-4 h-4 text-[#7D95FF]" />
                  <span>Canvas Feed</span>
                </button>
              )}
            </>
          )}

          <button
            type="button"
            onClick={onDisconnectVoice}
            className="px-3 sm:px-4 py-2 sm:py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold flex items-center gap-1.5 sm:gap-2 transition-colors"
          >
            <PhoneOff className="w-4 h-4" />
            <span>Disconnect</span>
          </button>
        </div>
      )}
    </div>
  );
};
