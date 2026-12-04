export function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const DOODLE_PALETTES = [
  { bg: '#1B2236', stroke: '#7D95FF', accent: '#4F6DF5' },
  { bg: '#172926', stroke: '#34D399', accent: '#10B981' },
  { bg: '#2A1F2D', stroke: '#F472B6', accent: '#EC4899' },
  { bg: '#2B2218', stroke: '#FBBF24', accent: '#F59E0B' },
  { bg: '#162833', stroke: '#38BDF8', accent: '#06B6D4' },
  { bg: '#231D34', stroke: '#A78BFA', accent: '#8B5CF6' },
];

export interface DrawnAvatarSpec {
  bg: string;
  stroke: string;
  accent: string;
  headShape: 'round' | 'squircle' | 'cat' | 'bot';
  mouthShape: 'smile' | 'grin' | 'wave' | 'cat';
  accessory: 'none' | 'headphones' | 'antenna' | 'visor';
}

export function getDrawnAvatarSpec(seed: string): DrawnAvatarSpec {
  const hash = hashSeed(seed || 'swarm');
  const palette = DOODLE_PALETTES[hash % DOODLE_PALETTES.length];
  const headShapes: DrawnAvatarSpec['headShape'][] = ['round', 'squircle', 'cat', 'bot'];
  const mouthShapes: DrawnAvatarSpec['mouthShape'][] = ['smile', 'grin', 'wave', 'cat'];
  const accessories: DrawnAvatarSpec['accessory'][] = ['none', 'headphones', 'antenna', 'visor'];

  return {
    ...palette,
    headShape: headShapes[(hash >>> 3) % headShapes.length],
    mouthShape: mouthShapes[(hash >>> 5) % mouthShapes.length],
    accessory: accessories[(hash >>> 7) % accessories.length],
  };
}

export function validateProfileName(raw: string): { ok: boolean; value?: string; error?: string } {
  const clean = raw.trim();
  if (clean.length < 2) {
    return { ok: false, error: 'Profile name must be at least 2 characters.' };
  }
  if (clean.length > 32) {
    return { ok: false, error: 'Profile name must be 32 characters or fewer.' };
  }
  return { ok: true, value: clean };
}

export interface BannerPreset {
  id: string;
  label: string;
  value: string;
}

export const BANNER_PRESETS: BannerPreset[] = [
  {
    id: 'cobalt-mesh',
    label: 'Cobalt',
    value: 'linear-gradient(135deg, #1E293B 0%, #312E81 52%, #4F6DF5 100%)',
  },
  {
    id: 'emerald-aurora',
    label: 'Aurora',
    value: 'linear-gradient(135deg, #0F172A 0%, #064E3B 55%, #10B981 100%)',
  },
  {
    id: 'crimson-dusk',
    label: 'Crimson',
    value: 'linear-gradient(135deg, #1F121D 0%, #7F1D1D 52%, #E11D48 100%)',
  },
  {
    id: 'solar-violet',
    label: 'Violet',
    value: 'linear-gradient(135deg, #1A1426 0%, #581C87 55%, #8B5CF6 100%)',
  },
  {
    id: 'cyan-trench',
    label: 'Cyan',
    value: 'linear-gradient(135deg, #0B1924 0%, #155E75 55%, #06B6D4 100%)',
  },
  {
    id: 'amber-forge',
    label: 'Amber',
    value: 'linear-gradient(135deg, #1F1812 0%, #78350F 55%, #F59E0B 100%)',
  },
];

export function validateBannerValue(raw?: string): string | undefined {
  if (!raw || typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 200000) return undefined;

  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) {
    return trimmed;
  }
  if (/^linear-gradient\([^;{}<>]+\)$/i.test(trimmed) && trimmed.length <= 300) {
    return trimmed;
  }
  if (/^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
    return trimmed;
  }
  if (/^\/src\/assets\/[a-zA-Z0-9_.\-/]+$/.test(trimmed) && trimmed.length <= 512) {
    return trimmed;
  }
  return undefined;
}

export function isImageBanner(banner?: string): boolean {
  const valid = validateBannerValue(banner);
  if (!valid) return false;
  return valid.startsWith('data:image/') || valid.startsWith('/src/assets/');
}

