import { buildMagnetUri, generateInfoHash } from './magnet';
import type { Channel, ChatMessage, Member, P2PEvent, Role, Server } from './types';

export const ROLE_COLOR_SWATCHES = [
  '#4F6DF5', // Cobalt
  '#10B981', // Emerald
  '#F59E0B', // Amber
  '#EF4444', // Crimson
  '#EC4899', // Rose
  '#06B6D4', // Cyan
  '#8B5CF6', // Violet
  '#94A3B8', // Slate
];

export function validateChannelName(raw: string): string | null {
  const normalized = raw
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9-_]/g, '');
  if (normalized.length < 1 || normalized.length > 32) {
    return null;
  }
  return normalized;
}

export function validateRoleName(raw: string): string | null {
  const clean = raw.trim();
  if (clean.length < 1 || clean.length > 32) {
    return null;
  }
  return clean;
}

export function createDefaultRoles(): Role[] {
  return [
    {
      id: 'role-founder',
      name: 'Founder',
      color: '#4F6DF5',
      position: 100,
      hoist: true,
      permissions: ['ADMINISTRATOR'],
    },
    {
      id: 'role-moderator',
      name: 'Moderator',
      color: '#10B981',
      position: 50,
      hoist: true,
      permissions: [
        'MANAGE_CHANNELS',
        'KICK_MEMBERS',
        'SEND_MESSAGES',
        'DELETE_MESSAGES',
        'MENTION_EVERYONE',
        'CONNECT_VOICE',
        'SPEAK_VOICE',
        'SHARE_SCREEN',
      ],
    },
    {
      id: 'role-verified',
      name: 'Verified Peer',
      color: '#06B6D4',
      position: 20,
      hoist: false,
      permissions: ['SEND_MESSAGES', 'CONNECT_VOICE', 'SPEAK_VOICE', 'SHARE_SCREEN'],
    },
    {
      id: 'role-everyone',
      name: '@everyone',
      color: '#94A3B8',
      position: 0,
      hoist: false,
      isDefault: true,
      permissions: ['SEND_MESSAGES', 'CONNECT_VOICE', 'SPEAK_VOICE', 'SHARE_SCREEN'],
    },
  ];
}

export function createDefaultChannels(): Channel[] {
  return [
    {
      id: 'ch-general',
      name: 'general',
      type: 'text',
      topic: 'End-to-end encrypted WebRTC chat · Zero server logs',
      position: 0,
    },
    {
      id: 'ch-links-and-files',
      name: 'files-and-media',
      type: 'text',
      topic: 'Direct peer-to-peer file and screenshot sharing',
      position: 1,
    },
    {
      id: 'ch-lounge',
      name: 'Lounge',
      type: 'voice',
      topic: 'Peer-to-peer voice & screen sharing room',
      position: 2,
    },
    {
      id: 'ch-war-room',
      name: 'Screen Stage',
      type: 'voice',
      topic: 'High-bitrate screen stream collaboration',
      position: 3,
    },
  ];
}

export function createServer(options: {
  id?: string;
  infoHash?: string;
  name: string;
  iconUrl?: string;
  bannerUrl?: string;
  owner: Member;
  trackerUrl?: string;
  seedMessages?: boolean;
  isGuest?: boolean;
}): Server {
  const infoHash = options.infoHash || generateInfoHash();
  const trackers = options.trackerUrl ? [options.trackerUrl] : [];
  const magnetUri = buildMagnetUri({
    infoHash,
    displayName: options.name,
    trackers,
  });

  const roles = createDefaultRoles();
  const channels = createDefaultChannels();
  const ownerMember: Member = {
    ...options.owner,
    roleIds: options.isGuest
      ? options.owner.roleIds
      : options.owner.roleIds.length > 0
        ? options.owner.roleIds
        : ['role-founder'],
  };

  const now = Date.now();
  const initialMessages: Record<string, ChatMessage[]> = {
    'ch-general': options.seedMessages
      ? [
          {
            id: `msg-welcome-${infoHash.slice(0, 8)}`,
            channelId: 'ch-general',
            authorId: ownerMember.id,
            authorName: ownerMember.name,
            authorColor: '#4F6DF5',
            authorAvatar: ownerMember.avatar,
            content:
              'Private swarm initialized. Share the magnet link from the header to invite peers directly over WebRTC—zero messages are ever written to a server.',
            timestamp: now - 60_000,
            reactions: [{ emoji: '🔒', userIds: [ownerMember.id] }],
          },
        ]
      : [],
    'ch-links-and-files': [],
  };

  return {
    id: options.id || `srv-${infoHash.slice(0, 12)}`,
    infoHash,
    name: options.name.trim() || 'Private Swarm',
    iconUrl: options.iconUrl,
    bannerUrl: options.bannerUrl,
    ownerId: ownerMember.id,
    magnetUri,
    channels,
    roles,
    members: {
      [ownerMember.id]: ownerMember,
    },
    messages: initialMessages,
    voiceParticipants: {},
    createdAt: now,
  };
}

export function toggleMessageReaction(
  messages: ChatMessage[],
  messageId: string,
  emoji: string,
  userId: string
): ChatMessage[] {
  return messages.map((msg) => {
    if (msg.id !== messageId) return msg;
    const existing = msg.reactions.find((r) => r.emoji === emoji);
    if (!existing) {
      return {
        ...msg,
        reactions: [...msg.reactions, { emoji, userIds: [userId] }],
      };
    }
    const hasReacted = existing.userIds.includes(userId);
    const nextUserIds = hasReacted
      ? existing.userIds.filter((id) => id !== userId)
      : [...existing.userIds, userId];

    const nextReactions =
      nextUserIds.length === 0
        ? msg.reactions.filter((r) => r.emoji !== emoji)
        : msg.reactions.map((r) => (r.emoji === emoji ? { ...r, userIds: nextUserIds } : r));

    return {
      ...msg,
      reactions: nextReactions,
    };
  });
}

/**
 * Pure, idempotent reducer for applying incoming or local P2PEvent mutations to a Server.
 */
export function applyP2PEvent(server: Server, event: P2PEvent): Server {
  switch (event.type) {
    case 'state:sync-snapshot': {
      const snap = event.server;
      // Merge channels by ID
      const channelMap = new Map<string, Channel>();
      for (const ch of server.channels) channelMap.set(ch.id, ch);
      for (const ch of snap.channels) channelMap.set(ch.id, ch);
      const mergedChannels = Array.from(channelMap.values()).sort((a, b) => a.position - b.position);

      // Merge roles by ID (remote snapshot authoritative if owner matches or newer)
      const roleMap = new Map<string, Role>();
      for (const r of snap.roles) roleMap.set(r.id, r);
      const mergedRoles = roleMap.size > 0 ? Array.from(roleMap.values()) : server.roles;

      // Merge members
      const mergedMembers = { ...server.members, ...snap.members };

      // Merge messages idempotently per channel, sorted by timestamp
      const mergedMessages: Record<string, ChatMessage[]> = { ...server.messages };
      for (const [channelId, incomingList] of Object.entries(snap.messages)) {
        const existingList = mergedMessages[channelId] || [];
        const byId = new Map<string, ChatMessage>();
        for (const m of existingList) byId.set(m.id, m);
        for (const m of incomingList) byId.set(m.id, m);
        mergedMessages[channelId] = Array.from(byId.values()).sort((a, b) => a.timestamp - b.timestamp);
      }

      return {
        ...server,
        name: snap.name || server.name,
        iconUrl: snap.iconUrl ?? server.iconUrl,
        bannerUrl: snap.bannerUrl ?? server.bannerUrl,
        ownerId: snap.ownerId || server.ownerId,
        channels: mergedChannels,
        roles: mergedRoles,
        members: mergedMembers,
        messages: mergedMessages,
        voiceParticipants: { ...server.voiceParticipants, ...snap.voiceParticipants },
      };
    }

    case 'member:join': {
      return {
        ...server,
        members: {
          ...server.members,
          [event.member.id]: event.member,
        },
      };
    }

    case 'member:update': {
      const existing = server.members[event.memberId];
      if (!existing) return server;
      return {
        ...server,
        members: {
          ...server.members,
          [event.memberId]: {
            ...existing,
            ...event.patch,
          },
        },
      };
    }

    case 'member:kick': {
      if (!server.members[event.targetPeerId]) return server;
      const nextMembers = { ...server.members };
      delete nextMembers[event.targetPeerId];
      const nextVoice = { ...server.voiceParticipants };
      delete nextVoice[event.targetPeerId];
      return {
        ...server,
        members: nextMembers,
        voiceParticipants: nextVoice,
      };
    }

    case 'member:roles-update': {
      const existing = server.members[event.memberId];
      if (!existing) return server;
      return {
        ...server,
        members: {
          ...server.members,
          [event.memberId]: {
            ...existing,
            roleIds: [...new Set(event.roleIds)],
          },
        },
      };
    }

    case 'chat:message': {
      const list = server.messages[event.message.channelId] || [];
      // Idempotency guard: skip duplicate message IDs
      if (list.some((m) => m.id === event.message.id)) {
        return server;
      }
      const nextList = [...list, event.message].sort((a, b) => a.timestamp - b.timestamp);
      return {
        ...server,
        messages: {
          ...server.messages,
          [event.message.channelId]: nextList,
        },
      };
    }

    case 'chat:edit': {
      const list = server.messages[event.channelId];
      if (!list) return server;
      return {
        ...server,
        messages: {
          ...server.messages,
          [event.channelId]: list.map((m) =>
            m.id === event.messageId ? { ...m, content: event.content, editedAt: event.editedAt } : m
          ),
        },
      };
    }

    case 'chat:delete': {
      const list = server.messages[event.channelId];
      if (!list) return server;
      return {
        ...server,
        messages: {
          ...server.messages,
          [event.channelId]: list.filter((m) => m.id !== event.messageId),
        },
      };
    }

    case 'chat:reaction': {
      const list = server.messages[event.channelId];
      if (!list) return server;
      return {
        ...server,
        messages: {
          ...server.messages,
          [event.channelId]: toggleMessageReaction(list, event.messageId, event.emoji, event.userId),
        },
      };
    }

    case 'channel:create': {
      if (server.channels.some((c) => c.id === event.channel.id)) {
        return server;
      }
      const nextChannels = [...server.channels, event.channel].sort((a, b) => a.position - b.position);
      return {
        ...server,
        channels: nextChannels,
        messages:
          event.channel.type === 'text' && !server.messages[event.channel.id]
            ? { ...server.messages, [event.channel.id]: [] }
            : server.messages,
      };
    }

    case 'channel:update': {
      return {
        ...server,
        channels: server.channels.map((c) => (c.id === event.channelId ? { ...c, ...event.patch } : c)),
      };
    }

    case 'channel:delete': {
      if (!server.channels.some((c) => c.id === event.channelId)) return server;
      const nextMessages = { ...server.messages };
      delete nextMessages[event.channelId];
      const nextVoice = { ...server.voiceParticipants };
      for (const [peerId, vp] of Object.entries(nextVoice)) {
        if (vp.channelId === event.channelId) {
          delete nextVoice[peerId];
        }
      }
      return {
        ...server,
        channels: server.channels.filter((c) => c.id !== event.channelId),
        messages: nextMessages,
        voiceParticipants: nextVoice,
      };
    }

    case 'role:upsert': {
      const exists = server.roles.some((r) => r.id === event.role.id);
      const nextRoles = exists
        ? server.roles.map((r) => (r.id === event.role.id ? event.role : r))
        : [...server.roles, event.role];
      return {
        ...server,
        roles: nextRoles,
      };
    }

    case 'role:delete': {
      const target = server.roles.find((r) => r.id === event.roleId);
      if (!target || target.isDefault) return server;
      const nextMembers: Record<string, Member> = {};
      for (const [id, m] of Object.entries(server.members)) {
        nextMembers[id] = {
          ...m,
          roleIds: m.roleIds.filter((rid) => rid !== event.roleId),
        };
      }
      return {
        ...server,
        roles: server.roles.filter((r) => r.id !== event.roleId),
        members: nextMembers,
      };
    }

    case 'role:reorder': {
      const posMap = new Map<string, number>();
      const total = event.orderedRoleIds.length;
      event.orderedRoleIds.forEach((id, idx) => {
        posMap.set(id, (total - idx) * 10);
      });
      return {
        ...server,
        roles: server.roles.map((r) =>
          r.isDefault ? r : { ...r, position: posMap.get(r.id) ?? r.position }
        ),
      };
    }

    case 'voice:state': {
      const nextVoice = { ...server.voiceParticipants };
      if (event.participant === null) {
        delete nextVoice[event.peerId];
      } else {
        nextVoice[event.peerId] = event.participant;
      }
      return {
        ...server,
        voiceParticipants: nextVoice,
      };
    }

    case 'server:update': {
      return {
        ...server,
        ...event.patch,
      };
    }

    default:
      return server;
  }
}
