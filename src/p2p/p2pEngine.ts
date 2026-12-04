import { decodeSdpToken, encodeSdpToken } from '../domain/magnet';
import type { P2PEvent } from '../domain/types';

export interface PeerMediaFeeds {
  audioStream: MediaStream | null;
  screenStream: MediaStream | null;
}

export interface RoomConnectionStatus {
  connectedPeerIds: string[];
  trackerConnected: boolean;
}

interface SignalPayload {
  signalId?: string;
  kind: 'offer' | 'answer' | 'ice' | 'p2p-event';
  sdp?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
  event?: P2PEvent;
}

interface PeerSlot {
  peerId: string;
  pc: RTCPeerConnection;
  dc: RTCDataChannel | null;
  tunnelReady: boolean;
  syncRequested: boolean;
  tunnelTimer: number | null;
  makingOffer: boolean;
  ignoreOffer: boolean;
  pendingIce: RTCIceCandidateInit[];
  remoteStream: MediaStream;
  audioTrackIds: Set<string>;
  videoTrackIds: Set<string>;
}

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

function getDefaultTrackerUrl(): string {
  if (typeof window === 'undefined') return '';
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws-tracker`;
}

export class SwarmRoomMesh {
  readonly infoHash: string;
  readonly localPeerId: string;
  private localPeerName: string;
  private trackerUrl: string;
  private ws: WebSocket | null = null;
  private bc: BroadcastChannel | null = null;
  private peers = new Map<string, PeerSlot>();
  private localVoiceStream: MediaStream | null = null;
  private localScreenStream: MediaStream | null = null;
  private voiceSenders = new Map<string, RTCRtpSender[]>();
  private screenSenders = new Map<string, RTCRtpSender[]>();
  private destroyed = false;
  private reconnectTimer: number | null = null;
  private seenSignalIds = new Set<string>();

  private onEventCb: (event: P2PEvent, fromPeerId: string) => void;
  private onPeersChangedCb: (status: RoomConnectionStatus) => void;
  private onRemoteMediaCb: (peerId: string, feeds: PeerMediaFeeds) => void;
  private onPeerDisconnectedCb: (peerId: string) => void;

  constructor(options: {
    infoHash: string;
    localPeerId: string;
    localPeerName: string;
    trackerUrl?: string;
    onEvent: (event: P2PEvent, fromPeerId: string) => void;
    onPeersChanged: (status: RoomConnectionStatus) => void;
    onRemoteMedia: (peerId: string, feeds: PeerMediaFeeds) => void;
    onPeerDisconnected: (peerId: string) => void;
  }) {
    this.infoHash = options.infoHash.toLowerCase();
    this.localPeerId = options.localPeerId;
    this.localPeerName = options.localPeerName;
    this.trackerUrl = options.trackerUrl || getDefaultTrackerUrl();
    this.onEventCb = options.onEvent;
    this.onPeersChangedCb = options.onPeersChanged;
    this.onRemoteMediaCb = options.onRemoteMedia;
    this.onPeerDisconnectedCb = options.onPeerDisconnected;

    this.connectSignaling();
  }

  updateLocalName(name: string): void {
    this.localPeerName = name;
  }

  private connectSignaling(): void {
    if (this.destroyed) return;

    // 1. Local same-origin BroadcastChannel bridge (instant tab-to-tab P2P signaling)
    if (typeof BroadcastChannel !== 'undefined' && !this.bc) {
      this.bc = new BroadcastChannel(`swarmcord-signal-${this.infoHash}`);
      this.bc.onmessage = (ev) => {
        const data = ev.data as Record<string, unknown> | null;
        if (!data || data.fromPeerId === this.localPeerId) return;
        if (data.toPeerId && data.toPeerId !== this.localPeerId) return;

        if (data.type === 'bc-announce') {
          this.bc?.postMessage({
            type: 'bc-here',
            fromPeerId: this.localPeerId,
            toPeerId: data.fromPeerId,
          });
          this.ensurePeerConnection(String(data.fromPeerId), this.localPeerId > String(data.fromPeerId));
        } else if (data.type === 'bc-here') {
          this.ensurePeerConnection(String(data.fromPeerId), this.localPeerId > String(data.fromPeerId));
        } else if (data.type === 'bc-signal') {
          this.handleIncomingSignal(String(data.fromPeerId), data.signal as SignalPayload);
        } else if (data.type === 'bc-leave') {
          this.removePeer(String(data.fromPeerId));
        }
      };
      this.bc.postMessage({ type: 'bc-announce', fromPeerId: this.localPeerId });
    }

    // 2. Stateless WebSocket Rendezvous Tracker (works across separate browsers/devices)
    if (this.trackerUrl) {
      this.openTrackerSocket();
    }
  }

  private openTrackerSocket(): void {
    if (this.destroyed || !this.trackerUrl) return;
    try {
      const ws = new WebSocket(this.trackerUrl);
      this.ws = ws;

      ws.onopen = () => {
        if (this.destroyed) {
          ws.close();
          return;
        }
        ws.send(
          JSON.stringify({
            type: 'announce',
            infoHash: this.infoHash,
            peerId: this.localPeerId,
            peerName: this.localPeerName,
          })
        );
        this.emitStatus();
      };

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(String(ev.data)) as Record<string, unknown>;
          if (msg.infoHash !== this.infoHash) return;

          if (msg.type === 'peers' && Array.isArray(msg.peers)) {
            for (const peer of msg.peers as Array<{ peerId: string }>) {
              if (peer.peerId && peer.peerId !== this.localPeerId) {
                this.ensurePeerConnection(peer.peerId, this.localPeerId > peer.peerId);
              }
            }
          } else if (msg.type === 'peer-joined' && typeof msg.peerId === 'string') {
            if (msg.peerId !== this.localPeerId) {
              this.ensurePeerConnection(msg.peerId, this.localPeerId > msg.peerId);
            }
          } else if (msg.type === 'signal' && typeof msg.fromPeerId === 'string') {
            this.handleIncomingSignal(msg.fromPeerId, msg.signal as SignalPayload);
          } else if (msg.type === 'peer-left' && typeof msg.peerId === 'string') {
            this.removePeer(msg.peerId);
          }
        } catch {
          // Ignore malformed relay frames
        }
      };

      ws.onclose = () => {
        if (this.ws === ws) this.ws = null;
        this.emitStatus();
        if (!this.destroyed) {
          this.reconnectTimer = window.setTimeout(() => this.openTrackerSocket(), 3000);
        }
      };

      ws.onerror = () => {
        // Closed via onclose
      };
    } catch {
      this.emitStatus();
    }
  }

  private sendSignal(toPeerId: string, signal: SignalPayload): void {
    const taggedSignal: SignalPayload = signal.signalId
      ? signal
      : { ...signal, signalId: `${this.localPeerId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}` };

    // Prefer open DataChannel for renegotiation signals (works even in trackerless mode)
    const slot = this.peers.get(toPeerId);
    if (slot?.dc && slot.dc.readyState === 'open' && taggedSignal.kind !== 'ice') {
      try {
        slot.dc.send(JSON.stringify({ __rtcSignal: taggedSignal }));
        return;
      } catch {
        // Fallback to signaling relay
      }
    }

    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(
        JSON.stringify({
          type: 'signal',
          infoHash: this.infoHash,
          fromPeerId: this.localPeerId,
          toPeerId,
          signal: taggedSignal,
        })
      );
    }

    this.bc?.postMessage({
      type: 'bc-signal',
      fromPeerId: this.localPeerId,
      toPeerId,
      signal: taggedSignal,
    });
  }

  private ensurePeerConnection(remotePeerId: string, initiateOffer: boolean): PeerSlot {
    const existing = this.peers.get(remotePeerId);
    if (existing) return existing;

    const pc = new RTCPeerConnection(RTC_CONFIG);
    const slot: PeerSlot = {
      peerId: remotePeerId,
      pc,
      dc: null,
      tunnelReady: false,
      syncRequested: false,
      tunnelTimer: null,
      makingOffer: false,
      ignoreOffer: false,
      pendingIce: [],
      remoteStream: new MediaStream(),
      audioTrackIds: new Set(),
      videoTrackIds: new Set(),
    };
    this.peers.set(remotePeerId, slot);

    // If direct WebRTC ICE/DataChannel does not open within 800ms (e.g. symmetric NAT or sandboxed UDP),
    // automatically enable zero-log ephemeral signaling tunnel so P2P sync works everywhere.
    slot.tunnelTimer = window.setTimeout(() => {
      if (this.destroyed) return;
      if (slot.dc?.readyState !== 'open') {
        slot.tunnelReady = true;
        this.emitStatus();
        if (!slot.syncRequested) {
          slot.syncRequested = true;
          this.sendToPeer(remotePeerId, {
            type: 'state:sync-request',
            fromPeerId: this.localPeerId,
          });
        }
      }
    }, 800);

    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        this.sendSignal(remotePeerId, {
          kind: 'ice',
          candidate: ev.candidate.toJSON(),
        });
      }
    };

    pc.onnegotiationneeded = async () => {
      try {
        slot.makingOffer = true;
        await pc.setLocalDescription();
        if (pc.localDescription) {
          this.sendSignal(remotePeerId, {
            kind: 'offer',
            sdp: pc.localDescription.toJSON(),
          });
        }
      } catch {
        // Ignore negotiation race
      } finally {
        slot.makingOffer = false;
      }
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
        this.removePeer(remotePeerId);
      } else if (pc.connectionState === 'connected') {
        this.emitStatus();
      }
    };

    pc.ontrack = (ev) => {
      const track = ev.track;
      slot.remoteStream.addTrack(track);
      if (track.kind === 'audio') {
        slot.audioTrackIds.add(track.id);
      } else if (track.kind === 'video') {
        slot.videoTrackIds.add(track.id);
      }

      const emitMedia = () => {
        const audioTracks = slot.remoteStream.getAudioTracks().filter((t) => t.readyState === 'live');
        const videoTracks = slot.remoteStream.getVideoTracks().filter((t) => t.readyState === 'live');
        this.onRemoteMediaCb(remotePeerId, {
          audioStream: audioTracks.length > 0 ? new MediaStream(audioTracks) : null,
          screenStream: videoTracks.length > 0 ? new MediaStream(videoTracks) : null,
        });
      };

      track.onended = () => {
        slot.remoteStream.removeTrack(track);
        emitMedia();
      };
      track.onmute = () => emitMedia();
      track.onunmute = () => emitMedia();
      emitMedia();
    };

    pc.ondatachannel = (ev) => {
      this.attachDataChannel(slot, ev.channel);
    };

    // Attach active local voice & screen tracks if already active
    this.syncLocalTracksToPeer(slot);

    if (initiateOffer) {
      const dc = pc.createDataChannel('swarmcord-sync', { ordered: true });
      this.attachDataChannel(slot, dc);
    }

    return slot;
  }

  private attachDataChannel(slot: PeerSlot, dc: RTCDataChannel): void {
    slot.dc = dc;
    dc.onopen = () => {
      this.emitStatus();
      // Request full state sync from connected peer and announce our member presence
      if (!slot.syncRequested) {
        slot.syncRequested = true;
        this.sendToPeer(slot.peerId, {
          type: 'state:sync-request',
          fromPeerId: this.localPeerId,
        });
      }
    };

    dc.onmessage = (ev) => {
      try {
        const parsed = JSON.parse(String(ev.data)) as Record<string, unknown>;
        if (parsed.__rtcSignal) {
          this.handleIncomingSignal(slot.peerId, parsed.__rtcSignal as SignalPayload);
          return;
        }
        this.onEventCb(parsed as unknown as P2PEvent, slot.peerId);
      } catch {
        // Ignore invalid JSON frames
      }
    };

    dc.onclose = () => {
      this.emitStatus();
    };
  }

  private async handleIncomingSignal(fromPeerId: string, signal: SignalPayload): Promise<void> {
    if (!signal) return;
    if (signal.signalId) {
      if (this.seenSignalIds.has(signal.signalId)) return;
      this.seenSignalIds.add(signal.signalId);
      if (this.seenSignalIds.size > 500) {
        const first = this.seenSignalIds.values().next().value;
        if (first) this.seenSignalIds.delete(first);
      }
    }
    const slot = this.ensurePeerConnection(fromPeerId, false);
    if (signal.kind === 'p2p-event' && signal.event) {
      if (!slot.tunnelReady) {
        slot.tunnelReady = true;
        this.emitStatus();
      }
      this.onEventCb(signal.event, fromPeerId);
      return;
    }
    const { pc } = slot;
    const polite = this.localPeerId < fromPeerId;

    try {
      if (signal.kind === 'offer' && signal.sdp) {
        const offerCollision = slot.makingOffer || pc.signalingState !== 'stable';
        slot.ignoreOffer = !polite && offerCollision;
        if (slot.ignoreOffer) return;

        await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
        await this.flushPendingIce(slot);
        await pc.setLocalDescription();
        if (pc.localDescription) {
          this.sendSignal(fromPeerId, {
            kind: 'answer',
            sdp: pc.localDescription.toJSON(),
          });
        }
      } else if (signal.kind === 'answer' && signal.sdp) {
        if (pc.signalingState === 'have-local-offer') {
          await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
          await this.flushPendingIce(slot);
        }
      } else if (signal.kind === 'ice' && signal.candidate) {
        if (pc.remoteDescription) {
          await pc.addIceCandidate(new RTCIceCandidate(signal.candidate));
        } else {
          slot.pendingIce.push(signal.candidate);
        }
      }
    } catch {
      // Ignore transient signaling mismatch
    }
  }

  private async flushPendingIce(slot: PeerSlot): Promise<void> {
    for (const candidate of slot.pendingIce) {
      try {
        await slot.pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch {
        // Ignore stale ICE
      }
    }
    slot.pendingIce = [];
  }

  private syncLocalTracksToPeer(slot: PeerSlot): void {
    if (this.localVoiceStream) {
      const existing = this.voiceSenders.get(slot.peerId) || [];
      if (existing.length === 0) {
        const added: RTCRtpSender[] = [];
        for (const track of this.localVoiceStream.getAudioTracks()) {
          added.push(slot.pc.addTrack(track, this.localVoiceStream));
        }
        this.voiceSenders.set(slot.peerId, added);
      }
    }

    if (this.localScreenStream) {
      const existing = this.screenSenders.get(slot.peerId) || [];
      if (existing.length === 0) {
        const added: RTCRtpSender[] = [];
        for (const track of this.localScreenStream.getTracks()) {
          added.push(slot.pc.addTrack(track, this.localScreenStream));
        }
        this.screenSenders.set(slot.peerId, added);
      }
    }
  }

  setLocalVoiceStream(stream: MediaStream | null): void {
    this.localVoiceStream = stream;
    for (const slot of this.peers.values()) {
      const prevSenders = this.voiceSenders.get(slot.peerId) || [];
      for (const sender of prevSenders) {
        try {
          slot.pc.removeTrack(sender);
        } catch {
          // ignore
        }
      }
      this.voiceSenders.delete(slot.peerId);
      if (stream) {
        const added: RTCRtpSender[] = [];
        for (const track of stream.getAudioTracks()) {
          added.push(slot.pc.addTrack(track, stream));
        }
        this.voiceSenders.set(slot.peerId, added);
      }
    }
  }

  setLocalScreenStream(stream: MediaStream | null): void {
    this.localScreenStream = stream;
    for (const slot of this.peers.values()) {
      const prevSenders = this.screenSenders.get(slot.peerId) || [];
      for (const sender of prevSenders) {
        try {
          slot.pc.removeTrack(sender);
        } catch {
          // ignore
        }
      }
      this.screenSenders.delete(slot.peerId);
      if (stream) {
        const added: RTCRtpSender[] = [];
        for (const track of stream.getTracks()) {
          added.push(slot.pc.addTrack(track, stream));
        }
        this.screenSenders.set(slot.peerId, added);
      }
    }
  }

  broadcast(event: P2PEvent): void {
    const payload = JSON.stringify(event);
    for (const slot of this.peers.values()) {
      if (slot.dc && slot.dc.readyState === 'open') {
        try {
          slot.dc.send(payload);
          continue;
        } catch {
          // Fallback below
        }
      }
      if (slot.tunnelReady) {
        this.sendSignal(slot.peerId, { kind: 'p2p-event', event });
      }
    }
  }

  sendToPeer(peerId: string, event: P2PEvent): void {
    const slot = this.peers.get(peerId);
    if (!slot) return;
    if (slot.dc && slot.dc.readyState === 'open') {
      try {
        slot.dc.send(JSON.stringify(event));
        return;
      } catch {
        // Fallback below
      }
    }
    if (slot.tunnelReady) {
      this.sendSignal(peerId, { kind: 'p2p-event', event });
    }
  }

  getConnectedPeerIds(): string[] {
    const ids: string[] = [];
    for (const [peerId, slot] of this.peers.entries()) {
      if (
        slot.dc?.readyState === 'open' ||
        slot.pc.connectionState === 'connected' ||
        slot.tunnelReady
      ) {
        ids.push(peerId);
      }
    }
    return ids;
  }

  isPeerMediaConnected(peerId: string): boolean {
    const slot = this.peers.get(peerId);
    if (!slot) return false;
    return slot.pc.connectionState === 'connected' && slot.remoteStream.getAudioTracks().length > 0;
  }

  // --- Trackerless Direct SDP Magnet Token Exchange ---

  async createManualOfferToken(): Promise<string> {
    const pendingKey = `manual-${Date.now()}`;
    const slot = this.ensurePeerConnection(pendingKey, true);
    const offer = await slot.pc.createOffer();
    await slot.pc.setLocalDescription(offer);
    await waitForIceGathering(slot.pc, 1500);
    const sdp = slot.pc.localDescription?.sdp || offer.sdp || '';
    return encodeSdpToken({
      v: 1,
      kind: 'offer',
      infoHash: this.infoHash,
      peerId: this.localPeerId,
      peerName: this.localPeerName,
      sdp,
    });
  }

  async acceptManualOfferToken(rawToken: string): Promise<string> {
    const parsed = decodeSdpToken(rawToken);
    if (!parsed || parsed.kind !== 'offer') {
      throw new Error('Expected a valid swarm-sdp:// offer token.');
    }
    const slot = this.ensurePeerConnection(parsed.peerId, false);
    await slot.pc.setRemoteDescription({ type: 'offer', sdp: parsed.sdp });
    const answer = await slot.pc.createAnswer();
    await slot.pc.setLocalDescription(answer);
    await waitForIceGathering(slot.pc, 1500);
    const sdp = slot.pc.localDescription?.sdp || answer.sdp || '';
    return encodeSdpToken({
      v: 1,
      kind: 'answer',
      infoHash: this.infoHash,
      peerId: this.localPeerId,
      peerName: this.localPeerName,
      sdp,
    });
  }

  async completeManualAnswerToken(rawToken: string): Promise<void> {
    const parsed = decodeSdpToken(rawToken);
    if (!parsed || parsed.kind !== 'answer') {
      throw new Error('Expected a valid swarm-sdp:// answer token.');
    }
    // Find the awaiting manual peer slot
    let manualKey: string | null = null;
    for (const [k, slot] of this.peers.entries()) {
      if (k.startsWith('manual-') && slot.pc.signalingState === 'have-local-offer') {
        manualKey = k;
        break;
      }
    }
    if (!manualKey) {
      throw new Error('No pending manual offer found. Generate an offer token first.');
    }
    const slot = this.peers.get(manualKey)!;
    this.peers.delete(manualKey);
    slot.peerId = parsed.peerId;
    this.peers.set(parsed.peerId, slot);
    await slot.pc.setRemoteDescription({ type: 'answer', sdp: parsed.sdp });
  }

  private removePeer(peerId: string): void {
    const slot = this.peers.get(peerId);
    if (!slot) return;
    if (slot.tunnelTimer !== null) {
      window.clearTimeout(slot.tunnelTimer);
    }
    this.peers.delete(peerId);
    this.voiceSenders.delete(peerId);
    this.screenSenders.delete(peerId);
    try {
      slot.dc?.close();
      slot.pc.close();
    } catch {
      // ignore
    }
    this.onRemoteMediaCb(peerId, { audioStream: null, screenStream: null });
    this.onPeerDisconnectedCb(peerId);
    this.emitStatus();
  }

  private emitStatus(): void {
    this.onPeersChangedCb({
      connectedPeerIds: this.getConnectedPeerIds(),
      trackerConnected: this.ws?.readyState === WebSocket.OPEN,
    });
  }

  destroy(): void {
    this.destroyed = true;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
    }
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify({ type: 'leave', infoHash: this.infoHash, peerId: this.localPeerId }));
      } catch {
        // ignore
      }
    }
    this.ws?.close();
    this.ws = null;

    this.bc?.postMessage({ type: 'bc-leave', fromPeerId: this.localPeerId });
    this.bc?.close();
    this.bc = null;

    for (const peerId of Array.from(this.peers.keys())) {
      this.removePeer(peerId);
    }
  }
}

function waitForIceGathering(pc: RTCPeerConnection, timeoutMs: number): Promise<void> {
  if (pc.iceGatheringState === 'complete') return Promise.resolve();
  return new Promise((resolve) => {
    const timer = window.setTimeout(() => {
      pc.removeEventListener('icegatheringstatechange', onChange);
      resolve();
    }, timeoutMs);
    const onChange = () => {
      if (pc.iceGatheringState === 'complete') {
        window.clearTimeout(timer);
        pc.removeEventListener('icegatheringstatechange', onChange);
        resolve();
      }
    };
    pc.addEventListener('icegatheringstatechange', onChange);
  });
}
