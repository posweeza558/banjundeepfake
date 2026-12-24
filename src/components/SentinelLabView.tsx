import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  Activity,
  Camera,
  Cpu,
  Film,
  Play,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Square,
  Upload,
} from 'lucide-react';
import {
  analyzeCallFrame,
  captureVideoElementFrame,
  endCallDeepfakeSession,
  type DeepfakeFrameResponse,
} from '../lib/callDeepfakeMonitor';
import { SystemPipelineDiagram } from './SystemPipelineDiagram';

type LabSourceMode = 'none' | 'webcam' | 'ai_clip_1' | 'ai_clip_2' | 'upload';

interface BackendHealthInfo {
  available: boolean;
  mode?: string;
  backend?: string;
  activeSessions?: number;
}

function scoreBarColor(val: number | null): string {
  if (val === null) return 'bg-[#cbd5e1]';
  if (val >= 65) return 'bg-[#e11d48]';
  if (val >= 38) return 'bg-[#f59e0b]';
  return 'bg-[#10b981]';
}

function scoreTextColor(val: number | null): string {
  if (val === null) return 'text-[#8c8c9c]';
  if (val >= 65) return 'text-[#e11d48]';
  if (val >= 38) return 'text-[#d97706]';
  return 'text-[#059669]';
}

export function SentinelLabView() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const webcamStreamRef = useRef<MediaStream | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const sessionIdRef = useRef<string>(`sentinel_lab_${Date.now()}`);
  const loopTimerRef = useRef<number | null>(null);
  const inFlightRef = useRef(false);

  const [health, setHealth] = useState<BackendHealthInfo | null>(null);
  const [sourceMode, setSourceMode] = useState<LabSourceMode>('none');
  const [sourceLabel, setSourceLabel] = useState('เลือกแหล่งวิดีโอเพื่อเริ่มทดสอบ');
  const [isMonitoring, setIsMonitoring] = useState(false);
  const [errorText, setErrorText] = useState('');
  const [latest, setLatest] = useState<DeepfakeFrameResponse | null>(null);
  const [history, setHistory] = useState<number[]>([]);
  const [framesAnalyzed, setFramesAnalyzed] = useState(0);

  // Probe live Sentinel backend health on mount
  useEffect(() => {
    let active = true;
    const probe = async () => {
      try {
        const res = await fetch('/api/deepfake/health');
        if (!res.ok) return;
        const data = (await res.json()) as BackendHealthInfo;
        if (active) setHealth(data);
      } catch {
        if (active) setHealth({ available: false });
      }
    };
    void probe();
    const id = window.setInterval(() => void probe(), 12000);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, []);

  const stopMediaTracks = useCallback(() => {
    if (webcamStreamRef.current) {
      for (const t of webcamStreamRef.current.getTracks()) t.stop();
      webcamStreamRef.current = null;
    }
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    const vEl = videoRef.current;
    if (vEl) {
      vEl.pause();
      vEl.srcObject = null;
      vEl.removeAttribute('src');
      vEl.load();
    }
  }, []);

  const stopLoop = useCallback(() => {
    if (loopTimerRef.current !== null) {
      window.clearTimeout(loopTimerRef.current);
      loopTimerRef.current = null;
    }
    inFlightRef.current = false;
    setIsMonitoring(false);
  }, []);

  const resetSession = useCallback(() => {
    const oldId = sessionIdRef.current;
    void endCallDeepfakeSession(oldId);
    sessionIdRef.current = `sentinel_lab_${Date.now()}`;
    setLatest(null);
    setHistory([]);
    setFramesAnalyzed(0);
    setErrorText('');
  }, []);

  // Cleanup everything on unmount
  useEffect(() => {
    return () => {
      if (loopTimerRef.current !== null) window.clearTimeout(loopTimerRef.current);
      void endCallDeepfakeSession(sessionIdRef.current);
      if (webcamStreamRef.current) {
        for (const t of webcamStreamRef.current.getTracks()) t.stop();
      }
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
      }
    };
  }, []);

  // Real-time frame analysis loop (runs identical /api/deepfake/analyze-frame pipeline as video calls)
  useEffect(() => {
    if (!isMonitoring) return;
    let cancelled = false;
    const canvas = document.createElement('canvas');

    const schedule = (ms: number) => {
      if (cancelled) return;
      loopTimerRef.current = window.setTimeout(() => {
        void tick();
      }, ms);
    };

    const tick = async () => {
      if (cancelled) return;
      const vEl = videoRef.current;
      if (!vEl || inFlightRef.current) {
        schedule(400);
        return;
      }
      if (vEl.paused && (vEl.srcObject || vEl.getAttribute('src'))) {
        void vEl.play().catch(() => {
          vEl.muted = true;
          void vEl.play().catch(() => undefined);
        });
      }
      const b64 = captureVideoElementFrame(vEl, canvas, 640);
      if (!b64) {
        schedule(450);
        return;
      }

      inFlightRef.current = true;
      try {
        const resp = await analyzeCallFrame(sessionIdRef.current, b64);
        if (cancelled) return;
        if (resp.status === 'ok') {
          setLatest(resp);
          setFramesAnalyzed((n) => n + 1);
          if (typeof resp.riskScore === 'number') {
            setHistory((prev) => [...prev, resp.riskScore as number].slice(-30));
          }
          setErrorText('');
        } else if (resp.status === 'unavailable') {
          setErrorText('ไม่สามารถติดต่อ Sentinel Engine ได้ชั่วคราว');
        }
      } finally {
        inFlightRef.current = false;
      }
      schedule(320);
    };

    schedule(250);
    return () => {
      cancelled = true;
      if (loopTimerRef.current !== null) {
        window.clearTimeout(loopTimerRef.current);
        loopTimerRef.current = null;
      }
    };
  }, [isMonitoring]);

  // Draw live Face Bounding Box, Dual-Crop Boundary Halo, 5-Point Landmarks & Mesh on <canvas>
  useEffect(() => {
    const canvas = overlayCanvasRef.current;
    const video = videoRef.current;
    if (!canvas || !video) return;

    const rect = canvas.getBoundingClientRect();
    const cw = Math.max(1, Math.round(rect.width));
    const ch = Math.max(1, Math.round(rect.height));
    if (canvas.width !== cw) canvas.width = cw;
    if (canvas.height !== ch) canvas.height = ch;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, cw, ch);

    const face = latest?.face;
    if (!face || sourceMode === 'none' || video.videoWidth <= 0 || video.videoHeight <= 0) {
      return;
    }

    // Compute exact rendered video rectangle inside object-contain container
    const videoRatio = video.videoWidth / video.videoHeight;
    const boxRatio = cw / ch;
    let drawW = cw;
    let drawH = ch;
    let offsetX = 0;
    let offsetY = 0;
    if (videoRatio > boxRatio) {
      drawH = cw / videoRatio;
      offsetY = (ch - drawH) / 2;
    } else {
      drawW = ch * videoRatio;
      offsetX = (cw - drawW) / 2;
    }

    const toX = (nx: number) => offsetX + nx * drawW;
    const toY = (ny: number) => offsetY + ny * drawH;

    const [nx1, ny1, nx2, ny2] = face.bbox;
    const x1 = toX(nx1);
    const y1 = toY(ny1);
    const x2 = toX(nx2);
    const y2 = toY(ny2);
    const bw = Math.max(12, x2 - x1);
    const bh = Math.max(12, y2 - y1);

    const score = typeof latest?.riskScore === 'number' ? latest.riskScore : null;
    const strokeColor =
      latest?.confirmed || (score !== null && score >= 65)
        ? '#fb7185'
        : score !== null && score >= 38
        ? '#fbbf24'
        : '#34d399';

    // 1. Outer Portrait / Seam Boundary Inspection Halo (dashed)
    const padX = bw * 0.24;
    const padY = bh * 0.24;
    ctx.save();
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.55)';
    ctx.lineWidth = 1.25;
    ctx.setLineDash([5, 5]);
    ctx.strokeRect(
      Math.max(offsetX + 2, x1 - padX),
      Math.max(offsetY + 2, y1 - padY),
      Math.min(drawW - 4, bw + padX * 2),
      Math.min(drawH - 4, bh + padY * 2),
    );
    ctx.restore();

    // 2. Subtle full face box + bold SOC corner brackets
    ctx.save();
    ctx.strokeStyle = strokeColor;
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = 1;
    ctx.strokeRect(x1, y1, bw, bh);
    ctx.globalAlpha = 1;
    ctx.lineWidth = 2.6;
    const corner = Math.min(22, Math.max(10, bw * 0.16));
    const drawCorner = (cx: number, cy: number, dx: number, dy: number) => {
      ctx.beginPath();
      ctx.moveTo(cx + dx * corner, cy);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx, cy + dy * corner);
      ctx.stroke();
    };
    drawCorner(x1, y1, 1, 1);
    drawCorner(x2, y1, -1, 1);
    drawCorner(x1, y2, 1, -1);
    drawCorner(x2, y2, -1, -1);
    ctx.restore();

    // 3. 5-Point Facial Landmarks & Geometry Tracking Mesh (Eyes, Nose, Mouth)
    if (face.landmarks && face.landmarks.length >= 5) {
      const pts = face.landmarks.map(([lx, ly]) => ({ x: toX(lx), y: toY(ly) }));
      const [re, le, nose, rm, lm] = pts;

      // Connecting forensic geometry lines
      ctx.save();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.72)';
      ctx.lineWidth = 1.4;
      const pairs: Array<[{ x: number; y: number }, { x: number; y: number }]> = [
        [re, le],
        [re, nose],
        [le, nose],
        [nose, rm],
        [nose, lm],
        [rm, lm],
        [re, rm],
        [le, lm],
      ];
      for (const [a, b] of pairs) {
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }

      // Glowing landmark keypoints
      for (const p of pts) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4.2, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(56, 189, 248, 0.32)';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.4, 0, Math.PI * 2);
        ctx.fillStyle = '#38bdf8';
        ctx.fill();
      }
      ctx.restore();
    }

    // 4. Floating Verdict Tag above face box
    const tagText = `${latest?.confirmed ? 'CONFIRMED AI' : latest?.riskLevel || 'TRACKING'}${
      score !== null ? ` | ${Math.round(score)}/100` : ''
    }`;
    ctx.save();
    ctx.font = 'bold 11px ui-monospace, SFMono-Regular, Menlo, monospace';
    const textW = ctx.measureText(tagText).width;
    const tagH = 20;
    const tagX = Math.max(offsetX + 4, Math.min(x1, offsetX + drawW - textW - 18));
    const tagY = Math.max(offsetY + 4, y1 - tagH - 6);
    ctx.fillStyle = 'rgba(15, 18, 30, 0.86)';
    ctx.fillRect(tagX, tagY, textW + 14, tagH);
    ctx.fillStyle = strokeColor;
    ctx.fillRect(tagX, tagY, 3, tagH);
    ctx.fillText(tagText, tagX + 7, tagY + 14);

    // 5. Floating Head-Pose & Quality Tag below face box
    const poseText = `Yaw ${face.yaw >= 0 ? '+' : ''}${face.yaw}° · Pitch ${
      face.pitch >= 0 ? '+' : ''
    }${face.pitch}° · Sharp ${Math.round(face.sharpness)}`;
    ctx.font = '10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
    const poseW = ctx.measureText(poseText).width;
    const poseY = Math.min(offsetY + drawH - 22, y2 + 6);
    ctx.fillStyle = 'rgba(15, 18, 30, 0.78)';
    ctx.fillRect(tagX, poseY, poseW + 12, 18);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText(poseText, tagX + 6, poseY + 12.5);
    ctx.restore();
  }, [latest, sourceMode]);

  const startWebcam = async () => {
    stopLoop();
    stopMediaTracks();
    resetSession();
    setSourceMode('webcam');
    setSourceLabel('กล้องเว็บแคมสด (Live Webcam / Virtual Cam)');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
        audio: false,
      });
      webcamStreamRef.current = stream;
      const vEl = videoRef.current;
      if (vEl) {
        vEl.srcObject = stream;
        vEl.muted = true;
        vEl.playsInline = true;
        await vEl.play();
      }
      setIsMonitoring(true);
    } catch {
      setErrorText('ไม่สามารถเปิดกล้องได้ (กรุณาอนุญาตสิทธิ์กล้องในเบราว์เซอร์ หรือลองทดสอบด้วยคลิป AI ด้านบน)');
    }
  };

  const startVideoUrl = async (mode: 'ai_clip_1' | 'ai_clip_2', url: string, label: string) => {
    stopLoop();
    stopMediaTracks();
    resetSession();
    setSourceMode(mode);
    setSourceLabel(label);
    const vEl = videoRef.current;
    if (vEl) {
      vEl.src = url;
      vEl.loop = true;
      vEl.muted = true;
      vEl.playsInline = true;
      vEl.load();
      try {
        await vEl.play();
      } catch {
        // Autoplay handled on next tick
      }
    }
    setIsMonitoring(true);
  };

  const handleUploadVideo = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    stopLoop();
    stopMediaTracks();
    resetSession();
    const url = URL.createObjectURL(file);
    objectUrlRef.current = url;
    setSourceMode('upload');
    setSourceLabel(`ไฟล์อัปโหลด: ${file.name}`);
    const vEl = videoRef.current;
    if (vEl) {
      vEl.src = url;
      vEl.loop = true;
      vEl.muted = true;
      vEl.playsInline = true;
      vEl.load();
      try {
        await vEl.play();
      } catch {
        // Ignore
      }
    }
    setIsMonitoring(true);
    e.target.value = '';
  };

  const riskScore = typeof latest?.riskScore === 'number' ? latest.riskScore : null;
  const riskLevelText = latest?.confirmed
    ? 'CONFIRMED AI / MANIPULATED'
    : latest?.riskLevel || (isMonitoring ? 'ANALYZING...' : 'READY');

  const statusBadgeClass = latest?.confirmed || (riskScore !== null && riskScore >= 65)
    ? 'bg-[#fef2f2] text-[#b91c1c] border-[#fecaca]'
    : riskScore !== null && riskScore >= 38
    ? 'bg-[#fffbeb] text-[#b45309] border-[#fde68a]'
    : isMonitoring
    ? 'bg-[#ecfdf5] text-[#047857] border-[#a7f3d0]'
    : 'bg-[#f4f4f8] text-[#5c5c69] border-[#e4e4ec]';

  const moduleRows = [
    {
      label: 'Spatial AI Detector',
      sub: 'SigLIP2 ONNX DirectML GPU (Head + Portrait)',
      val: latest?.modules?.spatial ?? null,
    },
    {
      label: 'Temporal Consistency',
      sub: 'Optical Flow Slip + Texture Flicker + LAB Drift',
      val: latest?.modules?.temporal ?? null,
    },
    {
      label: 'Frequency & Noise Forensics',
      sub: 'SRM Noise Floor + 2D FFT + DCT + Mask Seam',
      val: latest?.modules?.frequency ?? null,
    },
    {
      label: 'Scene Physics (CMOS Sensor)',
      sub: 'Background Temporal Noise + Rigidity Guard',
      val: latest?.modules?.scene ?? null,
    },
  ];

  // Build SVG sparkline polyline points
  const sparkPoints = history
    .map((val, idx) => {
      const x = history.length <= 1 ? 0 : (idx / (history.length - 1)) * 280;
      const y = 60 - (Math.max(0, Math.min(100, val)) / 100) * 54;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <div className="h-full overflow-y-auto fluent-scroll bg-[#f7f7fb] p-4 sm:p-6">
      <div className="max-w-6xl mx-auto space-y-4">
        {/* Top Lab Header & Live Engine Health */}
        <div className="rounded-3xl bg-white border border-[#e7e7ef] p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="h-8 w-8 rounded-xl bg-[#f4f1fe] text-[#5b3fd4] flex items-center justify-center">
                <Activity className="h-4 w-4" />
              </span>
              <h1 className="text-base sm:text-lg font-bold text-[#1f1f24] tracking-tight">
                Sentinel Deepfake Lab (Live Engine Inspector)
              </h1>
            </div>
            <p className="mt-1 text-xs text-[#666675]">
              ห้องทดลองตรวจสอบระบบหลังบ้านแบบ Real-time — ใช้เอนจินและเกณฑ์เดียวกับที่รันเบื้องหลังในวิดีโอคอล 100%
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-semibold border ${
                health?.available
                  ? 'bg-[#ecfdf5] text-[#047857] border-[#a7f3d0]'
                  : 'bg-[#fef2f2] text-[#b91c1c] border-[#fecaca]'
              }`}
            >
              <Cpu className="h-3.5 w-3.5" />
              <span>
                {health?.available
                  ? health.backend || 'Sentinel Engine Online'
                  : 'Sentinel Engine Offline'}
              </span>
            </span>
          </div>
        </div>

        {/* Source Picker Bar */}
        <div className="rounded-3xl bg-white border border-[#e7e7ef] p-4 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void startWebcam()}
            className={`h-9 px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
              sourceMode === 'webcam'
                ? 'bg-[#5b3fd4] text-white'
                : 'bg-[#f4f1fe] text-[#4c32b8] hover:bg-[#ebe5fd]'
            }`}
          >
            <Camera className="h-3.5 w-3.5" />
            <span>เปิดกล้องเว็บแคมสด</span>
          </button>

          <button
            type="button"
            onClick={() =>
              void startVideoUrl(
                'ai_clip_1',
                '/api/demo-media/ai-test-caller.mp4',
                'คลิปทดสอบ AI #1 (Gemini Veo)',
              )
            }
            className={`h-9 px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
              sourceMode === 'ai_clip_1'
                ? 'bg-[#5b3fd4] text-white'
                : 'bg-[#f4f4f8] text-[#3a3a45] hover:bg-[#ececf3]'
            }`}
          >
            <Film className="h-3.5 w-3.5" />
            <span>ทดสอบคลิป AI #1</span>
          </button>

          <button
            type="button"
            onClick={() =>
              void startVideoUrl(
                'ai_clip_2',
                '/api/demo-media/ai-test-caller-2.mp4',
                'คลิปทดสอบ AI #2',
              )
            }
            className={`h-9 px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
              sourceMode === 'ai_clip_2'
                ? 'bg-[#5b3fd4] text-white'
                : 'bg-[#f4f4f8] text-[#3a3a45] hover:bg-[#ececf3]'
            }`}
          >
            <Film className="h-3.5 w-3.5" />
            <span>ทดสอบคลิป AI #2</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className={`h-9 px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
              sourceMode === 'upload'
                ? 'bg-[#5b3fd4] text-white'
                : 'bg-[#f4f4f8] text-[#3a3a45] hover:bg-[#ececf3]'
            }`}
          >
            <Upload className="h-3.5 w-3.5" />
            <span>อัปโหลดคลิปจากเครื่อง</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="video/*"
            onChange={(e) => void handleUploadVideo(e)}
            className="hidden"
          />

          <div className="ml-auto flex items-center gap-2">
            {sourceMode !== 'none' && (
              <button
                type="button"
                onClick={() => setIsMonitoring((v) => !v)}
                className={`h-9 px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 ${
                  isMonitoring
                    ? 'bg-[#fef2f2] text-[#b91c1c] hover:bg-[#fee2e2]'
                    : 'bg-[#ecfdf5] text-[#047857] hover:bg-[#d1fae5]'
                }`}
              >
                {isMonitoring ? (
                  <>
                    <Square className="h-3.5 w-3.5" />
                    <span>หยุดตรวจ</span>
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5" />
                    <span>เริ่มตรวจต่อ</span>
                  </>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={resetSession}
              className="h-9 px-3 rounded-xl bg-[#f4f4f8] hover:bg-[#ececf3] text-[#4a4a57] text-xs font-semibold inline-flex items-center gap-1"
              title="รีเซ็ตค่าสถิติเซสชัน"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>รีเซ็ต</span>
            </button>
          </div>
        </div>

        {errorText && (
          <div className="rounded-2xl bg-[#fef2f2] border border-[#fecaca] px-4 py-2.5 text-xs text-[#b91c1c]">
            {errorText}
          </div>
        )}

        {/* Main 2-Column Live Telemetry Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left: Video Preview + Live Sparkline */}
          <div className="lg:col-span-7 space-y-4">
            <div className="rounded-3xl bg-[#11131f] border border-[#262a3d] overflow-hidden relative aspect-video flex items-center justify-center">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className={`h-full w-full object-contain ${
                  sourceMode === 'none' ? 'hidden' : 'block'
                }`}
              />
              {/* Real-time Face Tracking, Landmark Mesh & Bounding Box HUD */}
              <canvas
                ref={overlayCanvasRef}
                className={`pointer-events-none absolute inset-0 h-full w-full ${
                  sourceMode === 'none' ? 'hidden' : 'block'
                }`}
              />
              {sourceMode === 'none' && (
                <div className="text-center px-6">
                  <ShieldCheck className="h-10 w-10 text-[#7c5ff0] mx-auto mb-3 opacity-80" />
                  <p className="text-sm font-semibold text-white">
                    พร้อมทดสอบ Sentinel Deepfake Engine
                  </p>
                  <p className="mt-1 text-xs text-white/60">
                    กดเลือก "เปิดกล้องเว็บแคมสด", "ทดสอบคลิป AI", หรือ "อัปโหลดคลิปจากเครื่อง" ด้านบนได้เลย
                  </p>
                </div>
              )}

              {/* Subtle Top-Left Source Label */}
              <div className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-black/60 backdrop-blur-md text-[11px] text-white/90 font-medium">
                {sourceLabel}
              </div>

              {/* Subtle Top-Right Live Verdict Pill */}
              {sourceMode !== 'none' && (
                <div
                  className={`absolute top-3 right-3 px-2.5 py-1 rounded-full text-[11px] font-bold border ${statusBadgeClass}`}
                >
                  {riskLevelText}
                  {riskScore !== null ? ` · ${Math.round(riskScore)}/100` : ''}
                </div>
              )}
            </div>

            {/* Live Risk Timeline Sparkline */}
            <div className="rounded-3xl bg-white border border-[#e7e7ef] p-4 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#1f1f24]">กราฟคะแนนความเสี่ยงตามเวลา (Risk Timeline)</span>
                <span className="text-[11px] text-[#757584] tabular-nums">
                  วิเคราะห์แล้ว {framesAnalyzed} เฟรม · Latency {latest?.latencyMs ?? '--'} ms
                </span>
              </div>
              <div className="h-16 w-full rounded-xl bg-[#fafafd] border border-[#ececf3] px-2 py-1 flex items-center">
                <svg viewBox="0 0 280 64" className="w-full h-full overflow-visible">
                  {/* Threshold 65 line */}
                  <line
                    x1="0"
                    y1={60 - 0.65 * 54}
                    x2="280"
                    y2={60 - 0.65 * 54}
                    stroke="#fca5a5"
                    strokeDasharray="4 4"
                    strokeWidth="1"
                  />
                  {history.length > 1 && (
                    <polyline
                      fill="none"
                      stroke={riskScore !== null && riskScore >= 65 ? '#e11d48' : '#5b3fd4'}
                      strokeWidth="2.2"
                      strokeLinejoin="round"
                      strokeLinecap="round"
                      points={sparkPoints}
                    />
                  )}
                </svg>
              </div>

              {/* Raw Forensic X-Ray Telemetry Grid (Full Transparency) */}
              <div className="pt-2 border-t border-[#ececf3]">
                <div className="text-[11px] font-bold text-[#1f1f24] mb-2">
                  ค่าตรวจจับดิบแบบเรียลไทม์ (Live Forensic X-Ray Telemetry)
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[10.5px] font-mono">
                  <div className="rounded-xl bg-[#fafafd] border border-[#ececf3] p-2">
                    <div className="text-[#858594]">Head AI Crop</div>
                    <div className="font-bold text-[#1f1f24] tabular-nums">
                      {latest?.telemetry?.spatial?.p_fake_tight !== undefined
                        ? `${Math.round(latest.telemetry.spatial.p_fake_tight)}%`
                        : '--'}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#fafafd] border border-[#ececf3] p-2">
                    <div className="text-[#858594]">Portrait AI Crop</div>
                    <div className="font-bold text-[#1f1f24] tabular-nums">
                      {latest?.telemetry?.spatial?.p_fake_wide !== undefined
                        ? `${Math.round(latest.telemetry.spatial.p_fake_wide)}%`
                        : '--'}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#fafafd] border border-[#ececf3] p-2">
                    <div className="text-[#858594]">Temporal Flicker</div>
                    <div className="font-bold text-[#1f1f24] tabular-nums">
                      {latest?.telemetry?.temporal?.flicker_ratio !== undefined
                        ? `${latest.telemetry.temporal.flicker_ratio}x`
                        : '--'}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#fafafd] border border-[#ececf3] p-2">
                    <div className="text-[#858594]">Optical Flow Slip</div>
                    <div className="font-bold text-[#1f1f24] tabular-nums">
                      {latest?.telemetry?.temporal?.flow_slip !== undefined
                        ? latest.telemetry.temporal.flow_slip
                        : '--'}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#fafafd] border border-[#ececf3] p-2">
                    <div className="text-[#858594]">SRM Noise Gap</div>
                    <div className="font-bold text-[#1f1f24] tabular-nums">
                      {latest?.telemetry?.frequency?.noise_gap !== undefined
                        ? latest.telemetry.frequency.noise_gap
                        : '--'}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#fafafd] border border-[#ececf3] p-2">
                    <div className="text-[#858594]">Mask Seam (LAB)</div>
                    <div className="font-bold text-[#1f1f24] tabular-nums">
                      {latest?.telemetry?.frequency?.seam_ratio !== undefined
                        ? `${latest.telemetry.frequency.seam_ratio}x`
                        : '--'}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#fafafd] border border-[#ececf3] p-2">
                    <div className="text-[#858594]">BG CMOS Noise</div>
                    <div className="font-bold text-[#1f1f24] tabular-nums">
                      {latest?.telemetry?.scene?.bg_noise_std !== undefined
                        ? latest.telemetry.scene.bg_noise_std
                        : '--'}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#fafafd] border border-[#ececf3] p-2">
                    <div className="text-[#858594]">Real CMOS Guard</div>
                    <div
                      className={`font-bold tabular-nums ${
                        latest?.telemetry?.scene?.real_sensor_confirmed
                          ? 'text-[#059669]'
                          : 'text-[#d97706]'
                      }`}
                    >
                      {latest?.telemetry?.scene?.real_sensor_confirmed !== undefined
                        ? latest.telemetry.scene.real_sensor_confirmed >= 0.5
                          ? 'CONFIRMED'
                          : 'NOT DETECTED'
                        : '--'}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right: Live Score + Confirmation Gate + 4 Modules + Forensic Reasons */}
          <div className="lg:col-span-5 space-y-4">
            {/* Risk Score & Confirmation Gate Card */}
            <div className="rounded-3xl bg-white border border-[#e7e7ef] p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#7c7c8c]">
                    DETECTION STATUS
                  </div>
                  <div
                    className={`mt-1 text-2xl font-extrabold tabular-nums ${scoreTextColor(
                      riskScore,
                    )}`}
                  >
                    {riskScore !== null ? `${Math.round(riskScore)} / 100` : '-- / 100'}
                  </div>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border ${statusBadgeClass}`}
                >
                  {riskLevelText}
                </span>
              </div>

              {/* Multi-Frame Confirmation Gate */}
              <div className="mt-4 rounded-2xl bg-[#fafafd] border border-[#ececf3] p-3 space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-[#2a2a33]">
                    Multi-Frame Confirmation Gate
                  </span>
                  <span className="font-semibold text-[#5b3fd4] uppercase">
                    {latest?.stage || 'idle'}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px] text-[#666675] tabular-nums">
                  <span>
                    High-Risk Hits: <strong>{latest?.highRiskHits ?? 0}</strong> /{' '}
                    {latest?.requiredHits ?? 5}
                  </span>
                  <span>
                    ต่อเนื่อง: <strong>{latest?.sustainedSec ?? 0}s</strong> / 3.5s
                  </span>
                  <span>
                    Conf: <strong>{Math.round((latest?.confidence ?? 0) * 100)}%</strong>
                  </span>
                </div>
              </div>
            </div>

            {/* 4 Forensic Modules Breakdown */}
            <div className="rounded-3xl bg-white border border-[#e7e7ef] p-5 space-y-3.5">
              <div className="text-xs font-bold text-[#1f1f24]">
                Multi-Layer Module Analysis (Real-time)
              </div>
              {moduleRows.map((m) => (
                <div key={m.label}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#2a2a33]">{m.label}</span>
                    <span className={`font-bold tabular-nums ${scoreTextColor(m.val)}`}>
                      {m.val !== null ? `${Math.round(m.val)}/100` : '--'}
                    </span>
                  </div>
                  <div className="text-[10.5px] text-[#858594]">{m.sub}</div>
                  <div className="mt-1.5 h-2 w-full rounded-full bg-[#ececf3] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${scoreBarColor(
                        m.val,
                      )}`}
                      style={{ width: `${m.val !== null ? Math.max(4, Math.min(100, m.val)) : 0}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>

            {/* Forensic Findings */}
            <div className="rounded-3xl bg-white border border-[#e7e7ef] p-5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#1f1f24] mb-2">
                <ShieldAlert className="h-3.5 w-3.5 text-[#5b3fd4]" />
                <span>หลักฐานที่ระบบตรวจพบ (Forensic Findings)</span>
              </div>
              {latest?.reasons && latest.reasons.length > 0 ? (
                <ul className="space-y-1.5 text-[11.5px] text-[#4a4a57] list-disc pl-4">
                  {latest.reasons.map((r, idx) => (
                    <li key={idx} className="leading-snug">
                      {r}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[11.5px] text-[#858594]">
                  เริ่มเลือกกล้องหรือคลิปทดสอบเพื่อดูหลักฐานการวิเคราะห์แบบเรียลไทม์
                </p>
              )}
            </div>
          </div>
        </div>

        {/* End-to-End Deepfake + Intent Trend -> Trust Score Pipeline */}
        <SystemPipelineDiagram />
      </div>
    </div>
  );
}
