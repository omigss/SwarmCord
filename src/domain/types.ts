export type Permission =
  | 'ADMINISTRATOR'
  | 'MANAGE_SERVER'
  | 'MANAGE_ROLES'
  | 'MANAGE_CHANNELS'
  | 'KICK_MEMBERS'
  | 'SEND_MESSAGES'
  | 'DELETE_MESSAGES'
  | 'CONNECT_VOICE'
  | 'SPEAK_VOICE'
  | 'SHARE_SCREEN'
  | 'MENTION_EVERYONE';

export interface PermissionMeta {
  key: Permission;
  label: string;
  description: string;
  category: 'General' | 'Text' | 'Voice & Video';
}

export const ALL_PERMISSIONS: PermissionMeta[] = [
  {
    key: 'ADMINISTRATOR',
    label: 'Administrator',
    description: 'Grants all permissions and bypasses channel restrictions.',
    category: 'General',
  },
  {
    key: 'MANAGE_SERVER',
    label: 'Manage Server',
    description: 'Edit server name, icon, and magnet invite configuration.',
    category: 'General',
  },
  {
    key: 'MANAGE_ROLES',
    label: 'Manage Roles',
    description: 'Create, edit, delete, and assign roles below your highest role.',
    category: 'General',
  },
  {
    key: 'MANAGE_CHANNELS',
    label: 'Manage Channels',
    description: 'Create, edit, and delete text and voice channels.',
    category: 'General',
  },
  {
    key: 'KICK_MEMBERS',
    label: 'Kick Peers',
    description: 'Disconnect and remove peers from the current P2P session.',
    category: 'General',
  },
  {
    key: 'SEND_MESSAGES',
    label: 'Send Messages',
    description: 'Post messages and file attachments in text channels.',
    category: 'Text',
  },
  {
    key: 'DELETE_MESSAGES',
    label: 'Delete Messages',
    description: 'Remove messages sent by other peers in text channels.',
    category: 'Text',
  },
  {
    key: 'MENTION_EVERYONE',
    label: 'Mention Everyone',
    description: 'Use @everyone notifications in text channels.',
    category: 'Text',
  },
  {
    key: 'CONNECT_VOICE',
    label: 'Connect to Voice',
    description: 'Join voice channels and hear connected peers.',
    category: 'Voice & Video',
  },
  {
    key: 'SPEAK_VOICE',
    label: 'Speak in Voice',
    description: 'Transmit microphone audio inside voice channels.',
    category: 'Voice & Video',
  },
  {
    key: 'SHARE_SCREEN',
    label: 'Share Screen',
    description: 'Broadcast screen video and audio streams to voice peers.',
    category: 'Voice & Video',
  },
];

export interface Role {
  id: string;
  name: string;
  color: string;
  position: number;
  hoist: boolean;
  permissions: Permission[];
  isDefault?: boolean;
}

export type ChannelType = 'text' | 'voice';

export interface Channel {
  id: string;
  name: string;
  type: ChannelType;
  topic?: string;
  position: number;
}

export interface Member {
  id: string;
  name: string;
  avatar?: string;
  banner?: string;
  roleIds: string[];
  status: 'online' | 'idle' | 'dnd' | 'offline';
  joinedAt: number;
  fingerprint: string;
}

export interface Reaction {
  emoji: string;
  userIds: string[];
}

export interface Attachment {
  id: string;
  name: string;
  size: number;
  mimeType: string;
  dataUrl: string;
}

export interface ChatMessage {
  id: string;
  channelId: string;
  authorId: string;
  authorName: string;
  authorColor?: string;
  authorAvatar?: string;
  content: string;
  timestamp: number;
  editedAt?: number;
  replyToId?: string;
  replyPreview?: {
    authorName: string;
    content: string;
  };
  reactions: Reaction[];
  attachments?: Attachment[];
}

export interface VoiceParticipant {
  peerId: string;
  channelId: string;
  muted: boolean;
  deafened: boolean;
  speaking: boolean;
  screenSharing: boolean;
}

export interface Server {
  id: string;
  infoHash: string;
  name: string;
  iconUrl?: string;
  bannerUrl?: string;
  ownerId: string;
  magnetUri: string;
  channels: Channel[];
  roles: Role[];
  members: Record<string, Member>;
  messages: Record<string, ChatMessage[]>;
  voiceParticipants: Record<string, VoiceParticipant>;
  createdAt: number;
}

export interface DirectPeerSummary {
  peerId: string;
  name: string;
  fingerprint?: string;
  avatar?: string;
  banner?: string;
  status: 'online' | 'idle' | 'dnd' | 'offline';
}

export interface DirectConversation {
  id: string;
  infoHash: string;
  remotePeer: DirectPeerSummary;
  messages: ChatMessage[];
  voiceParticipants: Record<string, VoiceParticipant>;
  createdAt: number;
  lastActivityAt: number;
}

export type P2PEvent =
  | { type: 'state:sync-request'; fromPeerId: string }
  | {
      type: 'state:sync-snapshot';
      fromPeerId: string;
      server: Pick<
        Server,
        | 'name'
        | 'iconUrl'
        | 'bannerUrl'
        | 'ownerId'
        | 'channels'
        | 'roles'
        | 'members'
        | 'messages'
        | 'voiceParticipants'
      >;
    }
  | { type: 'member:join'; member: Member }
  | {
      type: 'member:update';
      memberId: string;
      patch: Partial<Pick<Member, 'name' | 'avatar' | 'banner' | 'status'>>;
    }
  | { type: 'member:kick'; targetPeerId: string; actorId: string }
  | { type: 'member:roles-update'; memberId: string; roleIds: string[]; actorId: string }
  | { type: 'chat:message'; message: ChatMessage }
  | { type: 'chat:edit'; channelId: string; messageId: string; content: string; editedAt: number }
  | { type: 'chat:delete'; channelId: string; messageId: string }
  | { type: 'chat:reaction'; channelId: string; messageId: string; emoji: string; userId: string }
  | { type: 'chat:typing'; channelId: string; peerId: string; peerName: string; isTyping: boolean }
  | { type: 'channel:create'; channel: Channel }
  | { type: 'channel:update'; channelId: string; patch: Partial<Pick<Channel, 'name' | 'topic'>> }
  | { type: 'channel:delete'; channelId: string }
  | { type: 'role:upsert'; role: Role }
  | { type: 'role:delete'; roleId: string }
  | { type: 'role:reorder'; orderedRoleIds: string[] }
  | { type: 'voice:state'; participant: VoiceParticipant | null; peerId: string }
  | {
      type: 'voice:soundboard';
      peerId: string;
      peerName: string;
      channelId: string;
      clipId: string;
      timestamp: number;
    }
  | { type: 'server:update'; patch: Partial<Pick<Server, 'name' | 'iconUrl' | 'bannerUrl'>> };
