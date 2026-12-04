import { buildMagnetUri } from './magnet';
import type { Channel, Member, Role, Server } from './types';

export interface SavedServerRecord {
  id: string;
  ownerUid: string;
  infoHash: string;
  name: string;
  magnetUri: string;
  iconUrl?: string;
  bannerUrl?: string;
  serverOwnerId: string;
  localRoleIds: string[];
  channels: Channel[];
  roles: Role[];
}

export function validateClaimCredentials(
  email: string,
  password: string
): { ok: boolean; email?: string; error?: string } {
  const cleanEmail = email.trim();
  if (cleanEmail.length < 3 || cleanEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return { ok: false, error: 'Enter a valid email address.' };
  }
  if (password.length < 6) {
    return { ok: false, error: 'Password must be at least 6 characters.' };
  }
  if (password.length > 128) {
    return { ok: false, error: 'Password is too long.' };
  }
  return { ok: true, email: cleanEmail };
}

export function sanitizeChannelList(channels: Channel[]): Channel[] {
  return channels.slice(0, 50).map((ch, idx) => {
    const out: Channel = {
      id: ch.id.slice(0, 64),
      name: ch.name.slice(0, 64),
      type: ch.type === 'voice' ? 'voice' : 'text',
      position: typeof ch.position === 'number' ? ch.position : idx,
    };
    if (ch.topic && ch.topic.trim().length > 0) {
      out.topic = ch.topic.slice(0, 240);
    }
    return out;
  });
}

export function sanitizeRoleList(roles: Role[]): Role[] {
  return roles.slice(0, 32).map((r) => {
    const out: Role = {
      id: r.id.slice(0, 64),
      name: r.name.slice(0, 32),
      color: r.color.slice(0, 32),
      position: typeof r.position === 'number' ? r.position : 0,
      hoist: Boolean(r.hoist),
      permissions: [...r.permissions].slice(0, 20),
    };
    if (r.isDefault) {
      out.isDefault = true;
    }
    return out;
  });
}

export function buildSavedServerPayload(
  uid: string,
  server: Server,
  localPeerId: string
): SavedServerRecord {
  const localMember = server.members[localPeerId];
  const cleanId = server.id.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 128) || `srv-${server.infoHash.slice(0, 12)}`;
  const rawName = server.name.trim() || 'Private Swarm';
  const safeName = rawName.length >= 2 ? rawName.slice(0, 64) : `${rawName} Swarm`.slice(0, 64);

  const magnetUri = (
    server.magnetUri.startsWith('magnet:?xt=urn:btih:')
      ? server.magnetUri
      : buildMagnetUri({ infoHash: server.infoHash, displayName: safeName })
  ).slice(0, 1024);

  const payload: SavedServerRecord = {
    id: cleanId,
    ownerUid: uid,
    infoHash: server.infoHash.toLowerCase().slice(0, 40),
    name: safeName,
    magnetUri,
    serverOwnerId: (server.ownerId || '').replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 128),
    localRoleIds: (localMember?.roleIds || []).slice(0, 25).map((r) => String(r).slice(0, 64)),
    channels: sanitizeChannelList(server.channels),
    roles: sanitizeRoleList(server.roles),
  };

  if (server.iconUrl && server.iconUrl.length <= 200000) {
    payload.iconUrl = server.iconUrl;
  }
  if (server.bannerUrl && server.bannerUrl.length <= 200000) {
    payload.bannerUrl = server.bannerUrl;
  }

  return payload;
}

export function hydrateServerFromSaved(saved: SavedServerRecord, localMember: Member): Server {
  const memberCopy: Member = {
    ...localMember,
    roleIds: saved.localRoleIds.length > 0 ? [...saved.localRoleIds] : [],
  };
  const messages: Server['messages'] = {};
  for (const ch of saved.channels) {
    if (ch.type === 'text') {
      messages[ch.id] = [];
    }
  }

  return {
    id: saved.id,
    infoHash: saved.infoHash,
    name: saved.name,
    iconUrl: saved.iconUrl,
    bannerUrl: saved.bannerUrl,
    ownerId: saved.serverOwnerId,
    magnetUri: saved.magnetUri,
    channels: saved.channels,
    roles: saved.roles,
    members: {
      [localMember.id]: memberCopy,
    },
    messages,
    voiceParticipants: {},
    createdAt: Date.now(),
  };
}

export function mergeSavedAndLocalServers(
  cloudServers: Server[],
  localServers: Server[]
): Server[] {
  const byInfoHash = new Map<string, Server>();
  for (const srv of cloudServers) {
    byInfoHash.set(srv.infoHash.toLowerCase(), srv);
  }
  for (const srv of localServers) {
    const key = srv.infoHash.toLowerCase();
    if (!byInfoHash.has(key)) {
      byInfoHash.set(key, srv);
    }
  }
  return Array.from(byInfoHash.values());
}
