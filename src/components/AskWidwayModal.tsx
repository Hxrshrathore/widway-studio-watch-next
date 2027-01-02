import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { EASE_APPLE } from '../lib/motion';
import {
  AlertCircle,
  ArrowRight,
  Check,
  EyeOff,
  GitPullRequest,
  Loader2,
  Mic,
  Scale,
  Search,
  ShieldAlert,
  Sparkles,
  Square,
  Upload,
  X,
} from 'lucide-react';
import {
  decodeAudioFileTo16kMono,
  isTinyAsrReady,
  isTinyAsrSupported,
  loadTinyAsr,
  transcribeWithTinyAsr,
} from '../lib/tinyasrClient';
import {
  TINYASR_SUPPORTED_LANGS,
  TINYASR_TARGET_SAMPLE_RATE,
  computeRmsEnergy,
  concatFloat32Chunks,
  resampleLinearTo16k,
  resolveTinyAsrLang,
} from '../shared/tinyasr';
import type { AIAskResult, DependencyNode, ScanSnapshot } from '../shared/types';
import {
  canAutoSubmitTranscript,
  formatVoiceDuration,
  getProcessingStepStates,
  getVoiceErrorMessage,
  getVoicePhaseMeta,
  type VoiceErrorCode,
  type VoicePhase,
} from '../shared/voiceSequence';
import { SEVERITY_HEX } from '../utils/format';
import { VoiceWaveVisualizer } from './VoiceWaveVisualizer';

interface AskWidwayModalProps {
  open: boolean;
  onClose: () => void;
  snapshots: ScanSnapshot[];
  activeSnapshot: ScanSnapshot;
  onSelectNode: (node: DependencyNode, snapshotId: string) => void;
  onNavigateView: (view: 'overview' | 'graph' | 'findings' | 'compare' | 'hub') => void;
  getAuthHeaders?: () => Promise<Record<string, string>>;
}

const STARTER_QUESTIONS = [
  { text: 'Which packages carry the highest risk right now?', Icon: ShieldAlert, color: '#D70015' },
  { text: 'Are there any hidden or phantom dependencies?', Icon: EyeOff, color: '#C93400' },
  { text: 'Which upgrades are safe without breaking changes?', Icon: GitPullRequest, color: '#0071E3' },
  { text: 'Any copyleft or risky licenses across my snapshots?', Icon: Scale, color: '#9A6700' },
];

const SILENCE_AUTO_STOP_MS = 1750;
const SPEECH_RMS_THRESHOLD = 0.018;
const MAX_RECORDING_MS = 60000;

async function resampleChunksTo16kMono(
  chunks: Float32Array[],
  sourceSampleRate: number
): Promise<Float32Array> {
  const merged = concatFloat32Chunks(chunks);
  if (merged.length === 0) return new Float32Array(0);
  if (Math.abs(sourceSampleRate - TINYASR_TARGET_SAMPLE_RATE) < 1) {
    return merged;
  }
  if (typeof OfflineAudioContext !== 'undefined') {
    try {
      const durationSec = merged.length / sourceSampleRate;
      const targetLength = Math.max(1, Math.ceil(durationSec * TINYASR_TARGET_SAMPLE_RATE));
      const off = new OfflineAudioContext(1, targetLength, TINYASR_TARGET_SAMPLE_RATE);
      const buffer = off.createBuffer(1, merged.length, sourceSampleRate);
      buffer.copyToChannel(merged as Float32Array<ArrayBuffer>, 0);
      const src = off.createBufferSource();
      src.buffer = buffer;
      src.connect(off.destination);
      src.start();
      const rendered = await off.startRendering();
      return rendered.getChannelData(0).slice();
    } catch {
      // Fall back to pure linear resampler below
    }
  }
  return resampleLinearTo16k(merged, sourceSampleRate, TINYASR_TARGET_SAMPLE_RATE);
}

export const AskWidwayModal: React.FC<AskWidwayModalProps> = ({
  open,
  onClose,
  snapshots,
  activeSnapshot,
  onSelectNode,
  onNavigateView,
  getAuthHeaders,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const audioFileInputRef = useRef<HTMLInputElement | null>(null);

  // Query & result state
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AIAskResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [usedVoiceFlow, setUsedVoiceFlow] = useState(false);

  // On-device tinyasr dictation state
  const [voicePhase, setVoicePhase] = useState<VoicePhase>('idle');
  const [failedStage, setFailedStage] = useState<'capture' | 'transcribe' | 'analyze' | undefined>(
    undefined
  );
  const [elapsedMs, setElapsedMs] = useState(0);
  const [voiceErrorMsg, setVoiceErrorMsg] = useState<string | null>(null);
  const [voiceStatusDetail, setVoiceStatusDetail] = useState<string | null>(null);
  const [transcriptText, setTranscriptText] = useState('');
  const [transcribeMeta, setTranscribeMeta] = useState<string | null>(null);
  const [autoSend, setAutoSend] = useState(true);
  const [language, setLanguage] = useState<string>(() => {
    if (typeof navigator !== 'undefined' && navigator.language) {
      return resolveTinyAsrLang(navigator.language);
    }
    return 'en';
  });

  // Live Web Audio API refs (updated at 60fps without React re-renders)
  const analyserRef = useRef<AnalyserNode | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const silentGainRef = useRef<GainNode | null>(null);
  const pcmChunksRef = useRef<Float32Array[]>([]);
  const sampleRateRef = useRef<number>(48_000);
  const hasSpokenRef = useRef(false);
  const lastSpeechAtRef = useRef(0);
  const sessionIdRef = useRef(0);
  const timerIntervalRef = useRef<number | null>(null);
  const maxDurationTimeoutRef = useRef<number | null>(null);
  const autoSendRef = useRef(autoSend);
  const voicePhaseRef = useRef<VoicePhase>(voicePhase);
  const stopDictationRef = useRef<(submitAfterStop: boolean) => Promise<void>>(async () => {});

  useEffect(() => {
    autoSendRef.current = autoSend;
  }, [autoSend]);

  useEffect(() => {
    voicePhaseRef.current = voicePhase;
  }, [voicePhase]);

  const clearTimers = useCallback(() => {
    if (timerIntervalRef.current !== null) {
      window.clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    if (maxDurationTimeoutRef.current !== null) {
      window.clearTimeout(maxDurationTimeoutRef.current);
      maxDurationTimeoutRef.current = null;
    }
  }, []);

  const releaseAudioMonitor = useCallback(() => {
    clearTimers();

    if (processorRef.current) {
      try {
        processorRef.current.onaudioprocess = null;
        processorRef.current.disconnect();
      } catch {
        // ignore disconnect errors
      }
      processorRef.current = null;
    }

    if (silentGainRef.current) {
      try {
        silentGainRef.current.disconnect();
      } catch {
        // ignore disconnect errors
      }
      silentGainRef.current = null;
    }

    if (mediaStreamRef.current) {
      for (const track of mediaStreamRef.current.getTracks()) {
        track.stop();
      }
      mediaStreamRef.current = null;
    }

    analyserRef.current = null;

    if (audioContextRef.current) {
      const ctx = audioContextRef.current;
      audioContextRef.current = null;
      ctx.close().catch(() => {});
    }
  }, [clearTimers]);

  const cancelVoiceSession = useCallback(
    (resetToIdle = true) => {
      sessionIdRef.current += 1;
      releaseAudioMonitor();
      pcmChunksRef.current = [];
      hasSpokenRef.current = false;
      if (resetToIdle) {
        setVoicePhase('idle');
        setFailedStage(undefined);
        setVoiceErrorMsg(null);
        setVoiceStatusDetail(null);
        setTranscriptText('');
        setTranscribeMeta(null);
        setElapsedMs(0);
      }
    },
    [releaseAudioMonitor]
  );

  // Clean up on open/close
  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 40);
    } else {
      cancelVoiceSession(true);
      setError(null);
      setLoading(false);
    }
  }, [open, cancelVoiceSession]);

  // Ensure teardown on unmount
  useEffect(() => {
    return () => {
      sessionIdRef.current += 1;
      releaseAudioMonitor();
    };
  }, [releaseAudioMonitor]);

  // Escape stops active dictation first, then closes modal
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (voicePhase === 'connecting' || voicePhase === 'listening') {
          cancelVoiceSession(true);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose, voicePhase, cancelVoiceSession]);

  const quickMatches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q || q.includes(' ') || q.length < 2) return [];
    return activeSnapshot.nodes
      .filter((n) => n.name.toLowerCase().includes(q) || n.license.toLowerCase().includes(q))
      .sort((a, b) => b.risk.finalScore - a.risk.finalScore)
      .slice(0, 5);
  }, [query, activeSnapshot]);

  const runAsk = useCallback(
    async (promptText: string, fromVoice = false) => {
      const trimmed = promptText.trim();
      if (!trimmed) return;
      const mySession = sessionIdRef.current;

      setQuery(trimmed);
      setLoading(true);
      setError(null);
      setResult(null);
      setUsedVoiceFlow(fromVoice);
      setFailedStage(undefined);
      setVoiceErrorMsg(null);
      setVoicePhase('thinking');

      try {
        const authHeaders = getAuthHeaders ? await getAuthHeaders() : {};
        const res = await fetch('/api/ai/ask', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json', ...authHeaders },
          body: JSON.stringify({
            question: trimmed,
            snapshots: snapshots.slice(0, 5),
          }),
        });
        const data = await res.json();
        if (sessionIdRef.current !== mySession) return;
        if (!res.ok) {
          throw new Error(data.error || 'next-depwatcher AI query failed.');
        }
        setResult(data.result as AIAskResult);
        setVoicePhase('result');
      } catch (err) {
        if (sessionIdRef.current !== mySession) return;
        const msg = err instanceof Error ? err.message : 'Unable to reach next-depwatcher AI right now.';
        setResult(null);
        setError(msg);
        if (fromVoice) {
          setFailedStage('analyze');
          setVoiceErrorMsg(getVoiceErrorMessage('ai-failed', msg));
          setVoicePhase('error');
        } else {
          setVoicePhase('idle');
        }
      } finally {
        if (sessionIdRef.current === mySession) {
          setLoading(false);
        }
      }
    },
    [snapshots]
  );

  const runTranscription = useCallback(
    async (pcm16k: Float32Array, submitAfterStop: boolean, mySession: number) => {
      if (pcm16k.length < 1600) {
        setFailedStage('capture');
        setVoiceErrorMsg(getVoiceErrorMessage('no-speech'));
        setVoicePhase('error');
        return;
      }

      setVoicePhase('transcribing');
      setVoiceStatusDetail('Running tinyasr locally in a Web Worker…');

      try {
        if (!isTinyAsrReady()) {
          await loadTinyAsr({
            onProgress: (ev) => {
              if (sessionIdRef.current === mySession) {
                setVoiceStatusDetail(ev.message);
              }
            },
          });
        }
        if (sessionIdRef.current !== mySession) return;

        const out = await transcribeWithTinyAsr(pcm16k, language, 4);
        if (sessionIdRef.current !== mySession) return;

        const spoken = out.text.trim();
        setTranscribeMeta(`${out.durationSec.toFixed(1)}s audio in ${out.elapsedSec.toFixed(1)}s · on-device`);
        setTranscriptText(spoken);
        setVoiceStatusDetail(null);

        if (!canAutoSubmitTranscript(spoken)) {
          setFailedStage('transcribe');
          setVoiceErrorMsg(getVoiceErrorMessage('no-speech'));
          setVoicePhase('error');
          return;
        }

        setQuery(spoken);
        if (submitAfterStop) {
          void runAsk(spoken, true);
        } else {
          setVoicePhase('idle');
          setTimeout(() => inputRef.current?.focus(), 20);
        }
      } catch (err) {
        if (sessionIdRef.current !== mySession) return;
        const msg = err instanceof Error ? err.message : undefined;
        setVoiceStatusDetail(null);
        setFailedStage('transcribe');
        setVoiceErrorMsg(getVoiceErrorMessage('transcription-failed', msg));
        setVoicePhase('error');
      }
    },
    [language, runAsk]
  );

  const stopDictation = useCallback(
    async (submitAfterStop: boolean) => {
      const mySession = sessionIdRef.current;
      const chunks = pcmChunksRef.current;
      const sourceRate = sampleRateRef.current;
      pcmChunksRef.current = [];
      hasSpokenRef.current = false;
      releaseAudioMonitor();

      if (chunks.length === 0) {
        if (submitAfterStop) {
          setFailedStage('capture');
          setVoiceErrorMsg(getVoiceErrorMessage('no-speech'));
          setVoicePhase('error');
        } else {
          setVoicePhase('idle');
        }
        return;
      }

      setVoicePhase('transcribing');
      setVoiceStatusDetail('Resampling to 16 kHz mono PCM…');
      const pcm16k = await resampleChunksTo16kMono(chunks, sourceRate);
      if (sessionIdRef.current !== mySession) return;
      await runTranscription(pcm16k, submitAfterStop, mySession);
    },
    [releaseAudioMonitor, runTranscription]
  );

  useEffect(() => {
    stopDictationRef.current = stopDictation;
  }, [stopDictation]);

  const handleAudioFileSelected = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;

      cancelVoiceSession(false);
      const mySession = sessionIdRef.current;
      setError(null);
      setResult(null);
      setUsedVoiceFlow(true);
      setFailedStage(undefined);
      setVoiceErrorMsg(null);
      setTranscriptText('');
      setTranscribeMeta(null);
      setVoicePhase('transcribing');
      setVoiceStatusDetail(`Decoding ${file.name} locally…`);

      try {
        if (!isTinyAsrSupported()) {
          throw new Error(getVoiceErrorMessage('unsupported-audio'));
        }
        const pcm16k = await decodeAudioFileTo16kMono(file);
        if (sessionIdRef.current !== mySession) return;
        await runTranscription(pcm16k, autoSendRef.current, mySession);
      } catch (err) {
        if (sessionIdRef.current !== mySession) return;
        setVoiceStatusDetail(null);
        setFailedStage('transcribe');
        setVoiceErrorMsg(
          getVoiceErrorMessage(
            'transcription-failed',
            err instanceof Error ? err.message : undefined
          )
        );
        setVoicePhase('error');
      }
    },
    [cancelVoiceSession, runTranscription]
  );

  const startDictation = useCallback(async () => {
    cancelVoiceSession(false);
    const mySession = sessionIdRef.current;

    setError(null);
    setResult(null);
    setUsedVoiceFlow(true);
    setFailedStage(undefined);
    setVoiceErrorMsg(null);
    setVoiceStatusDetail('Requesting microphone access…');
    setTranscriptText('');
    setTranscribeMeta(null);
    setElapsedMs(0);
    setQuery('');
    pcmChunksRef.current = [];
    hasSpokenRef.current = false;
    setVoicePhase('connecting');

    if (!isTinyAsrSupported()) {
      setVoiceStatusDetail(null);
      setFailedStage('capture');
      setVoiceErrorMsg(getVoiceErrorMessage('unsupported-audio'));
      setVoicePhase('error');
      return;
    }

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      setVoiceStatusDetail(null);
      setFailedStage('capture');
      setVoiceErrorMsg(getVoiceErrorMessage('unsupported-audio'));
      setVoicePhase('error');
      return;
    }

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
    } catch (err) {
      if (sessionIdRef.current !== mySession) return;
      const name = err instanceof Error ? err.name : '';
      const code: VoiceErrorCode =
        name === 'NotAllowedError' || name === 'PermissionDeniedError'
          ? 'permission-denied'
          : name === 'NotFoundError' || name === 'DevicesNotFoundError'
            ? 'no-microphone'
            : 'unknown';
      setVoiceStatusDetail(null);
      setFailedStage('capture');
      setVoiceErrorMsg(getVoiceErrorMessage(code));
      setVoicePhase('error');
      return;
    }

    if (sessionIdRef.current !== mySession) {
      for (const t of stream.getTracks()) t.stop();
      return;
    }
    mediaStreamRef.current = stream;

    // Load tinyasr lazily on first click (and cache locally via Cache API)
    try {
      if (!isTinyAsrReady()) {
        await loadTinyAsr({
          onProgress: (ev) => {
            if (sessionIdRef.current === mySession) {
              setVoiceStatusDetail(ev.message);
            }
          },
        });
      }
    } catch (err) {
      if (sessionIdRef.current !== mySession) return;
      releaseAudioMonitor();
      setVoiceStatusDetail(null);
      setFailedStage('transcribe');
      setVoiceErrorMsg(
        getVoiceErrorMessage('network', err instanceof Error ? err.message : undefined)
      );
      setVoicePhase('error');
      return;
    }

    if (sessionIdRef.current !== mySession) {
      releaseAudioMonitor();
      return;
    }

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const audioCtx = new AudioCtx();
      audioContextRef.current = audioCtx;
      if (audioCtx.state === 'suspended') {
        await audioCtx.resume().catch(() => {});
      }
      sampleRateRef.current = audioCtx.sampleRate;

      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.78;
      source.connect(analyser);
      analyserRef.current = analyser;

      // Capture mono Float32 PCM frames locally for tinyasr (never sent to any server)
      const processor = audioCtx.createScriptProcessor(4096, 1, 1);
      const silentGain = audioCtx.createGain();
      silentGain.gain.value = 0;

      processor.onaudioprocess = (ev) => {
        if (sessionIdRef.current !== mySession || voicePhaseRef.current !== 'listening') return;
        const input = ev.inputBuffer.getChannelData(0);
        pcmChunksRef.current.push(input.slice());
        const rms = computeRmsEnergy(input);
        const now = Date.now();
        if (rms >= SPEECH_RMS_THRESHOLD) {
          hasSpokenRef.current = true;
          lastSpeechAtRef.current = now;
        } else if (
          autoSendRef.current &&
          hasSpokenRef.current &&
          now - lastSpeechAtRef.current >= SILENCE_AUTO_STOP_MS
        ) {
          void stopDictationRef.current(true);
        }
      };

      source.connect(processor);
      processor.connect(silentGain);
      silentGain.connect(audioCtx.destination);
      processorRef.current = processor;
      silentGainRef.current = silentGain;
    } catch (err) {
      releaseAudioMonitor();
      setVoiceStatusDetail(null);
      setFailedStage('capture');
      setVoiceErrorMsg(
        getVoiceErrorMessage('unknown', err instanceof Error ? err.message : undefined)
      );
      setVoicePhase('error');
      return;
    }

    setVoiceStatusDetail(null);
    setVoicePhase('listening');
    const startedAt = Date.now();
    lastSpeechAtRef.current = startedAt;
    timerIntervalRef.current = window.setInterval(() => {
      setElapsedMs(Date.now() - startedAt);
    }, 100);

    maxDurationTimeoutRef.current = window.setTimeout(() => {
      if (sessionIdRef.current === mySession) {
        void stopDictationRef.current(autoSendRef.current);
      }
    }, MAX_RECORDING_MS);
  }, [cancelVoiceSession, releaseAudioMonitor]);

  const handleMicToggle = () => {
    if (voicePhase === 'connecting' || voicePhase === 'listening') {
      void stopDictation(true);
    } else {
      void startDictation();
    }
  };

  const openMatchedPackage = (snapshotId: string, name: string) => {
    const snap = snapshots.find((s) => s.id === snapshotId) || activeSnapshot;
    const node = snap.nodes.find((n) => n.name === name);
    if (node) {
      onSelectNode(node, snap.id);
      onClose();
    }
  };

  const isListeningOrConnecting = voicePhase === 'connecting' || voicePhase === 'listening';
  const phaseMeta = getVoicePhaseMeta(voicePhase);
  const showVoiceStage = phaseMeta.showStage;
  const steps = getProcessingStepStates(voicePhase, failedStage);
  const finalWords = transcriptText ? transcriptText.split(/\s+/) : [];

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="ask-widway-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Ask next-depwatcher AI"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/25 px-3 pt-[5vh] backdrop-blur-sm sm:px-4 sm:pt-[11vh]"
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            key="ask-widway-panel"
            data-lenis-prevent
            data-voice-phase={voicePhase}
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0, transition: { duration: 0.28, ease: EASE_APPLE } }}
            exit={{ opacity: 0, scale: 0.97, y: 8, transition: { duration: 0.16, ease: [0.4, 0, 1, 1] } }}
            className={`voice-modal-shell flex max-h-[88dvh] w-full max-w-2xl flex-col overflow-hidden rounded-[22px] border border-black/[0.08] bg-white shadow-[0_28px_90px_rgba(0,0,0,0.22)] sm:rounded-[24px] ${
              phaseMeta.isActive ? 'voice-modal-shell-active' : ''
            }`}
          >
        {/* Top luminous sequence ribbon */}
        <div
          className={`h-[3px] w-full transition-opacity duration-300 ${
            phaseMeta.isActive ? 'voice-aura-bar opacity-100' : 'opacity-0'
          }`}
        />

        <input
          ref={audioFileInputRef}
          type="file"
          accept="audio/*,video/*"
          className="sr-only"
          onChange={(e) => void handleAudioFileSelected(e)}
        />

        {/* Spotlight Search / On-Device tinyasr Dictation / AI Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (isListeningOrConnecting) {
              void stopDictation(true);
            } else {
              void runAsk(query, false);
            }
          }}
          className="flex items-center gap-2 border-b border-black/[0.06] px-3.5 py-3 sm:gap-2.5 sm:px-5 sm:py-3.5"
        >
          <Sparkles className="ai-sparkle-twinkle h-4.5 w-4.5 shrink-0 text-[#0071E3]" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              if (voicePhase === 'error') {
                setVoicePhase('idle');
                setVoiceErrorMsg(null);
              }
            }}
            readOnly={isListeningOrConnecting}
            placeholder={
              isListeningOrConnecting
                ? 'Listening live… speak your question'
                : `Ask AI across ${snapshots.length} scanned ${snapshots.length === 1 ? 'project' : 'projects'} or jump to a package…`
            }
            className="min-w-0 flex-1 bg-transparent text-[15px] text-[#1D1D1F] placeholder-[#86868B] outline-none"
          />

          {/* Live Dictation Mic Button */}
          <div className="relative shrink-0">
            {isListeningOrConnecting && (
              <span
                aria-hidden="true"
                className="voice-ring-expand pointer-events-none absolute inset-0 rounded-full border-2 border-[#0071E3]/60"
              />
            )}
            <button
              type="button"
              onClick={handleMicToggle}
              disabled={voicePhase === 'transcribing' || voicePhase === 'thinking'}
              aria-label={isListeningOrConnecting ? 'Stop dictation and transcribe' : 'Start on-device dictation'}
              title={isListeningOrConnecting ? 'Stop & Transcribe' : 'On-device dictation (tinyasr WASM)'}
              className={`relative inline-flex h-8 w-8 items-center justify-center rounded-full transition-all duration-200 disabled:cursor-not-allowed disabled:opacity-45 ${
                isListeningOrConnecting
                  ? 'voice-mic-active scale-105 text-white'
                  : voicePhase === 'error'
                    ? 'border border-black/[0.08] bg-[#F5F5F7] text-[#6E6E73] hover:border-black/[0.16] hover:text-[#1D1D1F]'
                    : 'border border-black/[0.08] bg-[#F5F5F7] text-[#1D1D1F] hover:scale-105 hover:border-[#0071E3]/45 hover:bg-[#EAF3FF] hover:text-[#0071E3]'
              }`}
            >
              {isListeningOrConnecting ? (
                <Square className="h-3 w-3 fill-current" />
              ) : (
                <Mic className="h-3.5 w-3.5" />
              )}
            </button>
          </div>

          <button
            type="submit"
            disabled={loading || voicePhase === 'transcribing' || (!query.trim() && !isListeningOrConnecting)}
            className="ai-btn-pill inline-flex shrink-0 items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:text-[#6E6E73]"
          >
            {loading || voicePhase === 'transcribing' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className={`h-3 w-3 ${loading || !query.trim() ? '' : 'ai-sparkle-twinkle'}`} />
            )}
            <span>{isListeningOrConnecting ? 'Send' : 'Ask'}</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Ask next-depwatcher"
            className="shrink-0 rounded-full p-1 text-[#86868B] hover:bg-black/[0.05] hover:text-[#1D1D1F]"
          >
            <X className="h-4 w-4" />
          </button>
        </form>

        <div className="max-h-[64vh] overflow-y-auto px-5 py-4">
          {/* Wispr Flow-style Live Dictation & Processing Stage */}
          {showVoiceStage && (
            <div
              data-testid="voice-sequence-stage"
              className={`voice-stage-enter rounded-[20px] border p-4 transition-colors duration-300 ${
                voicePhase === 'error'
                  ? 'border-[#D70015]/20 bg-gradient-to-b from-[#FFF7F7] to-white'
                  : 'border-[#0071E3]/15 bg-gradient-to-b from-[#F4F9FF] via-[#F9FBFF] to-white'
              }`}
            >
              {/* Status Header */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="relative flex h-2.5 w-2.5 items-center justify-center">
                    {phaseMeta.isActive && (
                      <span
                        className="voice-ring-expand absolute inline-flex h-full w-full rounded-full opacity-75"
                        style={{ backgroundColor: phaseMeta.accentHex }}
                      />
                    )}
                    <span
                      className={`relative inline-flex h-2 w-2 rounded-full ${
                        phaseMeta.isActive ? 'voice-dot-pulse' : ''
                      }`}
                      style={{ backgroundColor: phaseMeta.accentHex }}
                    />
                  </span>
                  <div>
                    <p
                      className="text-xs font-semibold tracking-[-0.01em]"
                      style={{ color: voicePhase === 'error' ? '#A30010' : '#1D1D1F' }}
                    >
                      {phaseMeta.label}
                    </p>
                    <p className="text-[11px] text-[#6E6E73]">
                      {voiceStatusDetail || transcribeMeta || phaseMeta.sublabel}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2.5">
                  {isListeningOrConnecting && (
                    <>
                      <label className="sr-only" htmlFor="dictation-lang">
                        Dictation language
                      </label>
                      <select
                        id="dictation-lang"
                        value={language}
                        onChange={(e) => setLanguage(e.target.value)}
                        aria-label="Dictation language"
                        className="rounded-lg border border-black/[0.08] bg-white px-2 py-0.5 font-mono text-[10px] font-medium text-[#1D1D1F] outline-none hover:border-[#0071E3]/40"
                      >
                        {TINYASR_SUPPORTED_LANGS.map((l) => (
                          <option key={l.code} value={l.code}>
                            {l.label}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => setAutoSend((v) => !v)}
                        aria-pressed={autoSend}
                        className={`rounded-lg border px-2 py-0.5 text-[10px] font-medium transition-colors ${
                          autoSend
                            ? 'border-[#0071E3]/30 bg-[#0071E3]/10 text-[#0071E3]'
                            : 'border-black/[0.08] bg-white text-[#6E6E73]'
                        }`}
                      >
                        Auto-send {autoSend ? 'on' : 'off'}
                      </button>
                    </>
                  )}
                  {(isListeningOrConnecting || elapsedMs > 0) && voicePhase !== 'error' && (
                    <span className="tabular-nums font-mono text-xs font-medium text-[#0071E3]">
                      {formatVoiceDuration(elapsedMs)}
                    </span>
                  )}
                </div>
              </div>

              {/* Morphing 60fps Audio Waveform & AI Pulse Canvas */}
              <div className="mt-3 overflow-hidden rounded-2xl border border-black/[0.04] bg-white/85 px-2 py-1 shadow-[inset_0_1px_2px_rgba(0,0,0,0.03)]">
                <VoiceWaveVisualizer phase={voicePhase} analyserRef={analyserRef} />
              </div>

              {/* Local tinyasr Transcript Readout (audio never leaves the browser) */}
              {voicePhase !== 'error' && (
                <div
                  data-testid="voice-transcript-box"
                  className="mt-3 min-h-[54px] rounded-xl border border-black/[0.05] bg-white/95 px-3.5 py-2.5 text-[14px] leading-relaxed"
                >
                  {finalWords.length === 0 ? (
                    <span className="inline-flex items-center gap-2 text-[#86868B]">
                      {voicePhase === 'thinking' && query.trim() ? (
                        <span className="text-[#1D1D1F]">{query.trim()}</span>
                      ) : voicePhase === 'transcribing' ? (
                        <span>{voiceStatusDetail || 'Transcribing locally with tinyasr…'}</span>
                      ) : voicePhase === 'connecting' ? (
                        <span>{voiceStatusDetail || 'Loading on-device tinyasr model…'}</span>
                      ) : (
                        <>
                          <span>Speak now — tinyasr transcribes locally on Stop or pause</span>
                          {isListeningOrConnecting && (
                            <span className="voice-caret inline-block h-4 w-[2px] rounded-full bg-[#0071E3]" />
                          )}
                        </>
                      )}
                    </span>
                  ) : (
                    <p className="text-[#1D1D1F]">
                      {finalWords.map((word, idx) => (
                        <span
                          key={`f-${idx}-${word}`}
                          className="voice-word-in mr-1 font-medium"
                          style={{ animationDelay: `${Math.min(idx * 12, 120)}ms` }}
                        >
                          {word}
                        </span>
                      ))}
                      {isListeningOrConnecting && (
                        <span className="voice-caret ml-0.5 inline-block h-4 w-[2px] translate-y-[2px] rounded-full bg-[#0071E3]" />
                      )}
                    </p>
                  )}
                </div>
              )}

              {/* Error Message */}
              {voicePhase === 'error' && voiceErrorMsg && (
                <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-[#D70015]/15 bg-white px-3.5 py-2.5 text-xs text-[#A30010]">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#D70015]" />
                  <span>{voiceErrorMsg}</span>
                </div>
              )}

              {/* Choreographed 3-step Sequence Progress */}
              <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 border-t border-black/[0.05] pt-3">
                <ol className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px] font-medium">
                  {steps.map((step) => (
                    <li
                      key={step.id}
                      className={`inline-flex items-center gap-1.5 transition-colors duration-200 ${
                        step.status === 'done'
                          ? 'text-[#1D1D1F]'
                          : step.status === 'active'
                            ? 'text-[#0071E3]'
                            : step.status === 'error'
                              ? 'text-[#D70015]'
                              : 'text-[#86868B]'
                      }`}
                    >
                      {step.status === 'done' ? (
                        <span className="voice-step-pop inline-flex h-4 w-4 items-center justify-center rounded-full bg-[#248A3D]/15 text-[#248A3D]">
                          <Check className="h-2.5 w-2.5 stroke-[2.75]" />
                        </span>
                      ) : step.status === 'active' ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0071E3]" />
                      ) : step.status === 'error' ? (
                        <AlertCircle className="h-3.5 w-3.5 text-[#D70015]" />
                      ) : (
                        <span className="h-1.5 w-1.5 rounded-full bg-black/20" />
                      )}
                      <span>{step.label}</span>
                    </li>
                  ))}
                </ol>

                {/* Stage Controls */}
                <div className="flex items-center gap-2">
                  {isListeningOrConnecting && (
                    <>
                      <button
                        type="button"
                        onClick={() => cancelVoiceSession(true)}
                        className="rounded-full px-3 py-1 text-xs font-medium text-[#6E6E73] transition-colors hover:bg-black/[0.05] hover:text-[#1D1D1F]"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => void stopDictation(false)}
                        className="rounded-full border border-black/[0.1] bg-white px-3 py-1 text-xs font-medium text-[#1D1D1F] transition-colors hover:bg-[#F5F5F7]"
                      >
                        Insert text
                      </button>
                      <button
                        type="button"
                        onClick={() => void stopDictation(true)}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#0071E3] px-3.5 py-1 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#0077ED]"
                      >
                        <Square className="h-2.5 w-2.5 fill-current" />
                        <span>Ask</span>
                      </button>
                    </>
                  )}
                  {voicePhase === 'error' && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          cancelVoiceSession(true);
                          setError(null);
                          setTimeout(() => inputRef.current?.focus(), 20);
                        }}
                        className="rounded-full px-3 py-1 text-xs font-medium text-[#6E6E73] transition-colors hover:bg-black/[0.05] hover:text-[#1D1D1F]"
                      >
                        Type instead
                      </button>
                      <button
                        type="button"
                        onClick={() => void startDictation()}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#1D1D1F] px-3.5 py-1 text-xs font-semibold text-white transition-colors hover:bg-black"
                      >
                        <Mic className="h-3 w-3" />
                        <span>Try again</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Instant local package jump matches */}
          {quickMatches.length > 0 && !result && !showVoiceStage && (
            <div className="mb-4">
              <p className="mb-2 text-[11px] font-medium uppercase tracking-[0.04em] text-[#86868B]">
                Jump to package
              </p>
              <div className="divide-y divide-black/[0.05] overflow-hidden rounded-xl border border-black/[0.06]">
                {quickMatches.map((node) => (
                  <button
                    key={node.id}
                    type="button"
                    onClick={() => {
                      onSelectNode(node, activeSnapshot.id);
                      onClose();
                    }}
                    className="flex w-full items-center justify-between gap-3 bg-[#FBFBFD] px-3.5 py-2.5 text-left text-xs transition-colors hover:bg-[#F0F6FF]"
                  >
                    <div className="flex items-center gap-2.5">
                      <Search className="h-3.5 w-3.5 text-[#86868B]" />
                      <span className="font-mono font-semibold text-[#1D1D1F]">{node.name}</span>
                      <span className="font-mono text-[#86868B]">{node.version}</span>
                    </div>
                    <span
                      className="font-mono text-[11px] font-semibold"
                      style={{ color: SEVERITY_HEX[node.highestSeverity] }}
                    >
                      Risk {node.risk.finalScore}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Starter prompts */}
          {!result && !loading && !error && !showVoiceStage && (
            <div>
              <div className="mb-2 flex items-center justify-between">
                <p className="text-[11px] font-medium uppercase tracking-[0.04em] text-[#86868B]">
                  Suggested questions
                </p>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => audioFileInputRef.current?.click()}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#6E6E73] hover:text-[#1D1D1F]"
                  >
                    <Upload className="h-3 w-3" />
                    <span>Audio file</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void startDictation()}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0071E3] hover:underline"
                  >
                    <Mic className="h-3 w-3" />
                    <span>Dictate locally</span>
                  </button>
                </div>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {STARTER_QUESTIONS.map(({ text, Icon, color }) => (
                  <button
                    key={text}
                    type="button"
                    onClick={() => void runAsk(text, false)}
                    className="flex items-start gap-2.5 rounded-xl border border-black/[0.07] bg-[#FBFBFD] px-3.5 py-3 text-left text-xs font-medium text-[#1D1D1F] transition-colors hover:border-[#0071E3]/40 hover:bg-[#F4F9FF]"
                  >
                    <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0" style={{ color }} />
                    <span>{text}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Text-mode Error */}
          {error && !loading && !showVoiceStage && (
            <div className="voice-reveal-up rounded-xl border border-[#D70015]/15 bg-[#FFF5F5] px-4 py-3 text-xs text-[#A30010]">
              {error}
            </div>
          )}

          {/* Grounded AI Result with staggered entrance choreography */}
          {result && !loading && (
            <div className="space-y-4">
              <div
                className="voice-reveal-up flex items-center justify-between gap-3 rounded-xl border border-[#248A3D]/15 bg-[#F4FBF6] px-3.5 py-2"
                style={{ animationDelay: '0ms' }}
              >
                <div className="flex items-center gap-2 text-[11px] font-medium text-[#1B6B2E]">
                  <span className="voice-step-pop inline-flex h-4 w-4 items-center justify-center rounded-full bg-[#248A3D] text-white">
                    <Check className="h-2.5 w-2.5 stroke-[3]" />
                  </span>
                  <span>
                    {usedVoiceFlow ? 'Dictated live · Verified npm & OSV facts' : 'Verified npm & OSV facts'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void startDictation()}
                  className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#1D1D1F] shadow-[0_1px_2px_rgba(0,0,0,0.06)] transition-colors hover:text-[#0071E3]"
                >
                  <Mic className="h-3 w-3 text-[#0071E3]" />
                  <span>Dictate again</span>
                </button>
              </div>

              <div className="voice-reveal-up" style={{ animationDelay: '70ms' }}>
                <p className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[#0071E3]">
                  next-depwatcher AI · Verified Facts
                </p>
                <p className="mt-1.5 text-[14px] leading-relaxed text-[#1D1D1F]">{result.answer}</p>
              </div>

              {result.highlights.length > 0 && (
                <ul
                  className="voice-reveal-up space-y-1.5 rounded-2xl bg-[#F5F5F7] p-4 text-xs text-[#1D1D1F]"
                  style={{ animationDelay: '140ms' }}
                >
                  {result.highlights.map((h, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#0071E3]" />
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>
              )}

              {result.matchedPackages.length > 0 && (
                <div className="voice-reveal-up" style={{ animationDelay: '210ms' }}>
                  <p className="mb-2 text-[11px] font-medium uppercase tracking-[0.04em] text-[#86868B]">
                    Referenced packages
                  </p>
                  <div className="divide-y divide-black/[0.05] overflow-hidden rounded-xl border border-black/[0.06]">
                    {result.matchedPackages.map((m) => (
                      <button
                        key={`${m.snapshotId}-${m.name}`}
                        type="button"
                        onClick={() => openMatchedPackage(m.snapshotId, m.name)}
                        className="flex w-full items-center justify-between gap-3 bg-white px-3.5 py-2.5 text-left text-xs transition-colors hover:bg-[#F5F9FF]"
                      >
                        <div>
                          <span className="font-mono font-semibold text-[#1D1D1F]">
                            {m.name}@{m.version}
                          </span>
                          <p className="mt-0.5 text-[11px] text-[#6E6E73]">{m.reason}</p>
                        </div>
                        <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#86868B]" />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div
                className="voice-reveal-up flex flex-wrap items-center justify-between gap-3 border-t border-black/[0.06] pt-3"
                style={{ animationDelay: '270ms' }}
              >
                <div className="flex flex-wrap gap-2">
                  {result.followUps.map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => void runAsk(f, false)}
                      className="rounded-full border border-black/[0.08] bg-[#FBFBFD] px-3 py-1 text-[11px] font-medium text-[#6E6E73] hover:border-[#0071E3]/40 hover:text-[#1D1D1F]"
                    >
                      {f}
                    </button>
                  ))}
                </div>

                {result.suggestedView && (
                  <button
                    type="button"
                    onClick={() => {
                      onNavigateView(result.suggestedView!);
                      onClose();
                    }}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#0071E3] hover:underline"
                  >
                    Open {result.suggestedView}
                    <ArrowRight className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer hint */}
        <div className="flex items-center justify-between border-t border-black/[0.06] bg-[#FBFBFD] px-5 py-2.5 text-[11px] text-[#86868B]">
          <span>On-device tinyasr WASM speech-to-text · Audio stays in browser</span>
          <span className="font-mono">Esc to close</span>
        </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
