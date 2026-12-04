import type { DirectoryPeerEntry, DmInviteSignal } from '../domain/directMessages';

interface PeerDirectoryOptions {
  trackerUrl: string;
  peerId: string;
  peerName: string;
  fingerprint: string;
  onDirectoryResults: (peers: DirectoryPeerEntry[]) => void;
  onIncomingDmInvite: (invite: DmInviteSignal) => void;
  onConnectionChange?: (connected: boolean) => void;
}

export class PeerDirectoryClient {
  private trackerUrl: string;
  private peerId: string;
  private peerName: string;
  private fingerprint: string;
  private ws: WebSocket | null = null;
  private bc: BroadcastChannel | null = null;
  private reconnectTimer: number | null = null;
  private destroyed = false;
  private localTabPeers = new Map<string, DirectoryPeerEntry>();
  private serverPeers: DirectoryPeerEntry[] = [];

  private onDirectoryResults: (peers: DirectoryPeerEntry[]) => void;
  private onIncomingDmInvite: (invite: DmInviteSignal) => void;
  private onConnectionChange?: (connected: boolean) => void;

  constructor(options: PeerDirectoryOptions) {
    this.trackerUrl = options.trackerUrl;
    this.peerId = options.peerId;
    this.peerName = options.peerName;
    this.fingerprint = options.fingerprint;
    this.onDirectoryResults = options.onDirectoryResults;
    this.onIncomingDmInvite = options.onIncomingDmInvite;
    this.onConnectionChange = options.onConnectionChange;

    this.connectBroadcastChannel();
    if (this.trackerUrl) {
      this.openSocket();
    }
  }

  private connectBroadcastChannel(): void {
    if (typeof BroadcastChannel === 'undefined' || this.bc) return;
    this.bc = new BroadcastChannel('swarmcord-directory');
    this.bc.onmessage = (ev) => {
      const data = ev.data as Record<string, unknown> | null;
      if (!data) return;

      if (data.type === 'bc-who') {
        if (data.fromPeerId === this.peerId) return;
        const fromId = String(data.fromPeerId || '');
        const fromName = String(data.fromPeerName || '');
        if (fromId && fromName) {
          this.localTabPeers.set(fromId, {
            peerId: fromId,
            peerName: fromName,
            fingerprint: typeof data.fingerprint === 'string' ? data.fingerprint : undefined,
            source: 'local-tab',
          });
          this.emitCombinedResults();
        }
        this.bc?.postMessage({
          type: 'bc-iam',
          toPeerId: data.fromPeerId,
          fromPeerId: this.peerId,
          fromPeerName: this.peerName,
          fingerprint: this.fingerprint,
        });
      } else if (data.type === 'bc-iam') {
        if (data.fromPeerId === this.peerId) return;
        const fromId = String(data.fromPeerId || '');
        const fromName = String(data.fromPeerName || '');
        if (fromId && fromName) {
          this.localTabPeers.set(fromId, {
            peerId: fromId,
            peerName: fromName,
            fingerprint: typeof data.fingerprint === 'string' ? data.fingerprint : undefined,
            source: 'local-tab',
          });
          this.emitCombinedResults();
        }
      } else if (data.type === 'bc-bye') {
        const fromId = String(data.fromPeerId || '');
        if (this.localTabPeers.delete(fromId)) {
          this.emitCombinedResults();
        }
      } else if (data.type === 'dm-invite') {
        if (data.toPeerId !== this.peerId) return;
        this.onIncomingDmInvite(data as unknown as DmInviteSignal);
      }
    };

    this.bc.postMessage({
      type: 'bc-who',
      fromPeerId: this.peerId,
      fromPeerName: this.peerName,
      fingerprint: this.fingerprint,
    });
  }

  private openSocket(): void {
    if (this.destroyed || !this.trackerUrl) return;
    try {
      const ws = new WebSocket(this.trackerUrl);
      this.ws = ws;

      ws.onopen = () => {
        if (this.destroyed) {
          ws.close();
          return;
        }
        this.onConnectionChange?.(true);
        this.registerOnSocket();
        this.searchPeers('');
      };

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(String(ev.data)) as Record<string, unknown>;
          if (msg.type === 'search-results' && Array.isArray(msg.peers)) {
            this.serverPeers = (msg.peers as Array<{ peerId: string; peerName: string; fingerprint?: string }>).map(
              (p) => ({
                peerId: p.peerId,
                peerName: p.peerName,
                fingerprint: p.fingerprint,
                source: 'directory' as const,
              })
            );
            this.emitCombinedResults();
          } else if (msg.type === 'dm-invite') {
            if (msg.toPeerId === this.peerId || !msg.toPeerId) {
              this.onIncomingDmInvite(msg as unknown as DmInviteSignal);
            }
          }
        } catch {
          // ignore invalid relay frame
        }
      };

      ws.onclose = () => {
        if (this.ws === ws) this.ws = null;
        this.onConnectionChange?.(false);
        if (!this.destroyed) {
          this.reconnectTimer = window.setTimeout(() => this.openSocket(), 3000);
        }
      };

      ws.onerror = () => {
        // closed via onclose
      };
    } catch {
      this.onConnectionChange?.(false);
    }
  }

  private registerOnSocket(): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(
        JSON.stringify({
          type: 'register-peer',
          peerId: this.peerId,
          peerName: this.peerName,
          fingerprint: this.fingerprint,
        })
      );
    }
  }

  private emitCombinedResults(): void {
    const merged = new Map<string, DirectoryPeerEntry>();
    for (const p of this.localTabPeers.values()) {
      merged.set(p.peerId, p);
    }
    for (const p of this.serverPeers) {
      if (!merged.has(p.peerId)) {
        merged.set(p.peerId, p);
      }
    }
    this.onDirectoryResults(Array.from(merged.values()));
  }

  updateIdentity(next: { peerId: string; peerName: string; fingerprint: string }): void {
    const idChanged = next.peerId !== this.peerId;
    if (idChanged && this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'unregister-peer' }));
    }
    this.peerId = next.peerId;
    this.peerName = next.peerName;
    this.fingerprint = next.fingerprint;
    this.registerOnSocket();
    this.bc?.postMessage({
      type: 'bc-who',
      fromPeerId: this.peerId,
      fromPeerName: this.peerName,
      fingerprint: this.fingerprint,
    });
  }

  searchPeers(query: string): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'search-peers', query }));
    }
    this.bc?.postMessage({
      type: 'bc-who',
      fromPeerId: this.peerId,
      fromPeerName: this.peerName,
      fingerprint: this.fingerprint,
    });
  }

  sendDmInvite(invite: DmInviteSignal): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(invite));
    }
    this.bc?.postMessage(invite);
  }

  destroy(): void {
    this.destroyed = true;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
    }
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify({ type: 'unregister-peer' }));
      } catch {
        // ignore
      }
    }
    this.ws?.close();
    this.ws = null;
    this.bc?.postMessage({ type: 'bc-bye', fromPeerId: this.peerId });
    this.bc?.close();
    this.bc = null;
  }
}
