import React from 'react';
import { KeyRound, Magnet, Menu, Plus, Settings, ShieldCheck, UserPlus } from 'lucide-react';
import type { Member } from '../domain/types';
import { Avatar } from './Avatar';
import { BannerBackdrop } from './BannerBackdrop';

interface EmptyWorkspaceProps {
  localIdentity: Member;
  authEmail: string | null;
  onCreateServer: () => void;
  onJoinMagnet: () => void;
  onOpenAddPerson: () => void;
  onOpenClaimAccount: (mode: 'claim' | 'signin') => void;
  onOpenUserSettings: () => void;
  onOpenMobileMenu: () => void;
}

export const EmptyWorkspace: React.FC<EmptyWorkspaceProps> = ({
  localIdentity,
  authEmail,
  onCreateServer,
  onJoinMagnet,
  onOpenAddPerson,
  onOpenClaimAccount,
  onOpenUserSettings,
  onOpenMobileMenu,
}) => {
  return (
    <div className="flex-1 flex flex-col min-w-0 h-full bg-[#161A22]">
      {/* Top Bar */}
      <header className="h-12 px-3 sm:px-4 border-b border-white/[0.06] flex items-center justify-between gap-2 sm:gap-4 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open Server Rail Drawer"
            className="md:hidden p-1.5 rounded-lg text-slate-300 hover:bg-white/[0.08] shrink-0"
          >
            <Menu className="w-5 h-5" />
          </button>
          <Magnet className="w-5 h-5 text-[#7D95FF] shrink-0" />
          <h1 className="font-display font-semibold text-sm text-white truncate">
            SwarmCord Lobby
          </h1>
        </div>

        <button
          type="button"
          onClick={() => onOpenClaimAccount(authEmail ? 'claim' : 'signin')}
          className="px-2.5 sm:px-3 py-1.5 rounded-lg bg-[#1E232E] hover:bg-white/[0.1] text-xs font-medium text-slate-200 flex items-center gap-1.5 transition-colors min-w-0 max-w-[175px] sm:max-w-none shrink-0"
        >
          <KeyRound className="w-3.5 h-3.5 text-[#7D95FF] shrink-0" />
          <span className="truncate">{authEmail ? authEmail : 'Sign In / Claim'}</span>
        </button>
      </header>

      {/* Center Empty Lobby */}
      <div className="flex-1 overflow-y-auto flex items-center justify-center p-4 sm:p-6">
        <div className="max-w-2xl w-full space-y-6 sm:space-y-8 text-center my-auto">
          <div className="space-y-3">
            <div className="mx-auto w-16 h-16 rounded-2xl bg-[#12151B] border border-white/[0.08] flex items-center justify-center">
              <Avatar name={localIdentity.name} src={localIdentity.avatar} size="lg" />
            </div>
            <h2 className="font-display font-semibold text-xl sm:text-2xl text-white">
              You have no servers yet
            </h2>
            <p className="text-sm text-slate-400 leading-relaxed max-w-md mx-auto">
              Start an encrypted peer-to-peer server, add someone directly by profile name or invite link, or sign in to restore saved servers.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 sm:gap-4 text-left">
            <button
              type="button"
              onClick={onOpenAddPerson}
              className="p-4 sm:p-5 rounded-2xl bg-[#12151B] hover:bg-[#1A1F29] border border-white/[0.08] hover:border-[#4F6DF5]/60 transition-colors flex flex-col gap-3 group"
            >
              <div className="w-10 h-10 rounded-xl bg-[#4F6DF5]/15 text-[#7D95FF] flex items-center justify-center">
                <UserPlus className="w-5 h-5" />
              </div>
              <div>
                <div className="font-display font-semibold text-sm text-white">
                  Add Person & Talk (P2P)
                </div>
                <div className="text-xs text-slate-400 mt-1 leading-relaxed">
                  Find peers by profile name or paste a personal invite link to chat & call 1-on-1.
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={onCreateServer}
              className="p-4 sm:p-5 rounded-2xl bg-[#12151B] hover:bg-[#1A1F29] border border-white/[0.08] hover:border-[#4F6DF5]/60 transition-colors flex flex-col gap-3 group"
            >
              <div className="w-10 h-10 rounded-xl bg-[#4F6DF5]/15 text-[#7D95FF] flex items-center justify-center">
                <Plus className="w-5 h-5" />
              </div>
              <div>
                <div className="font-display font-semibold text-sm text-white">
                  Create Private Server
                </div>
                <div className="text-xs text-slate-400 mt-1 leading-relaxed">
                  Generate a fresh cryptographic magnet link with customizable roles and voice channels.
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={onJoinMagnet}
              className="p-4 sm:p-5 rounded-2xl bg-[#12151B] hover:bg-[#1A1F29] border border-white/[0.08] hover:border-emerald-500/60 transition-colors flex flex-col gap-3 group"
            >
              <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center">
                <Magnet className="w-5 h-5" />
              </div>
              <div>
                <div className="font-display font-semibold text-sm text-white">
                  Join via Magnet Link
                </div>
                <div className="text-xs text-slate-400 mt-1 leading-relaxed">
                  Paste an invite magnet URI, infoHash, or direct WebRTC SDP offer token from a friend.
                </div>
              </div>
            </button>
          </div>

          {/* Local Profile Card with Custom Banner */}
          <div className="rounded-2xl bg-[#12151B] border border-white/[0.06] overflow-hidden text-left">
            <div className="h-14 w-full">
              <BannerBackdrop
                banner={localIdentity.banner}
                alt={`${localIdentity.name} profile banner`}
                className="w-full h-full"
              />
            </div>

            <div className="p-4 pt-0 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-end gap-3 min-w-0 -mt-5">
                <div className="p-1 rounded-full bg-[#12151B] shrink-0">
                  <Avatar
                    name={localIdentity.name}
                    src={localIdentity.avatar}
                    size="md"
                    status={localIdentity.status}
                  />
                </div>
                <div className="min-w-0 pb-0.5">
                  <div className="text-sm font-semibold text-white truncate">
                    {localIdentity.name}
                  </div>
                  <div className="text-xs text-slate-400 flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span className="truncate">
                      {authEmail ? `Claimed · ${authEmail}` : 'Unclaimed ephemeral peer'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0 sm:pt-3">
                <button
                  type="button"
                  onClick={onOpenUserSettings}
                  className="px-3 py-2 rounded-xl bg-[#1E232E] hover:bg-white/[0.1] text-xs font-medium text-slate-200 flex items-center gap-1.5"
                >
                  <Settings className="w-3.5 h-3.5" />
                  <span>Profile & Banner</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenClaimAccount('claim')}
                  className="px-3.5 py-2 rounded-xl bg-[#4F6DF5] hover:bg-[#3D5BE0] text-white text-xs font-semibold flex items-center gap-1.5"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>{authEmail ? 'Account' : 'Claim Account'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

