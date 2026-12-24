"""Sentinel Video-Call Deepfake Detection Local HTTP API Service.

Runs silently behind CyberRescue's Express server (default http://127.0.0.1:8765):
  - Shares ONE GPU-accelerated SpatialDetector (SigLIP2 ONNX DirectML / PyTorch) across calls
  - Maintains isolated per-call Temporal, Frequency, Scene Physics, and Fusion state
  - Enforces a strict Multi-Frame Sustained Confirmation Gate so transient red spikes NEVER
    trigger false alarms in a live video call:
      * Requires >= 5 high-risk frames (>= 65) out of the last 8 valid frames
      * AND rolling median >= 66
      * AND sustained anomaly duration >= 3.5 seconds
"""

from __future__ import annotations

import argparse
import base64
from collections import deque
from dataclasses import dataclass, field
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import sys
import threading
import time
from typing import Optional

import cv2
import numpy as np

SERVICE_ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(SERVICE_ROOT))

from config import SentinelConfig
from sentinel.detectors.frequency import FrequencyDetector
from sentinel.detectors.scene_physics import ScenePhysicsDetector
from sentinel.detectors.spatial import SpatialDetector
from sentinel.detectors.temporal import TemporalDetector
from sentinel.face_tracker import FaceTracker
from sentinel.fusion import TemporalScoreFusion
from sentinel.types import ModuleScore, RiskLevel

# Confirmation Gate Constants (prevents single-frame false alarms!)
CONFIRM_WINDOW_SIZE = 8
CONFIRM_REQUIRED_HITS = 5
CONFIRM_HIGH_RISK_THRESHOLD = 65.0
CONFIRM_MEDIAN_THRESHOLD = 66.0
CONFIRM_MIN_CONFIDENCE = 0.50
CONFIRM_MIN_SUSTAINED_SEC = 3.5
SESSION_IDLE_TTL_SEC = 300.0


@dataclass
class CallDetectionSession:
    """Isolated multi-frame forensic state + confirmation gate for one video call."""

    session_id: str
    config: SentinelConfig
    tracker: FaceTracker = field(init=False)
    temporal: TemporalDetector = field(init=False)
    frequency: FrequencyDetector = field(init=False)
    scene_physics: ScenePhysicsDetector = field(init=False)
    fusion: TemporalScoreFusion = field(init=False)

    last_active_ts: float = field(default_factory=time.monotonic)
    frame_index: int = 0

    # Confirmation Gate State Machine: monitoring -> verifying -> confirmed
    recent_valid: deque[tuple[float, float]] = field(
        default_factory=lambda: deque(maxlen=CONFIRM_WINDOW_SIZE)
    )  # (score, confidence)
    first_suspect_ts: Optional[float] = None
    confirmed: bool = False
    confirmed_at: Optional[float] = None
    confirmed_score: Optional[float] = None
    confirmed_reasons: list[str] = field(default_factory=list)
    confirmed_threat_type: str = "none"
    lock: threading.Lock = field(default_factory=threading.Lock)

    def __post_init__(self) -> None:
        # In web video calls (~1.5-2 FPS sampling), lower min_frames_for_verdict to 4 so
        # fusion warms up within ~2.5s while confirmation gate enforces >=3.5s & 5/8 hits
        cfg = SentinelConfig(
            spatial_model_id=self.config.spatial_model_id,
            custom_onnx_path=self.config.custom_onnx_path,
            min_frames_for_verdict=4,
            spatial_interval_frames=1,
            frequency_interval_frames=1,
        )
        self.config = cfg
        self.tracker = FaceTracker(cfg, allow_download=True)
        self.temporal = TemporalDetector(cfg)
        self.frequency = FrequencyDetector(cfg)
        self.scene_physics = ScenePhysicsDetector(window_size=24)
        self.fusion = TemporalScoreFusion(cfg)


class SentinelApiRuntime:
    """Thread-safe holder for shared Spatial AI GPU model + active call sessions."""

    def __init__(self, config: SentinelConfig) -> None:
        self.config = config
        self.spatial = SpatialDetector(config)
        self._spatial_lock = threading.Lock()
        self._sessions_lock = threading.Lock()
        self._sessions: dict[str, CallDetectionSession] = {}

    def load(self) -> bool:
        ok = self.spatial.load()
        print(f"[Sentinel API] Spatial backend: {self.spatial.backend_info}", flush=True)
        return ok

    def _evict_stale_locked(self, now: float) -> None:
        stale = [
            sid for sid, sess in self._sessions.items()
            if (now - sess.last_active_ts) > SESSION_IDLE_TTL_SEC
        ]
        for sid in stale:
            self._sessions.pop(sid, None)

    def get_or_create_session(self, session_id: str) -> CallDetectionSession:
        now = time.monotonic()
        with self._sessions_lock:
            self._evict_stale_locked(now)
            sess = self._sessions.get(session_id)
            if sess is None:
                sess = CallDetectionSession(session_id=session_id, config=self.config)
                self._sessions[session_id] = sess
            sess.last_active_ts = now
            return sess

    def end_session(self, session_id: str) -> bool:
        with self._sessions_lock:
            return self._sessions.pop(session_id, None) is not None

    @property
    def active_session_count(self) -> int:
        with self._sessions_lock:
            return len(self._sessions)

    def analyze_frame(self, session_id: str, frame_bgr: np.ndarray) -> dict:
        t0 = time.perf_counter()
        now = time.monotonic()
        sess = self.get_or_create_session(session_id)

        with sess.lock:
            sess.last_active_ts = now
            sess.frame_index += 1

            roi = sess.tracker.detect_and_extract(frame_bgr)
            if roi is None:
                return {
                    "status": "ok",
                    "sessionId": session_id,
                    "stage": "confirmed" if sess.confirmed else ("verifying" if sess.first_suspect_ts else "monitoring"),
                    "confirmed": sess.confirmed,
                    "riskScore": sess.confirmed_score if sess.confirmed else None,
                    "riskLevel": RiskLevel.NO_FACE.value,
                    "confidence": 0.0,
                    "threatType": sess.confirmed_threat_type if sess.confirmed else "none",
                    "highRiskHits": self._count_hits(sess),
                    "requiredHits": CONFIRM_REQUIRED_HITS,
                    "windowSize": CONFIRM_WINDOW_SIZE,
                    "sustainedSec": round(now - sess.first_suspect_ts, 2) if sess.first_suspect_ts else 0.0,
                    "reasons": sess.confirmed_reasons if sess.confirmed else ["No face in frame"],
                    "latencyMs": round((time.perf_counter() - t0) * 1000.0, 1),
                }

            # Shared GPU inference behind lightweight lock (~32ms on RTX 3050 DirectML)
            with self._spatial_lock:
                spatial_res = self.spatial.analyze(roi, run_inference=True)

            temporal_res = sess.temporal.analyze(roi, spatial_score=spatial_res.score)
            freq_res = sess.frequency.analyze(roi, run_analysis=True)
            scene_res = sess.scene_physics.analyze(frame_bgr, roi)
            idle_liveness = ModuleScore(name="Active Liveness", score=None, confidence=0.0)

            fusion_out = sess.fusion.fuse(
                roi=roi,
                spatial=spatial_res,
                temporal=temporal_res,
                frequency=freq_res,
                liveness=idle_liveness,
                scene=scene_res,
            )

            # Determine threat category label
            threat_type = "none"
            joined_reasons = " ".join(fusion_out.reasons).lower()
            if "full-frame ai" in joined_reasons:
                threat_type = "full_frame_ai"
            elif "face swap" in joined_reasons or "partial face" in joined_reasons:
                threat_type = "face_swap"
            elif fusion_out.risk_level == RiskLevel.LIKELY_MANIPULATED:
                threat_type = "ai_manipulation"

            # --- Multi-Frame Sustained Confirmation Gate ---
            # Ignore low-quality / warmup frames so they never falsely confirm OR prematurely wipe state
            is_valid_verdict = (
                fusion_out.smoothed_score is not None
                and fusion_out.risk_level != RiskLevel.INSUFFICIENT_EVIDENCE
                and fusion_out.confidence >= CONFIRM_MIN_CONFIDENCE
            )

            if is_valid_verdict and fusion_out.smoothed_score is not None:
                score_val = float(fusion_out.smoothed_score)
                sess.recent_valid.append((score_val, fusion_out.confidence))

                if score_val >= CONFIRM_HIGH_RISK_THRESHOLD:
                    if sess.first_suspect_ts is None:
                        sess.first_suspect_ts = now
                else:
                    # If high-risk hits fall back to <=1 in window, reset suspicion timer cleanly
                    if not sess.confirmed and self._count_hits(sess) <= 1:
                        sess.first_suspect_ts = None

                hits = self._count_hits(sess)
                sustained = (now - sess.first_suspect_ts) if sess.first_suspect_ts is not None else 0.0
                med_score = float(np.median([s for s, _ in sess.recent_valid])) if sess.recent_valid else 0.0

                if (
                    not sess.confirmed
                    and hits >= CONFIRM_REQUIRED_HITS
                    and med_score >= CONFIRM_MEDIAN_THRESHOLD
                    and sustained >= CONFIRM_MIN_SUSTAINED_SEC
                ):
                    sess.confirmed = True
                    sess.confirmed_at = now
                    sess.confirmed_score = round(med_score, 1)
                    sess.confirmed_reasons = list(fusion_out.reasons[:4])
                    sess.confirmed_threat_type = threat_type if threat_type != "none" else "ai_manipulation"

            hits = self._count_hits(sess)
            sustained = (now - sess.first_suspect_ts) if sess.first_suspect_ts is not None else 0.0
            stage = "confirmed" if sess.confirmed else ("verifying" if sess.first_suspect_ts is not None else "monitoring")

            fh, fw = frame_bgr.shape[:2]
            fw_f = float(max(1, fw))
            fh_f = float(max(1, fh))
            face_payload = None
            if roi is not None and roi.box is not None:
                b = roi.box
                lm_norm: list[list[float]] = []
                if b.landmarks_5 is not None and len(b.landmarks_5) >= 5:
                    for pt in b.landmarks_5[:5]:
                        lm_norm.append([
                            round(float(pt[0]) / fw_f, 4),
                            round(float(pt[1]) / fh_f, 4),
                        ])
                face_payload = {
                    "bbox": [
                        round(float(b.x1) / fw_f, 4),
                        round(float(b.y1) / fh_f, 4),
                        round(float(b.x2) / fw_f, 4),
                        round(float(b.y2) / fh_f, 4),
                    ],
                    "landmarks": lm_norm,
                    "yaw": round(float(b.yaw), 1),
                    "pitch": round(float(b.pitch), 1),
                    "brightness": round(float(roi.brightness), 1),
                    "sharpness": round(float(roi.sharpness), 1),
                    "qualityOk": bool(roi.quality_ok),
                }

            def _clean_metrics(m: dict) -> dict[str, float]:
                out: dict[str, float] = {}
                for k, v in (m or {}).items():
                    try:
                        out[str(k)] = round(float(v), 3)
                    except (TypeError, ValueError):
                        pass
                return out

            return {
                "status": "ok",
                "sessionId": session_id,
                "stage": stage,
                "confirmed": sess.confirmed,
                "riskScore": round(float(fusion_out.smoothed_score), 1) if fusion_out.smoothed_score is not None else None,
                "riskLevel": fusion_out.risk_level.value,
                "confidence": round(float(fusion_out.confidence), 2),
                "threatType": sess.confirmed_threat_type if sess.confirmed else threat_type,
                "highRiskHits": hits,
                "requiredHits": CONFIRM_REQUIRED_HITS,
                "windowSize": CONFIRM_WINDOW_SIZE,
                "sustainedSec": round(sustained, 2),
                "reasons": sess.confirmed_reasons if sess.confirmed else fusion_out.reasons[:4],
                "modules": {
                    "spatial": round(spatial_res.score, 1) if spatial_res.score is not None else None,
                    "temporal": round(temporal_res.score, 1) if temporal_res.score is not None else None,
                    "frequency": round(freq_res.score, 1) if freq_res.score is not None else None,
                    "scene": round(scene_res.score, 1) if scene_res.score is not None else None,
                },
                "face": face_payload,
                "telemetry": {
                    "spatial": _clean_metrics(spatial_res.metrics),
                    "temporal": _clean_metrics(temporal_res.metrics),
                    "frequency": _clean_metrics(freq_res.metrics),
                    "scene": _clean_metrics(scene_res.metrics),
                },
                "latencyMs": round((time.perf_counter() - t0) * 1000.0, 1),
            }

    @staticmethod
    def _count_hits(sess: CallDetectionSession) -> int:
        return sum(
            1 for sc, conf in sess.recent_valid
            if sc >= CONFIRM_HIGH_RISK_THRESHOLD and conf >= CONFIRM_MIN_CONFIDENCE
        )


def decode_base64_frame(frame_b64: str) -> Optional[np.ndarray]:
    if not frame_b64:
        return None
    if "," in frame_b64:
        frame_b64 = frame_b64.split(",", 1)[1]
    try:
        raw = base64.b64decode(frame_b64, validate=False)
        arr = np.frombuffer(raw, dtype=np.uint8)
        img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
        return img
    except Exception:
        return None


def make_handler(runtime: SentinelApiRuntime):
    class SentinelHandler(BaseHTTPRequestHandler):
        def log_message(self, format: str, *args) -> None:
            # Keep logs quiet unless debugging
            pass

        def _send_json(self, code: int, payload: dict) -> None:
            body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
            self.send_response(code)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(body)

        def _read_json_body(self, max_bytes: int = 1_500_000) -> Optional[dict]:
            length = int(self.headers.get("Content-Length", "0"))
            if length <= 0 or length > max_bytes:
                return None
            raw = self.rfile.read(length)
            try:
                data = json.loads(raw.decode("utf-8"))
                return data if isinstance(data, dict) else None
            except Exception:
                return None

        def do_GET(self) -> None:
            if self.path == "/health":
                self._send_json(
                    200,
                    {
                        "status": "ok",
                        "ready": runtime.spatial.is_ready,
                        "backend": runtime.spatial.backend_info,
                        "activeSessions": runtime.active_session_count,
                    },
                )
                return
            self._send_json(404, {"status": "error", "message": "Not found"})

        def do_POST(self) -> None:
            if self.path == "/analyze-frame":
                body = self._read_json_body()
                if not body:
                    self._send_json(400, {"status": "error", "message": "Invalid JSON body"})
                    return
                session_id = str(body.get("sessionId") or "").strip()[:128]
                frame_b64 = str(body.get("frameBase64") or "")
                if not session_id or not frame_b64:
                    self._send_json(400, {"status": "error", "message": "sessionId and frameBase64 required"})
                    return
                frame = decode_base64_frame(frame_b64)
                if frame is None or frame.size == 0:
                    self._send_json(400, {"status": "error", "message": "Invalid image payload"})
                    return
                result = runtime.analyze_frame(session_id, frame)
                self._send_json(200, result)
                return

            if self.path == "/session-end":
                body = self._read_json_body(max_bytes=16_384)
                session_id = str((body or {}).get("sessionId") or "").strip()[:128]
                removed = runtime.end_session(session_id) if session_id else False
                self._send_json(200, {"status": "ok", "removed": removed})
                return

            self._send_json(404, {"status": "error", "message": "Not found"})

    return SentinelHandler


def main() -> int:
    parser = argparse.ArgumentParser(description="Sentinel Video-Call Deepfake API Server")
    parser.add_argument("--host", default=os.environ.get("SENTINEL_HOST", "127.0.0.1"))
    parser.add_argument("--port", type=int, default=int(os.environ.get("SENTINEL_PORT", "8765")))
    parser.add_argument("--device", default="auto", choices=["auto", "cuda", "cpu"])
    args = parser.parse_args()

    cfg = SentinelConfig(device=args.device)
    runtime = SentinelApiRuntime(cfg)
    runtime.load()

    server = ThreadingHTTPServer((args.host, args.port), make_handler(runtime))
    print(f"[Sentinel API] Listening on http://{args.host}:{args.port} (ready={runtime.spatial.is_ready})", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
