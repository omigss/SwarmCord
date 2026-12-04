import { generateInfoHash, parseMagnetUri, type MagnetPayload } from './magnet';
import { toggleMessageReaction } from './serverState';
import type { ChatMessage, DirectConversation, DirectPeerSummary, Member, P2PEvent } from './types';

export interface DirectoryPeerEntry {
  peerId: string;
  peerName: string;
  fingerprint?: string;
  source: 'directory' | 'local-tab' | 'server-member';
}

export interface DmInviteSignal {
  type: 'dm-invite';
  toPeerId: string;
  fromPeerId: string;
  fromPeerName: string;
  fromFingerprint?: string;
  infoHash: string;
}

export type ParsedInviteInput =
  | {
      kind: 'dm-peer';
      peerId: string;
      peerName: string;
      fingerprint?: string;
    }
  | {
      kind: 'magnet';
      magnet: MagnetPayload;
    }
  | {
      kind: 'profile-query';
      query: string;
    }
  | {
      kind: 'invalid';
      error: string;
    };

export const DM_CHANNEL_ID = 'dm-main';

/**
 * Computes a deterministic, order-independent 40-char btih infoHash for two peers
 * so both sides automatically rendezvous on the exact same isolated P2P room.
 */
export function computeDmInfoHash(peerIdA: string, peerIdB: string): string {
  const sorted = [peerIdA.trim(), peerIdB.trim()].sort((a, b) => a.localeCompare(b));
  return generateInfoHash(`swarmcord-dm-v1:${sorted[0]}:${sorted[1]}`);
}

export function buildPeerInviteUrl(origin: string, peer: Pick<Member, 'id' | 'name' | 'fingerprint'>): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const params = new URLSearchParams();
  params.set('dm', peer.id);
  params.set('name', peer.name);
  if (peer.fingerprint) {
    params.set('fp', peer.fingerprint);
  }
  return `${cleanOrigin}/?${params.toString()}`;
}

export function parsePeerInviteInput(rawInput: string): ParsedInviteInput {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { kind: 'invalid', error: 'Enter a profile name, peer link, or magnet URI.' };
  }

  // 1. Check URL with ?dm= or ?magnet=
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('/?') || trimmed.startsWith('?')) {
    try {
      const url = trimmed.startsWith('http')
        ? new URL(trimmed)
        : new URL(trimmed.startsWith('/') ? `https://swarmcord.local${trimmed}` : `https://swarmcord.local/${trimmed}`);

      const dmPeerId = url.searchParams.get('dm')?.trim();
      if (dmPeerId && dmPeerId.length >= 4 && dmPeerId.length <= 128) {
        const peerName = (url.searchParams.get('name') || 'Peer').trim().slice(0, 32) || 'Peer';
        const fp = url.searchParams.get('fp')?.trim() || undefined;
        return {
          kind: 'dm-peer',
          peerId: dmPeerId,
          peerName,
          fingerprint: fp,
        };
      }

      const magnetParam = url.searchParams.get('magnet')?.trim();
      if (magnetParam) {
        const parsedMagnet = parseMagnetUri(magnetParam);
        if (parsedMagnet.ok && parsedMagnet.kind === 'magnet') {
          return { kind: 'magnet', magnet: parsedMagnet.data };
        }
        return { kind: 'invalid', error: 'The URL contains an invalid magnet invite parameter.' };
      }
    } catch {
      // Fall through to other formats
    }
  }

  // 2. Check swarm-dm://<peerId>?name=...
  if (trimmed.toLowerCase().startsWith('swarm-dm://')) {
    try {
      const fakeUrl = new URL(`https://${trimmed.slice('swarm-dm://'.length)}`);
      const peerId = decodeURIComponent(fakeUrl.hostname || fakeUrl.pathname.replace(/\//g, '')).trim();
      if (peerId.length >= 4 && peerId.length <= 128) {
        const peerName = (fakeUrl.searchParams.get('name') || 'Peer').trim().slice(0, 32) || 'Peer';
        const fp = fakeUrl.searchParams.get('fp')?.trim() || undefined;
        return {
          kind: 'dm-peer',
          peerId,
          peerName,
          fingerprint: fp,
        };
      }
    } catch {
      return { kind: 'invalid', error: 'Invalid swarm-dm:// peer invite link.' };
    }
  }

  // 3. Check raw peer-ID format (e.g., peer-a1b2c3d4e5f6...)
  if (/^peer-[a-fA-F0-9]{8,32}$/.test(trimmed)) {
    return {
      kind: 'dm-peer',
      peerId: trimmed.toLowerCase(),
      peerName: `Peer-${trimmed.slice(5, 9).toUpperCase()}`,
    };
  }

  // 4. Check magnet:? or bare 40-char hex infoHash
  if (trimmed.toLowerCase().startsWith('magnet:?') || /^[a-fA-F0-9]{40}$/.test(trimmed)) {
    const parsedMagnet = parseMagnetUri(trimmed);
    if (parsedMagnet.ok && parsedMagnet.kind === 'magnet') {
      return { kind: 'magnet', magnet: parsedMagnet.data };
    }
    return {
      kind: 'invalid',
      error: !parsedMagnet.ok ? parsedMagnet.error : 'Invalid magnet invite link.',
    };
  }

  // 5. Otherwise treat as a profile name lookup query
  return {
    kind: 'profile-query',
    query: trimmed,
  };
}

export function createDirectConversation(options: {
  localPeerId: string;
  remotePeer: DirectPeerSummary;
  now?: number;
}): DirectConversation {
  const infoHash = computeDmInfoHash(options.localPeerId, options.remotePeer.peerId);
  const now = options.now ?? Date.now();
  return {
    id: `dm-${infoHash.slice(0, 12)}`,
    infoHash,
    remotePeer: options.remotePeer,
    messages: [],
    voiceParticipants: {},
    createdAt: now,
    lastActivityAt: now,
  };
}

export function applyDmP2PEvent(
  dm: DirectConversation,
  event: P2PEvent,
  localPeerId: string
): DirectConversation {
  switch (event.type) {
    case 'member:join': {
      if (event.member.id === localPeerId) return dm;
      return {
        ...dm,
        remotePeer: {
          peerId: event.member.id,
          name: event.member.name || dm.remotePeer.name,
          avatar: event.member.avatar ?? dm.remotePeer.avatar,
          banner: event.member.banner ?? dm.remotePeer.banner,
          fingerprint: event.member.fingerprint || dm.remotePeer.fingerprint,
          status: event.member.status || 'online',
        },
      };
    }

    case 'member:update': {
      if (event.memberId === localPeerId) return dm;
      return {
        ...dm,
        remotePeer: {
          ...dm.remotePeer,
          ...event.patch,
        },
      };
    }

    case 'state:sync-snapshot': {
      const snap = event.server;
      const remoteSnap = snap.members[dm.remotePeer.peerId];
      const existingById = new Map<string, ChatMessage>();
      for (const m of dm.messages) existingById.set(m.id, m);
      for (const list of Object.values(snap.messages)) {
        for (const m of list) {
          existingById.set(m.id, m);
        }
      }
      const mergedMessages = Array.from(existingById.values()).sort((a, b) => a.timestamp - b.timestamp);
      const lastMsgTime = mergedMessages[mergedMessages.length - 1]?.timestamp;

      return {
        ...dm,
        remotePeer: remoteSnap
          ? {
              peerId: remoteSnap.id,
              name: remoteSnap.name,
              avatar: remoteSnap.avatar ?? dm.remotePeer.avatar,
              banner: remoteSnap.banner ?? dm.remotePeer.banner,
              fingerprint: remoteSnap.fingerprint || dm.remotePeer.fingerprint,
              status: remoteSnap.status,
            }
          : dm.remotePeer,
        messages: mergedMessages,
        voiceParticipants: { ...dm.voiceParticipants, ...snap.voiceParticipants },
        lastActivityAt: Math.max(dm.lastActivityAt, lastMsgTime || 0),
      };
    }

    case 'chat:message': {
      if (dm.messages.some((m) => m.id === event.message.id)) {
        return dm;
      }
      const nextMessages = [...dm.messages, event.message].sort((a, b) => a.timestamp - b.timestamp);
      return {
        ...dm,
        messages: nextMessages,
        lastActivityAt: Math.max(dm.lastActivityAt, event.message.timestamp),
      };
    }

    case 'chat:edit': {
      return {
        ...dm,
        messages: dm.messages.map((m) =>
          m.id === event.messageId
            ? { ...m, content: event.content, editedAt: event.editedAt }
            : m
        ),
      };
    }

    case 'chat:delete': {
      return {
        ...dm,
        messages: dm.messages.filter((m) => m.id !== event.messageId),
      };
    }

    case 'chat:reaction': {
      return {
        ...dm,
        messages: toggleMessageReaction(dm.messages, event.messageId, event.emoji, event.userId),
      };
    }

    case 'voice:state': {
      const nextVoice = { ...dm.voiceParticipants };
      if (event.participant === null) {
        delete nextVoice[event.peerId];
      } else {
        nextVoice[event.peerId] = event.participant;
      }
      return {
        ...dm,
        voiceParticipants: nextVoice,
      };
    }

    default:
      return dm;
  }
}

export function filterDirectoryPeers(
  peers: DirectoryPeerEntry[],
  query: string,
  localPeerId: string
): DirectoryPeerEntry[] {
  const cleanQ = query.trim().toLowerCase();
  const deduped = new Map<string, DirectoryPeerEntry>();
  for (const p of peers) {
    if (!p.peerId || p.peerId === localPeerId) continue;
    if (!deduped.has(p.peerId)) {
      deduped.set(p.peerId, p);
    }
  }
  const all = Array.from(deduped.values());
  if (!cleanQ) return all;
  return all.filter(
    (p) =>
      p.peerName.toLowerCase().includes(cleanQ) ||
      p.peerId.toLowerCase().includes(cleanQ) ||
      (p.fingerprint && p.fingerprint.toLowerCase().includes(cleanQ))
  );
}
