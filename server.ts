import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);

interface PeerEntry {
  peerId: string;
  peerName: string;
  socket: WebSocket;
}

interface DirectoryPeerEntry {
  peerId: string;
  peerName: string;
  fingerprint: string;
  socket: WebSocket;
}

/**
 * Ephemeral in-memory WebRTC signaling relay (BitTorrent-style infoHash rooms)
 * plus RAM-only online peer handle lookup for direct 1-on-1 P2P invitations.
 * Zero logging: no messages, payloads, IPs, or identities are stored or logged.
 */
const rooms = new Map<string, Map<string, PeerEntry>>();
const directory = new Map<string, DirectoryPeerEntry>();

function safeSend(socket: WebSocket, data: unknown): void {
  if (socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify(data));
  }
}

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');

  app.use('/github-pages', express.static(path.resolve(__dirname, 'docs')));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, zeroLog: true });
  });

  const server = http.createServer(app);

  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    const reqUrl = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
    if (reqUrl.pathname === '/ws-tracker') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws);
      });
    } else {
      // Allow Vite HMR / other non-tracker upgrades in dev to pass or close cleanly if unhandled
      if (process.env.NODE_ENV === 'production') {
        socket.destroy();
      }
    }
  });

  wss.on('connection', (ws) => {
    const joinedRooms = new Map<string, string>(); // infoHash -> peerId
    let registeredPeerId: string | null = null;

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(raw.toString()) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = msg.type;

      // Directory & 1-on-1 DM invite relays (ephemeral RAM-only)
      if (type === 'register-peer') {
        const peerId = typeof msg.peerId === 'string' ? msg.peerId.trim().slice(0, 128) : '';
        const peerName = typeof msg.peerName === 'string' ? msg.peerName.trim().slice(0, 32) : '';
        const fingerprint = typeof msg.fingerprint === 'string' ? msg.fingerprint.trim().slice(0, 32) : '';
        if (!peerId || peerId.length < 4 || !peerName) return;

        if (registeredPeerId && registeredPeerId !== peerId) {
          const prev = directory.get(registeredPeerId);
          if (prev?.socket === ws) {
            directory.delete(registeredPeerId);
          }
        }
        registeredPeerId = peerId;
        directory.set(peerId, { peerId, peerName, fingerprint, socket: ws });
        return;
      }

      if (type === 'unregister-peer') {
        if (registeredPeerId) {
          const prev = directory.get(registeredPeerId);
          if (prev?.socket === ws) {
            directory.delete(registeredPeerId);
          }
          registeredPeerId = null;
        }
        return;
      }

      if (type === 'search-peers') {
        const query = typeof msg.query === 'string' ? msg.query.trim().toLowerCase().slice(0, 64) : '';
        const matches: Array<{ peerId: string; peerName: string; fingerprint: string }> = [];
        for (const entry of directory.values()) {
          if (entry.peerId === registeredPeerId) continue;
          if (entry.socket.readyState !== WebSocket.OPEN) continue;
          if (
            !query ||
            entry.peerName.toLowerCase().includes(query) ||
            entry.peerId.toLowerCase().includes(query) ||
            entry.fingerprint.toLowerCase().includes(query)
          ) {
            matches.push({
              peerId: entry.peerId,
              peerName: entry.peerName,
              fingerprint: entry.fingerprint,
            });
            if (matches.length >= 25) break;
          }
        }
        safeSend(ws, { type: 'search-results', peers: matches });
        return;
      }

      if (type === 'dm-invite') {
        const toPeerId = typeof msg.toPeerId === 'string' ? msg.toPeerId.trim().slice(0, 128) : '';
        const fromPeerId = typeof msg.fromPeerId === 'string' ? msg.fromPeerId.trim().slice(0, 128) : '';
        const fromPeerName = typeof msg.fromPeerName === 'string' ? msg.fromPeerName.trim().slice(0, 32) : 'Peer';
        const fromFingerprint = typeof msg.fromFingerprint === 'string' ? msg.fromFingerprint.trim().slice(0, 32) : '';
        const dmHash = typeof msg.infoHash === 'string' ? msg.infoHash.toLowerCase() : '';
        if (!toPeerId || !fromPeerId || !/^[a-f0-9]{40}$/.test(dmHash)) return;

        const target = directory.get(toPeerId);
        if (target && target.socket.readyState === WebSocket.OPEN) {
          safeSend(target.socket, {
            type: 'dm-invite',
            toPeerId,
            fromPeerId,
            fromPeerName,
            fromFingerprint,
            infoHash: dmHash,
          });
        }
        return;
      }

      const infoHash = typeof msg.infoHash === 'string' ? msg.infoHash.toLowerCase() : '';
      if (!infoHash || !/^[a-f0-9]{40}$/.test(infoHash)) return;

      if (type === 'announce') {
        const peerId = typeof msg.peerId === 'string' ? msg.peerId : '';
        const peerName = typeof msg.peerName === 'string' ? msg.peerName.slice(0, 48) : 'Peer';
        if (!peerId) return;

        let room = rooms.get(infoHash);
        if (!room) {
          room = new Map();
          rooms.set(infoHash, room);
        }

        const existingPeers: Array<{ peerId: string; peerName: string }> = [];
        for (const [existingId, entry] of room.entries()) {
          if (existingId !== peerId && entry.socket.readyState === WebSocket.OPEN) {
            existingPeers.push({ peerId: existingId, peerName: entry.peerName });
            safeSend(entry.socket, {
              type: 'peer-joined',
              infoHash,
              peerId,
              peerName,
            });
          }
        }

        room.set(peerId, { peerId, peerName, socket: ws });
        joinedRooms.set(infoHash, peerId);

        safeSend(ws, {
          type: 'peers',
          infoHash,
          peers: existingPeers,
        });
      } else if (type === 'signal') {
        const toPeerId = typeof msg.toPeerId === 'string' ? msg.toPeerId : '';
        const fromPeerId = typeof msg.fromPeerId === 'string' ? msg.fromPeerId : '';
        if (!toPeerId || !fromPeerId) return;

        const room = rooms.get(infoHash);
        const target = room?.get(toPeerId);
        if (target && target.socket.readyState === WebSocket.OPEN) {
          safeSend(target.socket, {
            type: 'signal',
            infoHash,
            fromPeerId,
            signal: msg.signal,
          });
        }
      } else if (type === 'leave') {
        const peerId = joinedRooms.get(infoHash);
        if (peerId) {
          removePeerFromRoom(infoHash, peerId);
          joinedRooms.delete(infoHash);
        }
      }
    });

    ws.on('close', () => {
      if (registeredPeerId) {
        const entry = directory.get(registeredPeerId);
        if (entry?.socket === ws) {
          directory.delete(registeredPeerId);
        }
        registeredPeerId = null;
      }
      for (const [infoHash, peerId] of joinedRooms.entries()) {
        removePeerFromRoom(infoHash, peerId);
      }
      joinedRooms.clear();
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: { server },
        watch: process.env.DISABLE_HMR === 'true' ? null : {},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    // Only log the listening port on boot; zero user/traffic logging.
    console.info(`SwarmCord P2P rendezvous listening on http://0.0.0.0:${PORT}`);
  });
}

function removePeerFromRoom(infoHash: string, peerId: string): void {
  const room = rooms.get(infoHash);
  if (!room) return;
  room.delete(peerId);
  if (room.size === 0) {
    rooms.delete(infoHash);
    return;
  }
  for (const entry of room.values()) {
    safeSend(entry.socket, {
      type: 'peer-left',
      infoHash,
      peerId,
    });
  }
}

startServer();
