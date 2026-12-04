import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canActOnMember,
  canManageRole,
  computeMemberPermissions,
  getMemberDisplayRole,
  groupMembersByRole,
  hasPermission,
} from './permissions';
import { createServer } from './serverState';
import type { Member } from './types';

function makeMember(id: string, name: string, roleIds: string[]): Member {
  return {
    id,
    name,
    roleIds,
    status: 'online',
    joinedAt: 1000,
    fingerprint: `fp-${id}`,
  };
}

test('owner has implicit ADMINISTRATOR and highest hierarchy', () => {
  const owner = makeMember('p-owner', 'Nova', ['role-founder']);
  const server = createServer({ name: 'Test Swarm', owner });

  assert.equal(hasPermission(server, 'p-owner', 'MANAGE_ROLES'), true);
  assert.equal(hasPermission(server, 'p-owner', 'SHARE_SCREEN'), true);
  assert.equal(computeMemberPermissions(server, 'p-owner').has('ADMINISTRATOR'), true);
});

test('custom role permissions and hierarchy checks work accurately', () => {
  const owner = makeMember('p-owner', 'Nova', ['role-founder']);
  const mod = makeMember('p-mod', 'Kaito', ['role-moderator']);
  const guest = makeMember('p-guest', 'Sora', []);
  const server = createServer({ name: 'Test Swarm', owner });
  server.members[mod.id] = mod;
  server.members[guest.id] = guest;

  assert.equal(hasPermission(server, 'p-mod', 'KICK_MEMBERS'), true);
  assert.equal(hasPermission(server, 'p-mod', 'MANAGE_ROLES'), false);
  assert.equal(hasPermission(server, 'p-guest', 'SEND_MESSAGES'), true);
  assert.equal(hasPermission(server, 'p-guest', 'KICK_MEMBERS'), false);

  assert.equal(canActOnMember(server, 'p-mod', 'p-guest'), true);
  assert.equal(canActOnMember(server, 'p-mod', 'p-owner'), false);
  assert.equal(canActOnMember(server, 'p-guest', 'p-mod'), false);

  const verifiedRole = server.roles.find((r) => r.id === 'role-verified')!;
  const everyoneRole = server.roles.find((r) => r.isDefault)!;
  assert.equal(canManageRole(server, 'p-owner', verifiedRole), true);
  assert.equal(canManageRole(server, 'p-owner', everyoneRole), false);
});

test('groupMembersByRole hoists members under highest hoisted role', () => {
  const owner = makeMember('p-owner', 'Nova', ['role-founder']);
  const mod = makeMember('p-mod', 'Kaito', ['role-moderator']);
  const peer = makeMember('p-peer', 'Ari', ['role-verified']);
  const server = createServer({ name: 'Test Swarm', owner });
  server.members[mod.id] = mod;
  server.members[peer.id] = peer;

  const groups = groupMembersByRole(server);
  assert.equal(groups.length, 3);
  assert.equal(groups[0].label, 'Founder');
  assert.equal(groups[0].members[0].id, 'p-owner');
  assert.equal(groups[1].label, 'Moderator');
  assert.equal(groups[1].members[0].id, 'p-mod');
  assert.equal(groups[2].label, 'Online');
  assert.equal(groups[2].members[0].id, 'p-peer');

  assert.equal(getMemberDisplayRole(server, 'p-peer')?.id, 'role-verified');
});
