import React from 'react';
import { Magnet, MessageCircle, Plus, ShieldOff } from 'lucide-react';
import type { Server } from '../domain/types';

interface ServerRailProps {
  servers: Server[];
  activeMode: 'server' | 'dm';
  activeServerId?: string;
  dmCount: number;
  onSelectDirectMessages: () => void;
  onSelectServer: (serverId: string) => void;
  onOpenMagnetModal: (initialTab: 'share' | 'join' | 'create') => void;
  onPanicWipe: () => void;
}

export const ServerRail: React.FC<ServerRailProps> = ({
  servers,
  activeMode,
  activeServerId,
  dmCount,
  onSelectDirectMessages,
  onSelectServer,
  onOpenMagnetModal,
  onPanicWipe,
}) => {
  return (
    <nav
      aria-label="Servers"
      className="w-[64px] sm:w-[72px] shrink-0 bg-[#0B0D10] border-r border-white/[0.06] flex flex-col items-center py-3 gap-2 select-none"
    >
      {/* Direct Messages & Add People Home */}
      <div className="relative w-full flex items-center justify-center group">
        <span
          aria-hidden="true"
          className={`absolute left-0 w-1 rounded-r-full bg-white transition-all duration-150 ${
            activeMode === 'dm'
              ? 'h-9 opacity-100'
              : 'h-0 opacity-0 group-hover:h-5 group-hover:opacity-70'
          }`}
        />
        <button
          type="button"
          onClick={onSelectDirectMessages}
          aria-label="Direct Messages and Add People"
          title="Direct Messages & Add People (P2P)"
          className={`relative w-12 h-12 flex items-center justify-center transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F6DF5] ${
            activeMode === 'dm'
              ? 'rounded-2xl bg-[#4F6DF5] text-white'
              : 'rounded-[24px] hover:rounded-2xl bg-[#1E232E] text-slate-200 hover:bg-[#4F6DF5] hover:text-white'
          }`}
        >
          <MessageCircle className="w-5 h-5" />
          {dmCount > 0 && (
            <span className="absolute -bottom-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-emerald-500 text-[#0B0D10] text-[10px] font-bold flex items-center justify-center border-2 border-[#0B0D10]">
              {dmCount}
            </span>
          )}
        </button>
      </div>

      {/* Magnet Network Modal */}
      <button
        type="button"
        onClick={() => onOpenMagnetModal(servers.length > 0 ? 'share' : 'join')}
        aria-label="Magnet P2P Network & Invite"
        title="Magnet P2P Invite & Connect"
        className="w-12 h-12 rounded-[24px] hover:rounded-2xl bg-[#181C24] hover:bg-[#4F6DF5] text-slate-300 hover:text-white flex items-center justify-center transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F6DF5]"
      >
        <Magnet className="w-5 h-5" />
      </button>

      <div className="w-8 h-px bg-white/[0.08] my-1" />

      {/* Server List */}
      <div className="flex-1 w-full flex flex-col items-center gap-2 overflow-y-auto py-1">
        {servers.map((srv) => {
          const isActive = activeMode === 'server' && srv.id === activeServerId;
          const initials =
            srv.name
              .trim()
              .split(/\s+/)
              .slice(0, 2)
              .map((w) => w[0]?.toUpperCase() || '')
              .join('') || 'S';

          return (
            <div key={srv.id} className="relative w-full flex items-center justify-center group">
              {/* Active indicator bar */}
              <span
                aria-hidden="true"
                className={`absolute left-0 w-1 rounded-r-full bg-white transition-all duration-150 ${
                  isActive ? 'h-9 opacity-100' : 'h-0 opacity-0 group-hover:h-5 group-hover:opacity-70'
                }`}
              />
              <button
                type="button"
                onClick={() => onSelectServer(srv.id)}
                aria-label={`Select server ${srv.name}`}
                aria-current={isActive ? 'page' : undefined}
                title={srv.name}
                className={`w-12 h-12 overflow-hidden flex items-center justify-center font-display font-semibold text-sm transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F6DF5] ${
                  isActive
                    ? 'rounded-2xl bg-[#4F6DF5] text-white'
                    : 'rounded-[24px] hover:rounded-2xl bg-[#181C24] text-slate-300 hover:bg-[#4F6DF5] hover:text-white'
                }`}
              >
                {srv.iconUrl ? (
                  <img
                    src={srv.iconUrl}
                    alt={srv.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span>{initials}</span>
                )}
              </button>
            </div>
          );
        })}

        {/* Create or Join Server */}
        <button
          type="button"
          onClick={() => onOpenMagnetModal('create')}
          aria-label="Create or Join Magnet Server"
          title="Create or Join Magnet Server"
          className="w-12 h-12 rounded-[24px] hover:rounded-2xl bg-[#181C24] hover:bg-emerald-600 text-emerald-400 hover:text-white flex items-center justify-center transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 mt-1"
        >
          <Plus className="w-5 h-5" />
        </button>
      </div>

      {/* Zero-Log Panic Wipe */}
      <div className="pt-2 border-t border-white/[0.06] w-full flex flex-col items-center">
        <button
          type="button"
          onClick={onPanicWipe}
          aria-label="Wipe Ephemeral Session Memory"
          title="Panic Wipe — Instantly clears servers, chats, calls, and peer keys from RAM"
          className="w-11 h-11 rounded-xl bg-rose-950/50 hover:bg-rose-600/30 text-rose-400 hover:text-rose-300 flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
        >
          <ShieldOff className="w-5 h-5" />
        </button>
      </div>
    </nav>
  );
};
