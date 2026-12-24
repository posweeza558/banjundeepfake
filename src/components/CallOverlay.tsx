import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Lightbulb,
  Mic,
  MicOff,
  Phone,
  PhoneIncoming,
  PhoneOff,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Video,
  VideoOff,
  X,
} from 'lucide-react';
import {
  analyzeCallFrame,
  captureVideoElementFrame,
  DEEPFAKE_VERIFICATION_TIPS,
  endCallDeepfakeSession,
  type ConfirmedDeepfakeCallAlert,
} from '../lib/callDeepfakeMonitor';
import { DEEPFAKE_CALL_PENALTY_POINTS } from '../lib/trustScoreService';
import {
  formatCallDuration,
  type CallDoc,
  type CallStateSnapshot,
} from '../lib/webrtcCallService';
import { UserAvatar } from './Common';

interface CallOverlayProps {
  incomingCall: CallDoc | null;
  callState: CallStateSnapshot | null;
  elapsedSeconds: number;
  deepfakeProtectionEnabled?: boolean;
  onDeepfakeConfirmed?: (alert: ConfirmedDeepfakeCallAlert) => void;
  onAcceptIncoming: (call: CallDoc) => void;
  onRejectIncoming: (call: CallDoc) => void;
  onHangUp: () => void;
  onToggleMic: () => void;
  onToggleCamera: () => void;
  onSwitchCamera: () => void;
  onDismissEnded: () => void;
}

/**
 * Plays a gentle synthesized ringtone / ringback via Web Audio API without external assets.
 * Silently ignored if browser autoplay policy blocks audio until user gesture.
 */
function useRingtone(mode: 'incoming' | 'outgoing' | 'off') {
  useEffect(() => {
    if (mode === 'off' || typeof window === 'undefined') return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    let ctx: AudioContext | null = null;
    let intervalId: number | null = null;
    let cancelled = false;

    const playTone = () => {
      if (cancelled || !ctx) return;
      try {
        if (ctx.state === 'suspended') {
          void ctx.resume().catch(() => {});
        }
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(mode === 'incoming' ? 520 : 425, now);
        if (mode === 'incoming') {
          osc.frequency.setValueAtTime(660, now + 0.16);
        }
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(mode === 'incoming' ? 0.08 : 0.04, now + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + (mode === 'incoming' ? 0.45 : 0.65));
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + (mode === 'incoming' ? 0.48 : 0.68));
      } catch {
        // Ignore autoplay restrictions
      }
    };

    try {
      ctx = new AudioCtx();
      playTone();
      intervalId = window.setInterval(playTone, mode === 'incoming' ? 2100 : 2800);
    } catch {
      return;
    }

    return () => {
      cancelled = true;
      if (intervalId !== null) window.clearInterval(intervalId);
      if (ctx) {
        void ctx.close().catch(() => {});
      }
    };
  }, [mode]);
}

export function CallOverlay({
  incomingCall,
  callState,
  elapsedSeconds,
  deepfakeProtectionEnabled = true,
  onDeepfakeConfirmed,
  onAcceptIncoming,
  onRejectIncoming,
  onHangUp,
  onToggleMic,
  onToggleCamera,
  onSwitchCamera,
  onDismissEnded,
}: CallOverlayProps) {
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);

  // Silent background deepfake verification state (stays completely invisible until confirmed)
  const [confirmedToast, setConfirmedToast] = useState<ConfirmedDeepfakeCallAlert | null>(null);
  const [toastDismissed, setToastDismissed] = useState(false);
  const [tipIndex, setTipIndex] = useState(0);
  const confirmedCallIdsRef = useRef<Set<string>>(new Set());
  const activeMonitorCallIdRef = useRef<string | null>(null);
  const onDeepfakeConfirmedRef = useRef(onDeepfakeConfirmed);
  onDeepfakeConfirmedRef.current = onDeepfakeConfirmed;

  const showIncoming = Boolean(incomingCall) && (!callState || callState.phase === 'idle');
  const activePhase = callState?.phase || 'idle';
  const activeCallId = callState?.callId || null;
  const activeCallType = callState?.callType || 'voice';
  const peerUid = callState?.peerUid || '';
  const peerName = callState?.peerName || 'คู่สนทนา';

  const ringMode: 'incoming' | 'outgoing' | 'off' = showIncoming
    ? 'incoming'
    : activePhase === 'calling'
    ? 'outgoing'
    : 'off';

  useRingtone(ringMode);

  // Reset toast & clean up backend session when a call changes or ends
  useEffect(() => {
    const prevId = activeMonitorCallIdRef.current;
    if (prevId && prevId !== activeCallId) {
      void endCallDeepfakeSession(prevId);
      activeMonitorCallIdRef.current = null;
      setConfirmedToast(null);
      setToastDismissed(false);
      setTipIndex(0);
    }
    if (!activeCallId || activePhase === 'idle' || activePhase === 'ended') {
      if (activeMonitorCallIdRef.current) {
        void endCallDeepfakeSession(activeMonitorCallIdRef.current);
        activeMonitorCallIdRef.current = null;
      }
      setConfirmedToast(null);
      setToastDismissed(false);
      setTipIndex(0);
    }
  }, [activeCallId, activePhase]);

  // Silent Background Sentinel Deepfake Monitor (active video calls only, zero visual clutter)
  useEffect(() => {
    if (
      !deepfakeProtectionEnabled ||
      activePhase !== 'connected' ||
      activeCallType !== 'video' ||
      !activeCallId ||
      !peerUid
    ) {
      return;
    }

    activeMonitorCallIdRef.current = activeCallId;
    const offscreenCanvas = document.createElement('canvas');
    let cancelled = false;
    let inFlight = false;
    let timerId: number | null = null;
    let backoffMs = 650;

    const scheduleNext = (delayMs: number) => {
      if (cancelled) return;
      timerId = window.setTimeout(() => {
        void tick();
      }, delayMs);
    };

    const tick = async () => {
      if (cancelled) return;
      // Stop polling once this call session is already confirmed & penalized
      if (confirmedCallIdsRef.current.has(activeCallId)) return;

      const videoEl = remoteVideoRef.current;
      if (!videoEl || inFlight) {
        scheduleNext(backoffMs);
        return;
      }

      // Guard against browser auto-pausing remote video element before capture
      if (videoEl.paused && (videoEl.srcObject || videoEl.getAttribute('src'))) {
        void videoEl.play().catch(() => {
          videoEl.muted = true;
          void videoEl.play().catch(() => undefined);
        });
      }

      const frameB64 = captureVideoElementFrame(videoEl, offscreenCanvas, 640);
      if (!frameB64) {
        scheduleNext(750);
        return;
      }

      inFlight = true;
      try {
        const resp = await analyzeCallFrame(activeCallId, frameB64);
        if (cancelled) return;

        if (resp.status === 'unavailable') {
          // Back off silently if local Python Sentinel service isn't started yet
          backoffMs = 5000;
        } else {
          backoffMs = 650;
          if (resp.status === 'ok' && resp.confirmed && !confirmedCallIdsRef.current.has(activeCallId)) {
            confirmedCallIdsRef.current.add(activeCallId);
            const alert: ConfirmedDeepfakeCallAlert = {
              callId: activeCallId,
              peerUid,
              peerName,
              riskScore: typeof resp.riskScore === 'number' ? resp.riskScore : 75,
              threatType: resp.threatType || 'ai_manipulation',
              reasons: Array.isArray(resp.reasons) ? resp.reasons : [],
              confirmedAt: Date.now(),
            };
            setConfirmedToast(alert);
            setToastDismissed(false);
            setTipIndex(0);
            onDeepfakeConfirmedRef.current?.(alert);
            return;
          }
        }
      } finally {
        inFlight = false;
      }

      scheduleNext(backoffMs);
    };

    // Wait 1.2s after WebRTC connects for remote video frames to stabilize before silent sampling
    scheduleNext(1200);

    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [deepfakeProtectionEnabled, activePhase, activeCallType, activeCallId, peerUid, peerName]);

  // Bind local MediaStream to preview video element
  useEffect(() => {
    const el = localVideoRef.current;
    if (!el) return;
    const stream = callState?.localStream || null;
    if (el.srcObject !== stream) {
      el.srcObject = stream;
    }
  }, [callState?.localStream, activePhase, callState?.callType]);

  // Bind remote MediaStream (or demo AI video URL) to remote audio/video elements
  useEffect(() => {
    const remoteUrl = callState?.remoteVideoUrl || null;
    const vEl = remoteVideoRef.current;
    if (vEl) {
      if (remoteUrl) {
        if (vEl.srcObject) {
          vEl.srcObject = null;
        }
        if (!vEl.getAttribute('src') || vEl.getAttribute('src') !== remoteUrl) {
          vEl.src = remoteUrl;
          vEl.loop = true;
          vEl.playsInline = true;
          vEl.muted = false;
          vEl.load();
        }
        if (activePhase === 'connected' && vEl.paused) {
          void vEl.play().catch(() => {
            vEl.muted = true;
            void vEl.play().catch(() => undefined);
          });
        }
      } else {
        if (vEl.hasAttribute('src')) {
          vEl.removeAttribute('src');
          vEl.load();
        }
        const stream = callState?.remoteStream || null;
        if (vEl.srcObject !== stream) {
          vEl.srcObject = stream;
        }
      }
    }
    const aEl = remoteAudioRef.current;
    const stream = remoteUrl ? null : (callState?.remoteStream || null);
    if (aEl && aEl.srcObject !== stream) {
      aEl.srcObject = stream;
    }
  }, [callState?.remoteStream, callState?.remoteVideoUrl, activePhase, callState?.callType]);

  // 1. Incoming Call Screen (shown over ANY tab in the app)
  if (showIncoming && incomingCall) {
    const isVideo = incomingCall.callType === 'video';
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="สายเรียกเข้า"
        className="fixed inset-0 z-50 flex items-center justify-center bg-[#181426]/80 backdrop-blur-md p-4 animate-cr-fade-in"
      >
        <div className="w-full max-w-sm rounded-3xl bg-white shadow-2xl border border-[#e6e1f7] overflow-hidden">
          <div className="px-6 pt-8 pb-7 bg-linear-to-b from-[#f4f1fe] via-white to-white flex flex-col items-center text-center">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#ebe5fd] text-[#4c32b8] text-[11.5px] font-semibold mb-5">
              {isVideo ? <Video className="h-3.5 w-3.5" /> : <PhoneIncoming className="h-3.5 w-3.5" />}
              <span>{isVideo ? 'วิดีโอคอลเรียกเข้า' : 'สายเรียกเข้า (Voice Call)'}</span>
            </span>

            <div className="relative mb-4">
              <span
                aria-hidden="true"
                className="absolute -inset-2.5 rounded-full bg-[#5b3fd4]/15 animate-ping"
              />
              <span
                aria-hidden="true"
                className="absolute -inset-1.5 rounded-full bg-[#5b3fd4]/20"
              />
              <UserAvatar
                src={incomingCall.callerPhotoURL}
                name={incomingCall.callerName}
                size="xl2"
              />
            </div>

            <h2 className="text-xl font-semibold text-[#1f1f24] truncate max-w-full">
              {incomingCall.callerName}
            </h2>
            <p className="mt-1 text-xs text-[#666675]">
              กำลังโทรหาคุณผ่าน CyberRescue
            </p>

            <div className="mt-7 w-full flex items-center justify-center gap-7">
              <div className="flex flex-col items-center gap-2">
                <button
                  type="button"
                  onClick={() => onRejectIncoming(incomingCall)}
                  aria-label="ปฏิเสธสาย"
                  className="h-14 w-14 rounded-full bg-[#dc2626] hover:bg-[#b91c1c] text-white shadow-lg flex items-center justify-center transition-transform active:scale-95"
                >
                  <PhoneOff className="h-6 w-6" />
                </button>
                <span className="text-xs font-medium text-[#52525e]">Reject</span>
              </div>

              <div className="flex flex-col items-center gap-2">
                <button
                  type="button"
                  onClick={() => onAcceptIncoming(incomingCall)}
                  aria-label="รับสาย"
                  className="h-14 w-14 rounded-full bg-[#16a34a] hover:bg-[#15803d] text-white shadow-lg flex items-center justify-center transition-transform active:scale-95"
                >
                  {isVideo ? <Video className="h-6 w-6" /> : <Phone className="h-6 w-6" />}
                </button>
                <span className="text-xs font-medium text-[#52525e]">Accept</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!callState || activePhase === 'idle') {
    return null;
  }

  // 2. Call Ended / Error Summary Screen
  if (activePhase === 'ended') {
    const hasError = Boolean(callState.errorText);
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="สถานะการโทร"
        className="fixed inset-0 z-50 flex items-center justify-center bg-[#181426]/65 backdrop-blur-xs p-4 animate-cr-fade-in"
      >
        <div className="w-full max-w-sm rounded-3xl bg-white border border-[#e7e7ef] shadow-2xl p-6 text-center">
          <div
            className={`mx-auto mb-3.5 h-12 w-12 rounded-2xl flex items-center justify-center ${
              hasError ? 'bg-[#fef3f2] text-[#d92d20]' : 'bg-[#f4f1fe] text-[#5b3fd4]'
            }`}
          >
            {hasError ? <AlertCircle className="h-6 w-6" /> : <PhoneOff className="h-6 w-6" />}
          </div>
          <h3 className="text-base font-semibold text-[#1f1f24]">
            {callState.endReason || 'สิ้นสุดการโทร'}
          </h3>
          <p className="mt-1.5 text-xs text-[#666675] leading-relaxed">
            {callState.errorText
              ? callState.errorText
              : `${callState.peerName}${elapsedSeconds > 0 ? ` · ระยะเวลา ${formatCallDuration(elapsedSeconds)}` : ''}`}
          </p>
          <button
            type="button"
            onClick={onDismissEnded}
            className="mt-5 w-full h-10 rounded-xl bg-[#5b3fd4] hover:bg-[#4c32b8] text-white text-sm font-semibold transition-colors"
          >
            ตกลง
          </button>
        </div>
      </div>
    );
  }

  const isVideo = callState.callType === 'video';
  const isConnected = activePhase === 'connected';
  const hasRemoteVideo =
    isVideo &&
    (Boolean(callState.remoteVideoUrl) ||
      (Boolean(callState.remoteStream) &&
        callState.remoteStream!.getVideoTracks().some((t) => t.readyState === 'live')));
  const subtitle = isConnected
    ? formatCallDuration(elapsedSeconds)
    : callState.statusText || (activePhase === 'calling' ? 'กำลังโทรออก...' : 'กำลังเชื่อมต่อ...');

  // 3. Active / Outgoing / Connecting Video Call Screen
  if (isVideo) {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`วิดีโอคอลกับ ${callState.peerName}`}
        className="fixed inset-0 z-50 h-dvh w-full bg-[#131020] text-white flex flex-col overflow-hidden animate-cr-fade-in"
      >
        {/* Remote Video Stream (Full viewport) */}
        <video
          ref={remoteVideoRef}
          autoPlay
          playsInline
          className={`absolute inset-0 h-full w-full object-cover transition-opacity ${
            hasRemoteVideo && isConnected ? 'opacity-100' : 'opacity-0'
          }`}
        />
        {/* Ambient fallback before remote video arrives */}
        {(!hasRemoteVideo || !isConnected) && (
          <div className="absolute inset-0 bg-linear-to-b from-[#2b2054] via-[#1c1633] to-[#120f1e] flex flex-col items-center justify-center px-6 text-center">
            <div className="relative mb-5">
              {activePhase === 'calling' && (
                <span
                  aria-hidden="true"
                  className="absolute -inset-3 rounded-full bg-[#7c5ff0]/25 animate-ping"
                />
              )}
              <UserAvatar
                src={callState.peerPhotoURL}
                name={callState.peerName}
                size="xl2"
              />
            </div>
            <h2 className="text-xl sm:text-2xl font-semibold text-white">
              {callState.peerName}
            </h2>
            <p className="mt-2 text-sm text-[#d4caf9] tabular-nums">{subtitle}</p>
          </div>
        )}

        {/* Top Bar Overlay */}
        <div className="relative z-10 px-4 sm:px-6 pt-4 pb-6 bg-linear-to-b from-black/60 to-transparent flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <UserAvatar
              src={callState.peerPhotoURL}
              name={callState.peerName}
              size="sm"
            />
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-semibold text-white truncate leading-tight">
                {callState.peerName}
              </h2>
              <p className="text-xs text-white/80 tabular-nums leading-tight mt-0.5">
                {subtitle}
              </p>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 backdrop-blur-md px-3 py-1 text-[11px] font-medium text-white shrink-0">
            <ShieldCheck className="h-3.5 w-3.5 text-[#c7b8fb]" />
            <span>Encrypted P2P</span>
          </span>
        </div>

        {/* Network warning hint if connection failed/disconnected */}
        {(callState.connectionState === 'failed' || callState.connectionState === 'disconnected') && (
          <div className="relative z-10 mx-auto mt-2 px-4 py-2 rounded-full bg-[#b42318]/90 backdrop-blur-md text-xs font-medium text-white shadow-md">
            {callState.statusText}
          </div>
        )}

        {/* Self Preview PiP + Subtle Bottom-Right Confirmed Deepfake Verification Toast */}
        <div className="relative z-10 flex-1 pointer-events-none">
          {/* Subtle Bottom-Right Alert Toast (shown ONLY after multi-frame confirmation) */}
          {confirmedToast && !toastDismissed && (
            <div
              role="status"
              aria-live="polite"
              className="pointer-events-auto absolute bottom-44 right-4 sm:bottom-36 sm:right-6 w-[288px] sm:w-[324px] max-w-[calc(100vw-32px)] rounded-2xl bg-[#191427]/92 backdrop-blur-xl border border-amber-400/40 shadow-2xl p-3.5 text-left animate-cr-fade-in"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="h-7 w-7 rounded-xl bg-amber-500/20 text-amber-300 flex items-center justify-center shrink-0">
                    <ShieldAlert className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-xs font-semibold text-white">
                        ตรวจพบภาพวิดีโอผิดปกติ
                      </span>
                      <span className="px-1.5 py-0.5 rounded-md bg-rose-500/25 text-rose-200 text-[10px] font-semibold">
                        อาจเป็น AI
                      </span>
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setToastDismissed(true)}
                  aria-label="ปิดคำแนะนำ"
                  className="h-6 w-6 rounded-full text-white/60 hover:text-white hover:bg-white/10 flex items-center justify-center shrink-0 transition-colors"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              <p className="mt-2 text-[11px] text-white/75 leading-relaxed">
                พบสัญญาณผิดปกติต่อเนื่องในวิดีโอคู่สนทนา ยังไม่ใช่ข้อสรุป 100% แนะนำให้ตรวจสอบตัวตนเพิ่มเติม:
              </p>

              <div className="mt-2.5 rounded-xl bg-white/8 border border-white/10 p-2.5">
                <div className="flex items-start gap-2">
                  <Lightbulb className="h-3.5 w-3.5 text-amber-300 shrink-0 mt-0.5" />
                  <p className="text-[11.5px] font-medium text-amber-100 leading-snug">
                    {DEEPFAKE_VERIFICATION_TIPS[tipIndex % DEEPFAKE_VERIFICATION_TIPS.length]}
                  </p>
                </div>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <span className="text-[10px] text-white/50">
                    ปรับลดความน่าเชื่อถือบัญชีนี้ -{DEEPFAKE_CALL_PENALTY_POINTS} คะแนน (ครั้งเดียวในสายนี้)
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setTipIndex((i) => (i + 1) % DEEPFAKE_VERIFICATION_TIPS.length)
                    }
                    className="text-[10.5px] font-semibold text-amber-300 hover:text-amber-200 whitespace-nowrap shrink-0"
                  >
                    เคล็ดลับถัดไป ({(tipIndex % DEEPFAKE_VERIFICATION_TIPS.length) + 1}/{DEEPFAKE_VERIFICATION_TIPS.length})
                  </button>
                </div>
              </div>
            </div>
          )}

          <div className="pointer-events-auto absolute bottom-4 right-4 sm:bottom-6 sm:right-6 w-28 sm:w-40 aspect-[3/4] sm:aspect-video rounded-2xl overflow-hidden border border-white/25 bg-[#201a36] shadow-2xl">
            <video
              ref={localVideoRef}
              autoPlay
              playsInline
              muted
              className={`h-full w-full object-cover ${
                callState.facingMode === 'user' ? 'scale-x-[-1]' : ''
              } ${callState.isCameraOff ? 'opacity-0' : 'opacity-100'}`}
            />
            {callState.isCameraOff && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#231d3a] text-[#c8bfec] text-[11px] gap-1">
                <VideoOff className="h-5 w-5" />
                <span>ปิดกล้องอยู่</span>
              </div>
            )}
          </div>
        </div>

        {/* Bottom Control Dock */}
        <div className="relative z-10 px-4 pb-6 pt-6 sm:pb-8 bg-linear-to-t from-black/75 via-black/40 to-transparent flex items-center justify-center">
          <div className="inline-flex items-center gap-3 sm:gap-4 rounded-full bg-[#1f1a33]/85 backdrop-blur-xl border border-white/15 px-4 sm:px-6 py-3 shadow-2xl">
            <button
              type="button"
              onClick={onToggleMic}
              aria-label={callState.isMicMuted ? 'เปิดไมโครโฟน' : 'ปิดไมโครโฟน'}
              title={callState.isMicMuted ? 'เปิดไมโครโฟน' : 'ปิดไมโครโฟน'}
              className={`h-12 w-12 rounded-full flex items-center justify-center transition-colors ${
                callState.isMicMuted
                  ? 'bg-white text-[#1f1f24]'
                  : 'bg-white/15 hover:bg-white/25 text-white'
              }`}
            >
              {callState.isMicMuted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
            </button>

            <button
              type="button"
              onClick={onToggleCamera}
              aria-label={callState.isCameraOff ? 'เปิดกล้อง' : 'ปิดกล้อง'}
              title={callState.isCameraOff ? 'เปิดกล้อง' : 'ปิดกล้อง'}
              className={`h-12 w-12 rounded-full flex items-center justify-center transition-colors ${
                callState.isCameraOff
                  ? 'bg-white text-[#1f1f24]'
                  : 'bg-white/15 hover:bg-white/25 text-white'
              }`}
            >
              {callState.isCameraOff ? (
                <VideoOff className="h-5 w-5" />
              ) : (
                <Video className="h-5 w-5" />
              )}
            </button>

            {callState.canSwitchCamera && (
              <button
                type="button"
                onClick={onSwitchCamera}
                aria-label="สลับกล้อง"
                title="สลับกล้องหน้า/หลัง"
                className="h-12 w-12 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors"
              >
                <RefreshCw className="h-5 w-5" />
              </button>
            )}

            <button
              type="button"
              onClick={onHangUp}
              aria-label="วางสาย"
              title="วางสาย"
              className="h-12 px-5 sm:px-6 rounded-full bg-[#dc2626] hover:bg-[#b91c1c] text-white inline-flex items-center gap-2 text-sm font-semibold shadow-lg transition-transform active:scale-95"
            >
              <PhoneOff className="h-5 w-5" />
              <span className="hidden sm:inline">วางสาย</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 4. Active / Outgoing / Connecting Voice Call Screen
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`โทรด้วยเสียงกับ ${callState.peerName}`}
      className="fixed inset-0 z-50 h-dvh w-full bg-linear-to-b from-[#2f235c] via-[#1f183a] to-[#130f22] text-white flex flex-col justify-between p-6 sm:p-10 animate-cr-fade-in"
    >
      {/* Hidden audio element for remote WebRTC audio track */}
      <audio ref={remoteAudioRef} autoPlay playsInline />

      <div className="flex items-center justify-between gap-3">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 border border-white/15 px-3.5 py-1.5 text-xs font-medium text-[#e4dcff]">
          <ShieldCheck className="h-3.5 w-3.5" />
          <span>CyberRescue Voice Call</span>
        </span>
        {(callState.connectionState === 'failed' || callState.connectionState === 'disconnected') && (
          <span className="px-3 py-1 rounded-full bg-[#b42318]/90 text-xs font-medium text-white">
            {callState.statusText}
          </span>
        )}
      </div>

      <div className="flex flex-col items-center text-center my-auto">
        <div className="relative mb-6">
          {(activePhase === 'calling' || activePhase === 'connecting') && (
            <span
              aria-hidden="true"
              className="absolute -inset-3.5 rounded-full bg-[#8b72f5]/25 animate-ping"
            />
          )}
          <span
            aria-hidden="true"
            className="absolute -inset-2 rounded-full bg-white/10"
          />
          <UserAvatar
            src={callState.peerPhotoURL}
            name={callState.peerName}
            size="xl2"
          />
        </div>

        <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">
          {callState.peerName}
        </h2>
        <p className="mt-2.5 text-base font-medium text-[#d8cffb] tabular-nums">
          {subtitle}
        </p>
        {callState.isMicMuted && (
          <span className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs text-white/90">
            <MicOff className="h-3.5 w-3.5" />
            <span>ปิดไมโครโฟนอยู่</span>
          </span>
        )}
      </div>

      <div className="flex items-center justify-center pb-2 sm:pb-4">
        <div className="inline-flex items-center gap-5 rounded-full bg-[#241d40]/85 backdrop-blur-xl border border-white/15 px-6 py-3.5 shadow-2xl">
          <div className="flex flex-col items-center gap-1">
            <button
              type="button"
              onClick={onToggleMic}
              aria-label={callState.isMicMuted ? 'เปิดไมโครโฟน' : 'ปิดไมโครโฟน'}
              title={callState.isMicMuted ? 'เปิดไมโครโฟน' : 'ปิดไมโครโฟน'}
              className={`h-13 w-13 rounded-full flex items-center justify-center transition-colors ${
                callState.isMicMuted
                  ? 'bg-white text-[#1f1f24]'
                  : 'bg-white/15 hover:bg-white/25 text-white'
              }`}
            >
              {callState.isMicMuted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
            </button>
          </div>

          <button
            type="button"
            onClick={onHangUp}
            aria-label="วางสาย"
            title="วางสาย"
            className="h-13 px-7 rounded-full bg-[#dc2626] hover:bg-[#b91c1c] text-white inline-flex items-center gap-2 text-sm font-semibold shadow-lg transition-transform active:scale-95"
          >
            <PhoneOff className="h-5 w-5" />
            <span>วางสาย</span>
          </button>
        </div>
      </div>
    </div>
  );
}
