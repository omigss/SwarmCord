import test from 'node:test';
import assert from 'node:assert/strict';
import { applyP2PEvent, createServer, validateChannelName, validateRoleName } from './serverState';
import type { ChatMessage, Member, Role } from './types';

function makeOwner(): Member {
  return {
    id: 'peer-1',
    name: 'Elena',
    roleIds: ['role-founder'],
    status: 'online',
    joinedAt: 1000,
    fingerprint: 'fp-1',
  };
}

test('validateChannelName and validateRoleName normalize and enforce bounds', () => {
  assert.equal(validateChannelName('  Dev Ops Room  '), 'dev-ops-room');
  assert.equal(validateChannelName('!!!'), null);
  assert.equal(validateRoleName('  Security Lead '), 'Security Lead');
  assert.equal(validateRoleName('   '), null);
});

test('applyP2PEvent handles chat messages idempotently and supports edit/delete/reactions', () => {
  let server = createServer({ name: 'Vault', owner: makeOwner() });

  const msg: ChatMessage = {
    id: 'msg-101',
    channelId: 'ch-general',
    authorId: 'peer-1',
    authorName: 'Elena',
    content: 'Zero logs active',
    timestamp: 2000,
    reactions: [],
  };

  server = applyP2PEvent(server, { type: 'chat:message', message: msg });
  server = applyP2PEvent(server, { type: 'chat:message', message: msg }); // duplicate event
  assert.equal(server.messages['ch-general'].length, 1);

  server = applyP2PEvent(server, {
    type: 'chat:reaction',
    channelId: 'ch-general',
    messageId: 'msg-101',
    emoji: '🔥',
    userId: 'peer-1',
  });
  assert.deepEqual(server.messages['ch-general'][0].reactions, [{ emoji: '🔥', userIds: ['peer-1'] }]);

  // Toggle reaction off
  server = applyP2PEvent(server, {
    type: 'chat:reaction',
    channelId: 'ch-general',
    messageId: 'msg-101',
    emoji: '🔥',
    userId: 'peer-1',
  });
  assert.deepEqual(server.messages['ch-general'][0].reactions, []);

  server = applyP2PEvent(server, {
    type: 'chat:edit',
    channelId: 'ch-general',
    messageId: 'msg-101',
    content: 'Edited P2P message',
    editedAt: 3000,
  });
  assert.equal(server.messages['ch-general'][0].content, 'Edited P2P message');
  assert.equal(server.messages['ch-general'][0].editedAt, 3000);

  server = applyP2PEvent(server, {
    type: 'chat:delete',
    channelId: 'ch-general',
    messageId: 'msg-101',
  });
  assert.equal(server.messages['ch-general'].length, 0);
});

test('applyP2PEvent upserts and deletes custom roles cleanly', () => {
  let server = createServer({ name: 'Vault', owner: makeOwner() });
  const customRole: Role = {
    id: 'role-streamer',
    name: 'Broadcaster',
    color: '#EC4899',
    position: 40,
    hoist: true,
    permissions: ['SHARE_SCREEN', 'CONNECT_VOICE', 'SPEAK_VOICE'],
  };

  server = applyP2PEvent(server, { type: 'role:upsert', role: customRole });
  assert.ok(server.roles.some((r) => r.id === 'role-streamer'));

  server = applyP2PEvent(server, {
    type: 'member:roles-update',
    memberId: 'peer-1',
    roleIds: ['role-founder', 'role-streamer'],
    actorId: 'peer-1',
  });
  assert.ok(server.members['peer-1'].roleIds.includes('role-streamer'));

  server = applyP2PEvent(server, { type: 'role:delete', roleId: 'role-streamer' });
  assert.equal(server.roles.some((r) => r.id === 'role-streamer'), false);
  assert.equal(server.members['peer-1'].roleIds.includes('role-streamer'), false);
});
