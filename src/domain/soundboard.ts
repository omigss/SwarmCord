export type SoundboardClipId =
  | 'airhorn'
  | 'rimshot'
  | 'ping'
  | 'victory'
  | 'buzzer'
  | 'alert'
  | 'laser'
  | 'applause';

export interface SoundboardClip {
  id: SoundboardClipId;
  label: string;
  hotkey: string;
  durationMs: number;
  accent: string;
}

export const SOUNDBOARD_COOLDOWN_MS = 700;

export const SOUNDBOARD_CLIPS: SoundboardClip[] = [
  { id: 'airhorn', label: 'Airhorn', hotkey: '1', durationMs: 700, accent: '#F59E0B' },
  { id: 'rimshot', label: 'Rimshot', hotkey: '2', durationMs: 600, accent: '#EC4899' },
  { id: 'ping', label: 'Swarm Ping', hotkey: '3', durationMs: 420, accent: '#4F6DF5' },
  { id: 'victory', label: 'Level Up', hotkey: '4', durationMs: 780, accent: '#10B981' },
  { id: 'buzzer', label: 'Buzzer', hotkey: '5', durationMs: 520, accent: '#EF4444' },
  { id: 'alert', label: 'Klaxon', hotkey: '6', durationMs: 620, accent: '#F97316' },
  { id: 'laser', label: 'Synth Zap', hotkey: '7', durationMs: 360, accent: '#06B6D4' },
  { id: 'applause', label: 'Applause', hotkey: '8', durationMs: 800, accent: '#8B5CF6' },
];

export function getSoundboardClipById(clipId: string): SoundboardClip | undefined {
  return SOUNDBOARD_CLIPS.find((clip) => clip.id === clipId);
}

export function canTriggerSoundboard(params: {
  isConnectedToChannel: boolean;
  canSpeak: boolean;
  lastTriggeredAt: number;
  now: number;
  cooldownMs?: number;
}): { ok: boolean; reason?: string } {
  if (!params.isConnectedToChannel) {
    return { ok: false, reason: 'Join the voice channel first.' };
  }
  if (!params.canSpeak) {
    return { ok: false, reason: 'Speak permission is required to trigger the soundboard.' };
  }
  const cooldown = params.cooldownMs ?? SOUNDBOARD_COOLDOWN_MS;
  if (params.now - params.lastTriggeredAt < cooldown) {
    return { ok: false, reason: 'Cooldown active.' };
  }
  return { ok: true };
}

export function shouldPlayRemoteSoundboard(params: {
  activeVoiceChannelId: string | null;
  eventChannelId: string;
  senderPeerId: string;
  localPeerId: string;
  isDeafened: boolean;
}): boolean {
  if (!params.activeVoiceChannelId) return false;
  if (params.activeVoiceChannelId !== params.eventChannelId) return false;
  if (params.senderPeerId === params.localPeerId) return false;
  if (params.isDeafened) return false;
  return true;
}
