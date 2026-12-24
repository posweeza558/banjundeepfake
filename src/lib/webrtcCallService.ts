import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';

export type CallType = 'voice' | 'video';

export type CallStatus =
  | 'ringing'
  | 'accepted'
  | 'rejected'
  | 'ended'
  | 'busy'
  | 'missed';

export type CallUiPhase =
  | 'idle'
  | 'calling'
  | 'incoming'
  | 'connecting'
  | 'connected'
  | 'ended';

export interface SdpDescriptionDoc {
  type: 'offer' | 'answer';
  sdp: string;
}

export interface CallDoc {
  callId: string;
  callerUid: string;
  receiverUid: string;
  participants: string[];
  callerName: string;
  callerPhotoURL: string;
  receiverName: string;
  receiverPhotoURL: string;
  callType: CallType;
  status: CallStatus;
  offer: SdpDescriptionDoc;
  answer?: SdpDescriptionDoc;
  endReason?: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
  answeredAt?: Timestamp | null;
  endedAt?: Timestamp | null;
}

export interface CallIceCandidateDoc {
  candidate: string;
  sdpMid?: string | null;
  sdpMLineIndex?: number | null;
  usernameFragment?: string | null;
  createdAt: Timestamp | null;
}

export interface CallStateSnapshot {
  phase: CallUiPhase;
  callId: string | null;
  callType: CallType;
  direction: 'outgoing' | 'incoming';
  peerUid: string;
  peerName: string;
  peerPhotoURL: string;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  remoteVideoUrl?: string;
  isMicMuted: boolean;
  isCameraOff: boolean;
  facingMode: 'user' | 'environment';
  canSwitchCamera: boolean;
  connectionState: RTCPeerConnectionState | 'new';
  statusText: string;
  endReason: string;
  errorText: string;
  hasTurnServer: boolean;
}

const CALL_RING_TIMEOUT_MS = 45_000;
const MAX_CANDIDATES_LISTEN = 200;

function generateSafeId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 14)
      : Math.random().toString(36).slice(2, 12);
  return `${prefix}_${Date.now()}_${rand}`.slice(0, 128);
}

function truncateText(val: string, maxLen: number): string {
  if (val.length <= maxLen) return val;
  return val.slice(0, maxLen);
}

/**
 * Builds WebRTC ICE server configuration using reliable Google STUN servers
 * plus optional TURN relay servers from Vite environment variables.
 */
export function getIceConfiguration(): {
  config: RTCConfiguration;
  hasTurnServer: boolean;
} {
  const env = import.meta.env;
  const iceServers: RTCIceServer[] = [];
  let hasTurnServer = false;

  if (env.VITE_ICE_SERVERS_JSON) {
    try {
      const parsed = JSON.parse(env.VITE_ICE_SERVERS_JSON) as unknown;
      if (Array.isArray(parsed) && parsed.length > 0) {
        for (const item of parsed) {
          if (item && typeof item === 'object' && 'urls' in item) {
            const server = item as RTCIceServer;
            iceServers.push(server);
            const urls = Array.isArray(server.urls) ? server.urls : [server.urls];
            if (urls.some((u) => typeof u === 'string' && u.toLowerCase().startsWith('turn'))) {
              hasTurnServer = true;
            }
          }
        }
      }
    } catch {
      // Ignore invalid JSON override and fall back to default STUN / TURN vars
    }
  }

  if (iceServers.length === 0) {
    iceServers.push(
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:stun2.l.google.com:19302' },
    );

    const turnUrl = typeof env.VITE_TURN_URL === 'string' ? env.VITE_TURN_URL.trim() : '';
    if (turnUrl) {
      const turnEntry: RTCIceServer = { urls: turnUrl };
      if (env.VITE_TURN_USERNAME) turnEntry.username = String(env.VITE_TURN_USERNAME);
      if (env.VITE_TURN_CREDENTIAL) turnEntry.credential = String(env.VITE_TURN_CREDENTIAL);
      iceServers.push(turnEntry);
      hasTurnServer = true;
    }
  }

  return {
    config: {
      iceServers,
      iceCandidatePoolSize: 4,
    },
    hasTurnServer,
  };
}

export function formatCallDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hrs > 0) return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
  return `${pad(mins)}:${pad(secs)}`;
}

export function mapMediaErrorToThai(error: unknown, callType: CallType): string {
  const name =
    error && typeof error === 'object' && 'name' in error
      ? String((error as { name: string }).name)
      : '';
  const target = callType === 'video' ? 'กล้องและไมโครโฟน' : 'ไมโครโฟน';

  switch (name) {
    case 'NotAllowedError':
    case 'PermissionDeniedError':
      return `ไม่ได้รับอนุญาตให้เข้าถึง${target} กรุณาอนุญาตสิทธิ์ในเบราว์เซอร์แล้วลองใหม่อีกครั้ง`;
    case 'NotFoundError':
    case 'DevicesNotFoundError':
      return `ไม่พบอุปกรณ์${target}บนเครื่องนี้`;
    case 'NotReadableError':
    case 'TrackStartError':
      return `ไม่สามารถเปิด${target}ได้ อาจถูกใช้งานโดยแอปพลิเคชันอื่นอยู่`;
    case 'OverconstrainedError':
      return `ไม่พบ${target}ที่รองรับการตั้งค่าที่ต้องการ`;
    case 'SecurityError':
      return 'การโทรต้องใช้งานผ่านการเชื่อมต่อ HTTPS หรือ localhost เท่านั้น';
    default:
      return `ไม่สามารถเริ่มต้น${target}ได้ กรุณาตรวจสอบอุปกรณ์และลองใหม่`;
  }
}

export async function requestLocalMedia(
  callType: CallType,
  facingMode: 'user' | 'environment' = 'user',
): Promise<MediaStream> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.mediaDevices ||
    typeof navigator.mediaDevices.getUserMedia !== 'function'
  ) {
    throw new Error('เบราว์เซอร์นี้ไม่รองรับการเข้าถึงไมโครโฟนหรือกล้อง');
  }

  const audioConstraints: MediaTrackConstraints = {
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true,
  };

  if (callType === 'voice') {
    return navigator.mediaDevices.getUserMedia({ audio: audioConstraints, video: false });
  }

  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: audioConstraints,
      video: {
        facingMode: { ideal: facingMode },
        width: { ideal: 1280, max: 1920 },
        height: { ideal: 720, max: 1080 },
      },
    });
  } catch (err) {
    const errName =
      err && typeof err === 'object' && 'name' in err
        ? String((err as { name: string }).name)
        : '';
    if (errName === 'OverconstrainedError') {
      return navigator.mediaDevices.getUserMedia({ audio: audioConstraints, video: true });
    }
    throw err;
  }
}

export async function detectMultipleCameras(): Promise<boolean> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.mediaDevices ||
    typeof navigator.mediaDevices.enumerateDevices !== 'function'
  ) {
    return false;
  }
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices.filter((d) => d.kind === 'videoinput').length >= 2;
  } catch {
    return false;
  }
}

function serializeCandidate(candidate: RTCIceCandidate): Omit<CallIceCandidateDoc, 'createdAt'> {
  const json = candidate.toJSON();
  return {
    candidate: truncateText(json.candidate || '', 2048),
    sdpMid: json.sdpMid ? truncateText(json.sdpMid, 64) : null,
    sdpMLineIndex:
      typeof json.sdpMLineIndex === 'number' && Number.isInteger(json.sdpMLineIndex)
        ? json.sdpMLineIndex
        : null,
    usernameFragment: json.usernameFragment
      ? truncateText(json.usernameFragment, 128)
      : null,
  };
}

export async function rejectIncomingCallDoc(
  callId: string,
  reason = 'ปฏิเสธสาย',
): Promise<void> {
  if (!auth.currentUser || !callId) return;
  try {
    await updateDoc(doc(db, 'calls', callId), {
      status: 'rejected',
      endReason: truncateText(reason, 120),
      endedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `calls/${callId}`);
  }
}

export async function markCallBusyDoc(
  callId: string,
  reason = 'คู่สนทนากำลังติดสายอยู่',
): Promise<void> {
  if (!auth.currentUser || !callId) return;
  try {
    await updateDoc(doc(db, 'calls', callId), {
      status: 'busy',
      endReason: truncateText(reason, 120),
      endedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking busy signal (call may have already been canceled by caller)
  }
}

export async function markCallMissedDoc(
  callId: string,
  reason = 'ไม่มีผู้รับสาย',
): Promise<void> {
  if (!auth.currentUser || !callId) return;
  try {
    await updateDoc(doc(db, 'calls', callId), {
      status: 'missed',
      endReason: truncateText(reason, 120),
      endedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking timeout update
  }
}

export async function endCallDoc(
  callId: string,
  reason = 'วางสายแล้ว',
): Promise<void> {
  if (!auth.currentUser || !callId) return;
  try {
    await updateDoc(doc(db, 'calls', callId), {
      status: 'ended',
      endReason: truncateText(reason, 120),
      endedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Call may already be ended/rejected by remote peer
  }
}

/**
 * Listens for active ringing incoming calls targeting the signed-in user.
 */
export function subscribeIncomingCalls(
  receiverUid: string,
  onIncoming: (calls: CallDoc[]) => void,
  onError?: (error: unknown) => void,
): Unsubscribe {
  const q = query(
    collection(db, 'calls'),
    where('receiverUid', '==', receiverUid),
    where('status', '==', 'ringing'),
    limit(10),
  );
  return onSnapshot(
    q,
    (snap) => {
      const calls = snap.docs
        .map((d) => d.data() as CallDoc)
        .sort((a, b) => {
          const msA = a.createdAt && typeof a.createdAt.toMillis === 'function' ? a.createdAt.toMillis() : 0;
          const msB = b.createdAt && typeof b.createdAt.toMillis === 'function' ? b.createdAt.toMillis() : 0;
          return msB - msA;
        });
      onIncoming(calls);
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.LIST, 'calls');
    },
  );
}

/**
 * Manages a single WebRTC peer connection + Firestore signaling lifecycle.
 * Decoupled completely from React components.
 */
export class WebRtcCallSession {
  private pc: RTCPeerConnection | null = null;
  private localStream: MediaStream | null = null;
  private remoteStream: MediaStream | null = null;
  private callId: string | null = null;
  private callType: CallType = 'voice';
  private direction: 'outgoing' | 'incoming' = 'outgoing';
  private facingMode: 'user' | 'environment' = 'user';
  private canSwitchCamera = false;
  private hasTurnServer = false;
  private isMicMuted = false;
  private isCameraOff = false;
  private phase: CallUiPhase = 'idle';
  private peerUid = '';
  private peerName = '';
  private peerPhotoURL = '';
  private statusText = '';
  private endReason = '';
  private errorText = '';
  private connectionState: RTCPeerConnectionState | 'new' = 'new';

  private unsubCallDoc: Unsubscribe | null = null;
  private unsubRemoteCandidates: Unsubscribe | null = null;
  private ringTimeoutId: number | null = null;
  private disposed = false;
  private callDocCreated = false;
  private remoteDescSet = false;
  private pendingLocalCandidates: Array<Omit<CallIceCandidateDoc, 'createdAt'>> = [];
  private pendingRemoteCandidates: RTCIceCandidateInit[] = [];
  private seenRemoteCandidateIds = new Set<string>();
  private onStateChange: (snapshot: CallStateSnapshot) => void;

  constructor(onStateChange: (snapshot: CallStateSnapshot) => void) {
    this.onStateChange = onStateChange;
  }

  private emit(): void {
    this.onStateChange({
      phase: this.phase,
      callId: this.callId,
      callType: this.callType,
      direction: this.direction,
      peerUid: this.peerUid,
      peerName: this.peerName,
      peerPhotoURL: this.peerPhotoURL,
      localStream: this.localStream,
      remoteStream: this.remoteStream,
      isMicMuted: this.isMicMuted,
      isCameraOff: this.isCameraOff,
      facingMode: this.facingMode,
      canSwitchCamera: this.canSwitchCamera,
      connectionState: this.connectionState,
      statusText: this.statusText,
      endReason: this.endReason,
      errorText: this.errorText,
      hasTurnServer: this.hasTurnServer,
    });
  }

  private createPeerConnection(candidateSubcollection: 'offerCandidates' | 'answerCandidates'): RTCPeerConnection {
    const { config, hasTurnServer } = getIceConfiguration();
    this.hasTurnServer = hasTurnServer;

    const pc = new RTCPeerConnection(config);
    this.remoteStream = new MediaStream();

    pc.ontrack = (event) => {
      if (this.disposed) return;
      const incomingTracks =
        event.streams && event.streams[0] ? event.streams[0].getTracks() : [event.track];
      for (const track of incomingTracks) {
        if (!this.remoteStream) this.remoteStream = new MediaStream();
        const exists = this.remoteStream.getTracks().some((t) => t.id === track.id);
        if (!exists) {
          this.remoteStream.addTrack(track);
        }
      }
      this.emit();
    };

    pc.onicecandidate = (event) => {
      if (this.disposed || !event.candidate) return;
      const serialized = serializeCandidate(event.candidate);
      if (!serialized.candidate) return;

      if (!this.callDocCreated || !this.callId) {
        this.pendingLocalCandidates.push(serialized);
        return;
      }
      void this.writeLocalCandidate(this.callId, candidateSubcollection, serialized);
    };

    pc.onconnectionstatechange = () => {
      if (this.disposed || !this.pc) return;
      this.connectionState = this.pc.connectionState;

      if (pc.connectionState === 'connected') {
        this.clearRingTimeout();
        this.phase = 'connected';
        this.statusText = 'เชื่อมต่อแล้ว';
        this.errorText = '';
      } else if (pc.connectionState === 'connecting') {
        if (this.phase !== 'connected') {
          this.phase = 'connecting';
        }
        this.statusText = 'กำลังเชื่อมต่อ...';
      } else if (pc.connectionState === 'disconnected') {
        this.statusText = 'สัญญาณขาดหายชั่วคราว กำลังเชื่อมต่อใหม่...';
      } else if (pc.connectionState === 'failed') {
        this.statusText = this.hasTurnServer
          ? 'การเชื่อมต่อเครือข่ายล้มเหลว'
          : 'เชื่อมต่อโดยตรงไม่ได้ (อาจต้องตั้งค่า TURN Server)';
        this.errorText = this.statusText;
      }
      this.emit();
    };

    pc.oniceconnectionstatechange = () => {
      if (this.disposed || !this.pc) return;
      if (
        (pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') &&
        this.phase !== 'connected'
      ) {
        this.clearRingTimeout();
        this.phase = 'connected';
        this.statusText = 'เชื่อมต่อแล้ว';
        this.errorText = '';
        this.emit();
      }
    };

    this.pc = pc;
    return pc;
  }

  private async writeLocalCandidate(
    callId: string,
    subcollectionName: 'offerCandidates' | 'answerCandidates',
    data: Omit<CallIceCandidateDoc, 'createdAt'>,
  ): Promise<void> {
    if (this.disposed || !auth.currentUser) return;
    const candidateId = generateSafeId('cand');
    try {
      await setDoc(doc(db, 'calls', callId, subcollectionName, candidateId), {
        ...data,
        createdAt: serverTimestamp(),
      });
    } catch {
      // Ignore late candidates arriving right after call end
    }
  }

  private async flushLocalCandidates(
    callId: string,
    subcollectionName: 'offerCandidates' | 'answerCandidates',
  ): Promise<void> {
    const queued = this.pendingLocalCandidates.splice(0);
    for (const cand of queued) {
      await this.writeLocalCandidate(callId, subcollectionName, cand);
    }
  }

  private async flushRemoteCandidates(): Promise<void> {
    if (!this.pc || !this.remoteDescSet) return;
    const queued = this.pendingRemoteCandidates.splice(0);
    for (const cand of queued) {
      try {
        await this.pc.addIceCandidate(new RTCIceCandidate(cand));
      } catch {
        // Ignore stale or duplicate ICE candidates
      }
    }
  }

  private subscribeRemoteCandidates(
    callId: string,
    subcollectionName: 'offerCandidates' | 'answerCandidates',
  ): void {
    const q = query(
      collection(db, 'calls', callId, subcollectionName),
      limit(MAX_CANDIDATES_LISTEN),
    );
    this.unsubRemoteCandidates = onSnapshot(
      q,
      (snap) => {
        if (this.disposed) return;
        for (const change of snap.docChanges()) {
          if (change.type !== 'added') continue;
          if (this.seenRemoteCandidateIds.has(change.doc.id)) continue;
          this.seenRemoteCandidateIds.add(change.doc.id);

          const data = change.doc.data() as CallIceCandidateDoc;
          const init: RTCIceCandidateInit = {
            candidate: data.candidate,
            sdpMid: data.sdpMid ?? undefined,
            sdpMLineIndex: data.sdpMLineIndex ?? undefined,
            usernameFragment: data.usernameFragment ?? undefined,
          };

          if (this.pc && this.remoteDescSet) {
            void this.pc.addIceCandidate(new RTCIceCandidate(init)).catch(() => {});
          } else {
            this.pendingRemoteCandidates.push(init);
          }
        }
      },
      () => {
        // Ignore teardown race errors
      },
    );
  }

  private clearRingTimeout(): void {
    if (this.ringTimeoutId !== null) {
      window.clearTimeout(this.ringTimeoutId);
      this.ringTimeoutId = null;
    }
  }

  private finishLocal(reason: string, errorText = ''): void {
    if (this.disposed) return;
    this.phase = 'ended';
    this.endReason = reason;
    this.errorText = errorText;
    this.statusText = reason;
    this.cleanupMediaAndListeners();
    this.emit();
  }

  public async startOutgoingCall(params: {
    caller: { uid: string; displayName: string; photoURL: string };
    receiver: { uid: string; displayName: string; photoURL: string };
    callType: CallType;
  }): Promise<void> {
    if (!auth.currentUser) {
      this.finishLocal('กรุณาเข้าสู่ระบบก่อนโทรออก', 'กรุณาเข้าสู่ระบบก่อนโทรออก');
      return;
    }
    if (params.caller.uid === params.receiver.uid) {
      this.finishLocal('ไม่สามารถโทรหาบัญชีตนเองได้', 'ไม่สามารถโทรหาบัญชีตนเองได้');
      return;
    }

    const callId = generateSafeId('call');
    this.callId = callId;
    this.callType = params.callType;
    this.direction = 'outgoing';
    this.peerUid = params.receiver.uid;
    this.peerName = params.receiver.displayName || 'ผู้ใช้งาน';
    this.peerPhotoURL = params.receiver.photoURL || '';
    this.phase = 'calling';
    this.statusText = 'กำลังเตรียมอุปกรณ์...';
    this.endReason = '';
    this.errorText = '';
    this.emit();

    try {
      const stream = await requestLocalMedia(params.callType, this.facingMode);
      if (this.disposed) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      this.localStream = stream;
      if (params.callType === 'video') {
        this.canSwitchCamera = await detectMultipleCameras();
      }
      this.statusText = 'กำลังโทรออก...';
      this.emit();

      const pc = this.createPeerConnection('offerCandidates');
      for (const track of stream.getTracks()) {
        pc.addTrack(track, stream);
      }

      const offer = await pc.createOffer({
        offerToReceiveAudio: true,
        offerToReceiveVideo: params.callType === 'video',
      });
      await pc.setLocalDescription(offer);

      if (!offer.sdp) {
        throw new Error('ไม่สามารถสร้างข้อมูลเชื่อมต่อการโทร (SDP Offer) ได้');
      }

      await setDoc(doc(db, 'calls', callId), {
        callId,
        callerUid: params.caller.uid,
        receiverUid: params.receiver.uid,
        participants: [params.caller.uid, params.receiver.uid],
        callerName: truncateText(params.caller.displayName || 'ผู้ใช้งาน', 80),
        callerPhotoURL: truncateText(params.caller.photoURL || '', 500),
        receiverName: truncateText(params.receiver.displayName || 'ผู้ใช้งาน', 80),
        receiverPhotoURL: truncateText(params.receiver.photoURL || '', 500),
        callType: params.callType,
        status: 'ringing',
        offer: {
          type: 'offer',
          sdp: truncateText(offer.sdp, 30_000),
        },
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      this.callDocCreated = true;
      await this.flushLocalCandidates(callId, 'offerCandidates');
      this.subscribeRemoteCandidates(callId, 'answerCandidates');

      this.unsubCallDoc = onSnapshot(
        doc(db, 'calls', callId),
        (snap) => {
          if (this.disposed || !snap.exists()) return;
          const data = snap.data() as CallDoc;

          if (data.status === 'accepted' && data.answer && !this.remoteDescSet && this.pc) {
            this.clearRingTimeout();
            this.phase = 'connecting';
            this.statusText = 'กำลังเชื่อมต่อ...';
            this.emit();

            void this.pc
              .setRemoteDescription(new RTCSessionDescription(data.answer))
              .then(async () => {
                this.remoteDescSet = true;
                await this.flushRemoteCandidates();
              })
              .catch(() => {
                this.finishLocal('ไม่สามารถเชื่อมต่อเสียง/วิดีโอได้', 'การจับคู่สัญญาณล้มเหลว');
              });
          } else if (data.status === 'rejected') {
            this.finishLocal(data.endReason || 'คู่สนทนาปฏิเสธสาย');
          } else if (data.status === 'busy') {
            this.finishLocal(data.endReason || 'คู่สนทนากำลังติดสายอยู่');
          } else if (data.status === 'missed') {
            this.finishLocal(data.endReason || 'ไม่มีผู้รับสาย');
          } else if (data.status === 'ended') {
            this.finishLocal(data.endReason || 'คู่สนทนาวางสายแล้ว');
          }
        },
        () => {
          if (!this.disposed) {
            this.finishLocal('การเชื่อมต่อสัญญาณขัดข้อง', 'ไม่สามารถติดตามสถานะสายได้');
          }
        },
      );

      this.ringTimeoutId = window.setTimeout(() => {
        if (!this.disposed && (this.phase === 'calling' || this.phase === 'incoming')) {
          const id = this.callId;
          if (id) void markCallMissedDoc(id, 'ไม่มีผู้รับสาย');
          this.finishLocal('ไม่มีผู้รับสาย');
        }
      }, CALL_RING_TIMEOUT_MS);
    } catch (error) {
      if (this.callId && this.callDocCreated) {
        void endCallDoc(this.callId, 'ยกเลิกสายเนื่องจากอุปกรณ์ขัดข้อง');
      }
      const msg =
        error instanceof Error &&
        (error.message.includes('เบราว์เซอร์') || error.message.includes('SDP'))
          ? error.message
          : mapMediaErrorToThai(error, params.callType);
      this.finishLocal('ไม่สามารถโทรออกได้', msg);
    }
  }

  public async acceptIncomingCall(call: CallDoc): Promise<void> {
    if (!auth.currentUser) {
      this.finishLocal('กรุณาเข้าสู่ระบบก่อนรับสาย', 'กรุณาเข้าสู่ระบบก่อนรับสาย');
      return;
    }

    this.callId = call.callId;
    this.callType = call.callType;
    this.direction = 'incoming';
    this.peerUid = call.callerUid;
    this.peerName = call.callerName || 'ผู้ใช้งาน';
    this.peerPhotoURL = call.callerPhotoURL || '';
    this.phase = 'connecting';
    this.statusText = 'กำลังเตรียมอุปกรณ์...';
    this.endReason = '';
    this.errorText = '';
    this.emit();

    try {
      const stream = await requestLocalMedia(call.callType, this.facingMode);
      if (this.disposed) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      this.localStream = stream;
      if (call.callType === 'video') {
        this.canSwitchCamera = await detectMultipleCameras();
      }
      this.statusText = 'กำลังเชื่อมต่อ...';
      this.emit();

      const pc = this.createPeerConnection('answerCandidates');
      for (const track of stream.getTracks()) {
        pc.addTrack(track, stream);
      }

      await pc.setRemoteDescription(new RTCSessionDescription(call.offer));
      this.remoteDescSet = true;

      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);

      if (!answer.sdp) {
        throw new Error('ไม่สามารถสร้างข้อมูลตอบรับสาย (SDP Answer) ได้');
      }

      await updateDoc(doc(db, 'calls', call.callId), {
        status: 'accepted',
        answer: {
          type: 'answer',
          sdp: truncateText(answer.sdp, 30_000),
        },
        answeredAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      this.callDocCreated = true;
      await this.flushLocalCandidates(call.callId, 'answerCandidates');
      this.subscribeRemoteCandidates(call.callId, 'offerCandidates');
      await this.flushRemoteCandidates();

      this.unsubCallDoc = onSnapshot(
        doc(db, 'calls', call.callId),
        (snap) => {
          if (this.disposed || !snap.exists()) return;
          const data = snap.data() as CallDoc;
          if (data.status === 'ended') {
            this.finishLocal(data.endReason || 'คู่สนทนาวางสายแล้ว');
          } else if (data.status === 'missed') {
            this.finishLocal(data.endReason || 'ผู้โทรยกเลิกสายแล้ว');
          } else if (data.status === 'rejected') {
            this.finishLocal(data.endReason || 'สายถูกยกเลิกแล้ว');
          }
        },
        () => {
          if (!this.disposed) {
            this.finishLocal('การเชื่อมต่อสัญญาณขัดข้อง', 'ไม่สามารถติดตามสถานะสายได้');
          }
        },
      );
    } catch (error) {
      const msg =
        error instanceof Error &&
        (error.message.includes('เบราว์เซอร์') || error.message.includes('SDP'))
          ? error.message
          : mapMediaErrorToThai(error, call.callType);
      void rejectIncomingCallDoc(call.callId, 'ไม่สามารถเข้าถึงอุปกรณ์เสียง/วิดีโอได้');
      this.finishLocal('ไม่สามารถรับสายได้', msg);
    }
  }

  public toggleMic(): void {
    if (!this.localStream) return;
    const nextMuted = !this.isMicMuted;
    for (const track of this.localStream.getAudioTracks()) {
      track.enabled = !nextMuted;
    }
    this.isMicMuted = nextMuted;
    this.emit();
  }

  public toggleCamera(): void {
    if (!this.localStream || this.callType !== 'video') return;
    const nextOff = !this.isCameraOff;
    for (const track of this.localStream.getVideoTracks()) {
      track.enabled = !nextOff;
    }
    this.isCameraOff = nextOff;
    this.emit();
  }

  public async switchCamera(): Promise<void> {
    if (!this.localStream || !this.pc || this.callType !== 'video') return;
    const nextFacing: 'user' | 'environment' =
      this.facingMode === 'user' ? 'environment' : 'user';

    try {
      const tempStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { exact: nextFacing } },
        audio: false,
      });
      const newVideoTrack = tempStream.getVideoTracks()[0];
      if (!newVideoTrack) return;

      newVideoTrack.enabled = !this.isCameraOff;

      const sender = this.pc
        .getSenders()
        .find((s) => s.track && s.track.kind === 'video');
      if (sender) {
        await sender.replaceTrack(newVideoTrack);
      }

      const oldTracks = this.localStream.getVideoTracks();
      for (const old of oldTracks) {
        this.localStream.removeTrack(old);
        old.stop();
      }
      this.localStream.addTrack(newVideoTrack);
      this.facingMode = nextFacing;
      this.emit();
    } catch {
      // Fallback: ignore if device cannot switch facingMode
    }
  }

  public async hangUp(reason = 'วางสายแล้ว'): Promise<void> {
    const id = this.callId;
    const shouldNotifyRemote = Boolean(id && this.callDocCreated && this.phase !== 'ended');
    this.finishLocal(reason);
    if (shouldNotifyRemote && id) {
      await endCallDoc(id, reason);
    }
  }

  private cleanupMediaAndListeners(): void {
    this.clearRingTimeout();

    if (this.unsubCallDoc) {
      this.unsubCallDoc();
      this.unsubCallDoc = null;
    }
    if (this.unsubRemoteCandidates) {
      this.unsubRemoteCandidates();
      this.unsubRemoteCandidates = null;
    }
    if (this.localStream) {
      for (const track of this.localStream.getTracks()) {
        track.stop();
      }
      this.localStream = null;
    }
    if (this.remoteStream) {
      for (const track of this.remoteStream.getTracks()) {
        track.stop();
      }
      this.remoteStream = null;
    }
    if (this.pc) {
      this.pc.ontrack = null;
      this.pc.onicecandidate = null;
      this.pc.onconnectionstatechange = null;
      this.pc.oniceconnectionstatechange = null;
      this.pc.close();
      this.pc = null;
    }
    this.pendingLocalCandidates = [];
    this.pendingRemoteCandidates = [];
    this.seenRemoteCandidateIds.clear();
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.cleanupMediaAndListeners();
  }
}
