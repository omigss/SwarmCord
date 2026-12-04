import React, { useEffect, useState } from 'react';
import { Check, Copy, Link2, Magnet, Plus, ShieldCheck, Sparkles, X } from 'lucide-react';
import { formatShortHash, parseMagnetUri } from '../domain/magnet';
import type { Server } from '../domain/types';

interface MagnetModalProps {
  isOpen: boolean;
  initialTab: 'share' | 'join' | 'create';
  activeServer?: Server;
  trackerConnected: boolean;
  connectedPeerCount: number;
  onClose: () => void;
  onCreateServer: (name: string) => void;
  onJoinMagnet: (magnetInput: string) => { ok: boolean; error?: string };
  onGenerateOfferToken?: () => Promise<string>;
  onAcceptOfferToken?: (offerToken: string) => Promise<string>;
  onCompleteAnswerToken?: (answerToken: string) => Promise<void>;
}

export const MagnetModal: React.FC<MagnetModalProps> = ({
  isOpen,
  initialTab,
  activeServer,
  trackerConnected,
  connectedPeerCount,
  onClose,
  onCreateServer,
  onJoinMagnet,
  onGenerateOfferToken,
  onAcceptOfferToken,
  onCompleteAnswerToken,
}) => {
  const resolvedInitialTab = !activeServer && initialTab === 'share' ? 'create' : initialTab;
  const [tab, setTab] = useState<'share' | 'join' | 'create'>(resolvedInitialTab);
  const [copiedField, setCopiedField] = useState<'magnet' | 'url' | 'sdp' | null>(null);
  const [joinInput, setJoinInput] = useState('');
  const [joinError, setJoinError] = useState<string | null>(null);
  const [newServerName, setNewServerName] = useState('');
  const [createError, setCreateError] = useState<string | null>(null);

  // Trackerless manual SDP handshake state
  const [showManualSdp, setShowManualSdp] = useState(false);
  const [generatedToken, setGeneratedToken] = useState('');
  const [incomingSdpToken, setIncomingSdpToken] = useState('');
  const [sdpStatus, setSdpStatus] = useState<string | null>(null);
  const [sdpBusy, setSdpBusy] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setTab(!activeServer && initialTab === 'share' ? 'create' : initialTab);
      setJoinError(null);
      setCreateError(null);
    }
  }, [isOpen, initialTab, activeServer]);

  if (!isOpen) return null;

  const shareableUrl =
    activeServer && typeof window !== 'undefined'
      ? `${window.location.origin}/?magnet=${encodeURIComponent(activeServer.magnetUri)}`
      : activeServer?.magnetUri || '';

  const copyText = (text: string, field: 'magnet' | 'url' | 'sdp') => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedField(field);
    window.setTimeout(() => setCopiedField(null), 1800);
  };

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setJoinError(null);
    const parsed = parseMagnetUri(joinInput);
    if (!parsed.ok) {
      setJoinError(parsed.error);
      return;
    }

    if (parsed.kind === 'sdp-token') {
      if (parsed.data.kind === 'offer') {
        if (!onAcceptOfferToken) {
          setJoinError('Create or join a server first to accept a direct SDP offer.');
          return;
        }
        setSdpBusy(true);
        onAcceptOfferToken(joinInput)
          .then((answer) => {
            setTab('share');
            setShowManualSdp(true);
            setGeneratedToken(answer);
            setSdpStatus('Offer accepted! Send this Answer Token back to the host peer.');
          })
          .catch((err) => setJoinError(err instanceof Error ? err.message : 'Failed to accept offer'))
          .finally(() => setSdpBusy(false));
        return;
      }
      setJoinError('Paste answer tokens inside Share Magnet → Direct Handshake.');
      return;
    }

    const res = onJoinMagnet(joinInput);
    if (!res.ok) {
      setJoinError(res.error || 'Could not join magnet link.');
      return;
    }
    setJoinInput('');
    onClose();
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newServerName.trim();
    if (clean.length < 2) {
      setCreateError('Server name must be at least 2 characters.');
      return;
    }
    onCreateServer(clean);
    setNewServerName('');
    setCreateError(null);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Magnet P2P Connection Manager"
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-3 sm:p-4"
    >
      <div className="w-full max-w-xl max-h-[92dvh] bg-[#161A22] border border-white/[0.1] rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-white/[0.06] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Magnet className="w-5 h-5 text-[#7D95FF]" />
            <h2 className="font-display font-semibold text-base text-white">
              Magnet P2P Network
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Magnet Modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Segmented Tab Controls */}
        <div className="px-6 pt-4">
          <div className={`grid ${activeServer ? 'grid-cols-3' : 'grid-cols-2'} gap-1 p-1 bg-[#0E1116] rounded-xl border border-white/[0.06]`}>
            {activeServer && (
              <button
                type="button"
                onClick={() => setTab('share')}
                className={`py-2 px-3 rounded-lg text-xs font-medium transition-colors ${
                  tab === 'share' ? 'bg-[#4F6DF5] text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                Share Magnet
              </button>
            )}
            <button
              type="button"
              onClick={() => setTab('join')}
              className={`py-2 px-3 rounded-lg text-xs font-medium transition-colors ${
                tab === 'join' ? 'bg-[#4F6DF5] text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Join via Magnet
            </button>
            <button
              type="button"
              onClick={() => setTab('create')}
              className={`py-2 px-3 rounded-lg text-xs font-medium transition-colors ${
                tab === 'create' ? 'bg-[#4F6DF5] text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Create Server
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 space-y-5 flex-1 min-h-0 overflow-y-auto">
          {tab === 'share' && activeServer && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                <span className="flex items-center gap-1.5 text-emerald-400 font-medium">
                  <ShieldCheck className="w-4 h-4" />
                  Zero-Log Ephemeral Swarm
                </span>
                <span className="font-mono tabular-nums">
                  {formatShortHash(activeServer.infoHash)} · {connectedPeerCount} peer
                  {connectedPeerCount === 1 ? '' : 's'} ·{' '}
                  {trackerConnected ? 'Rendezvous ready' : 'Local/Direct'}
                </span>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Server Magnet URI
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    readOnly
                    value={activeServer.magnetUri}
                    aria-label="Server Magnet URI"
                    className="flex-1 min-w-0 bg-[#0E1116] border border-white/[0.08] rounded-xl px-3 py-2 text-xs font-mono text-slate-200 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => copyText(activeServer.magnetUri, 'magnet')}
                    className="px-3 sm:px-4 py-2 rounded-xl bg-[#4F6DF5] hover:bg-[#3D5BE0] text-white text-xs font-semibold flex items-center gap-1.5 shrink-0 transition-colors"
                  >
                    {copiedField === 'magnet' ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy Magnet</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Direct Browser Invite Link
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    readOnly
                    value={shareableUrl}
                    aria-label="Direct Browser Invite Link"
                    className="flex-1 min-w-0 bg-[#0E1116] border border-white/[0.08] rounded-xl px-3 py-2 text-xs font-mono text-slate-300 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => copyText(shareableUrl, 'url')}
                    className="px-3 sm:px-4 py-2 rounded-xl bg-[#1E232E] hover:bg-white/[0.1] border border-white/[0.08] text-slate-200 text-xs font-medium flex items-center gap-1.5 shrink-0 transition-colors"
                  >
                    {copiedField === 'url' ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Link2 className="w-3.5 h-3.5" />
                        <span>Copy URL</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Trackerless Direct SDP Handshake */}
              <div className="pt-3 border-t border-white/[0.06]">
                <button
                  type="button"
                  onClick={() => setShowManualSdp((v) => !v)}
                  className="text-xs font-medium text-[#7D95FF] hover:text-white flex items-center gap-1.5"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>
                    {showManualSdp
                      ? 'Hide Trackerless Direct SDP Handshake'
                      : 'Trackerless Mode: Manual WebRTC Offer / Answer Exchange'}
                  </span>
                </button>

                {showManualSdp && (
                  <div className="mt-3 p-3.5 rounded-xl bg-[#0E1116] border border-white/[0.08] space-y-3">
                    <p className="text-xs text-slate-400 leading-relaxed">
                      Pair two browsers directly without any signaling server. Generate an Offer Token, send it to a peer, and paste their Answer Token below.
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={sdpBusy || !onGenerateOfferToken}
                        onClick={() => {
                          if (!onGenerateOfferToken) return;
                          setSdpBusy(true);
                          setSdpStatus(null);
                          onGenerateOfferToken()
                            .then((tok) => {
                              setGeneratedToken(tok);
                              setSdpStatus('Offer token ready. Send it to your peer.');
                            })
                            .catch((e) => setSdpStatus(e instanceof Error ? e.message : 'Error'))
                            .finally(() => setSdpBusy(false));
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#4F6DF5] hover:bg-[#3D5BE0] text-white text-xs font-medium disabled:opacity-50"
                      >
                        Generate Offer Token
                      </button>
                      {generatedToken && (
                        <button
                          type="button"
                          onClick={() => copyText(generatedToken, 'sdp')}
                          className="px-3 py-1.5 rounded-lg bg-[#1E232E] text-slate-200 text-xs font-medium"
                        >
                          {copiedField === 'sdp' ? 'Copied Token' : 'Copy Token'}
                        </button>
                      )}
                    </div>

                    {generatedToken && (
                      <textarea
                        readOnly
                        rows={2}
                        value={generatedToken}
                        aria-label="Generated SDP Token"
                        className="w-full bg-[#161A22] border border-white/[0.08] rounded-lg p-2 text-[11px] font-mono text-slate-300"
                      />
                    )}

                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={incomingSdpToken}
                        onChange={(e) => setIncomingSdpToken(e.target.value)}
                        placeholder="Paste peer swarm-sdp:// offer or answer token..."
                        aria-label="Peer SDP token"
                        className="flex-1 min-w-0 bg-[#161A22] border border-white/[0.08] rounded-lg px-3 py-1.5 text-xs font-mono text-slate-200"
                      />
                      <button
                        type="button"
                        disabled={sdpBusy || !incomingSdpToken.trim()}
                        onClick={() => {
                          setSdpBusy(true);
                          setSdpStatus(null);
                          const parsed = parseMagnetUri(incomingSdpToken);
                          if (!parsed.ok || parsed.kind !== 'sdp-token') {
                            setSdpStatus('Invalid swarm-sdp:// token.');
                            setSdpBusy(false);
                            return;
                          }
                          if (parsed.data.kind === 'offer') {
                            if (!onAcceptOfferToken) {
                              setSdpBusy(false);
                              return;
                            }
                            onAcceptOfferToken(incomingSdpToken)
                              .then((ans) => {
                                setGeneratedToken(ans);
                                setIncomingSdpToken('');
                                setSdpStatus('Answer generated! Copy & send it back to complete P2P link.');
                              })
                              .catch((e) => setSdpStatus(e instanceof Error ? e.message : 'Failed'))
                              .finally(() => setSdpBusy(false));
                          } else {
                            if (!onCompleteAnswerToken) {
                              setSdpBusy(false);
                              return;
                            }
                            onCompleteAnswerToken(incomingSdpToken)
                              .then(() => {
                                setIncomingSdpToken('');
                                setSdpStatus('Direct WebRTC connection established!');
                              })
                              .catch((e) => setSdpStatus(e instanceof Error ? e.message : 'Failed'))
                              .finally(() => setSdpBusy(false));
                          }
                        }}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium disabled:opacity-50"
                      >
                        Apply Token
                      </button>
                    </div>

                    {sdpStatus && <div className="text-xs text-emerald-400">{sdpStatus}</div>}
                  </div>
                )}
              </div>
            </>
          )}

          {tab === 'join' && (
            <form onSubmit={handleJoinSubmit} className="space-y-4">
              <div>
                <label htmlFor="magnet-join-input" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Paste Magnet Link, 40-char InfoHash, or Direct SDP Offer
                </label>
                <textarea
                  id="magnet-join-input"
                  rows={3}
                  value={joinInput}
                  onChange={(e) => {
                    setJoinInput(e.target.value);
                    setJoinError(null);
                  }}
                  placeholder="magnet:?xt=urn:btih:..."
                  className="w-full bg-[#0E1116] border border-white/[0.08] rounded-xl p-3 text-xs font-mono text-slate-100 placeholder-slate-500 focus:outline-none focus:border-[#4F6DF5]"
                />
              </div>

              {joinError && (
                <div className="px-3 py-2 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
                  {joinError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl text-xs font-medium text-slate-300 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={sdpBusy}
                  className="px-4 py-2 rounded-xl bg-[#4F6DF5] hover:bg-[#3D5BE0] text-white text-xs font-semibold transition-colors"
                >
                  Connect to Swarm
                </button>
              </div>
            </form>
          )}

          {tab === 'create' && (
            <form onSubmit={handleCreateSubmit} className="space-y-4">
              <p className="text-xs text-slate-400 leading-relaxed">
                Spin up an isolated, zero-logging P2P server with its own cryptographic BitTorrent-style infoHash and customizable roles.
              </p>
              <div>
                <label htmlFor="new-server-name" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Server Name
                </label>
                <input
                  id="new-server-name"
                  type="text"
                  value={newServerName}
                  onChange={(e) => {
                    setNewServerName(e.target.value);
                    setCreateError(null);
                  }}
                  placeholder="e.g. Blackbox Research"
                  className="w-full bg-[#0E1116] border border-white/[0.08] rounded-xl px-3 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-[#4F6DF5]"
                />
              </div>

              {createError && (
                <div className="px-3 py-2 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
                  {createError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl text-xs font-medium text-slate-300 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  <span>Create Private Server</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
