import React, { useState } from 'react';
import { ArrowRight, KeyRound, Magnet, ShieldCheck } from 'lucide-react';
import { validateProfileName } from '../domain/avatar';
import { AvatarSketchPad } from './AvatarSketchPad';

interface WelcomeOnboardingModalProps {
  isOpen: boolean;
  initialName?: string;
  initialAvatar?: string;
  onComplete: (profile: { name: string; avatar?: string }) => void;
  onOpenSignIn: () => void;
}

export const WelcomeOnboardingModal: React.FC<WelcomeOnboardingModalProps> = ({
  isOpen,
  initialName = '',
  initialAvatar,
  onComplete,
  onOpenSignIn,
}) => {
  const [username, setUsername] = useState(initialName);
  const [avatar, setAvatar] = useState<string | undefined>(initialAvatar);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateProfileName(username);
    if (!check.ok || !check.value) {
      setError(check.error || 'Enter a username between 2 and 32 characters.');
      return;
    }
    onComplete({ name: check.value, avatar });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Set Up Your Username and Profile Picture"
      className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-3 sm:p-4"
    >
      <div className="w-full max-w-md max-h-[92dvh] bg-[#161A22] border border-white/[0.1] rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-white/[0.06] flex items-center gap-2.5 shrink-0">
          <div className="w-8 h-8 rounded-xl bg-[#4F6DF5]/15 text-[#7D95FF] flex items-center justify-center shrink-0">
            <Magnet className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="font-display font-semibold text-base text-white truncate">
              Welcome to SwarmCord
            </h2>
            <p className="text-[11px] text-slate-400 truncate">
              Choose your username & optional profile picture
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-5 overflow-y-auto">
          <p className="text-xs text-slate-400 leading-relaxed flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <span>
              Zero-logging WebRTC identity. Pick your display name first — your drawn doodle avatar is ready by default or you can upload/draw one.
            </span>
          </p>

          <div>
            <label htmlFor="onboarding-username" className="block text-xs font-medium text-slate-300 mb-1.5">
              Username
            </label>
            <input
              id="onboarding-username"
              type="text"
              autoFocus
              value={username}
              onChange={(e) => {
                setUsername(e.target.value);
                setError(null);
              }}
              placeholder="e.g. Nova"
              className="w-full min-w-0 bg-[#0E1116] border border-white/[0.08] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-[#4F6DF5]"
            />
          </div>

          <div>
            <div className="text-xs font-medium text-slate-300 mb-2">
              Profile Picture <span className="text-slate-500">(Optional)</span>
            </div>
            <AvatarSketchPad
              name={username || 'SwarmPeer'}
              avatar={avatar}
              onChangeAvatar={setAvatar}
            />
          </div>

          {error && (
            <div className="px-3 py-2 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
              {error}
            </div>
          )}

          <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3 pt-1">
            <button
              type="button"
              onClick={onOpenSignIn}
              className="text-xs font-medium text-[#7D95FF] hover:text-white flex items-center justify-center sm:justify-start gap-1.5 py-1.5"
            >
              <KeyRound className="w-3.5 h-3.5 shrink-0" />
              <span>Already have an account? Sign In</span>
            </button>

            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-[#4F6DF5] hover:bg-[#3D5BE0] text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <span>Enter SwarmCord</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
