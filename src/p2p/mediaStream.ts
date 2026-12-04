import type { SoundboardClipId } from '../domain/soundboard';

export interface MicrophoneResult {
  stream: MediaStream;
  isSynthetic: boolean;
  notice?: string;
}

export interface VoiceAudioMixer {
  outputStream: MediaStream;
  setMicMuted: (muted: boolean) => void;
  triggerSoundboardClip: (clipId: SoundboardClipId, playLocally: boolean) => void;
  destroy: () => void;
}

export interface ScreenShareResult {
  stream: MediaStream;
  isCanvasDemo: boolean;
  cleanup?: () => void;
}

export function createSilentAudioStream(): MediaStream {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const dest = ctx.createMediaStreamDestination();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    gain.gain.value = 0;
    osc.connect(gain);
    gain.connect(dest);
    osc.start();
    return dest.stream;
  } catch {
    return new MediaStream();
  }
}

export async function acquireMicrophoneStream(): Promise<MicrophoneResult> {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    return {
      stream: createSilentAudioStream(),
      isSynthetic: true,
      notice:
        'Microphone API unavailable in this browser context; connected in listen-only carrier mode.',
    };
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });
    return { stream, isSynthetic: false };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Microphone permission denied';
    return {
      stream: createSilentAudioStream(),
      isSynthetic: true,
      notice: `Microphone unavailable (${message}); joined voice channel with muted carrier.`,
    };
  }
}

export function synthesizeSoundboardClip(
  ctx: AudioContext,
  destination: AudioNode,
  clipId: SoundboardClipId
): void {
  const now = ctx.currentTime;
  const master = ctx.createGain();
  master.gain.setValueAtTime(0.28, now);
  master.connect(destination);

  const playTone = (
    type: OscillatorType,
    startFreq: number,
    endFreq: number,
    startOffset: number,
    duration: number,
    volume = 0.5
  ) => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, now + startOffset);
    if (endFreq !== startFreq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + startOffset + duration);
    }
    g.gain.setValueAtTime(volume, now + startOffset);
    g.gain.exponentialRampToValueAtTime(0.001, now + startOffset + duration);
    osc.connect(g);
    g.connect(master);
    osc.start(now + startOffset);
    osc.stop(now + startOffset + duration + 0.02);
  };

  const playNoise = (startOffset: number, duration: number, filterFreq: number, volume = 0.35) => {
    const bufferSize = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, now + startOffset);
    const g = ctx.createGain();
    g.gain.setValueAtTime(volume, now + startOffset);
    g.gain.exponentialRampToValueAtTime(0.001, now + startOffset + duration);
    noise.connect(filter);
    filter.connect(g);
    g.connect(master);
    noise.start(now + startOffset);
  };

  switch (clipId) {
    case 'airhorn':
      playTone('sawtooth', 440, 425, 0, 0.14, 0.4);
      playTone('sawtooth', 554, 540, 0, 0.14, 0.35);
      playTone('sawtooth', 440, 415, 0.17, 0.48, 0.45);
      playTone('sawtooth', 554, 530, 0.17, 0.48, 0.38);
      break;
    case 'rimshot':
      playTone('triangle', 180, 95, 0, 0.11, 0.55);
      playTone('triangle', 165, 85, 0.14, 0.11, 0.55);
      playNoise(0.28, 0.3, 3200, 0.45);
      break;
    case 'ping':
      playTone('sine', 880, 880, 0, 0.16, 0.5);
      playTone('sine', 1320, 1320, 0.09, 0.28, 0.4);
      break;
    case 'victory':
      playTone('triangle', 523.25, 523.25, 0, 0.14, 0.45);
      playTone('triangle', 659.25, 659.25, 0.13, 0.14, 0.45);
      playTone('triangle', 783.99, 783.99, 0.26, 0.16, 0.48);
      playTone('triangle', 1046.5, 1046.5, 0.4, 0.35, 0.55);
      break;
    case 'buzzer':
      playTone('sawtooth', 145, 132, 0, 0.48, 0.45);
      playTone('square', 152, 138, 0, 0.48, 0.28);
      break;
    case 'alert':
      playTone('square', 740, 620, 0, 0.18, 0.35);
      playTone('square', 740, 620, 0.22, 0.18, 0.35);
      playTone('square', 740, 620, 0.44, 0.18, 0.35);
      break;
    case 'laser':
      playTone('sawtooth', 1200, 140, 0, 0.32, 0.45);
      break;
    case 'applause':
      for (let i = 0; i < 6; i++) {
        playNoise(i * 0.1, 0.14, 1800 + (i % 3) * 450, 0.28);
      }
      break;
  }
}

export function playSoundboardClipToSpeakers(clipId: SoundboardClipId): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    synthesizeSoundboardClip(ctx, ctx.destination, clipId);
    window.setTimeout(() => {
      ctx.close().catch(() => {});
    }, 1100);
  } catch {
    // Ignore in restricted audio contexts
  }
}

/**
 * Combines the local microphone MediaStream and synthesized Soundboard clips
 * into a single outgoing WebRTC MediaStream so all peers hear soundboard audio
 * directly in the voice channel mesh.
 */
export function createVoiceAudioMixer(micStream: MediaStream): VoiceAudioMixer {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const dest = ctx.createMediaStreamDestination();
    const micGain = ctx.createGain();
    micGain.gain.value = 1;
    micGain.connect(dest);

    if (micStream.getAudioTracks().length > 0) {
      const micSource = ctx.createMediaStreamSource(micStream);
      micSource.connect(micGain);
    }

    return {
      outputStream: dest.stream,
      setMicMuted: (muted: boolean) => {
        micGain.gain.value = muted ? 0 : 1;
        micStream.getAudioTracks().forEach((t) => {
          t.enabled = !muted;
        });
      },
      triggerSoundboardClip: (clipId: SoundboardClipId, playLocally: boolean) => {
        if (ctx.state === 'suspended') {
          ctx.resume().catch(() => {});
        }
        // Broadcast into outgoing WebRTC voice track
        synthesizeSoundboardClip(ctx, dest, clipId);
        // Play locally through speakers unless deafened
        if (playLocally) {
          synthesizeSoundboardClip(ctx, ctx.destination, clipId);
        }
      },
      destroy: () => {
        micStream.getTracks().forEach((t) => t.stop());
        dest.stream.getTracks().forEach((t) => t.stop());
        if (ctx.state !== 'closed') {
          ctx.close().catch(() => {});
        }
      },
    };
  } catch {
    return {
      outputStream: micStream,
      setMicMuted: (muted: boolean) => {
        micStream.getAudioTracks().forEach((t) => {
          t.enabled = !muted;
        });
      },
      triggerSoundboardClip: (clipId: SoundboardClipId, playLocally: boolean) => {
        if (playLocally) {
          playSoundboardClipToSpeakers(clipId);
        }
      },
      destroy: () => {
        micStream.getTracks().forEach((t) => t.stop());
      },
    };
  }
}

export function createAudioActivityMonitor(
  stream: MediaStream,
  onSpeakingChange: (speaking: boolean) => void
): () => void {
  const audioTracks = stream.getAudioTracks();
  if (audioTracks.length === 0) return () => {};

  let stopped = false;
  let speakingState = false;
  let timerId: number | null = null;
  let ctx: AudioContext | null = null;

  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ctx = new AudioCtx();
    const source = ctx.createMediaStreamSource(stream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    source.connect(analyser);
    const data = new Uint8Array(analyser.frequencyBinCount);

    timerId = window.setInterval(() => {
      if (stopped) return;
      const trackEnabled = audioTracks.some((t) => t.enabled);
      if (!trackEnabled) {
        if (speakingState) {
          speakingState = false;
          onSpeakingChange(false);
        }
        return;
      }
      analyser.getByteFrequencyData(data);
      let sum = 0;
      for (let i = 0; i < data.length; i++) {
        sum += data[i];
      }
      const avg = sum / data.length;
      const nextSpeaking = avg > 14;
      if (nextSpeaking !== speakingState) {
        speakingState = nextSpeaking;
        onSpeakingChange(nextSpeaking);
      }
    }, 120);
  } catch {
    // Ignore audio context restriction errors
  }

  return () => {
    stopped = true;
    if (timerId !== null) window.clearInterval(timerId);
    if (ctx && ctx.state !== 'closed') {
      ctx.close().catch(() => {});
    }
  };
}

export async function acquireScreenShareStream(): Promise<ScreenShareResult> {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
    throw new Error('Screen capture API is not available in this browser environment.');
  }
  const stream = await navigator.mediaDevices.getDisplayMedia({
    video: {
      frameRate: { ideal: 30, max: 60 },
      width: { ideal: 1920 },
      height: { ideal: 1080 },
    },
    audio: true,
  });
  return { stream, isCanvasDemo: false };
}

export function createCanvasBroadcastStream(
  peerName: string,
  serverName: string
): ScreenShareResult {
  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = 720;
  const ctx = canvas.getContext('2d');
  let frame = 0;

  const draw = () => {
    if (!ctx) return;
    frame += 1;
    ctx.fillStyle = '#0F131A';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
    ctx.lineWidth = 1;
    for (let x = 0; x < canvas.width; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, canvas.height);
      ctx.stroke();
    }
    for (let y = 0; y < canvas.height; y += 64) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(canvas.width, y);
      ctx.stroke();
    }

    const centerY = canvas.height / 2 + 40;
    ctx.fillStyle = '#4F6DF5';
    for (let i = 0; i < 32; i++) {
      const h = 24 + Math.abs(Math.sin(frame * 0.06 + i * 0.35)) * 110;
      const x = 180 + i * 28;
      ctx.fillRect(x, centerY - h / 2, 16, h);
    }

    ctx.fillStyle = '#F1F5F9';
    ctx.font = '600 32px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(`${peerName} · Live P2P Screen Feed`, 80, 120);

    ctx.fillStyle = '#94A3B8';
    ctx.font = '400 20px "JetBrains Mono", monospace';
    ctx.fillText(`Swarm: ${serverName}  ·  WebRTC Video Track  ·  1280×720`, 80, 162);

    const now = new Date().toLocaleTimeString([], { hour12: false });
    ctx.fillStyle = '#10B981';
    ctx.fillText(`STREAMING DIRECT P2P  ·  ${now}`, 80, canvas.height - 64);
  };

  draw();
  const stream = canvas.captureStream(30);
  const timerId = window.setInterval(draw, 33);
  return {
    stream,
    isCanvasDemo: true,
    cleanup: () => {
      window.clearInterval(timerId);
      stream.getTracks().forEach((t) => t.stop());
    },
  };
}

export function playAudioFeedbackChime(kind: 'join' | 'leave' | 'mute' | 'unmute'): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    const now = ctx.currentTime;

    if (kind === 'join') {
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.exponentialRampToValueAtTime(660, now + 0.11);
    } else if (kind === 'leave') {
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(320, now + 0.14);
    } else if (kind === 'mute') {
      osc.frequency.setValueAtTime(380, now);
      osc.frequency.exponentialRampToValueAtTime(280, now + 0.08);
    } else {
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(480, now + 0.08);
    }

    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.17);
    window.setTimeout(() => {
      ctx.close().catch(() => {});
    }, 250);
  } catch {
    // Ignore audio feedback failure in headless contexts
  }
}
