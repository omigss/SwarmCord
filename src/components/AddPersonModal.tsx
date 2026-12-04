import React, { useEffect, useState } from 'react';
import { Check, Copy, Link2, MessageSquarePlus, Search, ShieldCheck, UserPlus, X } from 'lucide-react';
import {
  buildPeerInviteUrl,
  filterDirectoryPeers,
  parsePeerInviteInput,
  type DirectoryPeerEntry,
} from '../domain/directMessages';
import type { Member } from '../domain/types';
import { Avatar } from './Avatar';

interface AddPersonModalProps {
  isOpen: boolean;
  localIdentity: Member;
  directoryPeers: DirectoryPeerEntry[];
  trackerConnected: boolean;
  onClose: () => void;
  onSearchQuery: (query: string) => void;
  onStartDirectChat: (peer: { peerId: string; name: string; fingerprint?: string }) => void;
  onJoinMagnet: (magnetInput: string) => { ok: boolean; error?: string };
}

export const AddPersonModal: React.FC<AddPersonModalProps> = ({
  isOpen,
  localIdentity,
  directoryPeers,
  trackerConnected,
  onClose,
  onSearchQuery,
  onStartDirectChat,
  onJoinMagnet,
}) => {
  const [input, setInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setInput('');
      setError(null);
      onSearchQuery('');
    }
  }, [isOpen, onSearchQuery]);

  if (!isOpen) return null;

  const personalInviteUrl =
    typeof window !== 'undefined'
      ? buildPeerInviteUrl(window.location.origin, localIdentity)
      : '';

  const parsedInput = parsePeerInviteInput(input);
  const queryText = parsedInput.kind === 'profile-query' ? parsedInput.query : '';
  const visiblePeers = filterDirectoryPeers(directoryPeers, queryText, localIdentity.id);

  const handleCopyPersonalLink = () => {
    if (!personalInviteUrl) return;
    navigator.clipboard?.writeText(personalInviteUrl).catch(() => {});
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 1800);
  };

  const handleConnectSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (parsedInput.kind === 'invalid') {
      setError(parsedInput.error);
      return;
    }

    if (parsedInput.kind === 'dm-peer') {
      if (parsedInput.peerId === localIdentity.id) {
        setError('That invite link belongs to your own peer identity.');
        return;
      }
      onStartDirectChat({
        peerId: parsedInput.peerId,
        name: parsedInput.peerName,
        fingerprint: parsedInput.fingerprint,
      });
      onClose();
      return;
    }

    if (parsedInput.kind === 'magnet') {
      const res = onJoinMagnet(input);
      if (!res.ok) {
        setError(res.error || 'Could not join magnet invite.');
        return;
      }
      onClose();
      return;
    }

    // Profile name query: connect directly if there is a clear match
    const exactMatch = visiblePeers.find(
      (p) => p.peerName.toLowerCase() === parsedInput.query.toLowerCase()
    );
    const target = exactMatch || (visiblePeers.length === 1 ? visiblePeers[0] : undefined);
    if (!target) {
      if (visiblePeers.length > 1) {
        setError('Multiple peers match that name—select the person from the list below.');
      } else {
        setError(
          `No online peer named "${parsedInput.query}" found right now. Share your personal invite link so they can connect directly!`
        );
      }
      return;
    }

    onStartDirectChat({
      peerId: target.peerId,
      name: target.peerName,
      fingerprint: target.fingerprint,
    });
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Add Person and Start Direct P2P Chat"
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-3 sm:p-4"
    >
      <div className="w-full max-w-lg max-h-[92dvh] bg-[#161A22] border border-white/[0.1] rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-white/[0.06] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <UserPlus className="w-5 h-5 text-[#7D95FF]" />
            <h2 className="font-display font-semibold text-base text-white">
              Add Person & Talk (P2P)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Add Person Modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-5 overflow-y-auto flex-1 min-h-0">
          {/* Personal Shareable Profile Invite Link */}
          <div className="p-3.5 rounded-xl bg-[#0E1116] border border-white/[0.08] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                <Link2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>Your Personal 1-on-1 P2P Link</span>
              </div>
              <span className="text-[11px] font-mono text-slate-400">
                {trackerConnected ? 'Online in directory' : 'Local bridge ready'}
              </span>
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              Send this link to anyone—opening or pasting it automatically connects a private 2-person WebRTC chat & call with you.
            </p>
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={personalInviteUrl}
                aria-label="Your personal peer invite link"
                className="flex-1 min-w-0 bg-[#161A22] border border-white/[0.08] rounded-lg px-2.5 py-1.5 text-[11px] font-mono text-slate-300"
              />
              <button
                type="button"
                onClick={handleCopyPersonalLink}
                className="px-3 py-1.5 rounded-lg bg-[#4F6DF5] hover:bg-[#3D5BE0] text-white text-xs font-semibold flex items-center gap-1.5 shrink-0 transition-colors"
              >
                {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedLink ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          </div>

          {/* Search by Profile Name or Paste Invite Link */}
          <form onSubmit={handleConnectSubmit} className="space-y-2.5">
            <label htmlFor="add-person-input" className="block text-xs font-medium text-slate-300">
              Find by Profile Name or Paste Invite Link
            </label>
            <div className="flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="add-person-input"
                  type="text"
                  autoFocus
                  value={input}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setInput(nextVal);
                    setError(null);
                    const nextParsed = parsePeerInviteInput(nextVal);
                    onSearchQuery(nextParsed.kind === 'profile-query' ? nextParsed.query : '');
                  }}
                  placeholder="Enter profile name (e.g. Alice) or paste ?dm= / magnet:? link"
                  className="w-full min-w-0 bg-[#0E1116] border border-white/[0.08] rounded-xl pl-9 pr-3 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-[#4F6DF5]"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5 shrink-0 transition-colors"
              >
                <MessageSquarePlus className="w-4 h-4" />
                <span>Connect</span>
              </button>
            </div>

            {parsedInput.kind === 'dm-peer' && (
              <div className="px-3 py-2 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>
                  Peer link detected for <strong>{parsedInput.peerName}</strong>. Click Connect to start 1-on-1 P2P!
                </span>
              </div>
            )}

            {error && (
              <div className="px-3 py-2 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
                {error}
              </div>
            )}
          </form>

          {/* Discovered Online Peers */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              <span>Online Peers Available ({visiblePeers.length})</span>
              <span className="font-normal normal-case text-slate-500">Auto-connects P2P</span>
            </div>

            {visiblePeers.length === 0 ? (
              <div className="p-4 rounded-xl bg-[#0E1116] border border-white/[0.06] text-xs text-slate-400 text-center">
                {queryText
                  ? `No active peer matching "${queryText}" found yet.`
                  : 'No other peers online right now. Open another tab or share your personal P2P invite link above!'}
              </div>
            ) : (
              <ul className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                {visiblePeers.map((peer) => (
                  <li
                    key={peer.peerId}
                    className="p-2.5 rounded-xl bg-[#0E1116] border border-white/[0.06] flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar name={peer.peerName} size="sm" status="online" />
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-white truncate">
                          {peer.peerName}
                        </div>
                        <div className="text-[11px] font-mono text-slate-400 truncate">
                          {peer.fingerprint
                            ? `FP ${peer.fingerprint.slice(0, 10)}`
                            : peer.peerId.slice(0, 14)}
                          {peer.source === 'local-tab' ? ' · Local Tab' : ''}
                          {peer.source === 'server-member' ? ' · Shared Server' : ''}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onStartDirectChat({
                          peerId: peer.peerId,
                          name: peer.peerName,
                          fingerprint: peer.fingerprint,
                        });
                        onClose();
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#4F6DF5] hover:bg-[#3D5BE0] text-white text-xs font-semibold shrink-0 transition-colors"
                    >
                      Message / Call
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
