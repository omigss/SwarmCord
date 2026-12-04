import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Hash,
  Headphones,
  HeadphoneOff,
  KeyRound,
  Link2,
  Mic,
  MicOff,
  MonitorUp,
  PhoneOff,
  Plus,
  Settings,
  Shield,
  Volume2,
  X,
} from 'lucide-react';
import { validateBannerValue } from '../domain/avatar';
import { hasPermission } from '../domain/permissions';
import type { Channel, Member, Server } from '../domain/types';
import { Avatar } from './Avatar';
import { BannerBackdrop } from './BannerBackdrop';

interface ChannelSidebarProps {
  server: Server;
  localMember: Member;
  authEmail: string | null;
  activeChannelId: string;
  activeVoiceChannelId: string | null;
  connectedPeerCount: number;
  isMuted: boolean;
  isDeafened: boolean;
  isScreenSharing: boolean;
  onSelectChannel: (channel: Channel) => void;
  onOpenServerSettings: (tab?: 'overview' | 'roles' | 'channels' | 'privacy') => void;
  onOpenCreateChannel: (defaultType: 'text' | 'voice') => void;
  onOpenMagnetInvite: () => void;
  onOpenUserSettings: () => void;
  onOpenClaimAccount: () => void;
  onToggleMute: () => void;
  onToggleDeafen: () => void;
  onToggleScreenShare: () => void;
  onDisconnectVoice: () => void;
  onCloseMobileDrawer?: () => void;
}

export const ChannelSidebar: React.FC<ChannelSidebarProps> = ({
  server,
  localMember,
  authEmail,
  activeChannelId,
  activeVoiceChannelId,
  connectedPeerCount,
  isMuted,
  isDeafened,
  isScreenSharing,
  onSelectChannel,
  onOpenServerSettings,
  onOpenCreateChannel,
  onOpenMagnetInvite,
  onOpenUserSettings,
  onOpenClaimAccount,
  onToggleMute,
  onToggleDeafen,
  onToggleScreenShare,
  onDisconnectVoice,
  onCloseMobileDrawer,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [textExpanded, setTextExpanded] = useState(true);
  const [voiceExpanded, setVoiceExpanded] = useState(true);

  const canManageChannels = hasPermission(server, localMember.id, 'MANAGE_CHANNELS');
  const canManageRoles = hasPermission(server, localMember.id, 'MANAGE_ROLES');
  const canShareScreen = hasPermission(server, localMember.id, 'SHARE_SCREEN');

  const textChannels = server.channels.filter((c) => c.type === 'text');
  const voiceChannels = server.channels.filter((c) => c.type === 'voice');
  const activeVoiceChannel = server.channels.find((c) => c.id === activeVoiceChannelId);
  const validServerBanner = validateBannerValue(server.bannerUrl);

  return (
    <aside
      aria-label="Channels and Audio Controls"
      className="w-[min(276px,calc(100vw-108px))] md:w-[276px] shrink-0 bg-[#12151B] border-r border-white/[0.06] flex flex-col h-full select-none"
    >
      {/* Server Header (expands gracefully when custom server banner is configured) */}
      <div
        className={`relative border-b border-white/[0.06] shrink-0 ${
          validServerBanner ? 'h-24 flex flex-col justify-between' : 'h-12 flex items-center justify-between px-4'
        }`}
      >
        {validServerBanner && (
          <div className="absolute inset-0 overflow-hidden pointer-events-none">
            <BannerBackdrop
              banner={validServerBanner}
              alt={`${server.name} banner`}
              className="w-full h-full"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-black/45 via-black/25 to-[#12151B]/95" />
          </div>
        )}

        <div
          className={`relative z-10 w-full flex items-center justify-between gap-2 ${
            validServerBanner ? 'px-4 pt-3' : ''
          }`}
        >
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-expanded={menuOpen}
            aria-label={`Server options for ${server.name}`}
            className="flex-1 min-w-0 flex items-center justify-between gap-2 text-left py-1 rounded-md hover:text-white text-slate-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F6DF5]"
          >
            <span className="font-display font-semibold text-sm truncate drop-shadow-sm">
              {server.name}
            </span>
            <ChevronDown
              className={`w-4 h-4 text-slate-300 shrink-0 transition-transform duration-150 ${
                menuOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          {onCloseMobileDrawer && (
            <button
              type="button"
              onClick={onCloseMobileDrawer}
              aria-label="Close channel drawer"
              className="md:hidden p-1 rounded-lg bg-black/30 text-slate-200 hover:text-white shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {validServerBanner && (
          <div className="relative z-10 px-4 pb-2 flex items-center justify-between text-[11px] font-mono text-slate-200/90">
            <span>Swarm {server.infoHash.slice(0, 8)}</span>
            <span>{Object.keys(server.members).length} peer{Object.keys(server.members).length === 1 ? '' : 's'}</span>
          </div>
        )}

        {menuOpen && (
          <div
            role="menu"
            className={`absolute ${
              validServerBanner ? 'top-12' : 'top-13'
            } left-3 right-3 z-30 bg-[#1E232E] border border-white/[0.09] rounded-xl shadow-xl py-1.5`}
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                onOpenMagnetInvite();
              }}
              className="w-full px-3 py-2 text-left text-xs font-medium text-[#7D95FF] hover:bg-[#4F6DF5] hover:text-white flex items-center justify-between transition-colors"
            >
              <span>Invite via Magnet Link</span>
              <Link2 className="w-3.5 h-3.5" />
            </button>
            {canManageRoles && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenServerSettings('roles');
                }}
                className="w-full px-3 py-2 text-left text-xs font-medium text-slate-200 hover:bg-white/[0.06] flex items-center justify-between transition-colors"
              >
                <span>Roles & Permissions</span>
                <Shield className="w-3.5 h-3.5 text-slate-400" />
              </button>
            )}
            {canManageChannels && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenCreateChannel('text');
                }}
                className="w-full px-3 py-2 text-left text-xs font-medium text-slate-200 hover:bg-white/[0.06] flex items-center justify-between transition-colors"
              >
                <span>Create Channel</span>
                <Plus className="w-3.5 h-3.5 text-slate-400" />
              </button>
            )}
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                onOpenServerSettings('overview');
              }}
              className="w-full px-3 py-2 text-left text-xs font-medium text-slate-200 hover:bg-white/[0.06] flex items-center justify-between transition-colors"
            >
              <span>Server Settings</span>
              <Settings className="w-3.5 h-3.5 text-slate-400" />
            </button>
          </div>
        )}
      </div>

      {/* Scrollable Channels */}
      <div className="flex-1 overflow-y-auto px-2 py-3 space-y-4">
        {/* Text Channels */}
        <div>
          <div className="flex items-center justify-between px-2 mb-1">
            <button
              type="button"
              onClick={() => setTextExpanded((v) => !v)}
              aria-expanded={textExpanded}
              className="flex items-center gap-1 text-[11px] font-semibold tracking-wider text-slate-400 hover:text-slate-200 uppercase"
            >
              {textExpanded ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
              <span>Text Channels</span>
            </button>
            {canManageChannels && (
              <button
                type="button"
                onClick={() => onOpenCreateChannel('text')}
                aria-label="Create Text Channel"
                title="Create Text Channel"
                className="p-1 rounded text-slate-400 hover:text-slate-100 hover:bg-white/[0.06]"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {textExpanded && (
            <ul className="space-y-0.5">
              {textChannels.map((channel) => {
                const active = channel.id === activeChannelId;
                return (
                  <li key={channel.id}>
                    <button
                      type="button"
                      onClick={() => onSelectChannel(channel)}
                      className={`w-full px-2.5 py-1.5 rounded-lg flex items-center gap-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F6DF5] ${
                        active
                          ? 'bg-white/[0.09] text-white font-medium'
                          : 'text-slate-400 hover:text-slate-200 hover:bg-white/[0.04]'
                      }`}
                    >
                      <Hash className="w-4 h-4 shrink-0 text-slate-500" />
                      <span className="truncate">{channel.name}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Voice Channels */}
        <div>
          <div className="flex items-center justify-between px-2 mb-1">
            <button
              type="button"
              onClick={() => setVoiceExpanded((v) => !v)}
              aria-expanded={voiceExpanded}
              className="flex items-center gap-1 text-[11px] font-semibold tracking-wider text-slate-400 hover:text-slate-200 uppercase"
            >
              {voiceExpanded ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
              <span>Voice Channels</span>
            </button>
            {canManageChannels && (
              <button
                type="button"
                onClick={() => onOpenCreateChannel('voice')}
                aria-label="Create Voice Channel"
                title="Create Voice Channel"
                className="p-1 rounded text-slate-400 hover:text-slate-100 hover:bg-white/[0.06]"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {voiceExpanded && (
            <ul className="space-y-1">
              {voiceChannels.map((channel) => {
                const isConnectedHere = activeVoiceChannelId === channel.id;
                const isViewingHere = activeChannelId === channel.id;
                const participants = Object.values(server.voiceParticipants).filter(
                  (vp) => vp.channelId === channel.id
                );

                return (
                  <li key={channel.id}>
                    <button
                      type="button"
                      onClick={() => onSelectChannel(channel)}
                      className={`w-full px-2.5 py-1.5 rounded-lg flex items-center justify-between gap-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F6DF5] ${
                        isViewingHere || isConnectedHere
                          ? 'bg-white/[0.09] text-white font-medium'
                          : 'text-slate-400 hover:text-slate-200 hover:bg-white/[0.04]'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <Volume2
                          className={`w-4 h-4 shrink-0 ${
                            isConnectedHere ? 'text-emerald-400' : 'text-slate-500'
                          }`}
                        />
                        <span className="truncate">{channel.name}</span>
                      </span>
                      {participants.length > 0 && (
                        <span className="text-[11px] font-mono tabular-nums text-slate-400">
                          {participants.length}
                        </span>
                      )}
                    </button>

                    {/* Nested Voice Participants */}
                    {participants.length > 0 && (
                      <ul className="pl-6 pr-1 pt-1 space-y-0.5">
                        {participants.map((vp) => {
                          const member = server.members[vp.peerId];
                          if (!member) return null;
                          return (
                            <li
                              key={vp.peerId}
                              className="flex items-center justify-between gap-2 px-2 py-1 rounded-md text-xs text-slate-300"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <Avatar
                                  name={member.name}
                                  src={member.avatar}
                                  size="xs"
                                  speaking={vp.speaking && !vp.muted}
                                />
                                <span className="truncate">{member.name}</span>
                              </div>
                              <div className="flex items-center gap-1 shrink-0 text-slate-400">
                                {vp.screenSharing && (
                                  <span
                                    title="Sharing Screen"
                                    className="text-[10px] font-mono font-semibold text-rose-400"
                                  >
                                    LIVE
                                  </span>
                                )}
                                {vp.muted && <MicOff className="w-3 h-3 text-rose-400" />}
                                {vp.deafened && <HeadphoneOff className="w-3 h-3 text-rose-400" />}
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      {/* Voice Connected Dock (when inside a voice channel) */}
      {activeVoiceChannel && (
        <div className="px-3 py-2.5 border-t border-white/[0.06] bg-[#161A22]">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
                <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                <span className="truncate">Voice Connected</span>
              </div>
              <div className="text-[11px] text-slate-400 truncate">
                {activeVoiceChannel.name} · {connectedPeerCount} peer{connectedPeerCount === 1 ? '' : 's'}
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {canShareScreen && (
                <button
                  type="button"
                  onClick={onToggleScreenShare}
                  aria-label={isScreenSharing ? 'Stop Screen Share' : 'Share Screen'}
                  title={isScreenSharing ? 'Stop Screen Share' : 'Share Screen'}
                  className={`p-1.5 rounded-lg transition-colors ${
                    isScreenSharing
                      ? 'bg-[#4F6DF5] text-white'
                      : 'text-slate-300 hover:bg-white/[0.08] hover:text-white'
                  }`}
                >
                  <MonitorUp className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={onDisconnectVoice}
                aria-label="Disconnect Voice"
                title="Disconnect Voice"
                className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/20 hover:text-rose-300 transition-colors"
              >
                <PhoneOff className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bottom User & Audio Dock */}
      <div className="h-[58px] px-2 border-t border-white/[0.06] bg-[#0E1116] flex items-center justify-between gap-1">
        <button
          type="button"
          onClick={onOpenUserSettings}
          aria-label="Edit local profile and peer identity"
          className="flex items-center gap-2 min-w-0 px-1.5 py-1 rounded-lg hover:bg-white/[0.06] transition-colors text-left flex-1"
        >
          <Avatar
            name={localMember.name}
            src={localMember.avatar}
            size="sm"
            status={localMember.status}
          />
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-100 truncate">{localMember.name}</div>
            <div className="text-[11px] font-mono text-slate-400 truncate">
              {authEmail ? authEmail : localMember.fingerprint.slice(0, 8)}
            </div>
          </div>
        </button>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={isMuted ? 'Unmute Microphone' : 'Mute Microphone'}
            title={isMuted ? 'Unmute' : 'Mute'}
            className={`p-1 rounded-lg transition-colors ${
              isMuted
                ? 'text-rose-400 bg-rose-500/10 hover:bg-rose-500/20'
                : 'text-slate-300 hover:bg-white/[0.08] hover:text-white'
            }`}
          >
            {isMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={onToggleDeafen}
            aria-label={isDeafened ? 'Undeafen Audio' : 'Deafen Audio'}
            title={isDeafened ? 'Undeafen' : 'Deafen'}
            className={`p-1 rounded-lg transition-colors ${
              isDeafened
                ? 'text-rose-400 bg-rose-500/10 hover:bg-rose-500/20'
                : 'text-slate-300 hover:bg-white/[0.08] hover:text-white'
            }`}
          >
            {isDeafened ? <HeadphoneOff className="w-4 h-4" /> : <Headphones className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={onOpenClaimAccount}
            aria-label={authEmail ? 'Manage Claimed Account' : 'Claim Account'}
            title={authEmail ? 'Claimed Account' : 'Claim Account'}
            className={`p-1 rounded-lg transition-colors ${
              authEmail
                ? 'text-emerald-400 hover:bg-emerald-500/15'
                : 'text-[#7D95FF] hover:bg-white/[0.08]'
            }`}
          >
            <KeyRound className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onOpenUserSettings}
            aria-label="User Settings"
            title="User Settings"
            className="p-1 rounded-lg text-slate-300 hover:bg-white/[0.08] hover:text-white transition-colors"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </div>
    </aside>
  );
};
