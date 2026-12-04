import React, { useState } from 'react';
import { ArrowRight, Magnet, ShieldCheck, UserPlus, X } from 'lucide-react';
import { validateProfileName } from '../domain/avatar';
import { formatShortHash } from '../domain/magnet';
import { AvatarSketchPad } from './AvatarSketchPad';

interface InviteJoinModalProps {
  isOpen: boolean;
  inviteKind?: 'server' | 'dm-peer';
  serverName: string;
  infoHash: string;
  initialName?: string;
  initialAvatar?: string;
  onComplete: (profile: { name: string; avatar?: string }) => void;
  onCancel: () => void;
}

export const InviteJoinModal: React.FC<InviteJoinModalProps> = ({
  isOpen,
  inviteKind = 'server',
  serverName,
  infoHash,
  initialName = '',
  initialAvatar,
  onComplete,
  onCancel,
}) => {
  const [profileName, setProfileName] = useState(initialName);
  const [avatar, setAvatar] = useState<string | undefined>(initialAvatar);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const isDm = inviteKind === 'dm-peer';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateProfileName(profileName);
    if (!check.ok || !check.value) {
      setError(check.error || 'Enter a valid profile name.');
      return;
    }
    onComplete({ name: check.value, avatar });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isDm ? 'Connect Direct Peer Invite' : 'Join Server Invite'}
      className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-3 sm:p-4"
    >
      <div className="w-full max-w-md max-h-[92dvh] bg-[#161A22] border border-white/[0.1] rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-white/[0.06] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {isDm ? (
              <UserPlus className="w-5 h-5 text-emerald-400 shrink-0" />
            ) : (
              <Magnet className="w-5 h-5 text-[#7D95FF] shrink-0" />
            )}
            <div className="min-w-0">
              <h2 className="font-display font-semibold text-base text-white truncate">
                {isDm ? `Connect with ${serverName}` : `Invited to ${serverName}`}
              </h2>
              <div className="text-[11px] font-mono text-slate-400">
                {isDm ? `1-on-1 P2P Room ${formatShortHash(infoHash)}` : `Swarm ${formatShortHash(infoHash)}`}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Decline Invite"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-5 overflow-y-auto flex-1 min-h-0">
          <p className="text-xs text-slate-400 leading-relaxed flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>
              {isDm
                ? `Choose a profile name and optional picture to automatically connect P2P with ${serverName}.`
                : 'Choose a profile name and optional picture to join this zero-log P2P swarm.'}
            </span>
          </p>

          <div>
            <label htmlFor="invite-profile-name" className="block text-xs font-medium text-slate-300 mb-1.5">
              Profile Name
            </label>
            <input
              id="invite-profile-name"
              type="text"
              autoFocus
              value={profileName}
              onChange={(e) => {
                setProfileName(e.target.value);
                setError(null);
              }}
              placeholder="e.g. Nova"
              className="w-full bg-[#0E1116] border border-white/[0.08] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-[#4F6DF5]"
            />
          </div>

          <div>
            <div className="text-xs font-medium text-slate-300 mb-2">
              Profile Picture <span className="text-slate-500">(Optional)</span>
            </div>
            <AvatarSketchPad
              name={profileName || serverName}
              avatar={avatar}
              onChangeAvatar={setAvatar}
            />
          </div>

          {error && (
            <div className="px-3 py-2 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2 rounded-xl text-xs font-medium text-slate-300 hover:text-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-[#4F6DF5] hover:bg-[#3D5BE0] text-white text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <span>{isDm ? 'Connect & Talk (P2P)' : 'Join Server'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
