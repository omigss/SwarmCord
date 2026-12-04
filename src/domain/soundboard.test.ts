import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SOUNDBOARD_CLIPS,
  canTriggerSoundboard,
  getSoundboardClipById,
  shouldPlayRemoteSoundboard,
} from './soundboard';

test('SOUNDBOARD_CLIPS exposes valid clip definitions with unique IDs', () => {
  assert.ok(SOUNDBOARD_CLIPS.length >= 6);
  const ids = new Set(SOUNDBOARD_CLIPS.map((c) => c.id));
  assert.equal(ids.size, SOUNDBOARD_CLIPS.length);
  assert.equal(getSoundboardClipById('airhorn')?.label, 'Airhorn');
  assert.equal(getSoundboardClipById('nonexistent'), undefined);
});

test('canTriggerSoundboard enforces voice connection, speak permission, and cooldown', () => {
  assert.deepEqual(
    canTriggerSoundboard({
      isConnectedToChannel: false,
      canSpeak: true,
      lastTriggeredAt: 0,
      now: 2000,
    }),
    { ok: false, reason: 'Join the voice channel first.' }
  );

  assert.deepEqual(
    canTriggerSoundboard({
      isConnectedToChannel: true,
      canSpeak: false,
      lastTriggeredAt: 0,
      now: 2000,
    }),
    { ok: false, reason: 'Speak permission is required to trigger the soundboard.' }
  );

  assert.deepEqual(
    canTriggerSoundboard({
      isConnectedToChannel: true,
      canSpeak: true,
      lastTriggeredAt: 1500,
      now: 1800,
    }),
    { ok: false, reason: 'Cooldown active.' }
  );

  assert.deepEqual(
    canTriggerSoundboard({
      isConnectedToChannel: true,
      canSpeak: true,
      lastTriggeredAt: 1000,
      now: 2000,
    }),
    { ok: true }
  );
});

test('shouldPlayRemoteSoundboard respects channel match, sender echo, and deafen state', () => {
  assert.equal(
    shouldPlayRemoteSoundboard({
      activeVoiceChannelId: 'ch-lounge',
      eventChannelId: 'ch-lounge',
      senderPeerId: 'peer-2',
      localPeerId: 'peer-1',
      isDeafened: false,
    }),
    true
  );

  assert.equal(
    shouldPlayRemoteSoundboard({
      activeVoiceChannelId: 'ch-lounge',
      eventChannelId: 'ch-war-room',
      senderPeerId: 'peer-2',
      localPeerId: 'peer-1',
      isDeafened: false,
    }),
    false
  );

  assert.equal(
    shouldPlayRemoteSoundboard({
      activeVoiceChannelId: 'ch-lounge',
      eventChannelId: 'ch-lounge',
      senderPeerId: 'peer-1',
      localPeerId: 'peer-1',
      isDeafened: false,
    }),
    false
  );

  assert.equal(
    shouldPlayRemoteSoundboard({
      activeVoiceChannelId: 'ch-lounge',
      eventChannelId: 'ch-lounge',
      senderPeerId: 'peer-2',
      localPeerId: 'peer-1',
      isDeafened: true,
    }),
    false
  );
});
