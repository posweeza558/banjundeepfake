import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCheck,
  FileText,
  Image as ImageIcon,
  Search,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  UiAttachmentType,
  UiContact,
  UiMessage,
  UiSecuritySettings,
} from '../data/mockData';
import { getAnalysisStatusBadge } from '../lib/hybridFirewall';
import type { ContactTrustSummary } from '../lib/trustScoreService';
import { ChatHeader } from './ChatHeader';
import { UserAvatar } from './Common';
import { MessageInput } from './MessageInput';

interface ChatRoomPaneProps {
  contact: UiContact;
  trustSummary?: ContactTrustSummary;
  currentUserName: string;
  currentUserPhoto: string;
  messages: UiMessage[];
  securitySettings: UiSecuritySettings;
  chatProtectionEnabled: boolean;
  onBack: () => void;
  onToggleInfoPanel: () => void;
  onToggleChatProtection: () => void;
  onOpenSettings: () => void;
  onSendMessage: (payload: {
    text: string;
    attachmentType?: UiAttachmentType;
    attachmentName?: string;
  }) => void;
  onOpenWarningForMessage: (msg: UiMessage) => void;
  onOpenSampleWarning: () => void;
  isInCall?: boolean;
  isCheckingOutgoing?: boolean;
  restoreDraft?: {
    text: string;
    attachmentType?: UiAttachmentType;
    attachmentName?: string;
    nonce: number;
  } | null;
  onStartCall: (callType: 'voice' | 'video') => void;
}

export function ChatRoomPane({
  contact,
  trustSummary,
  currentUserName,
  currentUserPhoto,
  messages,
  securitySettings,
  chatProtectionEnabled,
  onBack,
  onToggleInfoPanel,
  onToggleChatProtection,
  onOpenSettings,
  onSendMessage,
  onOpenWarningForMessage,
  onOpenSampleWarning,
  isInCall = false,
  isCheckingOutgoing = false,
  restoreDraft = null,
  onStartCall,
}: ChatRoomPaneProps) {
  const [showSearchBar, setShowSearchBar] = useState(false);
  const [roomSearch, setRoomSearch] = useState('');
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const aiProtectionEnabled = securitySettings.chatRiskDetection && chatProtectionEnabled;

  useEffect(() => {
    setShowSearchBar(false);
    setRoomSearch('');
  }, [contact.id]);

  useEffect(() => {
    if (!roomSearch) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length, contact.id, roomSearch]);

  const visibleMessages = useMemo(() => {
    const q = roomSearch.trim().toLowerCase();
    if (!q) return messages;
    return messages.filter((m) => m.text.toLowerCase().includes(q));
  }, [messages, roomSearch]);

  return (
    <div className="flex h-full flex-1 flex-col bg-white min-w-0">
      <ChatHeader
        contact={contact}
        trustSummary={trustSummary}
        securitySettings={securitySettings}
        chatProtectionEnabled={chatProtectionEnabled}
        showSearchBar={showSearchBar}
        isInCall={isInCall}
        onStartCall={onStartCall}
        onBack={onBack}
        onToggleSearch={() => setShowSearchBar((v) => !v)}
        onToggleChatProtection={onToggleChatProtection}
        onOpenSettings={onOpenSettings}
        onToggleInfoPanel={onToggleInfoPanel}
      />

      {/* Optional In-Chat Search Bar */}
      {showSearchBar && (
        <div className="px-4 sm:px-6 py-2.5 bg-[#fafafc] border-b border-[#ededf2] flex items-center gap-2 shrink-0 animate-cr-fade-in">
          <Search className="h-4 w-4 text-[#8c8c9c] shrink-0" />
          <input
            type="text"
            autoFocus
            value={roomSearch}
            onChange={(e) => setRoomSearch(e.target.value)}
            placeholder="ค้นหาข้อความในห้องสนทนานี้..."
            className="flex-1 min-w-0 bg-transparent text-xs sm:text-sm text-[#1f1f24] placeholder:text-[#9898a6] focus:outline-none"
          />
          <button
            type="button"
            onClick={() => {
              setRoomSearch('');
              setShowSearchBar(false);
            }}
            aria-label="ปิดการค้นหาในห้องแชท"
            className="h-7 w-7 rounded-full flex items-center justify-center text-[#757584] hover:bg-[#eaeaef]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Spacious Message Stream (LINE / Messenger / WhatsApp clarity) */}
      <div className="flex-1 overflow-y-auto fluent-scroll px-4 sm:px-7 py-5 space-y-5 bg-white">
        {/* Quiet Protection Intro Divider */}
        <div className="flex flex-col items-center gap-2.5 pb-1">
          <span className="px-3 py-1 rounded-full bg-[#f4f4f8] text-[11px] font-medium text-[#757584]">
            วันนี้
          </span>
          {aiProtectionEnabled ? (
            <p className="inline-flex items-center gap-1.5 text-[11px] text-[#757584] text-center">
              <ShieldCheck className="h-3.5 w-3.5 text-[#5b3fd4] shrink-0" />
              <span>Protection On · CyberRescue ดูแลความปลอดภัยของบทสนทนานี้</span>
            </p>
          ) : (
            <p className="inline-flex items-center gap-1.5 text-[11px] text-[#868694] text-center">
              <ShieldOff className="h-3.5 w-3.5 text-[#868694] shrink-0" />
              <span>Protection Off · บทสนทนานี้ไม่ได้เปิดระบบป้องกัน</span>
            </p>
          )}
        </div>

        {visibleMessages.length === 0 ? (
          <div className="py-12 text-center text-sm text-[#7c7c8c]">
            {roomSearch ? 'ไม่พบข้อความที่ตรงกับคำค้นหา' : 'ยังไม่มีข้อความในห้องสนทนานี้'}
          </div>
        ) : (
          visibleMessages.map((msg) => {
            const isMine = msg.senderId === 'me';
            const showAnalysisFailed =
              aiProtectionEnabled && msg.detectionStatus === 'failed';
            const showRiskNotice =
              !showAnalysisFailed &&
              aiProtectionEnabled &&
              (msg.riskLevel === 'high' || msg.riskLevel === 'medium' || msg.riskLevel === 'low');
            const showAiUnavailableNote =
              !showAnalysisFailed &&
              !showRiskNotice &&
              aiProtectionEnabled &&
              msg.analysisStatus === 'ai_unavailable';
            const statusBadge = getAnalysisStatusBadge(msg.analysisStatus);
            const isHigh = msg.riskLevel === 'high';
            const isLow = msg.riskLevel === 'low';

            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isMine ? 'items-end' : 'items-start'} animate-cr-fade-in`}
              >
                <div
                  className={`flex items-end gap-2.5 max-w-[88%] sm:max-w-[74%] ${
                    isMine ? 'flex-row-reverse' : 'flex-row'
                  }`}
                >
                  <UserAvatar
                    src={isMine ? currentUserPhoto : contact.photoURL}
                    name={isMine ? currentUserName : contact.displayName}
                    size="xs"
                  />

                  <div className={`flex flex-col ${isMine ? 'items-end' : 'items-start'} min-w-0`}>
                    <div
                      className={`px-4 py-2.5 text-[14px] leading-relaxed break-words rounded-2xl ${
                        isMine
                          ? 'bg-[#5b3fd4] text-white rounded-br-[5px] shadow-[0_6px_16px_-8px_rgba(91,63,212,0.5)]'
                          : 'bg-[#f2f3f7] text-[#1f1f26] rounded-bl-[5px]'
                      }`}
                    >
                      {msg.attachmentType && msg.attachmentType !== 'none' && msg.attachmentName && (
                        <div
                          className={`mb-1.5 flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs ${
                            isMine ? 'bg-white/15 text-white' : 'bg-white text-[#3a3a45]'
                          }`}
                        >
                          {msg.attachmentType === 'image' ? (
                            <ImageIcon className="h-4 w-4 shrink-0" />
                          ) : (
                            <FileText className="h-4 w-4 shrink-0" />
                          )}
                          <span className="truncate max-w-[200px]">{msg.attachmentName}</span>
                        </div>
                      )}
                      {msg.text && <p className="whitespace-pre-wrap">{msg.text}</p>}
                    </div>

                    {/* Separate status when analysis failed (never pretend message is safe) */}
                    {showAnalysisFailed && (
                      <div
                        role="status"
                        className="mt-2 max-w-full rounded-2xl border border-[#e2e2ec] bg-[#f7f7fa] px-3.5 py-2 text-left"
                      >
                        <div className="flex items-center gap-1.5 text-[11.5px] font-semibold text-[#52525e]">
                          <ShieldOff className="h-3.5 w-3.5 shrink-0 text-[#757584]" />
                          <span>ไม่สามารถวิเคราะห์ข้อความนี้ได้</span>
                        </div>
                        {msg.detectionError && (
                          <p className="mt-0.5 text-[11px] text-[#757584] leading-snug">
                            {msg.detectionError}
                          </p>
                        )}
                      </div>
                    )}

                    {/* Honest subtle notice when Gemini AI was unavailable on a rule-safe message */}
                    {showAiUnavailableNote && (
                      <div
                        role="status"
                        title={msg.aiUnavailableReason || 'ไม่สามารถเรียกวิเคราะห์ด้วย AI ได้ในขณะนี้'}
                        className="mt-1.5 inline-flex items-center gap-1 rounded-lg bg-[#f4f4f8] px-2 py-0.5 text-[10.5px] text-[#757584]"
                      >
                        <ShieldOff className="h-3 w-3 shrink-0" />
                        <span>AI Analysis Unavailable · ตรวจเบื้องต้นด้วย Rules</span>
                      </div>
                    )}

                    {/* Natural Inline Security Warning for both sent and received messages */}
                    {showRiskNotice && (
                      <button
                        type="button"
                        onClick={() => onOpenWarningForMessage(msg)}
                        className={`mt-2 max-w-full rounded-2xl border px-3.5 py-2.5 text-left transition-opacity hover:opacity-90 ${
                          isHigh
                            ? 'bg-[#fff5f5] border-[#fed7d7]'
                            : isLow
                              ? 'bg-[#f4f1fe] border-[#d9cefb]'
                              : 'bg-[#fffbeb] border-[#fde68a]'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div
                            className={`flex items-center gap-1.5 text-xs font-semibold ${
                              isHigh
                                ? 'text-[#b42318]'
                                : isLow
                                  ? 'text-[#5b3fd4]'
                                  : 'text-[#b45309]'
                            }`}
                          >
                            <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                            <span>
                              {isHigh
                                ? 'ความเสี่ยงสูง · อาจเป็นการหลอกลวง'
                                : isLow
                                  ? 'คำแนะนำความปลอดภัย · เฝ้าระวัง'
                                  : 'ความเสี่ยงปานกลาง · ควรระมัดระวังข้อความนี้'}
                            </span>
                          </div>
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                              statusBadge.tone === 'ai'
                                ? 'bg-white/90 text-[#5b3fd4]'
                                : statusBadge.tone === 'unavailable'
                                  ? 'bg-white/90 text-[#666675]'
                                  : 'bg-white/90 text-[#1d4ed8]'
                            }`}
                          >
                            {statusBadge.tone === 'ai' ? (
                              <Sparkles className="h-2.5 w-2.5" />
                            ) : statusBadge.tone === 'unavailable' ? (
                              <ShieldOff className="h-2.5 w-2.5" />
                            ) : (
                              <ShieldCheck className="h-2.5 w-2.5" />
                            )}
                            <span>{statusBadge.label}</span>
                          </span>
                        </div>
                        {msg.riskReason && (
                          <p className="mt-1 text-[11.5px] text-[#4b4b57] leading-relaxed">
                            {msg.riskReason}
                          </p>
                        )}
                        {msg.evidence && msg.evidence.length > 0 && (
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            {msg.evidence.slice(0, 3).map((ev, idx) => (
                              <span
                                key={`${ev}-${idx}`}
                                className="rounded-md bg-white/80 px-1.5 py-0.5 text-[10.5px] text-[#52525e] border border-black/5 truncate max-w-[180px]"
                              >
                                “{ev}”
                              </span>
                            ))}
                          </div>
                        )}
                        <span
                          className={`mt-1.5 inline-block text-[11.5px] font-medium underline underline-offset-2 ${
                            isHigh
                              ? 'text-[#b42318]'
                              : isLow
                                ? 'text-[#5b3fd4]'
                                : 'text-[#b45309]'
                          }`}
                        >
                          อ่านคำแนะนำเพื่อความปลอดภัย
                        </span>
                      </button>
                    )}

                    <div className="mt-1 px-1 flex items-center gap-1 text-[11px] text-[#9b9ba8] tabular-nums">
                      <span>{msg.timeLabel || 'กำลังส่ง...'}</span>
                      {isMine &&
                        (msg.status === 'read' ? (
                          <span title="อ่านแล้ว" className="inline-flex items-center gap-0.5 text-[#5b3fd4]">
                            <CheckCheck className="h-3.5 w-3.5" />
                          </span>
                        ) : (
                          <span title="ส่งแล้ว" className="inline-flex items-center gap-0.5 text-[#9b9ba8]">
                            <Check className="h-3.5 w-3.5" />
                          </span>
                        ))}
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      <MessageInput
        onSend={onSendMessage}
        onOpenSampleWarning={onOpenSampleWarning}
        isChecking={isCheckingOutgoing}
        restoreDraft={restoreDraft}
      />
    </div>
  );
}
