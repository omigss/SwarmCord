import React from 'react';
import {
  Headphones,
  KeyRound,
  Mic,
  MicOff,
  PhoneOff,
  Plus,
  Settings,
  UserPlus,
  Volume2,
  X,
} from 'lucide-react';
import type { DirectConversation, Member } from '../domain/types';
import { Avatar } from './Avatar';

interface DirectSidebarProps {
  conversations: DirectConversation[];
  activeDmId?: string;
  peerStatusByDm: Record<string, { connectedPeerIds: string[]; trackerConnected: boolean }>;
  localMember: Member;
  authEmail: string | null;
  activeVoiceLabel?: string | null;
  isMuted: boolean;
  isDeafened: boolean;
  onSelectDm: (dmId: string) => void;
  onOpenAddPerson: () => void;
  onOpenUserSettings: () => void;
  onOpenClaimAccount: () => void;
  onToggleMute: () => void;
  onToggleDeafen: () => void;
  onDisconnectVoice: () => void;
  onCloseMobileDrawer?: () => void;
}

export const DirectSidebar: React.FC<DirectSidebarProps> = ({
  conversations,
  activeDmId,
  peerStatusByDm,
  localMember,
  authEmail,
  activeVoiceLabel,
  isMuted,
  isDeafened,
  onSelectDm,
  onOpenAddPerson,
  onOpenUserSettings,
  onOpenClaimAccount,
  onToggleMute,
  onToggleDeafen,
  onDisconnectVoice,
  onCloseMobileDrawer,
}) => {
  return (
    <aside
      aria-label="Direct Messages"
      className="w-[min(276px,calc(100vw-108px))] md:w-[276px] shrink-0 bg-[#12151B] border-r border-white/[0.06] flex flex-col h-full select-none"
    >
      {/* Header */}
      <div className="h-12 px-4 border-b border-white/[0.06] flex items-center justify-between gap-2 shrink-0">
        <span className="font-display font-semibold text-sm text-white truncate">
          Direct Messages
        </span>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onOpenAddPerson}
            aria-label="Add Person or Start Direct Message"
            title="Add Person by Name or Link"
            className="p-1.5 rounded-lg bg-[#4F6DF5]/15 hover:bg-[#4F6DF5] text-[#8FA5FF] hover:text-white transition-colors"
          >
            <Plus className="w-4 h-4" />
          </button>
          {onCloseMobileDrawer && (
            <button
              type="button"
              onClick={onCloseMobileDrawer}
              aria-label="Close Direct Messages Drawer"
              className="md:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06]"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Add Person CTA */}
      <div className="p-2.5 border-b border-white/[0.04] shrink-0">
        <button
          type="button"
          onClick={onOpenAddPerson}
          className="w-full px-3 py-2 rounded-lg bg-[#0E1116] hover:bg-white/[0.05] border border-white/[0.07] text-xs font-medium text-slate-300 hover:text-white flex items-center gap-2 transition-colors"
        >
          <UserPlus className="w-3.5 h-3.5 text-[#7D95FF] shrink-0" />
          <span className="truncate">Find by name or invite link</span>
        </button>
      </div>

      {/* Conversation List */}
      <div className="flex-1 overflow-y-auto px-2 py-3 space-y-1">
        {conversations.length === 0 ? (
          <div className="px-3 py-6 text-center space-y-2">
            <p className="text-xs text-slate-400 leading-relaxed">
              No direct P2P conversations yet.
            </p>
            <button
              type="button"
              onClick={onOpenAddPerson}
              className="px-3 py-1.5 rounded-lg bg-[#4F6DF5] hover:bg-[#3D5BE0] text-white text-xs font-medium"
            >
              Add First Peer
            </button>
          </div>
        ) : (
          conversations.map((dm) => {
            const active = dm.id === activeDmId;
            const status = peerStatusByDm[dm.id];
            const isConnected = (status?.connectedPeerIds.length || 0) > 0;
            const inVoice = Object.keys(dm.voiceParticipants).length > 0;

            return (
              <button
                key={dm.id}
                type="button"
                onClick={() => onSelectDm(dm.id)}
                className={`w-full px-2.5 py-2 rounded-xl flex items-center justify-between gap-2.5 text-left transition-colors ${
                  active
                    ? 'bg-white/[0.1] text-white'
                    : 'text-slate-300 hover:bg-white/[0.04] hover:text-white'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Avatar
                    name={dm.remotePeer.name}
                    src={dm.remotePeer.avatar}
                    size="sm"
                    status={isConnected ? 'online' : dm.remotePeer.status}
                  />
                  <div className="min-w-0">
                    <div className="text-sm font-medium truncate">{dm.remotePeer.name}</div>
                    <div className="text-[11px] text-slate-400 truncate">
                      {isConnected ? 'P2P Connected' : 'Direct P2P Ready'}
                    </div>
                  </div>
                </div>
                {inVoice && (
                  <Volume2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-label="In P2P Call" />
                )}
              </button>
            );
          })
        )}
      </div>

      {/* Active Call Dock */}
      {activeVoiceLabel && (
        <div className="px-3 py-2.5 bg-[#0E1116] border-t border-white/[0.06] flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span className="text-xs font-semibold text-emerald-400">P2P Call Connected</span>
            </div>
            <div className="text-[11px] text-slate-400 truncate">{activeVoiceLabel}</div>
          </div>
          <button
            type="button"
            onClick={onDisconnectVoice}
            aria-label="Disconnect Call"
            className="p-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-600 text-rose-400 hover:text-white transition-colors"
          >
            <PhoneOff className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Local User Identity Footer */}
      <div className="h-[54px] px-3 bg-[#0E1116]/90 border-t border-white/[0.06] flex items-center justify-between gap-2 shrink-0">
        <button
          type="button"
          onClick={onOpenUserSettings}
          aria-label="Open User Profile Settings"
          className="flex items-center gap-2.5 min-w-0 rounded-lg p-1 -ml-1 hover:bg-white/[0.05] transition-colors text-left"
        >
          <Avatar
            name={localMember.name}
            src={localMember.avatar}
            size="sm"
            status={localMember.status}
          />
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-100 truncate max-w-[100px]">
              {localMember.name}
            </div>
            <div className="text-[10px] font-mono text-slate-400 truncate max-w-[100px]">
              {authEmail ? authEmail : localMember.fingerprint.slice(0, 8)}
            </div>
          </div>
        </button>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={isMuted ? 'Unmute microphone' : 'Mute microphone'}
            className={`p-1.5 rounded-lg transition-colors ${
              isMuted
                ? 'text-rose-400 bg-rose-500/15 hover:bg-rose-500/25'
                : 'text-slate-400 hover:text-white hover:bg-white/[0.06]'
            }`}
          >
            {isMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={onToggleDeafen}
            aria-label={isDeafened ? 'Undeafen audio' : 'Deafen audio'}
            className={`p-1.5 rounded-lg transition-colors ${
              isDeafened
                ? 'text-rose-400 bg-rose-500/15 hover:bg-rose-500/25'
                : 'text-slate-400 hover:text-white hover:bg-white/[0.06]'
            }`}
          >
            <Headphones className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onOpenClaimAccount}
            aria-label={authEmail ? 'Manage Claimed Account' : 'Claim Account'}
            className={`p-1.5 rounded-lg transition-colors ${
              authEmail
                ? 'text-emerald-400 hover:bg-emerald-500/15'
                : 'text-[#7D95FF] hover:bg-[#4F6DF5]/15'
            }`}
          >
            <KeyRound className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onOpenUserSettings}
            aria-label="User Settings"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06]"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </div>
    </aside>
  );
};
