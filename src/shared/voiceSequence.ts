export type VoicePhase =
  | 'idle'
  | 'connecting'
  | 'listening'
  | 'transcribing'
  | 'thinking'
  | 'result'
  | 'error';

export type VoiceErrorCode =
  | 'permission-denied'
  | 'no-microphone'
  | 'unsupported-audio'
  | 'no-speech'
  | 'network'
  | 'transcription-failed'
  | 'ai-failed'
  | 'aborted'
  | 'unknown';

export interface VoicePhaseMeta {
  label: string;
  sublabel: string;
  isActive: boolean;
  showStage: boolean;
  accentHex: string;
}

export interface VoiceStepItem {
  id: 'capture' | 'transcribe' | 'analyze';
  label: string;
  status: 'pending' | 'active' | 'done' | 'error';
}

export function getVoicePhaseMeta(phase: VoicePhase): VoicePhaseMeta {
  switch (phase) {
    case 'connecting':
      return {
        label: 'Starting local voice…',
        sublabel: 'Initializing on-device tinyasr WASM',
        isActive: true,
        showStage: true,
        accentHex: '#0071E3',
      };
    case 'listening':
      return {
        label: 'Listening locally…',
        sublabel: 'Audio stays inside your browser tab',
        isActive: true,
        showStage: true,
        accentHex: '#0071E3',
      };
    case 'transcribing':
      return {
        label: 'Transcribing on-device…',
        sublabel: 'Running tinyasr in a Web Worker',
        isActive: true,
        showStage: true,
        accentHex: '#2563EB',
      };
    case 'thinking':
      return {
        label: 'Analyzing snapshots…',
        sublabel: 'Checking verified npm & OSV data',
        isActive: true,
        showStage: true,
        accentHex: '#0EA5E9',
      };
    case 'result':
      return {
        label: 'Answer ready',
        sublabel: 'Grounded in scanned dependencies',
        isActive: false,
        showStage: false,
        accentHex: '#248A3D',
      };
    case 'error':
      return {
        label: 'Dictation paused',
        sublabel: 'Try speaking again or type below',
        isActive: false,
        showStage: true,
        accentHex: '#D70015',
      };
    default:
      return {
        label: 'Ready',
        sublabel: 'Ask with text or live dictation',
        isActive: false,
        showStage: false,
        accentHex: '#0071E3',
      };
  }
}

export function formatVoiceDuration(ms: number): string {
  const safeMs = Math.max(0, Math.floor(Number.isFinite(ms) ? ms : 0));
  const totalSeconds = Math.floor(safeMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

export function mergeTranscript(finalText: string, interimText: string): string {
  const f = String(finalText || '').replace(/\s+/g, ' ').trim();
  const i = String(interimText || '').replace(/\s+/g, ' ').trim();
  if (!f) return i;
  if (!i) return f;
  // Avoid repeating trailing words when SpeechRecognition overlaps interim with final
  const fLower = f.toLowerCase();
  const iLower = i.toLowerCase();
  if (fLower.endsWith(iLower)) return f;
  return `${f} ${i}`;
}

export function canAutoSubmitTranscript(text: string): boolean {
  const cleaned = String(text || '').replace(/\s+/g, ' ').trim();
  return cleaned.length >= 3;
}

export function getVoiceErrorMessage(code: VoiceErrorCode, detail?: string): string {
  const custom = detail?.trim();
  switch (code) {
    case 'permission-denied':
      return 'Microphone permission was denied. Allow mic access in your browser settings, then try again.';
    case 'no-microphone':
      return 'No microphone was detected on this device. Connect a mic or type your question instead.';
    case 'unsupported-audio':
      return 'On-device speech-to-text (tinyasr) needs WebAssembly, Web Workers, and DecompressionStream. Try Chrome, Edge, or Safari, or type your question below.';
    case 'no-speech':
      return 'No speech was detected. Try speaking a bit closer to your microphone.';
    case 'network':
      return 'Failed to load local tinyasr model assets. Run `npm run tinyasr:download` or check your network connection.';
    case 'transcription-failed':
      return custom || 'Unable to capture live speech right now.';
    case 'ai-failed':
      return custom || 'Unable to reach next-depwatcher AI right now.';
    case 'aborted':
      return 'Dictation was cancelled.';
    default:
      return custom || 'Could not start live dictation. Try again or type your question.';
  }
}

export function getProcessingStepStates(
  phase: VoicePhase,
  failedStage?: 'capture' | 'transcribe' | 'analyze'
): VoiceStepItem[] {
  const capture: VoiceStepItem = { id: 'capture', label: 'Voice capture', status: 'pending' };
  const transcribe: VoiceStepItem = { id: 'transcribe', label: 'Live transcript', status: 'pending' };
  const analyze: VoiceStepItem = { id: 'analyze', label: 'AI analysis', status: 'pending' };

  switch (phase) {
    case 'connecting':
      capture.status = 'active';
      break;
    case 'listening':
      capture.status = 'active';
      transcribe.status = 'active';
      break;
    case 'transcribing':
      capture.status = 'done';
      transcribe.status = 'active';
      break;
    case 'thinking':
      capture.status = 'done';
      transcribe.status = 'done';
      analyze.status = 'active';
      break;
    case 'result':
      capture.status = 'done';
      transcribe.status = 'done';
      analyze.status = 'done';
      break;
    case 'error':
      if (failedStage === 'transcribe') {
        capture.status = 'done';
        transcribe.status = 'error';
      } else if (failedStage === 'analyze') {
        capture.status = 'done';
        transcribe.status = 'done';
        analyze.status = 'error';
      } else {
        capture.status = 'error';
      }
      break;
    default:
      break;
  }

  return [capture, transcribe, analyze];
}

/**
 * Pure audio level mapper converting FFT byte bins (0..255) into a symmetrical,
 * normalized bar array (0.06..1.0) suitable for smooth 60fps canvas rendering.
 */
export function computeWaveBarLevels(
  bins: ArrayLike<number> | null,
  barCount: number,
  timeSec: number,
  phase: VoicePhase
): number[] {
  const count = Math.max(4, Math.floor(barCount));
  const out: number[] = new Array(count);
  const mid = (count - 1) / 2;

  for (let i = 0; i < count; i++) {
    const distFromCenter = mid > 0 ? Math.abs(i - mid) / mid : 0;
    const envelope = Math.pow(Math.max(0, 1 - distFromCenter * 0.88), 1.35);

    if (phase === 'thinking') {
      const wave = 0.5 + 0.5 * Math.sin(timeSec * 4.4 - i * 0.42);
      const harmonic = 0.5 + 0.5 * Math.cos(timeSec * 2.3 + i * 0.28);
      out[i] = clamp01(0.14 + (wave * 0.46 + harmonic * 0.22) * envelope);
      continue;
    }

    if (phase === 'transcribing') {
      const scanPos = ((timeSec * 1.15) % 1.4) - 0.2;
      const normX = count > 1 ? i / (count - 1) : 0.5;
      const scanBell = Math.exp(-Math.pow((normX - scanPos) * 5.2, 2));
      out[i] = clamp01(0.1 + scanBell * 0.65 * (0.55 + 0.45 * envelope));
      continue;
    }

    if (phase === 'connecting') {
      const breath = 0.5 + 0.5 * Math.sin(timeSec * 3.1 - distFromCenter * 3.4);
      out[i] = clamp01(0.08 + breath * 0.26 * envelope);
      continue;
    }

    if (phase === 'listening' && bins && bins.length > 0) {
      // Sample symmetrically from lower-mid voice frequencies (where speech energy lives)
      const usableBins = Math.max(1, Math.floor(bins.length * 0.62));
      const binIdx = Math.min(usableBins - 1, Math.floor(distFromCenter * usableBins));
      const raw = Number(bins[binIdx] || 0) / 255;
      const boosted = Math.pow(Math.max(0, raw), 0.78);
      const idleBreath = 0.09 + 0.06 * Math.sin(timeSec * 2.8 + i * 0.45);
      out[i] = clamp01((idleBreath + boosted * 0.92) * (0.35 + 0.65 * envelope));
      continue;
    }

    // Idle / result / error gentle resting line
    const rest = phase === 'result' ? 0.08 : 0.1 + 0.04 * Math.sin(timeSec * 2.0 + i * 0.35);
    out[i] = clamp01(rest * (0.4 + 0.6 * envelope));
  }

  return out;
}

function clamp01(n: number): number {
  if (!Number.isFinite(n)) return 0.06;
  return Math.max(0.06, Math.min(1, n));
}
