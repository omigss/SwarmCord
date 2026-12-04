import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { UserPlus, X } from 'lucide-react';
import { AddPersonModal } from './components/AddPersonModal';
import { ChannelSidebar } from './components/ChannelSidebar';
import { ChatViewport } from './components/ChatViewport';
import { ClaimAccountModal } from './components/ClaimAccountModal';
import { CreateChannelModal } from './components/CreateChannelModal';
import { DirectChatViewport } from './components/DirectChatViewport';
import { DirectSidebar } from './components/DirectSidebar';
import { EmptyWorkspace } from './components/EmptyWorkspace';
import { InviteJoinModal } from './components/InviteJoinModal';
import { MagnetModal } from './components/MagnetModal';
import { MemberList } from './components/MemberList';
import { ServerRail } from './components/ServerRail';
import { ServerSettingsModal } from './components/ServerSettingsModal';
import { UserSettingsModal } from './components/UserSettingsModal';
import { type SoundboardActivity, VoiceStage } from './components/VoiceStage';
import { WelcomeOnboardingModal } from './components/WelcomeOnboardingModal';
import { hydrateServerFromSaved, mergeSavedAndLocalServers } from './domain/accountSync';
import {
  applyDmP2PEvent,
  computeDmInfoHash,
  createDirectConversation,
  DM_CHANNEL_ID,
  type DirectoryPeerEntry,
} from './domain/directMessages';
import { buildMagnetUri, parseMagnetUri } from './domain/magnet';
import { getMemberDisplayRole, hasPermission } from './domain/permissions';
import { applyP2PEvent, createServer } from './domain/serverState';
import {
  canTriggerSoundboard,
  getSoundboardClipById,
  shouldPlayRemoteSoundboard,
  type SoundboardClipId,
} from './domain/soundboard';
import type {
  Attachment,
  Channel,
  ChannelType,
  ChatMessage,
  DirectConversation,
  Member,
  P2PEvent,
  Role,
  Server,
} from './domain/types';
import {
  claimAccountWithEmailPassword,
  fetchClaimedAccountState,
  saveUserProfileUpdate,
  signInAccountWithEmailPassword,
  signOutAccount,
  syncServerToAccount,
} from './firebase/accountService';
import { auth } from './firebase/client';
import {
  acquireMicrophoneStream,
  acquireScreenShareStream,
  createAudioActivityMonitor,
  createCanvasBroadcastStream,
  createVoiceAudioMixer,
  playAudioFeedbackChime,
  playSoundboardClipToSpeakers,
  type VoiceAudioMixer,
} from './p2p/mediaStream';
import { type PeerMediaFeeds, SwarmRoomMesh } from './p2p/p2pEngine';
import { PeerDirectoryClient } from './p2p/peerDirectory';

interface PendingInvite {
  infoHash: string;
  displayName: string;
  trackers: string[];
  magnetUri: string;
}

interface PendingDmInvite {
  peerId: string;
  peerName: string;
  fingerprint?: string;
}

function createLocalPeerIdentity(): Member {
  const randomBytes = new Uint8Array(8);
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(randomBytes);
  } else {
    for (let i = 0; i < randomBytes.length; i++) {
      randomBytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const hex = Array.from(randomBytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

  return {
    id: `peer-${hex}`,
    name: `Operator-${hex.slice(0, 4).toUpperCase()}`,
    // No uploaded profile picture on first join; Avatar renders a drawn SVG doodle
    avatar: undefined,
    roleIds: ['role-founder'],
    status: 'online',
    joinedAt: Date.now(),
    fingerprint: hex.toUpperCase(),
  };
}

function getTrackerUrl(): string {
  if (typeof window === 'undefined') return '';
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws-tracker`;
}

function parseInitialMagnetInvite(): PendingInvite | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const magnetParam = params.get('magnet');
  if (!magnetParam) return null;
  const parsed = parseMagnetUri(magnetParam);
  if (!parsed.ok || parsed.kind !== 'magnet') return null;

  const trackerUrl = getTrackerUrl();
  const trackers = parsed.data.trackers.length > 0 ? parsed.data.trackers : trackerUrl ? [trackerUrl] : [];
  return {
    infoHash: parsed.data.infoHash,
    displayName: parsed.data.displayName,
    trackers,
    magnetUri: buildMagnetUri({
      infoHash: parsed.data.infoHash,
      displayName: parsed.data.displayName,
      trackers,
    }),
  };
}

function parseInitialDmInvite(): PendingDmInvite | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const peerId = params.get('dm')?.trim();
  if (!peerId || peerId.length < 4 || peerId.length > 128) return null;
  const peerName = (params.get('name') || 'Peer').trim().slice(0, 32) || 'Peer';
  const fingerprint = params.get('fp')?.trim() || undefined;
  return { peerId, peerName, fingerprint };
}

function isAutostartMode(): boolean {
  if (typeof window === 'undefined') return false;
  return new URLSearchParams(window.location.search).get('autostart') === '1';
}

const RemoteAudioPlayer: React.FC<{ stream: MediaStream; deafened: boolean }> = ({
  stream,
  deafened,
}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    el.srcObject = stream;
    el.muted = deafened;
    el.play().catch(() => {});
  }, [stream, deafened]);

  return <audio ref={audioRef} autoPlay playsInline className="hidden" />;
};

export default function App() {
  const [localIdentity, setLocalIdentity] = useState<Member>(() => createLocalPeerIdentity());
  const [pendingInvite, setPendingInvite] = useState<PendingInvite | null>(() =>
    parseInitialMagnetInvite()
  );
  const [pendingDmInvite, setPendingDmInvite] = useState<PendingDmInvite | null>(() =>
    parseInitialDmInvite()
  );
  const [hasCompletedOnboarding, setHasCompletedOnboarding] = useState<boolean>(() =>
    isAutostartMode()
  );

  // Start with ZERO servers and ZERO direct chats on first join
  const [servers, setServers] = useState<Server[]>([]);
  const [directConversations, setDirectConversations] = useState<DirectConversation[]>([]);
  const [activeMode, setActiveMode] = useState<'server' | 'dm'>('server');
  const [activeServerId, setActiveServerId] = useState<string>('');
  const [activeChannelId, setActiveChannelId] = useState<string>('');
  const [activeDmId, setActiveDmId] = useState<string>('');

  // Ephemeral online peer directory
  const [directoryPeers, setDirectoryPeers] = useState<DirectoryPeerEntry[]>([]);
  const [directoryConnected, setDirectoryConnected] = useState(false);

  // Claimed Account (Firebase Auth + Saved P2P Servers)
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [isSyncingAccount, setIsSyncingAccount] = useState(false);

  const [desktopMembersOpen, setDesktopMembersOpen] = useState(true);
  const [mobileMembersOpen, setMobileMembersOpen] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  const toggleMembers = () => {
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setMobileMembersOpen((v) => !v);
    } else {
      setDesktopMembersOpen((v) => !v);
    }
  };

  // Modals
  const [magnetModalState, setMagnetModalState] = useState<{
    open: boolean;
    tab: 'share' | 'join' | 'create';
  }>({ open: false, tab: 'create' });
  const [addPersonOpen, setAddPersonOpen] = useState(false);
  const [serverSettingsState, setServerSettingsState] = useState<{
    open: boolean;
    tab: 'overview' | 'roles' | 'channels' | 'privacy';
  }>({ open: false, tab: 'overview' });
  const [createChannelState, setCreateChannelState] = useState<{
    open: boolean;
    defaultType: ChannelType;
  }>({ open: false, defaultType: 'text' });
  const [userSettingsOpen, setUserSettingsOpen] = useState(false);
  const [claimModalState, setClaimModalState] = useState<{
    open: boolean;
    mode: 'claim' | 'signin';
  }>({ open: false, mode: 'claim' });

  // P2P connection state per serverId and per dmId
  const [peerStatusByServer, setPeerStatusByServer] = useState<
    Record<string, { connectedPeerIds: string[]; trackerConnected: boolean }>
  >({});
  const [peerStatusByDm, setPeerStatusByDm] = useState<
    Record<string, { connectedPeerIds: string[]; trackerConnected: boolean }>
  >({});
  const [typingByChannel, setTypingByChannel] = useState<Record<string, Record<string, string>>>({});
  const [dmTypingById, setDmTypingById] = useState<Record<string, string | null>>({});

  // Voice, Screen Share, & Soundboard state
  const [activeVoiceServerId, setActiveVoiceServerId] = useState<string | null>(null);
  const [activeVoiceChannelId, setActiveVoiceChannelId] = useState<string | null>(null);
  const [activeVoiceDmId, setActiveVoiceDmId] = useState<string | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [isDeafened, setIsDeafened] = useState(false);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [localSpeaking, setLocalSpeaking] = useState(false);
  const [localScreenStream, setLocalScreenStream] = useState<MediaStream | null>(null);
  const [remoteMedia, setRemoteMedia] = useState<Record<string, PeerMediaFeeds>>({});
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const [soundboardActivity, setSoundboardActivity] = useState<SoundboardActivity | null>(null);

  const voiceMixerRef = useRef<VoiceAudioMixer | null>(null);
  const stopAudioMonitorRef = useRef<(() => void) | null>(null);
  const screenCleanupRef = useRef<(() => void) | null>(null);
  const lastSoundboardRef = useRef<number>(0);
  const soundboardBannerTimerRef = useRef<number | null>(null);
  const meshesRef = useRef<Map<string, SwarmRoomMesh>>(new Map());
  const dmMeshesRef = useRef<Map<string, SwarmRoomMesh>>(new Map());
  const peerDirectoryRef = useRef<PeerDirectoryClient | null>(null);

  const serversRef = useRef<Server[]>(servers);
  serversRef.current = servers;

  const directConversationsRef = useRef<DirectConversation[]>(directConversations);
  directConversationsRef.current = directConversations;

  const localIdentityRef = useRef<Member>(localIdentity);
  localIdentityRef.current = localIdentity;

  const activeVoiceChannelIdRef = useRef<string | null>(activeVoiceChannelId);
  activeVoiceChannelIdRef.current = activeVoiceChannelId;

  const activeVoiceDmIdRef = useRef<string | null>(activeVoiceDmId);
  activeVoiceDmIdRef.current = activeVoiceDmId;

  const isDeafenedRef = useRef<boolean>(isDeafened);
  isDeafenedRef.current = isDeafened;

  const authUserRef = useRef<User | null>(authUser);
  authUserRef.current = authUser;

  const activeServer = servers.find((s) => s.id === activeServerId) || servers[0];
  const activeChannel =
    activeServer?.channels.find((c) => c.id === activeChannelId) || activeServer?.channels[0];
  const activeDm =
    directConversations.find((d) => d.id === activeDmId) || directConversations[0];
  const localMemberInServer =
    (activeServer && activeServer.members[localIdentity.id]) || localIdentity;

  const activePeerStatus =
    (activeServer && peerStatusByServer[activeServer.id]) || {
      connectedPeerIds: [],
      trackerConnected: false,
    };

  const combinedDirectoryPeers = useMemo(() => {
    const list: DirectoryPeerEntry[] = [...directoryPeers];
    for (const srv of servers) {
      for (const m of Object.values(srv.members)) {
        if (m.id !== localIdentity.id) {
          list.push({
            peerId: m.id,
            peerName: m.name,
            fingerprint: m.fingerprint,
            source: 'server-member',
          });
        }
      }
    }
    return list;
  }, [directoryPeers, localIdentity.id, servers]);

  const showSoundboardBanner = useCallback((activity: SoundboardActivity) => {
    setSoundboardActivity(activity);
    if (soundboardBannerTimerRef.current !== null) {
      window.clearTimeout(soundboardBannerTimerRef.current);
    }
    soundboardBannerTimerRef.current = window.setTimeout(() => {
      setSoundboardActivity(null);
    }, 3200);
  }, []);

  // Hydrate saved P2P servers & profile whenever a claimed Firebase account signs in
  const loadAccountIntoSession = useCallback(async (user: User) => {
    setIsSyncingAccount(true);
    try {
      const { profile, servers: savedRecords } = await fetchClaimedAccountState(user.uid);
      let effectiveIdentity = localIdentityRef.current;

      if (profile) {
        const cleanHex = profile.peerFingerprint.toLowerCase();
        effectiveIdentity = {
          ...effectiveIdentity,
          id: cleanHex ? `peer-${cleanHex}` : effectiveIdentity.id,
          name: profile.displayName || effectiveIdentity.name,
          avatar: profile.avatarUrl,
          banner: profile.bannerUrl,
          fingerprint: profile.peerFingerprint || effectiveIdentity.fingerprint,
        };
        setLocalIdentity(effectiveIdentity);
        setHasCompletedOnboarding(true);
      }

      if (savedRecords.length > 0) {
        const hydrated = savedRecords.map((rec) => hydrateServerFromSaved(rec, effectiveIdentity));
        setServers((prev) => {
          const updatedPrev = prev.map((srv) => ({
            ...srv,
            members: {
              ...srv.members,
              [effectiveIdentity.id]: {
                ...(srv.members[localIdentityRef.current.id] || effectiveIdentity),
                id: effectiveIdentity.id,
                name: effectiveIdentity.name,
                avatar: effectiveIdentity.avatar,
                banner: effectiveIdentity.banner,
                fingerprint: effectiveIdentity.fingerprint,
              },
            },
          }));
          return mergeSavedAndLocalServers(hydrated, updatedPrev);
        });

        setActiveServerId((prevId) => prevId || hydrated[0].id);
        setActiveChannelId((prevCh) => prevCh || hydrated[0].channels[0]?.id || '');
        setHasCompletedOnboarding(true);
      }
    } finally {
      setIsSyncingAccount(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setAuthUser(user);
      if (user) {
        loadAccountIntoSession(user).catch((err) => {
          console.error('Failed to load claimed account state:', err);
        });
      }
    });
    return () => unsubscribe();
  }, [loadAccountIntoSession]);

  // Helper to persist a server record if signed in to a claimed account
  const persistServerIfClaimed = useCallback((srv: Server) => {
    const user = authUserRef.current;
    if (!user) return;
    syncServerToAccount(user.uid, srv, localIdentityRef.current.id).catch((err) => {
      console.error('Failed to sync server to claimed account:', err);
    });
  }, []);

  // Apply P2P event locally and optionally broadcast to connected peers in server
  const dispatchServerEvent = useCallback(
    (serverId: string, event: P2PEvent, broadcast: boolean) => {
      let updatedServer: Server | null = null;
      setServers((prev) =>
        prev.map((srv) => {
          if (srv.id !== serverId) return srv;
          const next = applyP2PEvent(srv, event);
          updatedServer = next;
          return next;
        })
      );
      if (broadcast) {
        const mesh = meshesRef.current.get(serverId);
        mesh?.broadcast(event);
      }
      if (
        updatedServer &&
        authUserRef.current &&
        (event.type === 'server:update' ||
          event.type === 'channel:create' ||
          event.type === 'channel:update' ||
          event.type === 'channel:delete' ||
          event.type === 'role:upsert' ||
          event.type === 'role:delete' ||
          event.type === 'role:reorder' ||
          event.type === 'member:roles-update' ||
          event.type === 'state:sync-snapshot')
      ) {
        persistServerIfClaimed(updatedServer);
      }
    },
    [persistServerIfClaimed]
  );

  // Sync SwarmRoomMesh instances for all active servers
  useEffect(() => {
    const activeIds = new Set(servers.map((s) => s.id));

    for (const [srvId, mesh] of meshesRef.current.entries()) {
      if (!activeIds.has(srvId)) {
        mesh.destroy();
        meshesRef.current.delete(srvId);
      }
    }

    for (const srv of servers) {
      if (meshesRef.current.has(srv.id)) continue;

      const mesh = new SwarmRoomMesh({
        infoHash: srv.infoHash,
        localPeerId: localIdentityRef.current.id,
        localPeerName: localIdentityRef.current.name,
        trackerUrl: getTrackerUrl(),
        onPeersChanged: (status) => {
          setPeerStatusByServer((prev) => ({ ...prev, [srv.id]: status }));
        },
        onRemoteMedia: (peerId, feeds) => {
          setRemoteMedia((prev) => ({ ...prev, [peerId]: feeds }));
        },
        onPeerDisconnected: (peerId) => {
          setServers((prev) =>
            prev.map((s) => {
              if (s.id !== srv.id) return s;
              const nextMembers = { ...s.members };
              if (nextMembers[peerId]) {
                nextMembers[peerId] = { ...nextMembers[peerId], status: 'offline' };
              }
              const nextVoice = { ...s.voiceParticipants };
              delete nextVoice[peerId];
              return { ...s, members: nextMembers, voiceParticipants: nextVoice };
            })
          );
        },
        onEvent: (event, fromPeerId) => {
          const currentSrv = serversRef.current.find((s) => s.id === srv.id);
          if (!currentSrv) return;

          if (event.type === 'state:sync-request') {
            const myMember =
              currentSrv.members[localIdentityRef.current.id] || localIdentityRef.current;
            mesh.sendToPeer(fromPeerId, {
              type: 'member:join',
              member: myMember,
            });
            if (
              currentSrv.ownerId === localIdentityRef.current.id ||
              Object.keys(currentSrv.members).length > 1 ||
              Object.values(currentSrv.messages).some((list) => list.length > 0)
            ) {
              mesh.sendToPeer(fromPeerId, {
                type: 'state:sync-snapshot',
                fromPeerId: localIdentityRef.current.id,
                server: {
                  name: currentSrv.name,
                  iconUrl: currentSrv.iconUrl,
                  bannerUrl: currentSrv.bannerUrl,
                  ownerId: currentSrv.ownerId,
                  channels: currentSrv.channels,
                  roles: currentSrv.roles,
                  members: currentSrv.members,
                  messages: currentSrv.messages,
                  voiceParticipants: currentSrv.voiceParticipants,
                },
              });
            }
            return;
          }

          if (event.type === 'chat:typing') {
            setTypingByChannel((prev) => {
              const chMap = { ...(prev[event.channelId] || {}) };
              if (event.isTyping) {
                chMap[event.peerId] = event.peerName;
              } else {
                delete chMap[event.peerId];
              }
              return { ...prev, [event.channelId]: chMap };
            });
            return;
          }

          if (event.type === 'voice:soundboard') {
            const clip = getSoundboardClipById(event.clipId);
            if (!clip) return;
            if (event.channelId === activeVoiceChannelIdRef.current) {
              showSoundboardBanner({
                peerId: event.peerId,
                peerName: event.peerName,
                clipId: clip.id,
                clipLabel: clip.label,
                accent: clip.accent,
                timestamp: event.timestamp,
              });
            }
            if (
              shouldPlayRemoteSoundboard({
                activeVoiceChannelId: activeVoiceChannelIdRef.current,
                eventChannelId: event.channelId,
                senderPeerId: event.peerId,
                localPeerId: localIdentityRef.current.id,
                isDeafened: isDeafenedRef.current,
              }) &&
              !mesh.isPeerMediaConnected(fromPeerId)
            ) {
              playSoundboardClipToSpeakers(clip.id);
            }
            return;
          }

          if (event.type === 'member:kick' && event.targetPeerId === localIdentityRef.current.id) {
            mesh.destroy();
            meshesRef.current.delete(srv.id);
            setServers((prev) => prev.filter((s) => s.id !== srv.id));
            return;
          }

          setServers((prev) =>
            prev.map((s) => (s.id === srv.id ? applyP2PEvent(s, event) : s))
          );
        },
      });

      meshesRef.current.set(srv.id, mesh);
    }
  }, [servers.map((s) => s.id).join(','), showSoundboardBanner]);

  // Ephemeral online peer directory + incoming 1-on-1 DM invite listener
  useEffect(() => {
    const client = new PeerDirectoryClient({
      trackerUrl: getTrackerUrl(),
      peerId: localIdentityRef.current.id,
      peerName: localIdentityRef.current.name,
      fingerprint: localIdentityRef.current.fingerprint,
      onDirectoryResults: (peers) => setDirectoryPeers(peers),
      onConnectionChange: (connected) => setDirectoryConnected(connected),
      onIncomingDmInvite: (invite) => {
        if (!invite.fromPeerId || invite.fromPeerId === localIdentityRef.current.id) return;
        const expectedHash = computeDmInfoHash(localIdentityRef.current.id, invite.fromPeerId);
        const targetId = `dm-${expectedHash.slice(0, 12)}`;
        setDirectConversations((prev) => {
          if (prev.some((d) => d.id === targetId || d.remotePeer.peerId === invite.fromPeerId)) {
            return prev;
          }
          const conv = createDirectConversation({
            localPeerId: localIdentityRef.current.id,
            remotePeer: {
              peerId: invite.fromPeerId,
              name: invite.fromPeerName || 'Peer',
              fingerprint: invite.fromFingerprint,
              status: 'online',
            },
          });
          return [conv, ...prev];
        });
        setActiveDmId((prevDmId) => prevDmId || targetId);
        if (serversRef.current.length === 0) {
          setActiveMode('dm');
        }
      },
    });
    peerDirectoryRef.current = client;
    return () => {
      client.destroy();
      peerDirectoryRef.current = null;
    };
  }, []);

  useEffect(() => {
    peerDirectoryRef.current?.updateIdentity({
      peerId: localIdentity.id,
      peerName: localIdentity.name,
      fingerprint: localIdentity.fingerprint,
    });
  }, [localIdentity.id, localIdentity.name, localIdentity.fingerprint]);

  const dispatchDmEvent = useCallback((dmId: string, event: P2PEvent, broadcast: boolean) => {
    setDirectConversations((prev) =>
      prev.map((d) => (d.id === dmId ? applyDmP2PEvent(d, event, localIdentityRef.current.id) : d))
    );
    if (broadcast) {
      dmMeshesRef.current.get(dmId)?.broadcast(event);
    }
  }, []);

  const startDirectConversation = useCallback(
    (
      remotePeer: {
        peerId: string;
        name: string;
        fingerprint?: string;
        avatar?: string;
        banner?: string;
      },
      identityOverride?: Member
    ) => {
      const me = identityOverride || localIdentityRef.current;
      if (!remotePeer.peerId || remotePeer.peerId === me.id) return;

      const infoHash = computeDmInfoHash(me.id, remotePeer.peerId);
      const dmId = `dm-${infoHash.slice(0, 12)}`;

      setDirectConversations((prev) => {
        const existing = prev.find(
          (d) => d.id === dmId || d.remotePeer.peerId === remotePeer.peerId
        );
        if (existing) {
          return prev.map((d) =>
            d.id === existing.id
              ? {
                  ...d,
                  remotePeer: {
                    ...d.remotePeer,
                    name: remotePeer.name || d.remotePeer.name,
                    avatar: remotePeer.avatar ?? d.remotePeer.avatar,
                    banner: remotePeer.banner ?? d.remotePeer.banner,
                    fingerprint: remotePeer.fingerprint || d.remotePeer.fingerprint,
                  },
                }
              : d
          );
        }
        const created = createDirectConversation({
          localPeerId: me.id,
          remotePeer: {
            peerId: remotePeer.peerId,
            name: remotePeer.name || 'Peer',
            fingerprint: remotePeer.fingerprint,
            avatar: remotePeer.avatar,
            banner: remotePeer.banner,
            status: 'online',
          },
        });
        return [created, ...prev];
      });

      setActiveDmId(dmId);
      setActiveMode('dm');
      setMobileDrawerOpen(false);

      peerDirectoryRef.current?.sendDmInvite({
        type: 'dm-invite',
        toPeerId: remotePeer.peerId,
        fromPeerId: me.id,
        fromPeerName: me.name,
        fromFingerprint: me.fingerprint,
        infoHash,
      });
    },
    []
  );

  // Sync SwarmRoomMesh instances for all 1-on-1 direct conversations
  useEffect(() => {
    const activeIds = new Set(directConversations.map((d) => d.id));
    for (const [dmId, mesh] of dmMeshesRef.current.entries()) {
      if (!activeIds.has(dmId) || mesh.localPeerId !== localIdentity.id) {
        mesh.destroy();
        dmMeshesRef.current.delete(dmId);
      }
    }

    for (const dm of directConversations) {
      if (dmMeshesRef.current.has(dm.id)) continue;

      const mesh = new SwarmRoomMesh({
        infoHash: dm.infoHash,
        localPeerId: localIdentity.id,
        localPeerName: localIdentityRef.current.name,
        trackerUrl: getTrackerUrl(),
        onPeersChanged: (status) => {
          setPeerStatusByDm((prev) => ({ ...prev, [dm.id]: status }));
        },
        onRemoteMedia: (peerId, feeds) => {
          setRemoteMedia((prev) => ({ ...prev, [peerId]: feeds }));
        },
        onPeerDisconnected: (peerId) => {
          setDirectConversations((prev) =>
            prev.map((d) => {
              if (d.id !== dm.id) return d;
              const nextVoice = { ...d.voiceParticipants };
              delete nextVoice[peerId];
              return {
                ...d,
                remotePeer:
                  d.remotePeer.peerId === peerId
                    ? { ...d.remotePeer, status: 'offline' }
                    : d.remotePeer,
                voiceParticipants: nextVoice,
              };
            })
          );
        },
        onEvent: (event, fromPeerId) => {
          const currentDm = directConversationsRef.current.find((d) => d.id === dm.id);
          if (!currentDm) return;

          if (event.type === 'state:sync-request') {
            mesh.sendToPeer(fromPeerId, {
              type: 'member:join',
              member: localIdentityRef.current,
            });
            if (currentDm.messages.length > 0 || Object.keys(currentDm.voiceParticipants).length > 0) {
              mesh.sendToPeer(fromPeerId, {
                type: 'state:sync-snapshot',
                fromPeerId: localIdentityRef.current.id,
                server: {
                  name: currentDm.remotePeer.name,
                  ownerId: localIdentityRef.current.id,
                  channels: [],
                  roles: [],
                  members: { [localIdentityRef.current.id]: localIdentityRef.current },
                  messages: { [DM_CHANNEL_ID]: currentDm.messages },
                  voiceParticipants: currentDm.voiceParticipants,
                },
              });
            }
            return;
          }

          if (event.type === 'chat:typing') {
            setDmTypingById((prev) => ({
              ...prev,
              [dm.id]: event.isTyping ? event.peerName : null,
            }));
            return;
          }

          if (event.type === 'voice:soundboard') {
            const clip = getSoundboardClipById(event.clipId);
            if (!clip) return;
            if (activeVoiceDmIdRef.current === dm.id) {
              showSoundboardBanner({
                peerId: event.peerId,
                peerName: event.peerName,
                clipId: clip.id,
                clipLabel: clip.label,
                accent: clip.accent,
                timestamp: event.timestamp,
              });
            }
            if (
              activeVoiceDmIdRef.current === dm.id &&
              event.peerId !== localIdentityRef.current.id &&
              !isDeafenedRef.current &&
              !mesh.isPeerMediaConnected(fromPeerId)
            ) {
              playSoundboardClipToSpeakers(clip.id);
            }
            return;
          }

          setDirectConversations((prev) =>
            prev.map((d) =>
              d.id === dm.id ? applyDmP2PEvent(d, event, localIdentityRef.current.id) : d
            )
          );
        },
      });

      dmMeshesRef.current.set(dm.id, mesh);
    }
  }, [directConversations.map((d) => d.id).join(','), localIdentity.id, showSoundboardBanner]);

  // Clean up all meshes and streams on unmount
  useEffect(() => {
    return () => {
      for (const mesh of meshesRef.current.values()) {
        mesh.destroy();
      }
      meshesRef.current.clear();
      for (const mesh of dmMeshesRef.current.values()) {
        mesh.destroy();
      }
      dmMeshesRef.current.clear();
      stopAudioMonitorRef.current?.();
      voiceMixerRef.current?.destroy();
      screenCleanupRef.current?.();
      if (soundboardBannerTimerRef.current !== null) {
        window.clearTimeout(soundboardBannerTimerRef.current);
      }
    };
  }, []);

  // Voice & Screen Share Handlers
  const stopScreenShare = useCallback(() => {
    screenCleanupRef.current?.();
    screenCleanupRef.current = null;
    if (localScreenStream) {
      localScreenStream.getTracks().forEach((t) => t.stop());
    }
    setLocalScreenStream(null);
    setIsScreenSharing(false);

    if (activeVoiceServerId) {
      meshesRef.current.get(activeVoiceServerId)?.setLocalScreenStream(null);
      if (activeVoiceChannelId) {
        dispatchServerEvent(
          activeVoiceServerId,
          {
            type: 'voice:state',
            peerId: localIdentity.id,
            participant: {
              peerId: localIdentity.id,
              channelId: activeVoiceChannelId,
              muted: isMuted,
              deafened: isDeafened,
              speaking: localSpeaking,
              screenSharing: false,
            },
          },
          true
        );
      }
    } else if (activeVoiceDmId) {
      dmMeshesRef.current.get(activeVoiceDmId)?.setLocalScreenStream(null);
      dispatchDmEvent(
        activeVoiceDmId,
        {
          type: 'voice:state',
          peerId: localIdentity.id,
          participant: {
            peerId: localIdentity.id,
            channelId: DM_CHANNEL_ID,
            muted: isMuted,
            deafened: isDeafened,
            speaking: localSpeaking,
            screenSharing: false,
          },
        },
        true
      );
    }
  }, [
    activeVoiceChannelId,
    activeVoiceDmId,
    activeVoiceServerId,
    dispatchDmEvent,
    dispatchServerEvent,
    isDeafened,
    isMuted,
    localIdentity.id,
    localScreenStream,
    localSpeaking,
  ]);

  const disconnectVoice = useCallback(() => {
    stopScreenShare();
    stopAudioMonitorRef.current?.();
    stopAudioMonitorRef.current = null;
    voiceMixerRef.current?.destroy();
    voiceMixerRef.current = null;
    setLocalSpeaking(false);

    if (activeVoiceServerId) {
      meshesRef.current.get(activeVoiceServerId)?.setLocalVoiceStream(null);
      dispatchServerEvent(
        activeVoiceServerId,
        {
          type: 'voice:state',
          peerId: localIdentity.id,
          participant: null,
        },
        true
      );
    }

    if (activeVoiceDmId) {
      dmMeshesRef.current.get(activeVoiceDmId)?.setLocalVoiceStream(null);
      dispatchDmEvent(
        activeVoiceDmId,
        {
          type: 'voice:state',
          peerId: localIdentity.id,
          participant: null,
        },
        true
      );
    }

    setActiveVoiceServerId(null);
    setActiveVoiceChannelId(null);
    setActiveVoiceDmId(null);
    playAudioFeedbackChime('leave');
  }, [activeVoiceDmId, activeVoiceServerId, dispatchDmEvent, dispatchServerEvent, localIdentity.id, stopScreenShare]);

  const joinVoiceChannel = useCallback(
    async (channelId: string) => {
      if (!activeServer) return;
      if (activeVoiceChannelId === channelId && activeVoiceServerId === activeServer.id) {
        return;
      }
      if (activeVoiceChannelId || activeVoiceDmId) {
        disconnectVoice();
      }

      const mic = await acquireMicrophoneStream();
      const mixer = createVoiceAudioMixer(mic.stream);
      voiceMixerRef.current = mixer;

      if (mic.notice) {
        setVoiceNotice(mic.notice);
      } else {
        setVoiceNotice(null);
      }

      const initialMuted = isMuted || !hasPermission(activeServer, localIdentity.id, 'SPEAK_VOICE');
      mixer.setMicMuted(initialMuted);
      setIsMuted(initialMuted);

      const mesh = meshesRef.current.get(activeServer.id);
      mesh?.setLocalVoiceStream(mixer.outputStream);

      stopAudioMonitorRef.current = createAudioActivityMonitor(mic.stream, (speaking) => {
        setLocalSpeaking(speaking);
        dispatchServerEvent(
          activeServer.id,
          {
            type: 'voice:state',
            peerId: localIdentity.id,
            participant: {
              peerId: localIdentity.id,
              channelId,
              muted: initialMuted,
              deafened: isDeafened,
              speaking,
              screenSharing: false,
            },
          },
          true
        );
      });

      setActiveVoiceServerId(activeServer.id);
      setActiveVoiceChannelId(channelId);
      setActiveVoiceDmId(null);
      playAudioFeedbackChime('join');

      dispatchServerEvent(
        activeServer.id,
        {
          type: 'voice:state',
          peerId: localIdentity.id,
          participant: {
            peerId: localIdentity.id,
            channelId,
            muted: initialMuted,
            deafened: isDeafened,
            speaking: false,
            screenSharing: false,
          },
        },
        true
      );
    },
    [
      activeServer,
      activeVoiceChannelId,
      activeVoiceDmId,
      activeVoiceServerId,
      disconnectVoice,
      dispatchServerEvent,
      isDeafened,
      isMuted,
      localIdentity.id,
    ]
  );

  const joinDirectVoiceCall = useCallback(
    async (dmId: string) => {
      if (activeVoiceDmId === dmId) return;
      if (activeVoiceChannelId || activeVoiceDmId) {
        disconnectVoice();
      }

      const mic = await acquireMicrophoneStream();
      const mixer = createVoiceAudioMixer(mic.stream);
      voiceMixerRef.current = mixer;
      setVoiceNotice(mic.notice || null);
      mixer.setMicMuted(isMuted);

      const mesh = dmMeshesRef.current.get(dmId);
      mesh?.setLocalVoiceStream(mixer.outputStream);

      stopAudioMonitorRef.current = createAudioActivityMonitor(mic.stream, (speaking) => {
        setLocalSpeaking(speaking);
        dispatchDmEvent(
          dmId,
          {
            type: 'voice:state',
            peerId: localIdentity.id,
            participant: {
              peerId: localIdentity.id,
              channelId: DM_CHANNEL_ID,
              muted: isMuted,
              deafened: isDeafened,
              speaking,
              screenSharing: false,
            },
          },
          true
        );
      });

      setActiveVoiceServerId(null);
      setActiveVoiceChannelId(null);
      setActiveVoiceDmId(dmId);
      playAudioFeedbackChime('join');

      dispatchDmEvent(
        dmId,
        {
          type: 'voice:state',
          peerId: localIdentity.id,
          participant: {
            peerId: localIdentity.id,
            channelId: DM_CHANNEL_ID,
            muted: isMuted,
            deafened: isDeafened,
            speaking: false,
            screenSharing: false,
          },
        },
        true
      );
    },
    [
      activeVoiceChannelId,
      activeVoiceDmId,
      disconnectVoice,
      dispatchDmEvent,
      isDeafened,
      isMuted,
      localIdentity.id,
    ]
  );

  const toggleMute = useCallback(() => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    voiceMixerRef.current?.setMicMuted(nextMuted);
    playAudioFeedbackChime(nextMuted ? 'mute' : 'unmute');

    if (activeVoiceServerId && activeVoiceChannelId) {
      dispatchServerEvent(
        activeVoiceServerId,
        {
          type: 'voice:state',
          peerId: localIdentity.id,
          participant: {
            peerId: localIdentity.id,
            channelId: activeVoiceChannelId,
            muted: nextMuted,
            deafened: isDeafened,
            speaking: !nextMuted && localSpeaking,
            screenSharing: isScreenSharing,
          },
        },
        true
      );
    } else if (activeVoiceDmId) {
      dispatchDmEvent(
        activeVoiceDmId,
        {
          type: 'voice:state',
          peerId: localIdentity.id,
          participant: {
            peerId: localIdentity.id,
            channelId: DM_CHANNEL_ID,
            muted: nextMuted,
            deafened: isDeafened,
            speaking: !nextMuted && localSpeaking,
            screenSharing: isScreenSharing,
          },
        },
        true
      );
    }
  }, [
    activeVoiceChannelId,
    activeVoiceDmId,
    activeVoiceServerId,
    dispatchDmEvent,
    dispatchServerEvent,
    isDeafened,
    isMuted,
    isScreenSharing,
    localIdentity.id,
    localSpeaking,
  ]);

  const toggleDeafen = useCallback(() => {
    const nextDeaf = !isDeafened;
    setIsDeafened(nextDeaf);
    if (activeVoiceServerId && activeVoiceChannelId) {
      dispatchServerEvent(
        activeVoiceServerId,
        {
          type: 'voice:state',
          peerId: localIdentity.id,
          participant: {
            peerId: localIdentity.id,
            channelId: activeVoiceChannelId,
            muted: isMuted,
            deafened: nextDeaf,
            speaking: localSpeaking,
            screenSharing: isScreenSharing,
          },
        },
        true
      );
    } else if (activeVoiceDmId) {
      dispatchDmEvent(
        activeVoiceDmId,
        {
          type: 'voice:state',
          peerId: localIdentity.id,
          participant: {
            peerId: localIdentity.id,
            channelId: DM_CHANNEL_ID,
            muted: isMuted,
            deafened: nextDeaf,
            speaking: localSpeaking,
            screenSharing: isScreenSharing,
          },
        },
        true
      );
    }
  }, [
    activeVoiceChannelId,
    activeVoiceDmId,
    activeVoiceServerId,
    dispatchDmEvent,
    dispatchServerEvent,
    isDeafened,
    isMuted,
    isScreenSharing,
    localIdentity.id,
    localSpeaking,
  ]);

  const handleTriggerSoundboard = useCallback(
    (clipId: SoundboardClipId) => {
      if (activeVoiceServerId && activeVoiceChannelId) {
        const targetSrv = serversRef.current.find((s) => s.id === activeVoiceServerId);
        if (!targetSrv) return;
        const canSpeak = hasPermission(targetSrv, localIdentity.id, 'SPEAK_VOICE');
        const now = Date.now();
        const guard = canTriggerSoundboard({
          isConnectedToChannel: true,
          canSpeak,
          lastTriggeredAt: lastSoundboardRef.current,
          now,
        });
        if (!guard.ok) {
          if (guard.reason && guard.reason !== 'Cooldown active.') {
            setVoiceNotice(guard.reason);
          }
          return;
        }
        const clip = getSoundboardClipById(clipId);
        if (!clip) return;
        lastSoundboardRef.current = now;
        voiceMixerRef.current?.triggerSoundboardClip(clipId, !isDeafened);
        const senderName = targetSrv.members[localIdentity.id]?.name || localIdentity.name;
        showSoundboardBanner({
          peerId: localIdentity.id,
          peerName: senderName,
          clipId: clip.id,
          clipLabel: clip.label,
          accent: clip.accent,
          timestamp: now,
        });
        meshesRef.current.get(activeVoiceServerId)?.broadcast({
          type: 'voice:soundboard',
          peerId: localIdentity.id,
          peerName: senderName,
          channelId: activeVoiceChannelId,
          clipId,
          timestamp: now,
        });
        return;
      }

      if (activeVoiceDmId) {
        const now = Date.now();
        const guard = canTriggerSoundboard({
          isConnectedToChannel: true,
          canSpeak: true,
          lastTriggeredAt: lastSoundboardRef.current,
          now,
        });
        if (!guard.ok) return;
        const clip = getSoundboardClipById(clipId);
        if (!clip) return;
        lastSoundboardRef.current = now;
        voiceMixerRef.current?.triggerSoundboardClip(clipId, !isDeafened);
        showSoundboardBanner({
          peerId: localIdentity.id,
          peerName: localIdentity.name,
          clipId: clip.id,
          clipLabel: clip.label,
          accent: clip.accent,
          timestamp: now,
        });
        dmMeshesRef.current.get(activeVoiceDmId)?.broadcast({
          type: 'voice:soundboard',
          peerId: localIdentity.id,
          peerName: localIdentity.name,
          channelId: DM_CHANNEL_ID,
          clipId,
          timestamp: now,
        });
      }
    },
    [activeVoiceChannelId, activeVoiceDmId, activeVoiceServerId, isDeafened, localIdentity.id, localIdentity.name, showSoundboardBanner]
  );

  const startDisplayShare = useCallback(async () => {
    if (!(activeVoiceServerId && activeVoiceChannelId) && !activeVoiceDmId) return;
    try {
      const res = await acquireScreenShareStream();
      const videoTrack = res.stream.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.onended = () => {
          stopScreenShare();
        };
      }
      setLocalScreenStream(res.stream);
      setIsScreenSharing(true);
      setVoiceNotice(null);
      if (activeVoiceServerId && activeVoiceChannelId) {
        meshesRef.current.get(activeVoiceServerId)?.setLocalScreenStream(res.stream);
        dispatchServerEvent(
          activeVoiceServerId,
          {
            type: 'voice:state',
            peerId: localIdentity.id,
            participant: {
              peerId: localIdentity.id,
              channelId: activeVoiceChannelId,
              muted: isMuted,
              deafened: isDeafened,
              speaking: localSpeaking,
              screenSharing: true,
            },
          },
          true
        );
      } else if (activeVoiceDmId) {
        dmMeshesRef.current.get(activeVoiceDmId)?.setLocalScreenStream(res.stream);
        dispatchDmEvent(
          activeVoiceDmId,
          {
            type: 'voice:state',
            peerId: localIdentity.id,
            participant: {
              peerId: localIdentity.id,
              channelId: DM_CHANNEL_ID,
              muted: isMuted,
              deafened: isDeafened,
              speaking: localSpeaking,
              screenSharing: true,
            },
          },
          true
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Display capture cancelled';
      setVoiceNotice(
        `Display capture unavailable (${msg}). Use "Broadcast Canvas Feed" to stream a live P2P test screen.`
      );
    }
  }, [
    activeVoiceChannelId,
    activeVoiceDmId,
    activeVoiceServerId,
    dispatchDmEvent,
    dispatchServerEvent,
    isDeafened,
    isMuted,
    localIdentity.id,
    localSpeaking,
    stopScreenShare,
  ]);

  const startCanvasShare = useCallback(() => {
    if (!(activeVoiceServerId && activeVoiceChannelId && activeServer) && !activeVoiceDmId) return;
    const roomLabel = activeVoiceDmId
      ? `DM with ${directConversationsRef.current.find((d) => d.id === activeVoiceDmId)?.remotePeer.name || 'Peer'}`
      : activeServer?.name || 'SwarmCord';
    const res = createCanvasBroadcastStream(localIdentity.name, roomLabel);
    screenCleanupRef.current = res.cleanup || null;
    setLocalScreenStream(res.stream);
    setIsScreenSharing(true);
    setVoiceNotice(null);
    if (activeVoiceServerId && activeVoiceChannelId) {
      meshesRef.current.get(activeVoiceServerId)?.setLocalScreenStream(res.stream);
      dispatchServerEvent(
        activeVoiceServerId,
        {
          type: 'voice:state',
          peerId: localIdentity.id,
          participant: {
            peerId: localIdentity.id,
            channelId: activeVoiceChannelId,
            muted: isMuted,
            deafened: isDeafened,
            speaking: localSpeaking,
            screenSharing: true,
          },
        },
        true
      );
    } else if (activeVoiceDmId) {
      dmMeshesRef.current.get(activeVoiceDmId)?.setLocalScreenStream(res.stream);
      dispatchDmEvent(
        activeVoiceDmId,
        {
          type: 'voice:state',
          peerId: localIdentity.id,
          participant: {
            peerId: localIdentity.id,
            channelId: DM_CHANNEL_ID,
            muted: isMuted,
            deafened: isDeafened,
            speaking: localSpeaking,
            screenSharing: true,
          },
        },
        true
      );
    }
  }, [
    activeServer,
    activeVoiceChannelId,
    activeVoiceDmId,
    activeVoiceServerId,
    dispatchDmEvent,
    dispatchServerEvent,
    isDeafened,
    isMuted,
    localIdentity.id,
    localIdentity.name,
    localSpeaking,
  ]);

  // Server & Magnet Handlers
  const handleSelectServer = (serverId: string) => {
    const srv = servers.find((s) => s.id === serverId);
    if (!srv) return;
    setActiveMode('server');
    setActiveServerId(srv.id);
    setActiveChannelId(srv.channels[0]?.id || '');
    setMobileDrawerOpen(false);
  };

  const handleSelectChannel = (channel: Channel) => {
    setActiveChannelId(channel.id);
    setMobileDrawerOpen(false);
    if (channel.type === 'voice' && activeVoiceChannelId !== channel.id) {
      joinVoiceChannel(channel.id);
    }
  };

  const handleCreateServer = (name: string) => {
    const srv = createServer({
      name,
      owner: { ...localIdentity, roleIds: ['role-founder'] },
      trackerUrl: getTrackerUrl(),
      seedMessages: true,
    });
    setServers((prev) => [...prev, srv]);
    setActiveMode('server');
    setActiveServerId(srv.id);
    setActiveChannelId(srv.channels[0].id);
    persistServerIfClaimed(srv);
  };

  const joinServerFromParsedInvite = (
    invite: PendingInvite,
    memberIdentity: Member
  ) => {
    const existing = serversRef.current.find((s) => s.infoHash === invite.infoHash);
    if (existing) {
      setActiveMode('server');
      setActiveServerId(existing.id);
      setActiveChannelId(existing.channels[0]?.id || '');
      return;
    }

    const guestMember: Member = { ...memberIdentity, roleIds: [] };
    const trackerUrl = invite.trackers[0] || getTrackerUrl();
    const joined = createServer({
      infoHash: invite.infoHash,
      name: invite.displayName,
      owner: guestMember,
      trackerUrl,
      seedMessages: false,
      isGuest: true,
    });
    joined.ownerId = '';
    joined.magnetUri = invite.magnetUri;

    setServers((prev) => [...prev, joined]);
    setActiveMode('server');
    setActiveServerId(joined.id);
    setActiveChannelId(joined.channels[0].id);
    persistServerIfClaimed(joined);
  };

  const handleJoinMagnet = (magnetInput: string): { ok: boolean; error?: string } => {
    const parsed = parseMagnetUri(magnetInput);
    if (!parsed.ok) return { ok: false, error: parsed.error };
    if (parsed.kind !== 'magnet') return { ok: false, error: 'Expected magnet URI' };

    const trackerUrl = parsed.data.trackers[0] || getTrackerUrl();
    const trackers = parsed.data.trackers.length > 0 ? parsed.data.trackers : trackerUrl ? [trackerUrl] : [];
    joinServerFromParsedInvite(
      {
        infoHash: parsed.data.infoHash,
        displayName: parsed.data.displayName,
        trackers,
        magnetUri: buildMagnetUri({
          infoHash: parsed.data.infoHash,
          displayName: parsed.data.displayName,
          trackers,
        }),
      },
      localIdentity
    );
    return { ok: true };
  };

  const handleCompleteInviteJoin = (profile: { name: string; avatar?: string }) => {
    const updatedIdentity: Member = {
      ...localIdentity,
      name: profile.name,
      avatar: profile.avatar,
    };
    setLocalIdentity(updatedIdentity);

    if (pendingInvite) {
      setServers((prev) =>
        prev.map((srv) => {
          if (!srv.members[updatedIdentity.id]) return srv;
          return {
            ...srv,
            members: {
              ...srv.members,
              [updatedIdentity.id]: {
                ...srv.members[updatedIdentity.id],
                name: profile.name,
                avatar: profile.avatar,
              },
            },
          };
        })
      );

      joinServerFromParsedInvite(pendingInvite, updatedIdentity);
      setHasCompletedOnboarding(true);
      setPendingInvite(null);

      if (typeof window !== 'undefined' && window.location.search.includes('magnet=')) {
        const url = new URL(window.location.href);
        url.searchParams.delete('magnet');
        window.history.replaceState({}, '', url.toString());
      }
      return;
    }

    if (pendingDmInvite) {
      startDirectConversation(
        {
          peerId: pendingDmInvite.peerId,
          name: pendingDmInvite.peerName,
          fingerprint: pendingDmInvite.fingerprint,
        },
        updatedIdentity
      );
      setHasCompletedOnboarding(true);
      setPendingDmInvite(null);

      if (typeof window !== 'undefined' && window.location.search.includes('dm=')) {
        const url = new URL(window.location.href);
        url.searchParams.delete('dm');
        url.searchParams.delete('name');
        url.searchParams.delete('fp');
        window.history.replaceState({}, '', url.toString());
      }
    }
  };

  const handleCompleteOnboarding = (profile: { name: string; avatar?: string }) => {
    setLocalIdentity((prev) => ({
      ...prev,
      name: profile.name,
      avatar: profile.avatar,
    }));
    setHasCompletedOnboarding(true);
  };

  const handleCancelInvite = () => {
    setPendingInvite(null);
    setPendingDmInvite(null);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.delete('magnet');
      url.searchParams.delete('dm');
      url.searchParams.delete('name');
      url.searchParams.delete('fp');
      window.history.replaceState({}, '', url.toString());
    }
  };

  const handlePanicWipe = () => {
    disconnectVoice();
    for (const mesh of meshesRef.current.values()) {
      mesh.destroy();
    }
    meshesRef.current.clear();
    for (const mesh of dmMeshesRef.current.values()) {
      mesh.destroy();
    }
    dmMeshesRef.current.clear();

    if (authUser) {
      signOutAccount().catch(() => {});
    }

    const freshIdentity = createLocalPeerIdentity();
    setLocalIdentity(freshIdentity);
    setServers([]);
    setDirectConversations([]);
    setActiveMode('server');
    setActiveServerId('');
    setActiveChannelId('');
    setActiveDmId('');
    setPeerStatusByServer({});
    setPeerStatusByDm({});
    setTypingByChannel({});
    setDmTypingById({});
    setRemoteMedia({});
    setSoundboardActivity(null);
  };

  // Messaging Handlers
  const handleSendMessage = (
    content: string,
    options?: { replyTo?: ChatMessage; attachments?: Attachment[] }
  ) => {
    if (!activeServer || !activeChannel) return;
    const displayRole = getMemberDisplayRole(activeServer, localIdentity.id);
    const msg: ChatMessage = {
      id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      channelId: activeChannel.id,
      authorId: localIdentity.id,
      authorName: localMemberInServer.name,
      authorColor: displayRole?.color,
      authorAvatar: localMemberInServer.avatar,
      content,
      timestamp: Date.now(),
      replyToId: options?.replyTo?.id,
      replyPreview: options?.replyTo
        ? {
            authorName: options.replyTo.authorName,
            content: options.replyTo.content || '[Attachment]',
          }
        : undefined,
      reactions: [],
      attachments: options?.attachments,
    };

    dispatchServerEvent(activeServer.id, { type: 'chat:message', message: msg }, true);
  };

  const handleSendDirectMessage = (
    dm: DirectConversation,
    content: string,
    options?: { replyTo?: ChatMessage; attachments?: Attachment[] }
  ) => {
    const msg: ChatMessage = {
      id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      channelId: DM_CHANNEL_ID,
      authorId: localIdentity.id,
      authorName: localIdentity.name,
      authorAvatar: localIdentity.avatar,
      content,
      timestamp: Date.now(),
      replyToId: options?.replyTo?.id,
      replyPreview: options?.replyTo
        ? {
            authorName: options.replyTo.authorName,
            content: options.replyTo.content || '[Attachment]',
          }
        : undefined,
      reactions: [],
      attachments: options?.attachments,
    };

    dispatchDmEvent(dm.id, { type: 'chat:message', message: msg }, true);
  };

  const typingPeers = activeChannel
    ? Object.entries(typingByChannel[activeChannel.id] || {})
        .filter(([peerId]) => peerId !== localIdentity.id)
        .map(([, name]) => name)
    : [];

  const activeVoiceLabel = activeVoiceDmId
    ? `DM · ${directConversations.find((d) => d.id === activeVoiceDmId)?.remotePeer.name || 'Peer'}`
    : activeVoiceChannelId && activeVoiceServerId
      ? servers.find((s) => s.id === activeVoiceServerId)?.channels.find((c) => c.id === activeVoiceChannelId)?.name || null
      : null;

  return (
    <div className="h-[100dvh] w-full overflow-hidden bg-[#0B0D10] text-slate-100 flex">
      {/* Hidden Remote Voice Audio Elements */}
      {(activeVoiceChannelId || activeVoiceDmId) &&
        Object.entries(remoteMedia).map(([peerId, feeds]) =>
          feeds.audioStream ? (
            <RemoteAudioPlayer key={peerId} stream={feeds.audioStream} deafened={isDeafened} />
          ) : null
        )}

      {/* Desktop Left Server Rail & Channel/DM Sidebar */}
      <div className="hidden md:flex h-full shrink-0">
        <ServerRail
          servers={servers}
          activeMode={activeMode}
          activeServerId={activeServer?.id}
          dmCount={directConversations.length}
          onSelectDirectMessages={() => {
            setActiveMode('dm');
            setMobileDrawerOpen(false);
          }}
          onSelectServer={handleSelectServer}
          onOpenMagnetModal={(tab) => setMagnetModalState({ open: true, tab })}
          onPanicWipe={handlePanicWipe}
        />
        {activeMode === 'dm' ? (
          <DirectSidebar
            conversations={directConversations}
            activeDmId={activeDm?.id}
            peerStatusByDm={peerStatusByDm}
            localMember={localIdentity}
            authEmail={authUser?.email || null}
            activeVoiceLabel={activeVoiceLabel}
            isMuted={isMuted}
            isDeafened={isDeafened}
            onSelectDm={(dmId) => {
              setActiveDmId(dmId);
              setActiveMode('dm');
              setMobileDrawerOpen(false);
            }}
            onOpenAddPerson={() => setAddPersonOpen(true)}
            onOpenUserSettings={() => setUserSettingsOpen(true)}
            onOpenClaimAccount={() => setClaimModalState({ open: true, mode: 'claim' })}
            onToggleMute={toggleMute}
            onToggleDeafen={toggleDeafen}
            onDisconnectVoice={disconnectVoice}
          />
        ) : (
          activeServer &&
          activeChannel && (
            <ChannelSidebar
              server={activeServer}
              localMember={localMemberInServer}
              authEmail={authUser?.email || null}
              activeChannelId={activeChannel.id}
              activeVoiceChannelId={activeVoiceChannelId}
              connectedPeerCount={activePeerStatus.connectedPeerIds.length}
              isMuted={isMuted}
              isDeafened={isDeafened}
              isScreenSharing={isScreenSharing}
              onSelectChannel={handleSelectChannel}
              onOpenServerSettings={(tab = 'overview') =>
                setServerSettingsState({ open: true, tab })
              }
              onOpenCreateChannel={(defaultType) =>
                setCreateChannelState({ open: true, defaultType })
              }
              onOpenMagnetInvite={() => setMagnetModalState({ open: true, tab: 'share' })}
              onOpenUserSettings={() => setUserSettingsOpen(true)}
              onOpenClaimAccount={() =>
                setClaimModalState({ open: true, mode: authUser ? 'claim' : 'claim' })
              }
              onToggleMute={toggleMute}
              onToggleDeafen={toggleDeafen}
              onToggleScreenShare={() => {
                if (isScreenSharing) stopScreenShare();
                else startDisplayShare();
              }}
              onDisconnectVoice={disconnectVoice}
            />
          )
        )}
      </div>

      {/* Mobile Drawer */}
      {mobileDrawerOpen && (
        <div className="fixed inset-0 z-40 md:hidden flex">
          <div className="flex h-full max-w-[calc(100vw-44px)] shrink-0 relative z-10 shadow-2xl">
            <ServerRail
              servers={servers}
              activeMode={activeMode}
              activeServerId={activeServer?.id}
              dmCount={directConversations.length}
              onSelectDirectMessages={() => {
                setActiveMode('dm');
              }}
              onSelectServer={handleSelectServer}
              onOpenMagnetModal={(tab) => {
                setMobileDrawerOpen(false);
                setMagnetModalState({ open: true, tab });
              }}
              onPanicWipe={() => {
                setMobileDrawerOpen(false);
                handlePanicWipe();
              }}
            />
            {activeMode === 'dm' ? (
              <DirectSidebar
                conversations={directConversations}
                activeDmId={activeDm?.id}
                peerStatusByDm={peerStatusByDm}
                localMember={localIdentity}
                authEmail={authUser?.email || null}
                activeVoiceLabel={activeVoiceLabel}
                isMuted={isMuted}
                isDeafened={isDeafened}
                onSelectDm={(dmId) => {
                  setActiveDmId(dmId);
                  setActiveMode('dm');
                  setMobileDrawerOpen(false);
                }}
                onOpenAddPerson={() => {
                  setMobileDrawerOpen(false);
                  setAddPersonOpen(true);
                }}
                onOpenUserSettings={() => {
                  setMobileDrawerOpen(false);
                  setUserSettingsOpen(true);
                }}
                onOpenClaimAccount={() => {
                  setMobileDrawerOpen(false);
                  setClaimModalState({ open: true, mode: 'claim' });
                }}
                onToggleMute={toggleMute}
                onToggleDeafen={toggleDeafen}
                onDisconnectVoice={disconnectVoice}
                onCloseMobileDrawer={() => setMobileDrawerOpen(false)}
              />
            ) : activeServer && activeChannel ? (
              <ChannelSidebar
                server={activeServer}
                localMember={localMemberInServer}
                authEmail={authUser?.email || null}
                activeChannelId={activeChannel.id}
                activeVoiceChannelId={activeVoiceChannelId}
                connectedPeerCount={activePeerStatus.connectedPeerIds.length}
                isMuted={isMuted}
                isDeafened={isDeafened}
                isScreenSharing={isScreenSharing}
                onSelectChannel={handleSelectChannel}
                onOpenServerSettings={(tab = 'overview') => {
                  setMobileDrawerOpen(false);
                  setServerSettingsState({ open: true, tab });
                }}
                onOpenCreateChannel={(defaultType) => {
                  setMobileDrawerOpen(false);
                  setCreateChannelState({ open: true, defaultType });
                }}
                onOpenMagnetInvite={() => {
                  setMobileDrawerOpen(false);
                  setMagnetModalState({ open: true, tab: 'share' });
                }}
                onOpenUserSettings={() => {
                  setMobileDrawerOpen(false);
                  setUserSettingsOpen(true);
                }}
                onOpenClaimAccount={() => {
                  setMobileDrawerOpen(false);
                  setClaimModalState({ open: true, mode: 'claim' });
                }}
                onToggleMute={toggleMute}
                onToggleDeafen={toggleDeafen}
                onToggleScreenShare={() => {
                  if (isScreenSharing) stopScreenShare();
                  else startDisplayShare();
                }}
                onDisconnectVoice={disconnectVoice}
                onCloseMobileDrawer={() => setMobileDrawerOpen(false)}
              />
            ) : (
              <aside className="w-[min(256px,calc(100vw-108px))] bg-[#12151B] border-r border-white/[0.06] flex flex-col h-full p-4 justify-between">
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display font-semibold text-sm text-white">
                      SwarmCord
                    </span>
                    <button
                      type="button"
                      onClick={() => setMobileDrawerOpen(false)}
                      aria-label="Close navigation drawer"
                      className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06]"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Add a person by profile name or link, create a server, or join via magnet URI.
                  </p>
                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={() => {
                        setMobileDrawerOpen(false);
                        setAddPersonOpen(true);
                      }}
                      className="w-full py-2 px-3 rounded-xl bg-emerald-600 text-white text-xs font-semibold text-left"
                    >
                      + Add Person (P2P DM)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileDrawerOpen(false);
                        setMagnetModalState({ open: true, tab: 'create' });
                      }}
                      className="w-full py-2 px-3 rounded-xl bg-[#4F6DF5] text-white text-xs font-semibold text-left"
                    >
                      + Create Server
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileDrawerOpen(false);
                        setMagnetModalState({ open: true, tab: 'join' });
                      }}
                      className="w-full py-2 px-3 rounded-xl bg-[#1E232E] text-slate-200 text-xs font-medium text-left"
                    >
                      Join via Magnet
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileDrawerOpen(false);
                        setUserSettingsOpen(true);
                      }}
                      className="w-full py-2 px-3 rounded-xl bg-[#1E232E] text-slate-200 text-xs font-medium text-left"
                    >
                      Edit Profile & Banner
                    </button>
                  </div>
                </div>
                <div className="text-[11px] font-mono text-slate-500 truncate">
                  {localIdentity.name}
                </div>
              </aside>
            )}
          </div>
          <button
            type="button"
            aria-label="Close navigation drawer"
            onClick={() => setMobileDrawerOpen(false)}
            className="flex-1 bg-black/60"
          />
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex-1 flex min-w-0 h-full">
        {activeMode === 'dm' && activeDm ? (
          <DirectChatViewport
            conversation={activeDm}
            localMember={localIdentity}
            isPeerConnected={(peerStatusByDm[activeDm.id]?.connectedPeerIds.length || 0) > 0}
            typingPeerName={dmTypingById[activeDm.id] || null}
            isCallActive={activeVoiceDmId === activeDm.id}
            isMuted={isMuted}
            isDeafened={isDeafened}
            isScreenSharing={isScreenSharing}
            localSpeaking={localSpeaking}
            localScreenStream={localScreenStream}
            remoteFeeds={remoteMedia[activeDm.remotePeer.peerId]}
            voiceNotice={voiceNotice}
            soundboardActivity={soundboardActivity}
            onOpenMobileMenu={() => setMobileDrawerOpen(true)}
            onStartCall={() => joinDirectVoiceCall(activeDm.id)}
            onEndCall={disconnectVoice}
            onToggleMute={toggleMute}
            onToggleDeafen={toggleDeafen}
            onStartDisplayShare={startDisplayShare}
            onStartCanvasShare={startCanvasShare}
            onStopScreenShare={stopScreenShare}
            onTriggerSoundboard={handleTriggerSoundboard}
            onDismissNotice={() => setVoiceNotice(null)}
            onSendMessage={(content, options) =>
              handleSendDirectMessage(activeDm, content, options)
            }
            onEditMessage={(messageId, content) =>
              dispatchDmEvent(
                activeDm.id,
                {
                  type: 'chat:edit',
                  channelId: DM_CHANNEL_ID,
                  messageId,
                  content,
                  editedAt: Date.now(),
                },
                true
              )
            }
            onDeleteMessage={(messageId) =>
              dispatchDmEvent(
                activeDm.id,
                {
                  type: 'chat:delete',
                  channelId: DM_CHANNEL_ID,
                  messageId,
                },
                true
              )
            }
            onToggleReaction={(messageId, emoji) =>
              dispatchDmEvent(
                activeDm.id,
                {
                  type: 'chat:reaction',
                  channelId: DM_CHANNEL_ID,
                  messageId,
                  emoji,
                  userId: localIdentity.id,
                },
                true
              )
            }
            onTypingChange={(isTyping) => {
              dmMeshesRef.current.get(activeDm.id)?.broadcast({
                type: 'chat:typing',
                channelId: DM_CHANNEL_ID,
                peerId: localIdentity.id,
                peerName: localIdentity.name,
                isTyping,
              });
            }}
          />
        ) : activeMode === 'dm' ? (
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center bg-[#161A22]">
            <div className="w-14 h-14 rounded-2xl bg-[#12151B] border border-white/[0.08] flex items-center justify-center mb-4">
              <UserPlus className="w-7 h-7 text-[#7D95FF]" />
            </div>
            <h2 className="font-display font-semibold text-xl text-white mb-2">
              Direct P2P Conversations
            </h2>
            <p className="text-sm text-slate-400 max-w-md leading-relaxed mb-5">
              Search an online person by their profile name or paste their personal invite link to start an encrypted 1-on-1 WebRTC chat and voice call.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setAddPersonOpen(true)}
                className="px-5 py-2.5 rounded-xl bg-[#4F6DF5] hover:bg-[#3D5BE0] text-white text-xs font-semibold flex items-center gap-2 transition-colors"
              >
                <UserPlus className="w-4 h-4" />
                <span>Add Person by Name or Link</span>
              </button>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(true)}
                className="md:hidden px-4 py-2.5 rounded-xl bg-[#1E232E] text-slate-200 text-xs font-medium"
              >
                Open Navigation
              </button>
            </div>
          </div>
        ) : !activeServer || !activeChannel ? (
          <EmptyWorkspace
            localIdentity={localIdentity}
            authEmail={authUser?.email || null}
            onCreateServer={() => setMagnetModalState({ open: true, tab: 'create' })}
            onJoinMagnet={() => setMagnetModalState({ open: true, tab: 'join' })}
            onOpenAddPerson={() => setAddPersonOpen(true)}
            onOpenClaimAccount={(mode) => setClaimModalState({ open: true, mode })}
            onOpenUserSettings={() => setUserSettingsOpen(true)}
            onOpenMobileMenu={() => setMobileDrawerOpen(true)}
          />
        ) : (
          <>
            {activeChannel.type === 'voice' ? (
              <VoiceStage
                server={activeServer}
                channel={activeChannel}
                localMember={localMemberInServer}
                activeVoiceChannelId={activeVoiceChannelId}
                isMuted={isMuted}
                isDeafened={isDeafened}
                isScreenSharing={isScreenSharing}
                localSpeaking={localSpeaking}
                localScreenStream={localScreenStream}
                remoteMedia={remoteMedia}
                voiceNotice={voiceNotice}
                soundboardActivity={soundboardActivity}
                showMembers={desktopMembersOpen}
                onToggleMembers={toggleMembers}
                onOpenMobileMenu={() => setMobileDrawerOpen(true)}
                onJoinVoice={joinVoiceChannel}
                onDisconnectVoice={disconnectVoice}
                onToggleMute={toggleMute}
                onToggleDeafen={toggleDeafen}
                onStartDisplayShare={startDisplayShare}
                onStartCanvasShare={startCanvasShare}
                onStopScreenShare={stopScreenShare}
                onTriggerSoundboard={handleTriggerSoundboard}
                onDismissNotice={() => setVoiceNotice(null)}
              />
            ) : (
              <ChatViewport
                server={activeServer}
                channel={activeChannel}
                localMember={localMemberInServer}
                connectedPeerCount={activePeerStatus.connectedPeerIds.length}
                typingPeers={typingPeers}
                showMembers={desktopMembersOpen}
                onToggleMembers={toggleMembers}
                onOpenMobileMenu={() => setMobileDrawerOpen(true)}
                onOpenMagnetModal={() => setMagnetModalState({ open: true, tab: 'share' })}
                onSendMessage={handleSendMessage}
                onEditMessage={(messageId, content) =>
                  dispatchServerEvent(
                    activeServer.id,
                    {
                      type: 'chat:edit',
                      channelId: activeChannel.id,
                      messageId,
                      content,
                      editedAt: Date.now(),
                    },
                    true
                  )
                }
                onDeleteMessage={(messageId) =>
                  dispatchServerEvent(
                    activeServer.id,
                    {
                      type: 'chat:delete',
                      channelId: activeChannel.id,
                      messageId,
                    },
                    true
                  )
                }
                onToggleReaction={(messageId, emoji) =>
                  dispatchServerEvent(
                    activeServer.id,
                    {
                      type: 'chat:reaction',
                      channelId: activeChannel.id,
                      messageId,
                      emoji,
                      userId: localIdentity.id,
                    },
                    true
                  )
                }
                onTypingChange={(isTyping) => {
                  meshesRef.current.get(activeServer.id)?.broadcast({
                    type: 'chat:typing',
                    channelId: activeChannel.id,
                    peerId: localIdentity.id,
                    peerName: localMemberInServer.name,
                    isTyping,
                  });
                }}
              />
            )}

            {desktopMembersOpen && (
              <div className="hidden lg:flex h-full shrink-0">
                <MemberList
                  server={activeServer}
                  localPeerId={localIdentity.id}
                  onDirectMessageMember={(member) =>
                    startDirectConversation({
                      peerId: member.id,
                      name: member.name,
                      fingerprint: member.fingerprint,
                      avatar: member.avatar,
                      banner: member.banner,
                    })
                  }
                  onUpdateMemberRoles={(memberId, roleIds) =>
                    dispatchServerEvent(
                      activeServer.id,
                      {
                        type: 'member:roles-update',
                        memberId,
                        roleIds,
                        actorId: localIdentity.id,
                      },
                      true
                    )
                  }
                  onKickMember={(targetPeerId) =>
                    dispatchServerEvent(
                      activeServer.id,
                      {
                        type: 'member:kick',
                        targetPeerId,
                        actorId: localIdentity.id,
                      },
                      true
                    )
                  }
                />
              </div>
            )}

            {mobileMembersOpen && (
              <div className="fixed inset-0 z-40 lg:hidden flex justify-end">
                <button
                  type="button"
                  aria-label="Close member list"
                  onClick={() => setMobileMembersOpen(false)}
                  className="flex-1 bg-black/60"
                />
                <div className="h-full shrink-0 relative z-10">
                  <MemberList
                    server={activeServer}
                    localPeerId={localIdentity.id}
                    onCloseMobileMembers={() => setMobileMembersOpen(false)}
                    onDirectMessageMember={(member) =>
                      startDirectConversation({
                        peerId: member.id,
                        name: member.name,
                        fingerprint: member.fingerprint,
                        avatar: member.avatar,
                        banner: member.banner,
                      })
                    }
                    onUpdateMemberRoles={(memberId, roleIds) =>
                      dispatchServerEvent(
                        activeServer.id,
                        {
                          type: 'member:roles-update',
                          memberId,
                          roleIds,
                          actorId: localIdentity.id,
                        },
                        true
                      )
                    }
                    onKickMember={(targetPeerId) =>
                      dispatchServerEvent(
                        activeServer.id,
                        {
                          type: 'member:kick',
                          targetPeerId,
                          actorId: localIdentity.id,
                        },
                        true
                      )
                    }
                  />
                </div>
              </div>
            )}
          </>
        )}
      </main>

      {/* Modals */}
      <MagnetModal
        isOpen={magnetModalState.open}
        initialTab={magnetModalState.tab}
        activeServer={activeServer}
        trackerConnected={activePeerStatus.trackerConnected}
        connectedPeerCount={activePeerStatus.connectedPeerIds.length}
        onClose={() => setMagnetModalState((s) => ({ ...s, open: false }))}
        onCreateServer={handleCreateServer}
        onJoinMagnet={handleJoinMagnet}
        onGenerateOfferToken={
          activeServer
            ? () => meshesRef.current.get(activeServer.id)!.createManualOfferToken()
            : undefined
        }
        onAcceptOfferToken={
          activeServer
            ? (tok) => meshesRef.current.get(activeServer.id)!.acceptManualOfferToken(tok)
            : undefined
        }
        onCompleteAnswerToken={
          activeServer
            ? (tok) => meshesRef.current.get(activeServer.id)!.completeManualAnswerToken(tok)
            : undefined
        }
      />

      {activeServer && (
        <>
          <ServerSettingsModal
            isOpen={serverSettingsState.open}
            initialTab={serverSettingsState.tab}
            server={activeServer}
            localPeerId={localIdentity.id}
            onClose={() => setServerSettingsState((s) => ({ ...s, open: false }))}
            onUpdateServer={(patch) =>
              dispatchServerEvent(activeServer.id, { type: 'server:update', patch }, true)
            }
            onUpsertRole={(role: Role) =>
              dispatchServerEvent(activeServer.id, { type: 'role:upsert', role }, true)
            }
            onDeleteRole={(roleId: string) =>
              dispatchServerEvent(activeServer.id, { type: 'role:delete', roleId }, true)
            }
            onReorderRoles={(orderedRoleIds: string[]) =>
              dispatchServerEvent(activeServer.id, { type: 'role:reorder', orderedRoleIds }, true)
            }
            onDeleteChannel={(channelId: string) => {
              dispatchServerEvent(activeServer.id, { type: 'channel:delete', channelId }, true);
              if (activeChannelId === channelId) {
                const next = activeServer.channels.find((c) => c.id !== channelId);
                if (next) setActiveChannelId(next.id);
              }
            }}
            onUpdateChannelTopic={(channelId, topic) =>
              dispatchServerEvent(
                activeServer.id,
                { type: 'channel:update', channelId, patch: { topic } },
                true
              )
            }
            onPanicWipe={handlePanicWipe}
          />

          <CreateChannelModal
            isOpen={createChannelState.open}
            defaultType={createChannelState.defaultType}
            onClose={() => setCreateChannelState((s) => ({ ...s, open: false }))}
            onCreate={(name, type, topic) => {
              const newCh: Channel = {
                id: `ch-${Date.now().toString(36)}`,
                name,
                type,
                topic: topic || undefined,
                position: activeServer.channels.length,
              };
              dispatchServerEvent(activeServer.id, { type: 'channel:create', channel: newCh }, true);
              setActiveChannelId(newCh.id);
            }}
          />
        </>
      )}

      <UserSettingsModal
        isOpen={userSettingsOpen}
        localMember={localMemberInServer}
        authEmail={authUser?.email || null}
        onClose={() => setUserSettingsOpen(false)}
        onOpenClaimAccount={() => setClaimModalState({ open: true, mode: 'claim' })}
        onUpdateProfile={(patch) => {
          setLocalIdentity((prev) => ({ ...prev, ...patch }));
          for (const srv of servers) {
            meshesRef.current.get(srv.id)?.updateLocalName(patch.name);
            dispatchServerEvent(
              srv.id,
              { type: 'member:update', memberId: localIdentity.id, patch },
              true
            );
          }
          for (const dm of directConversations) {
            dmMeshesRef.current.get(dm.id)?.updateLocalName(patch.name);
            dmMeshesRef.current.get(dm.id)?.broadcast({
              type: 'member:update',
              memberId: localIdentity.id,
              patch,
            });
          }
          if (authUser) {
            saveUserProfileUpdate(authUser.uid, {
              displayName: patch.name,
              avatarUrl: patch.avatar,
              bannerUrl: patch.banner,
              peerFingerprint: localIdentity.fingerprint,
            }).catch((err) => console.error('Profile sync failed:', err));
          }
        }}
      />

      <AddPersonModal
        isOpen={addPersonOpen}
        localIdentity={localIdentity}
        directoryPeers={combinedDirectoryPeers}
        trackerConnected={directoryConnected}
        onClose={() => setAddPersonOpen(false)}
        onSearchQuery={(q) => peerDirectoryRef.current?.searchPeers(q)}
        onStartDirectChat={(peer) => startDirectConversation(peer)}
        onJoinMagnet={handleJoinMagnet}
      />

      <WelcomeOnboardingModal
        isOpen={
          !hasCompletedOnboarding &&
          !pendingInvite &&
          !pendingDmInvite &&
          !authUser &&
          !claimModalState.open
        }
        initialName=""
        initialAvatar={localIdentity.avatar}
        onComplete={handleCompleteOnboarding}
        onOpenSignIn={() => setClaimModalState({ open: true, mode: 'signin' })}
      />

      <InviteJoinModal
        isOpen={Boolean(pendingInvite || pendingDmInvite)}
        inviteKind={pendingDmInvite && !pendingInvite ? 'dm-peer' : 'server'}
        serverName={pendingInvite?.displayName || pendingDmInvite?.peerName || ''}
        infoHash={
          pendingInvite?.infoHash ||
          (pendingDmInvite ? computeDmInfoHash(localIdentity.id, pendingDmInvite.peerId) : '')
        }
        initialName={authUser ? localIdentity.name : ''}
        initialAvatar={localIdentity.avatar}
        onComplete={handleCompleteInviteJoin}
        onCancel={handleCancelInvite}
      />

      <ClaimAccountModal
        isOpen={claimModalState.open}
        initialMode={claimModalState.mode}
        localIdentity={localIdentity}
        servers={servers}
        authEmail={authUser?.email || null}
        emailVerified={Boolean(authUser?.emailVerified)}
        isSyncing={isSyncingAccount}
        onClose={() => setClaimModalState((s) => ({ ...s, open: false }))}
        onClaimAccount={async ({ email, password, displayName }) => {
          const updatedIdentity: Member = { ...localIdentity, name: displayName };
          setLocalIdentity(updatedIdentity);
          setHasCompletedOnboarding(true);
          for (const srv of servers) {
            meshesRef.current.get(srv.id)?.updateLocalName(displayName);
            dispatchServerEvent(
              srv.id,
              {
                type: 'member:update',
                memberId: localIdentity.id,
                patch: {
                  name: displayName,
                  avatar: localIdentity.avatar,
                  banner: localIdentity.banner,
                  status: localIdentity.status,
                },
              },
              true
            );
          }
          await claimAccountWithEmailPassword({
            email,
            password,
            displayName,
            avatarUrl: localIdentity.avatar,
            bannerUrl: localIdentity.banner,
            peerFingerprint: localIdentity.fingerprint,
            servers,
            localPeerId: localIdentity.id,
          });
        }}
        onSignIn={async ({ email, password }) => {
          const user = await signInAccountWithEmailPassword(email, password);
          await loadAccountIntoSession(user);
          setHasCompletedOnboarding(true);
        }}
        onSignOut={async () => {
          await signOutAccount();
        }}
        onSyncNow={async () => {
          if (!authUser) return;
          await saveUserProfileUpdate(authUser.uid, {
            displayName: localIdentity.name,
            avatarUrl: localIdentity.avatar,
            bannerUrl: localIdentity.banner,
            peerFingerprint: localIdentity.fingerprint,
          });
          for (const srv of servers) {
            await syncServerToAccount(authUser.uid, srv, localIdentity.id);
          }
        }}
      />
    </div>
  );
}
