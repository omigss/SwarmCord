import React, { useEffect, useState } from 'react';
import { CheckCircle2, Cloud, LogIn, LogOut, ShieldCheck, UserPlus, X } from 'lucide-react';
import { validateClaimCredentials } from '../domain/accountSync';
import { validateProfileName } from '../domain/avatar';
import type { Member, Server } from '../domain/types';
import { formatFirebaseAuthError } from '../firebase/accountService';

interface ClaimAccountModalProps {
  isOpen: boolean;
  initialMode?: 'claim' | 'signin';
  localIdentity: Member;
  servers: Server[];
  authEmail: string | null;
  emailVerified: boolean;
  isSyncing: boolean;
  onClose: () => void;
  onClaimAccount: (params: { email: string; password: string; displayName: string }) => Promise<void>;
  onSignIn: (params: { email: string; password: string }) => Promise<void>;
  onSignOut: () => Promise<void>;
  onSyncNow: () => Promise<void>;
}

export const ClaimAccountModal: React.FC<ClaimAccountModalProps> = ({
  isOpen,
  initialMode = 'claim',
  localIdentity,
  servers,
  authEmail,
  emailVerified,
  isSyncing,
  onClose,
  onClaimAccount,
  onSignIn,
  onSignOut,
  onSyncNow,
}) => {
  const [mode, setMode] = useState<'claim' | 'signin'>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState(localIdentity.name);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
      setDisplayName(localIdentity.name);
      setError(null);
      setNotice(null);
    }
  }, [isOpen, initialMode, localIdentity.name]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const cred = validateClaimCredentials(email, password);
    if (!cred.ok || !cred.email) {
      setError(cred.error || 'Enter a valid email and password.');
      return;
    }

    if (mode === 'claim') {
      const nameCheck = validateProfileName(displayName);
      if (!nameCheck.ok || !nameCheck.value) {
        setError(nameCheck.error || 'Enter a valid display name.');
        return;
      }
      setBusy(true);
      try {
        await onClaimAccount({
          email: cred.email,
          password,
          displayName: nameCheck.value,
        });
        setPassword('');
        setNotice(
          'Account claimed! Your profile and joined P2P servers are now saved to your account.'
        );
      } catch (err) {
        setError(formatFirebaseAuthError(err));
      } finally {
        setBusy(false);
      }
      return;
    }

    setBusy(true);
    try {
      await onSignIn({ email: cred.email, password });
      setPassword('');
      setNotice('Signed in and restored your saved P2P servers.');
    } catch (err) {
      setError(formatFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Claim or Sign In SwarmCord Account"
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-3 sm:p-4"
    >
      <div className="w-full max-w-md max-h-[92dvh] bg-[#161A22] border border-white/[0.1] rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-white/[0.06] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <Cloud className="w-5 h-5 text-[#7D95FF]" />
            <h2 className="font-display font-semibold text-base text-white">
              {authEmail ? 'Claimed Account' : 'Claim Your Account'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Account Modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-5 overflow-y-auto flex-1 min-h-0">
          {authEmail ? (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-[#0E1116] border border-white/[0.08] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-white truncate">{authEmail}</span>
                  <span className="text-[11px] font-medium text-emerald-400 flex items-center gap-1 shrink-0">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{emailVerified ? 'Verified' : 'Claimed'}</span>
                  </span>
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">
                  {servers.length} P2P server{servers.length === 1 ? '' : 's'} linked to this account. Signing in from any browser restores your server list automatically while keeping messages zero-log P2P.
                </p>
              </div>

              {notice && (
                <div className="px-3 py-2 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300">
                  {notice}
                </div>
              )}
              {error && (
                <div className="px-3 py-2 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
                  {error}
                </div>
              )}

              <div className="flex items-center justify-between gap-3 pt-1">
                <button
                  type="button"
                  disabled={busy || isSyncing}
                  onClick={() => {
                    setBusy(true);
                    setError(null);
                    onSyncNow()
                      .then(() => setNotice('Saved P2P servers synced.'))
                      .catch((e) => setError(formatFirebaseAuthError(e)))
                      .finally(() => setBusy(false));
                  }}
                  className="px-4 py-2 rounded-xl bg-[#4F6DF5] hover:bg-[#3D5BE0] disabled:opacity-50 text-white text-xs font-semibold"
                >
                  {isSyncing || busy ? 'Syncing...' : 'Sync Servers Now'}
                </button>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setBusy(true);
                    onSignOut()
                      .then(() => {
                        setNotice('Signed out. Ephemeral local session kept.');
                      })
                      .catch((e) => setError(formatFirebaseAuthError(e)))
                      .finally(() => setBusy(false));
                  }}
                  className="px-4 py-2 rounded-xl bg-rose-600/20 hover:bg-rose-600/30 text-rose-300 text-xs font-semibold flex items-center gap-1.5"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-1 p-1 bg-[#0E1116] rounded-xl border border-white/[0.06]">
                <button
                  type="button"
                  onClick={() => {
                    setMode('claim');
                    setError(null);
                    setNotice(null);
                  }}
                  className={`py-2 px-3 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-colors ${
                    mode === 'claim' ? 'bg-[#4F6DF5] text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Claim Account</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('signin');
                    setError(null);
                    setNotice(null);
                  }}
                  className={`py-2 px-3 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-colors ${
                    mode === 'signin' ? 'bg-[#4F6DF5] text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>Sign In</span>
                </button>
              </div>

              <p className="text-xs text-slate-400 leading-relaxed flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>
                  {mode === 'claim'
                    ? `Add a real email and password to claim your identity and save all ${servers.length} active P2P server${servers.length === 1 ? '' : 's'} for future logins.`
                    : 'Sign in with your claimed email and password to restore all your saved P2P servers.'}
                </span>
              </p>

              <form onSubmit={handleSubmit} className="space-y-4">
                {mode === 'claim' && (
                  <div>
                    <label htmlFor="claim-display-name" className="block text-xs font-medium text-slate-300 mb-1.5">
                      Profile Name
                    </label>
                    <input
                      id="claim-display-name"
                      type="text"
                      value={displayName}
                      onChange={(e) => {
                        setDisplayName(e.target.value);
                        setError(null);
                      }}
                      className="w-full bg-[#0E1116] border border-white/[0.08] rounded-xl px-3.5 py-2 text-sm text-white focus:outline-none focus:border-[#4F6DF5]"
                    />
                  </div>
                )}

                <div>
                  <label htmlFor="claim-email" className="block text-xs font-medium text-slate-300 mb-1.5">
                    Email Address
                  </label>
                  <input
                    id="claim-email"
                    type="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      setError(null);
                    }}
                    placeholder="you@example.com"
                    className="w-full bg-[#0E1116] border border-white/[0.08] rounded-xl px-3.5 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-[#4F6DF5]"
                  />
                </div>

                <div>
                  <label htmlFor="claim-password" className="block text-xs font-medium text-slate-300 mb-1.5">
                    Password
                  </label>
                  <input
                    id="claim-password"
                    type="password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      setError(null);
                    }}
                    placeholder="At least 6 characters"
                    className="w-full bg-[#0E1116] border border-white/[0.08] rounded-xl px-3.5 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-[#4F6DF5]"
                  />
                </div>

                {error && (
                  <div className="px-3 py-2 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300 leading-relaxed">
                    {error}
                  </div>
                )}

                {notice && (
                  <div className="px-3 py-2 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300">
                    {notice}
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2 rounded-xl text-xs font-medium text-slate-300 hover:text-white"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-5 py-2.5 rounded-xl bg-[#4F6DF5] hover:bg-[#3D5BE0] disabled:opacity-50 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                  >
                    {busy
                      ? mode === 'claim'
                        ? 'Claiming...'
                        : 'Signing In...'
                      : mode === 'claim'
                        ? 'Claim Account & Save Servers'
                        : 'Sign In & Restore Servers'}
                  </button>
                </div>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
