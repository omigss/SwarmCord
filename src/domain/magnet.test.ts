import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMagnetUri,
  decodeSdpToken,
  encodeSdpToken,
  formatShortHash,
  generateInfoHash,
  parseMagnetUri,
} from './magnet';

test('generateInfoHash creates a 40-char lowercase hex btih', () => {
  const hash = generateInfoHash();
  assert.match(hash, /^[a-f0-9]{40}$/);

  const seededA = generateInfoHash('swarm-vault');
  const seededB = generateInfoHash('swarm-vault');
  assert.equal(seededA, seededB);
  assert.match(seededA, /^[a-f0-9]{40}$/);
});

test('buildMagnetUri and parseMagnetUri round-trip cleanly', () => {
  const hash = generateInfoHash('cipher-hq');
  const uri = buildMagnetUri({
    infoHash: hash,
    displayName: 'CipherVault HQ',
    trackers: ['wss://example.com/ws-tracker'],
    keyHint: 'aes-gcm-v1',
  });

  assert.ok(uri.startsWith(`magnet:?xt=urn:btih:${hash}`));
  const parsed = parseMagnetUri(uri);
  assert.equal(parsed.ok, true);
  if (parsed.ok && parsed.kind === 'magnet') {
    assert.equal(parsed.data.infoHash, hash);
    assert.equal(parsed.data.displayName, 'CipherVault HQ');
    assert.deepEqual(parsed.data.trackers, ['wss://example.com/ws-tracker']);
    assert.equal(parsed.data.keyHint, 'aes-gcm-v1');
  }
});

test('parseMagnetUri accepts bare 40-char infoHash and rejects invalid URIs', () => {
  const hash = generateInfoHash('bare-hash');
  const bare = parseMagnetUri(hash.toUpperCase());
  assert.equal(bare.ok, true);
  if (bare.ok && bare.kind === 'magnet') {
    assert.equal(bare.data.infoHash, hash);
  }

  const empty = parseMagnetUri('   ');
  assert.equal(empty.ok, false);

  const bad = parseMagnetUri('https://discord.gg/abc');
  assert.equal(bad.ok, false);

  const missingXt = parseMagnetUri('magnet:?dn=NoHash');
  assert.equal(missingXt.ok, false);
});

test('encodeSdpToken and decodeSdpToken round-trip trackerless SDP tokens', () => {
  const hash = generateInfoHash('direct-p2p');
  const token = encodeSdpToken({
    v: 1,
    kind: 'offer',
    infoHash: hash,
    peerId: 'peer-alpha',
    peerName: 'Alice',
    sdp: 'v=0\r\no=- 12345 2 IN IP4 127.0.0.1\r\n',
  });
  assert.ok(token.startsWith('swarm-sdp://'));

  const parsed = parseMagnetUri(token);
  assert.equal(parsed.ok, true);
  if (parsed.ok && parsed.kind === 'sdp-token') {
    assert.equal(parsed.data.kind, 'offer');
    assert.equal(parsed.data.infoHash, hash);
    assert.equal(parsed.data.peerName, 'Alice');
    assert.ok(parsed.data.sdp.includes('v=0'));
  }

  assert.equal(decodeSdpToken('swarm-sdp://invalid!@#'), null);
});

test('formatShortHash shortens long hashes cleanly', () => {
  const hash = '0123456789abcdef0123456789abcdef01234567';
  assert.equal(formatShortHash(hash), '012345…234567');
});
