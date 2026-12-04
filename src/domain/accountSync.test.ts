import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSavedServerPayload,
  hydrateServerFromSaved,
  mergeSavedAndLocalServers,
  validateClaimCredentials,
} from './accountSync';
import { createServer } from './serverState';
import type { Member } from './types';

const owner: Member = {
  id: 'peer-1111',
  name: 'Alice',
  roleIds: ['role-founder'],
  status: 'online',
  joinedAt: 1000,
  fingerprint: 'ABCDEF1234567890',
};

test('validateClaimCredentials validates email and password rules', () => {
  assert.equal(validateClaimCredentials('not-an-email', 'secret123').ok, false);
  assert.equal(validateClaimCredentials('alice@example.com', '123').ok, false);
  assert.deepEqual(validateClaimCredentials('  alice@example.com ', 'hunter2'), {
    ok: true,
    email: 'alice@example.com',
  });
});

test('buildSavedServerPayload strips undefined properties and respects blueprint bounds', () => {
  const srv = createServer({
    infoHash: 'a'.repeat(40),
    name: 'Vault Mesh',
    owner,
    seedMessages: true,
  });

  const payload = buildSavedServerPayload('uid-123', srv, owner.id);
  assert.equal(payload.ownerUid, 'uid-123');
  assert.equal(payload.infoHash, 'a'.repeat(40));
  assert.equal('iconUrl' in payload, false);
  assert.equal('bannerUrl' in payload, false);
  assert.deepEqual(payload.localRoleIds, ['role-founder']);
  assert.ok(payload.channels.length >= 2);
  assert.ok(payload.roles.length >= 2);
  // Zero-log check: ephemeral messages are not serialized into cloud payload
  assert.equal('messages' in payload, false);
});

test('hydrateServerFromSaved and mergeSavedAndLocalServers deduplicate by infoHash and preserve bannerUrl', () => {
  const srv = createServer({
    infoHash: 'b'.repeat(40),
    name: 'Cloud Swarm',
    bannerUrl: '#4F6DF5',
    owner,
  });
  const payload = buildSavedServerPayload('uid-123', srv, owner.id);
  assert.equal(payload.bannerUrl, '#4F6DF5');
  const hydrated = hydrateServerFromSaved(payload, owner);
  assert.equal(hydrated.bannerUrl, '#4F6DF5');

  const localDup = createServer({
    id: 'srv-local-dup',
    infoHash: 'b'.repeat(40),
    name: 'Local Copy',
    owner,
  });
  const localNew = createServer({
    infoHash: 'c'.repeat(40),
    name: 'Brand New',
    owner,
  });

  const merged = mergeSavedAndLocalServers([hydrated], [localDup, localNew]);
  assert.equal(merged.length, 2);
  assert.equal(merged[0].name, 'Cloud Swarm');
  assert.equal(merged[1].name, 'Brand New');
});

