import React, { useEffect, useState } from 'react';
import { Check, Copy, KeyRound, Link2, Volume2, X } from 'lucide-react';
import { buildPeerInviteUrl } from '../domain/directMessages';
import type { Member } from '../domain/types';
import { playAudioFeedbackChime } from '../p2p/mediaStream';
import { Avatar } from './Avatar';
import { AvatarSketchPad } from './AvatarSketchPad';
import { BannerBackdrop } from './BannerBackdrop';
import { BannerPicker } from './BannerPicker';

interface UserSettingsModalProps {
  isOpen: boolean;
  localMember: Member;
  authEmail: string | null;
  onClose: () => void;
  onOpenClaimAccount: () => void;
  onUpdateProfile: (patch: {
    name: string;
    status: Member['status'];
    avatar?: string;
    banner?: string;
  }) => void;
}

export const UserSettingsModal: React.FC<UserSettingsModalProps> = ({
  isOpen,
  localMember,
  authEmail,
  onClose,
  onOpenClaimAccount,
  onUpdateProfile,
}) => {
  const [name, setName] = useState(localMember.name);
  const [status, setStatus] = useState<Member['status']>(localMember.status);
  const [avatar, setAvatar] = useState<string | undefined>(localMember.avatar);
  const [banner, setBanner] = useState<string | undefined>(localMember.banner);
  const [error, setError] = useState<string | null>(null);
  const [copiedInvite, setCopiedInvite] = useState(false);

  const personalInviteUrl =
    typeof window !== 'undefined'
      ? buildPeerInviteUrl(window.location.origin, {
          id: localMember.id,
          name: name.trim() || localMember.name,
          fingerprint: localMember.fingerprint,
        })
      : '';

  useEffect(() => {
    if (isOpen) {
      setName(localMember.name);
      setStatus(localMember.status);
      setAvatar(localMember.avatar);
      setBanner(localMember.banner);
      setError(null);
    }
  }, [isOpen, localMember]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = name.trim();
    if (clean.length < 2 || clean.length > 32) {
      setError('Display name must be between 2 and 32 characters.');
      return;
    }
    onUpdateProfile({ name: clean, status, avatar, banner });
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="User Profile and Audio Settings"
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-3 sm:p-4"
    >
      <div className="w-full max-w-lg max-h-[92dvh] bg-[#161A22] border border-white/[0.1] rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-white/[0.06] flex items-center justify-between shrink-0">
          <h2 className="font-display font-semibold text-base text-white">Local Peer Identity</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close User Settings"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-5 overflow-y-auto flex-1 min-h-0">
          {/* Live Profile Card Preview */}
          <div className="rounded-xl overflow-hidden bg-[#0E1116] border border-white/[0.08]">
            <div className="h-20 w-full relative">
              <BannerBackdrop
                banner={banner}
                alt={`${name || localMember.name} banner`}
                className="w-full h-full"
              />
            </div>
            <div className="px-4 pb-3.5 -mt-7 relative flex items-end justify-between gap-3">
              <div className="flex items-end gap-3 min-w-0">
                <div className="p-1 rounded-full bg-[#0E1116] shrink-0">
                  <Avatar
                    name={name || localMember.name}
                    src={avatar}
                    size="lg"
                    status={status}
                  />
                </div>
                <div className="min-w-0 pb-0.5">
                  <div className="text-sm font-semibold text-white truncate">
                    {name || localMember.name}
                  </div>
                  <div className="text-[11px] font-mono text-slate-400 truncate">
                    FP {localMember.fingerprint.slice(0, 12)}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <AvatarSketchPad
              name={name || localMember.name}
              avatar={avatar}
              onChangeAvatar={setAvatar}
            />
          </div>

          <BannerPicker
            label="Profile Banner"
            banner={banner}
            onChangeBanner={setBanner}
          />

          <div>
            <label htmlFor="peer-name-input" className="block text-xs font-medium text-slate-300 mb-1.5">
              Display Name
            </label>
            <input
              id="peer-name-input"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setError(null);
              }}
              className="w-full min-w-0 bg-[#0E1116] border border-white/[0.08] rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-[#4F6DF5]"
            />
          </div>

          <div>
            <label htmlFor="peer-status-select" className="block text-xs font-medium text-slate-300 mb-1.5">
              Presence Status
            </label>
            <select
              id="peer-status-select"
              value={status}
              onChange={(e) => setStatus(e.target.value as Member['status'])}
              className="w-full bg-[#0E1116] border border-white/[0.08] rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-[#4F6DF5]"
            >
              <option value="online">Online</option>
              <option value="idle">Idle</option>
              <option value="dnd">Do Not Disturb</option>
            </select>
          </div>

          {/* Personal 1-on-1 P2P Invite Link */}
          <div className="p-3.5 rounded-xl bg-[#0E1116] border border-white/[0.08] space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
              <Link2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>Your Personal P2P Invite Link</span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={personalInviteUrl}
                aria-label="Personal P2P Invite Link"
                className="flex-1 min-w-0 bg-[#161A22] border border-white/[0.08] rounded-lg px-2.5 py-1.5 text-[11px] font-mono text-slate-300"
              />
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(personalInviteUrl).catch(() => {});
                  setCopiedInvite(true);
                  window.setTimeout(() => setCopiedInvite(false), 1800);
                }}
                className="px-3 py-1.5 rounded-lg bg-[#4F6DF5] hover:bg-[#3D5BE0] text-white text-xs font-semibold flex items-center gap-1 shrink-0"
              >
                {copiedInvite ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedInvite ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          </div>

          {/* Account Claim / Restore Section */}
          <div className="p-3.5 rounded-xl bg-[#0E1116] border border-white/[0.08] flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-white truncate">
                {authEmail ? `Claimed: ${authEmail}` : 'Ephemeral Unclaimed Account'}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                {authEmail
                  ? 'Your P2P servers automatically sync to this account.'
                  : 'Add an email and password to claim this account and save your P2P servers.'}
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenClaimAccount();
              }}
              className="px-3 py-1.5 rounded-lg bg-[#4F6DF5] hover:bg-[#3D5BE0] text-white text-xs font-semibold flex items-center gap-1.5 shrink-0"
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>{authEmail ? 'Manage' : 'Claim'}</span>
            </button>
          </div>

          <div className="pt-1">
            <button
              type="button"
              onClick={() => playAudioFeedbackChime('join')}
              className="px-3 py-1.5 rounded-lg bg-[#1E232E] hover:bg-white/[0.1] text-xs text-slate-300 flex items-center gap-1.5"
            >
              <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
              <span>Test Output Chime</span>
            </button>
          </div>

          {error && <div className="text-xs text-rose-400">{error}</div>}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-medium text-slate-300 hover:text-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-[#4F6DF5] hover:bg-[#3D5BE0] text-white text-xs font-semibold"
            >
              Save Identity
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

