/**
 * Silent background Video-Call Deepfake Monitor client.
 *
 * Captures lightweight JPEG frames from the remote WebRTC <video> element in the background
 * without rendering any intrusive overlays or HUDs. Alerts are surfaced ONLY after the
 * Sentinel backend's multi-frame sustained confirmation gate confirms persistent anomalies.
 */

export interface DeepfakeFrameResponse {
  status: 'ok' | 'unavailable' | 'error';
  sessionId?: string;
  stage?: 'monitoring' | 'verifying' | 'confirmed';
  confirmed?: boolean;
  riskScore?: number | null;
  riskLevel?: string;
  confidence?: number;
  threatType?: string;
  highRiskHits?: number;
  requiredHits?: number;
  windowSize?: number;
  sustainedSec?: number;
  reasons?: string[];
  modules?: {
    spatial: number | null;
    temporal: number | null;
    frequency: number | null;
    scene: number | null;
  };
  face?: {
    bbox: [number, number, number, number];
    landmarks: Array<[number, number]>;
    yaw: number;
    pitch: number;
    brightness: number;
    sharpness: number;
    qualityOk: boolean;
  } | null;
  telemetry?: {
    spatial?: Record<string, number>;
    temporal?: Record<string, number>;
    frequency?: Record<string, number>;
    scene?: Record<string, number>;
  };
  latencyMs?: number;
}

export interface ConfirmedDeepfakeCallAlert {
  callId: string;
  peerUid: string;
  peerName: string;
  riskScore: number;
  threatType: string;
  reasons: string[];
  confirmedAt: number;
}

export const DEEPFAKE_VERIFICATION_TIPS: readonly string[] = [
  'ลองถามข้อมูลส่วนตัวหรือความทรงจำที่รู้กันแค่สองคน',
  'ลองขอให้คู่สนทนาเอามือบังแก้มหรือหันหน้าข้างช้าๆ สักครู่',
  'อย่าเพิ่งโอนเงินหรือบอกรหัส OTP ระหว่างสายนี้ — ลองวางสายแล้วโทรกลับเบอร์เดิมเพื่อยืนยัน',
  'สังเกตขอบใบหน้า ลำคอ หรือแสงสะท้อนบนผิวขณะคู่สนทนาขยับตัว',
];

export function captureVideoElementFrame(
  videoEl: HTMLVideoElement,
  canvas: HTMLCanvasElement,
  maxWidth = 640,
): string | null {
  if (
    !videoEl ||
    videoEl.paused ||
    videoEl.ended ||
    videoEl.readyState < 2 ||
    videoEl.videoWidth < 120 ||
    videoEl.videoHeight < 120
  ) {
    return null;
  }

  const scale = Math.min(1, maxWidth / videoEl.videoWidth);
  const w = Math.max(120, Math.round(videoEl.videoWidth * scale));
  const h = Math.max(90, Math.round(videoEl.videoHeight * scale));

  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;

  const ctx = canvas.getContext('2d', { willReadFrequently: false });
  if (!ctx) return null;

  try {
    ctx.drawImage(videoEl, 0, 0, w, h);
    return canvas.toDataURL('image/jpeg', 0.9);
  } catch {
    return null;
  }
}

function resolveApiEndpoint(path: string): string {
  const rawBase =
    typeof import.meta !== 'undefined' &&
    import.meta.env &&
    typeof import.meta.env.VITE_API_BASE_URL === 'string'
      ? import.meta.env.VITE_API_BASE_URL.trim().replace(/\/+$/, '')
      : '';
  if (!rawBase) return path;
  try {
    const parsed = new URL(rawBase);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return `${parsed.origin}${parsed.pathname.replace(/\/+$/, '')}${path}`;
    }
  } catch {
    // Fall back to same-origin path
  }
  return path;
}

export async function analyzeCallFrame(
  sessionId: string,
  frameBase64: string,
  signal?: AbortSignal,
): Promise<DeepfakeFrameResponse> {
  try {
    const res = await fetch(resolveApiEndpoint('/api/deepfake/analyze-frame'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId, frameBase64 }),
      signal,
    });
    if (!res.ok) return { status: 'unavailable' };
    return (await res.json()) as DeepfakeFrameResponse;
  } catch {
    return { status: 'unavailable' };
  }
}

export async function endCallDeepfakeSession(sessionId: string): Promise<void> {
  if (!sessionId) return;
  try {
    await fetch(resolveApiEndpoint('/api/deepfake/session-end'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId }),
    });
  } catch {
    // Ignore best-effort cleanup errors
  }
}
