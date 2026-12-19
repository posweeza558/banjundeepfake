import { useEffect } from 'react';
import {
  Camera,
  CameraOff,
  Mic,
  MicOff,
  Phone,
  PhoneCall,
  PhoneIncoming,
  PhoneOff,
  ShieldAlert,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { ActiveCallSession, CallMode, UserDirectoryEntry } from '../types';
import { DEMO_ASSETS } from '../lib/chatService';
import { UserAvatar } from './Common';

interface CallSimulationViewProps {
  session: ActiveCallSession | null;
  contacts: UserDirectoryEntry[];
  currentUserName: string;
  currentUserPhoto: string;
  onStartOutgoing: (
    contact: Pick<UserDirectoryEntry, 'uid' | 'displayName' | 'photoURL' | 'statusText'>,
    mode: CallMode,
  ) => void;
  onTriggerIncomingDemo: (mode: CallMode) => void;
  onAcceptCall: () => void;
  onDeclineOrEnd: () => void;
  onToggleMute: () => void;
  onToggleCamera: () => void;
  onToggleSpeaker: () => void;
  onTickDuration: () => void;
}

function formatDuration(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function CallSimulationView({
  session,
  contacts,
  currentUserName,
  currentUserPhoto,
  onStartOutgoing,
  onTriggerIncomingDemo,
  onAcceptCall,
  onDeclineOrEnd,
  onToggleMute,
  onToggleCamera,
  onToggleSpeaker,
  onTickDuration,
}: CallSimulationViewProps) {
  useEffect(() => {
    if (!session || session.state !== 'connected') return;
    const timer = setInterval(() => {
      onTickDuration();
    }, 1000);
    return () => clearInterval(timer);
  }, [session?.state, session, onTickDuration]);

  // Active call UI (outgoing / incoming / connected / ended)
  if (session) {
    const isVideo = session.mode === 'video';
    const isIncoming = session.state === 'incoming';
    const isOutgoing = session.state === 'outgoing';
    const isConnected = session.state === 'connected';
    const isEnded = session.state === 'ended';

    return (
      <div className="h-full w-full flex flex-col bg-[#1b1929] text-white relative overflow-hidden">
        {/* Clear Simulation Notice */}
        <div className="relative z-20 px-4 py-3 flex items-center justify-between gap-2 bg-black/25 border-b border-white/10">
          <div className="text-xs text-white/85 flex items-center gap-2 min-w-0">
            <ShieldAlert className="h-4 w-4 text-[#c4b5fd] shrink-0" />
            <span className="truncate">
              จำลองการโทร (Call Simulation) · ไม่ใช่การโทรจริงผ่าน WebRTC
            </span>
          </div>
          <span className="text-xs text-white/75 tabular-nums shrink-0">
            {isConnected
              ? formatDuration(session.durationSeconds)
              : isIncoming
              ? 'สายเรียกเข้าจำลอง'
              : isOutgoing
              ? 'กำลังเรียก...'
              : 'วางสายแล้ว'}
          </span>
        </div>

        {/* Stage */}
        <div className="flex-1 relative flex flex-col items-center justify-center p-6">
          {isVideo && session.isCameraOn && !isEnded ? (
            <div className="w-full max-w-3xl aspect-video rounded-3xl overflow-hidden bg-[#2b2740] border border-white/15 relative shadow-2xl">
              <img
                src={session.contact.photoURL || DEMO_ASSETS.avatarDemoB}
                alt={session.contact.displayName}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/20" />
              <div className="absolute bottom-4 left-4">
                <div className="text-base font-semibold text-white">
                  {session.contact.displayName}
                </div>
                <div className="text-xs text-white/80">
                  {isConnected
                    ? `กำลังสนทนา · ${formatDuration(session.durationSeconds)}`
                    : isIncoming
                    ? 'สายเรียกเข้า Video Call (จำลอง)'
                    : 'กำลังเชื่อมต่อภาพและเสียง (จำลอง)...'}
                </div>
              </div>

              {/* Self preview corner */}
              <div className="absolute bottom-4 right-4 w-28 sm:w-36 aspect-[4/3] rounded-2xl overflow-hidden border border-white/25 bg-[#35304f] flex items-center justify-center">
                {session.isCameraOn ? (
                  currentUserPhoto ? (
                    <img
                      src={currentUserPhoto}
                      alt={currentUserName}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex flex-col items-center justify-center text-white/85">
                      <Camera className="h-5 w-5 mb-1" />
                      <span className="text-[10px]">กล้องของคุณ</span>
                    </div>
                  )
                ) : (
                  <CameraOff className="h-5 w-5 text-white/60" />
                )}
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center text-center">
              <div className="p-2 rounded-full border border-white/15 bg-white/5">
                <UserAvatar
                  src={session.contact.photoURL}
                  name={session.contact.displayName}
                  size="xl"
                />
              </div>
              <h2 className="mt-5 text-2xl font-semibold text-white">
                {session.contact.displayName}
              </h2>
              <p className="mt-1.5 text-sm text-[#d4d0e6] tabular-nums">
                {isConnected
                  ? formatDuration(session.durationSeconds)
                  : isIncoming
                  ? isVideo
                    ? 'สายเรียกเข้า Video Call (จำลอง)'
                    : 'สายเรียกเข้าเสียง (จำลอง)'
                  : isOutgoing
                  ? isVideo
                    ? 'กำลังโทร Video Call (จำลอง)...'
                    : 'กำลังโทรเสียง (จำลอง)...'
                  : 'สิ้นสุดการจำลองการโทร'}
              </p>
              {session.isSimulatedScamDemo && (
                <div className="mt-4 max-w-sm rounded-2xl border border-[#fedf89]/40 bg-[#b54708]/25 px-4 py-2.5 text-xs text-[#fde68a] leading-relaxed">
                  สายจำลองนี้ใช้เพื่อฝึกสังเกตสายต้องสงสัย ไม่ใช่การตรวจสอบ Deepfake จริงในระยะ Prototype
                </div>
              )}
            </div>
          )}
        </div>

        {/* Bottom Controls */}
        <div className="relative z-20 px-6 pb-8 pt-4 flex items-center justify-center gap-3 sm:gap-5 flex-wrap">
          {isIncoming ? (
            <>
              <button
                type="button"
                onClick={onDeclineOrEnd}
                className="h-14 px-6 rounded-full bg-[#d92d20] hover:bg-[#b42318] text-white text-sm font-medium inline-flex items-center gap-2 transition-colors"
              >
                <PhoneOff className="h-5 w-5" />
                <span>ปฏิเสธสาย</span>
              </button>
              <button
                type="button"
                onClick={onAcceptCall}
                className="h-14 px-6 rounded-full bg-[#12b76a] hover:bg-[#039855] text-white text-sm font-medium inline-flex items-center gap-2 transition-colors"
              >
                <PhoneCall className="h-5 w-5" />
                <span>รับสาย</span>
              </button>
            </>
          ) : isEnded ? (
            <button
              type="button"
              onClick={onDeclineOrEnd}
              className="h-12 px-6 rounded-full bg-white text-[#1f1f24] hover:bg-[#f0f0f4] text-sm font-medium transition-colors"
            >
              กลับไปหน้าจำลองการโทร
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onToggleMute}
                aria-label={session.isMuted ? 'เปิดไมโครโฟน' : 'ปิดไมโครโฟน'}
                title={session.isMuted ? 'เปิดไมโครโฟน' : 'ปิดไมโครโฟน'}
                className={`h-13 w-13 rounded-full flex items-center justify-center transition-colors ${
                  session.isMuted
                    ? 'bg-white text-[#1f1f24]'
                    : 'bg-white/15 hover:bg-white/25 text-white'
                }`}
              >
                {session.isMuted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
              </button>

              {isVideo && (
                <button
                  type="button"
                  onClick={onToggleCamera}
                  aria-label={session.isCameraOn ? 'ปิดกล้อง' : 'เปิดกล้อง'}
                  title={session.isCameraOn ? 'ปิดกล้อง' : 'เปิดกล้อง'}
                  className={`h-13 w-13 rounded-full flex items-center justify-center transition-colors ${
                    !session.isCameraOn
                      ? 'bg-white text-[#1f1f24]'
                      : 'bg-white/15 hover:bg-white/25 text-white'
                  }`}
                >
                  {session.isCameraOn ? (
                    <Video className="h-5 w-5" />
                  ) : (
                    <VideoOff className="h-5 w-5" />
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={onToggleSpeaker}
                aria-label={session.isSpeakerOn ? 'ปิดลำโพง' : 'เปิดลำโพง'}
                title={session.isSpeakerOn ? 'ปิดลำโพง' : 'เปิดลำโพง'}
                className={`h-13 w-13 rounded-full flex items-center justify-center transition-colors ${
                  session.isSpeakerOn
                    ? 'bg-[#6b4ce6] text-white'
                    : 'bg-white/15 hover:bg-white/25 text-white'
                }`}
              >
                {session.isSpeakerOn ? (
                  <Volume2 className="h-5 w-5" />
                ) : (
                  <VolumeX className="h-5 w-5" />
                )}
              </button>

              <button
                type="button"
                onClick={onDeclineOrEnd}
                aria-label="วางสาย"
                title="วางสาย"
                className="h-14 w-14 rounded-full bg-[#d92d20] hover:bg-[#b42318] text-white flex items-center justify-center transition-colors"
              >
                <PhoneOff className="h-6 w-6" />
              </button>
            </>
          )}
        </div>
      </div>
    );
  }

  // Idle launcher
  const demoContactA = {
    uid: 'demo_contact_a',
    displayName: 'ณัฐพล (บัญชีจำลอง)',
    photoURL: DEMO_ASSETS.avatarDemoA,
    statusText: 'คู่สนทนาตัวอย่าง',
  };

  return (
    <div className="h-full overflow-y-auto fluent-scroll bg-[#f5f5f7] pb-24 md:pb-8">
      <div className="mx-auto max-w-3xl px-4 sm:px-6 pt-6 sm:pt-8 space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#1f1f24]">
            จำลองการโทร (Call Simulation)
          </h1>
          <p className="mt-1.5 text-sm text-[#5c5c66] leading-relaxed">
            หน้าจอนี้เป็นการจำลองอินเทอร์เฟซการโทรเสียงและ Video Call สำหรับ Prototype ยังไม่ได้เชื่อมต่อ WebRTC จริง
          </p>
        </div>

        {/* Simulation Actions */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <button
            type="button"
            onClick={() => onStartOutgoing(contacts[0] || demoContactA, 'voice')}
            className="rounded-2xl bg-white border border-[#e6e6ee] hover:border-[#c9bdf7] p-5 text-left transition-colors"
          >
            <div className="h-11 w-11 rounded-xl bg-[#f4f1fe] text-[#5b3fd4] flex items-center justify-center">
              <Phone className="h-5 w-5" />
            </div>
            <div className="mt-3 text-[15px] font-semibold text-[#1f1f24]">โทรออกด้วยเสียง</div>
            <p className="mt-1 text-xs text-[#6b6b78]">จำลองการโทรเสียง ไมค์ ลำโพง และตัวจับเวลา</p>
          </button>

          <button
            type="button"
            onClick={() => onStartOutgoing(contacts[0] || demoContactA, 'video')}
            className="rounded-2xl bg-white border border-[#e6e6ee] hover:border-[#c9bdf7] p-5 text-left transition-colors"
          >
            <div className="h-11 w-11 rounded-xl bg-[#f4f1fe] text-[#5b3fd4] flex items-center justify-center">
              <Video className="h-5 w-5" />
            </div>
            <div className="mt-3 text-[15px] font-semibold text-[#1f1f24]">จำลอง Video Call</div>
            <p className="mt-1 text-xs text-[#6b6b78]">ทดสอบหน้าจอกล้องคู่ ปุ่มเปิด/ปิดกล้อง และไมค์</p>
          </button>

          <button
            type="button"
            onClick={() => onTriggerIncomingDemo('voice')}
            className="rounded-2xl bg-white border border-[#e6e6ee] hover:border-[#c9bdf7] p-5 text-left transition-colors"
          >
            <div className="h-11 w-11 rounded-xl bg-[#fffaeb] text-[#b54708] flex items-center justify-center">
              <PhoneIncoming className="h-5 w-5" />
            </div>
            <div className="mt-3 text-[15px] font-semibold text-[#1f1f24]">ทดสอบสายเรียกเข้า</div>
            <p className="mt-1 text-xs text-[#6b6b78]">จำลองปุ่มรับสายและปฏิเสธสายเมื่อมีผู้โทรเข้า</p>
          </button>
        </div>

        {/* Contact list quick dial */}
        {contacts.length > 0 && (
          <div className="bg-white rounded-2xl border border-[#e6e6ee] overflow-hidden">
            <div className="px-4 py-3 border-b border-[#f0f0f4] text-xs font-semibold text-[#4b4b57]">
              เลือกผู้ติดต่อเพื่อจำลองการโทร
            </div>
            <ul className="divide-y divide-[#f0f0f4]">
              {contacts.slice(0, 8).map((c) => (
                <li key={c.uid} className="px-4 py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <UserAvatar src={c.photoURL} name={c.displayName} size="sm" isOnline={c.isOnline} />
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[#1f1f24] truncate">{c.displayName}</div>
                      <div className="text-xs text-[#6b6b78]">จำลองการโทร</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onStartOutgoing(c, 'voice')}
                      aria-label={`จำลองโทรเสียงหา ${c.displayName}`}
                      className="h-9 w-9 rounded-xl bg-[#f4f1fe] text-[#5b3fd4] hover:bg-[#ebe5fd] flex items-center justify-center"
                    >
                      <Phone className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onStartOutgoing(c, 'video')}
                      aria-label={`จำลอง Video Call หา ${c.displayName}`}
                      className="h-9 w-9 rounded-xl bg-[#f4f1fe] text-[#5b3fd4] hover:bg-[#ebe5fd] flex items-center justify-center"
                    >
                      <Video className="h-4 w-4" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
