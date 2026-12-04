import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyDmP2PEvent,
  buildPeerInviteUrl,
  computeDmInfoHash,
  createDirectConversation,
  DM_CHANNEL_ID,
  filterDirectoryPeers,
  parsePeerInviteInput,
} from './directMessages';

test('computeDmInfoHash is symmetric and generates a valid 40-char btih', () => {
  const a = 'peer-1111222233334444';
  const b = 'peer-aaaabbbbccccdddd';
  const hashAB = computeDmInfoHash(a, b);
  const hashBA = computeDmInfoHash(b, a);

  assert.equal(hashAB, hashBA);
  assert.match(hashAB, /^[a-f0-9]{40}$/);
  assert.notEqual(hashAB, computeDmInfoHash(a, 'peer-ffffffffffffffff'));
});

test('buildPeerInviteUrl and parsePeerInviteInput round-trip DM invite links and parse magnets or queries', () => {
  const url = buildPeerInviteUrl('https://swarmcord.example', {
    id: 'peer-1234567890abcdef',
    name: 'Alice Wonder',
    fingerprint: '1234567890ABCDEF',
  });

  const parsedUrl = parsePeerInviteInput(url);
  assert.equal(parsedUrl.kind, 'dm-peer');
  if (parsedUrl.kind === 'dm-peer') {
    assert.equal(parsedUrl.peerId, 'peer-1234567890abcdef');
    assert.equal(parsedUrl.peerName, 'Alice Wonder');
    assert.equal(parsedUrl.fingerprint, '1234567890ABCDEF');
  }

  const parsedRawId = parsePeerInviteInput('peer-abcdef123456');
  assert.equal(parsedRawId.kind, 'dm-peer');

  const parsedMagnet = parsePeerInviteInput(
    'magnet:?xt=urn:btih:0123456789abcdef0123456789abcdef01234567&dn=Study%20Room'
  );
  assert.equal(parsedMagnet.kind, 'magnet');

  const parsedName = parsePeerInviteInput('Alice');
  assert.equal(parsedName.kind, 'profile-query');
  if (parsedName.kind === 'profile-query') {
    assert.equal(parsedName.query, 'Alice');
  }
});

test('applyDmP2PEvent handles messages idempotently and updates remote profile and voice state', () => {
  const dm = createDirectConversation({
    localPeerId: 'peer-local001',
    remotePeer: {
      peerId: 'peer-remote02',
      name: 'Bob',
      status: 'online',
    },
    now: 1000,
  });

  const msg = {
    id: 'm1',
    channelId: DM_CHANNEL_ID,
    authorId: 'peer-remote02',
    authorName: 'Bob',
    content: 'Hey directly over P2P!',
    timestamp: 2000,
    reactions: [],
  };

  let next = applyDmP2PEvent(dm, { type: 'chat:message', message: msg }, 'peer-local001');
  next = applyDmP2PEvent(next, { type: 'chat:message', message: msg }, 'peer-local001');
  assert.equal(next.messages.length, 1);

  next = applyDmP2PEvent(
    next,
    { type: 'member:update', memberId: 'peer-remote02', patch: { name: 'Bob Prime' } },
    'peer-local001'
  );
  assert.equal(next.remotePeer.name, 'Bob Prime');

  next = applyDmP2PEvent(
    next,
    {
      type: 'voice:state',
      peerId: 'peer-remote02',
      participant: {
        peerId: 'peer-remote02',
        channelId: DM_CHANNEL_ID,
        muted: false,
        deafened: false,
        speaking: true,
        screenSharing: false,
      },
    },
    'peer-local001'
  );
  assert.equal(next.voiceParticipants['peer-remote02']?.speaking, true);
});

test('filterDirectoryPeers deduplicates, excludes self, and matches profile names case-insensitively', () => {
  const filtered = filterDirectoryPeers(
    [
      { peerId: 'peer-self', peerName: 'Me', source: 'directory' },
      { peerId: 'peer-1', peerName: 'Alice', source: 'directory' },
      { peerId: 'peer-1', peerName: 'Alice', source: 'local-tab' },
      { peerId: 'peer-2', peerName: 'Charlie', source: 'server-member' },
    ],
    'ali',
    'peer-self'
  );
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].peerId, 'peer-1');
});
