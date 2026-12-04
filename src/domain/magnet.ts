export interface MagnetPayload {
  infoHash: string;
  displayName: string;
  trackers: string[];
  keyHint?: string;
}

export type MagnetParseResult =
  | { ok: true; kind: 'magnet'; data: MagnetPayload }
  | { ok: true; kind: 'sdp-token'; data: SdpTokenPayload }
  | { ok: false; error: string };

export interface SdpTokenPayload {
  v: 1;
  kind: 'offer' | 'answer';
  infoHash: string;
  peerId: string;
  peerName: string;
  sdp: string;
}

const INFO_HASH_REGEX = /^[a-fA-F0-9]{40}$/;

/**
 * Generates a 40-character hexadecimal BitTorrent-compatible infoHash (btih).
 * Uses Web Crypto random bytes when available, with deterministic fallback if seeded.
 */
export function generateInfoHash(seed?: string): string {
  if (seed && seed.length > 0) {
    // Simple deterministic FNV-1a + mixing into 40 hex chars for unit-testable seeds
    let h1 = 0x811c9dc5;
    let h2 = 0x01000193;
    let h3 = 0x9e3779b9;
    let h4 = 0x85ebca6b;
    let h5 = 0xc2b2ae35;
    for (let i = 0; i < seed.length; i++) {
      const c = seed.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
      h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b) >>> 0;
      h3 = Math.imul(h3 ^ (c * 31), 0xc2b2ae35) >>> 0;
      h4 = Math.imul(h4 ^ (c << 3), 0x27d4eb2f) >>> 0;
      h5 = Math.imul(h5 ^ (c + 7), 0x165667b1) >>> 0;
    }
    return [h1, h2, h3, h4, h5].map((n) => n.toString(16).padStart(8, '0')).join('');
  }

  const bytes = new Uint8Array(20);
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function buildMagnetUri(options: {
  infoHash: string;
  displayName: string;
  trackers?: string[];
  keyHint?: string;
}): string {
  const cleanHash = options.infoHash.trim().toLowerCase();
  if (!INFO_HASH_REGEX.test(cleanHash)) {
    throw new Error('Invalid infoHash: expected 40 hexadecimal characters.');
  }

  const params: string[] = [`xt=urn:btih:${cleanHash}`];
  const cleanName = options.displayName.trim();
  if (cleanName) {
    params.push(`dn=${encodeURIComponent(cleanName)}`);
  }

  if (options.trackers) {
    for (const tracker of options.trackers) {
      const t = tracker.trim();
      if (t) {
        params.push(`tr=${encodeURIComponent(t)}`);
      }
    }
  }

  if (options.keyHint && options.keyHint.trim()) {
    params.push(`x.key=${encodeURIComponent(options.keyHint.trim())}`);
  }

  return `magnet:?${params.join('&')}`;
}

export function parseMagnetUri(rawInput: string): MagnetParseResult {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { ok: false, error: 'Paste a magnet link, 40-character infoHash, or direct SDP token.' };
  }

  if (trimmed.startsWith('swarm-sdp://')) {
    const decoded = decodeSdpToken(trimmed);
    if (!decoded) {
      return { ok: false, error: 'Invalid or corrupted direct SDP magnet token.' };
    }
    return { ok: true, kind: 'sdp-token', data: decoded };
  }

  // Allow bare 40-char hex infoHash
  if (INFO_HASH_REGEX.test(trimmed)) {
    return {
      ok: true,
      kind: 'magnet',
      data: {
        infoHash: trimmed.toLowerCase(),
        displayName: `Swarm ${trimmed.slice(0, 8)}`,
        trackers: [],
      },
    };
  }

  if (!trimmed.toLowerCase().startsWith('magnet:?')) {
    return {
      ok: false,
      error: 'Link must begin with "magnet:?", "swarm-sdp://", or be a 40-char hex infoHash.',
    };
  }

  const query = trimmed.slice('magnet:?'.length);
  const pairs = query.split('&');
  let infoHash = '';
  let displayName = '';
  const trackers: string[] = [];
  let keyHint: string | undefined;

  for (const pair of pairs) {
    const eqIndex = pair.indexOf('=');
    if (eqIndex === -1) continue;
    const key = pair.slice(0, eqIndex).toLowerCase();
    const rawVal = pair.slice(eqIndex + 1);
    let val = rawVal;
    try {
      val = decodeURIComponent(rawVal.replace(/\+/g, ' '));
    } catch {
      val = rawVal;
    }

    if (key === 'xt' && val.toLowerCase().startsWith('urn:btih:')) {
      const candidate = val.slice('urn:btih:'.length).trim();
      if (INFO_HASH_REGEX.test(candidate)) {
        infoHash = candidate.toLowerCase();
      }
    } else if (key === 'dn') {
      displayName = val.trim();
    } else if (key === 'tr' && val.trim()) {
      trackers.push(val.trim());
    } else if (key === 'x.key' && val.trim()) {
      keyHint = val.trim();
    }
  }

  if (!infoHash) {
    return {
      ok: false,
      error: 'Magnet link is missing a valid 40-char xt=urn:btih:<hash> parameter.',
    };
  }

  return {
    ok: true,
    kind: 'magnet',
    data: {
      infoHash,
      displayName: displayName || `Swarm ${infoHash.slice(0, 8)}`,
      trackers,
      keyHint,
    },
  };
}

function toBase64Url(input: string): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(input, 'utf8')
      .toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
  }
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(encoded: string): string {
  const padded = encoded.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((encoded.length + 3) % 4);
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(padded, 'base64').toString('utf8');
  }
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function encodeSdpToken(payload: SdpTokenPayload): string {
  const json = JSON.stringify(payload);
  return `swarm-sdp://${toBase64Url(json)}`;
}

export function decodeSdpToken(token: string): SdpTokenPayload | null {
  try {
    const clean = token.trim();
    if (!clean.startsWith('swarm-sdp://')) return null;
    const encoded = clean.slice('swarm-sdp://'.length);
    const parsed = JSON.parse(fromBase64Url(encoded)) as Partial<SdpTokenPayload>;
    if (
      parsed.v !== 1 ||
      (parsed.kind !== 'offer' && parsed.kind !== 'answer') ||
      typeof parsed.infoHash !== 'string' ||
      !INFO_HASH_REGEX.test(parsed.infoHash) ||
      typeof parsed.peerId !== 'string' ||
      typeof parsed.sdp !== 'string'
    ) {
      return null;
    }
    return {
      v: 1,
      kind: parsed.kind,
      infoHash: parsed.infoHash.toLowerCase(),
      peerId: parsed.peerId,
      peerName: typeof parsed.peerName === 'string' && parsed.peerName ? parsed.peerName : 'Peer',
      sdp: parsed.sdp,
    };
  } catch {
    return null;
  }
}

export function formatShortHash(infoHash: string): string {
  const clean = infoHash.trim().toLowerCase();
  if (clean.length <= 12) return clean;
  return `${clean.slice(0, 6)}…${clean.slice(-6)}`;
}
