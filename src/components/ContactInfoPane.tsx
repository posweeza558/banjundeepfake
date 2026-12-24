import { useState } from 'react';
import { Bell, Code2, ShieldAlert, ShieldCheck, ShieldOff, TrendingUp, UserCheck, X } from 'lucide-react';
import type { UiContact, UiRiskLevel } from '../data/mockData';
import type { ContactTrustSummary } from '../lib/trustScoreService';
import { TACTIC_LABELS_TH, type PairIntentLog } from '../lib/conversationIntentEngine';
import { UserAvatar } from './Common';

interface ContactInfoPaneProps {
  contact: UiContact;
  trustSummary?: ContactTrustSummary;
  intentLog?: PairIntentLog | null;
  aiProtectionEnabled: boolean;
  appProtectionEnabled: boolean;
  alertCount: number;
  latestRiskLevel: UiRiskLevel;
  onToggleAiProtection: () => void;
  onResumeMonitoring?: () => void;
  onOpenAlerts: () => void;
  onOpenWarningPopup: () => void;
  onClose?: () => void;
}

const RISK_LABELS: Record<UiRiskLevel, { label: string; color: string }> = {
  safe: { label: 'ปลอดภัย', color: 'text-[#067647]' },
  low: { label: 'เฝ้าระวัง', color: 'text-[#5b3fd4]' },
  medium: { label: 'ควรระมัดระวัง', color: 'text-[#b45309]' },
  high: { label: 'ความเสี่ยงสูง', color: 'text-[#b42318]' },
};

export function ContactInfoPane({
  contact,
  trustSummary,
  intentLog,
  aiProtectionEnabled,
  appProtectionEnabled,
  alertCount,
  latestRiskLevel,
  onToggleAiProtection,
  onResumeMonitoring,
  onOpenAlerts,
  onOpenWarningPopup,
  onClose,
}: ContactInfoPaneProps) {
  const [showJsonLog, setShowJsonLog] = useState(false);
  const risk = RISK_LABELS[latestRiskLevel];
  const trustScore = trustSummary?.score ?? 100;
  const trustBarColor =
    trustScore >= 85
      ? 'bg-[#12b76a]'
      : trustScore >= 60
      ? 'bg-[#f59e0b]'
      : 'bg-[#d92d20]';
  const trustTextColor =
    trustScore >= 85
      ? 'text-[#067647]'
      : trustScore >= 60
      ? 'text-[#b45309]'
      : 'text-[#b42318]';

  return (
    <aside
      aria-label="ข้อมูลคู่สนทนา"
      className="h-full w-full bg-white border-l border-[#ededf2] flex flex-col overflow-y-auto fluent-scroll relative"
    >
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="ปิดข้อมูลคู่สนทนา"
          className="absolute top-3 right-3 h-8 w-8 rounded-full flex items-center justify-center text-[#707080] hover:bg-[#f2f2f6]"
        >
          <X className="h-4 w-4" />
        </button>
      )}

      {/* Large Centered Avatar & Identity */}
      <div className="px-6 pt-8 pb-6 flex flex-col items-center text-center">
        <UserAvatar src={contact.photoURL} name={contact.displayName} size="xl2" />

        <h3 className="mt-4 text-[15.5px] font-semibold tracking-tight text-[#1f1f24]">
          {contact.displayName}
        </h3>
        <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-[#7c7c8c]">
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              contact.isOnline ? 'bg-[#12b76a]' : 'bg-[#c0c0cc]'
            }`}
          />
          <span>{contact.isOnline ? 'ออนไลน์ขณะนี้' : 'ออฟไลน์'}</span>
        </p>

        {/* Clean Action Icons (zero call simulator clutter) */}
        <div className="mt-5 flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={onToggleAiProtection}
            disabled={!appProtectionEnabled}
            title={
              !appProtectionEnabled
                ? 'ปิดจากระดับแอป (เปิดได้ที่หน้าตั้งค่า)'
                : aiProtectionEnabled
                ? 'Protection On · กดเพื่อปิดเฉพาะแชทนี้'
                : 'Protection Off · กดเพื่อเปิดเฉพาะแชทนี้'
            }
            aria-label="สลับการป้องกันภัยของบทสนทนานี้"
            className={`h-9 w-9 rounded-full flex items-center justify-center transition-colors ${
              !appProtectionEnabled
                ? 'bg-[#f3f3f7] text-[#a6a6b4] cursor-not-allowed'
                : aiProtectionEnabled
                ? 'bg-[#f4f1fe] text-[#5b3fd4] hover:bg-[#ebe5fd]'
                : 'bg-[#f3f3f7] text-[#6d6d7c] hover:bg-[#ebe5fd]'
            }`}
          >
            {aiProtectionEnabled ? (
              <ShieldCheck className="h-4 w-4" />
            ) : (
              <ShieldOff className="h-4 w-4" />
            )}
          </button>
          <button
            type="button"
            onClick={onOpenAlerts}
            title="ประวัติการแจ้งเตือน"
            aria-label="ประวัติการแจ้งเตือน"
            className="h-9 w-9 rounded-full bg-[#f3f3f7] text-[#6d6d7c] hover:bg-[#ebe5fd] hover:text-[#5b3fd4] flex items-center justify-center transition-colors"
          >
            <Bell className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onOpenWarningPopup}
            title="ดูตัวอย่างคำเตือน"
            aria-label="ดูตัวอย่างคำเตือน"
            className="h-9 w-9 rounded-full bg-[#f3f3f7] text-[#6d6d7c] hover:bg-[#fef0f0] hover:text-[#c83e3b] flex items-center justify-center transition-colors"
          >
            <ShieldAlert className="h-4 w-4" />
          </button>
          <span
            title={contact.isSuspiciousDemo ? 'บัญชีตัวอย่างสำหรับทดสอบ' : 'ผู้ติดต่อปกติ'}
            className="h-9 w-9 rounded-full bg-[#f3f3f7] text-[#6d6d7c] flex items-center justify-center"
          >
            <UserCheck className="h-4 w-4" />
          </span>
        </div>
      </div>

      {/* Stacked Metadata */}
      <div className="px-6 py-2 space-y-4 flex-1">
        {/* Per-Contact Trust Score Card */}
        <div className="rounded-2xl border border-[#ececf3] bg-[#fafafd] p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-[#6f6f7e]">
              คะแนนความน่าเชื่อถือ
            </span>
            <span className={`text-sm font-bold tabular-nums ${trustTextColor}`}>
              {trustScore} / 100
            </span>
          </div>
          <div className="mt-2 h-2 w-full rounded-full bg-[#e8e8f0] overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${trustBarColor}`}
              style={{ width: `${trustScore}%` }}
            />
          </div>
          <div className={`mt-1.5 text-[11px] font-medium ${trustTextColor}`}>
            {trustSummary?.label || 'น่าเชื่อถือสูง'}
          </div>
          {trustSummary && trustSummary.positiveBonus > 0 && (
            <p className="mt-1.5 text-[10.5px] text-[#067647] leading-snug">
              ความสัมพันธ์ปลอดภัย ({trustSummary.relationshipLabel}) +{trustSummary.positiveBonus} คะแนน
            </p>
          )}
          {trustSummary && trustSummary.deepfakeAlertCount > 0 && (
            <p className="mt-1 text-[10.5px] text-[#b42318] leading-snug">
              พบสัญญาณภาพวิดีโอผิดปกติ {trustSummary.deepfakeAlertCount} เซสชัน (-{trustSummary.totalDeepfakePenalty} คะแนน)
            </p>
          )}
          {trustSummary && trustSummary.intentPenalty > 0 && (
            <p className="mt-1 text-[10.5px] text-[#b45309] leading-snug">
              น้ำหนักพฤติกรรมหลายองค์ประกอบ (-{trustSummary.intentPenalty} คะแนน)
            </p>
          )}
          {intentLog?.rollingState.autoPauseMonitoring && (
            <div className="mt-2 rounded-xl bg-[#ecfdf3] border border-[#abefc6] px-2.5 py-2 text-[10.5px] text-[#067647] space-y-1">
              <div className="font-semibold">พักการตรวจอัตโนมัติ (มั่นใจแล้ว)</div>
              <p className="leading-snug text-[#067647]/90">
                {intentLog.rollingState.autoPauseReason}
              </p>
              {onResumeMonitoring && (
                <button
                  type="button"
                  onClick={onResumeMonitoring}
                  className="text-[10px] font-semibold underline hover:no-underline"
                >
                  เปิดตรวจสอบใหม่ตอนนี้
                </button>
              )}
            </div>
          )}
        </div>

        {/* Incremental Conversation Intent & Token-Saving JSON Log Card */}
        {intentLog && (
          <div className="rounded-2xl border border-[#ececf3] bg-[#fafafd] p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#5b3fd4]">
                <TrendingUp className="h-3.5 w-3.5" />
                <span>เป้าหมายบทสนทนา</span>
              </span>
              <span className="text-[10.5px] font-semibold text-[#666675] tabular-nums">
                Stage {intentLog.rollingState.stage}/5 · {intentLog.rollingState.persuasionScore}%
              </span>
            </div>

            <div className="text-[12px] font-medium text-[#1f1f24] leading-snug">
              {intentLog.rollingState.intentLabel}
            </div>

            <div className="flex items-center justify-between gap-2 text-[10.5px] text-[#5c5c69]">
              <span>ความสัมพันธ์: <strong className="text-[#1f1f24]">{intentLog.rollingState.relationshipLabel}</strong></span>
              <span className="tabular-nums text-[#5b3fd4] font-semibold">
                {intentLog.rollingState.relationshipConfidence}%
              </span>
            </div>

            <div className="text-[10.5px] text-[#666675]">
              {intentLog.rollingState.severityLabel}
            </div>

            {intentLog.rollingState.tactics.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {intentLog.rollingState.tactics.slice(0, 5).map((t) => (
                  <span
                    key={t}
                    className="px-2 py-0.5 rounded-full bg-[#fef3f2] text-[#b42318] text-[10px] font-medium"
                  >
                    {TACTIC_LABELS_TH[t] || t}
                  </span>
                ))}
              </div>
            )}

            {intentLog.rollingState.stage > 0 && (
              <p className="text-[10.5px] text-[#5c5c69] leading-snug">
                <span className="font-semibold text-[#2a2a33]">คาดการณ์ขั้นถัดไป:</span>{' '}
                {intentLog.rollingState.nextExpected}
              </p>
            )}

            <div className="pt-1 border-t border-[#ececf3] flex items-center justify-between gap-2 text-[10px] text-[#757584]">
              <span className="tabular-nums">
                อ่านเดินหน้า {intentLog.totalProcessedMessages} · ประหยัดซ้ำ {intentLog.skippedReReadCount}
                {intentLog.backReferenceCount > 0 ? ` · ย้อนเรฟ ${intentLog.backReferenceCount}` : ''}
              </span>
              <button
                type="button"
                onClick={() => setShowJsonLog((v) => !v)}
                className="inline-flex items-center gap-1 text-[#5b3fd4] hover:text-[#4c32b8] font-semibold shrink-0"
              >
                <Code2 className="h-3 w-3" />
                <span>{showJsonLog ? 'ซ่อน JSON' : 'JSON Log'}</span>
              </button>
            </div>

            {showJsonLog && (
              <pre className="mt-1 max-h-48 overflow-auto rounded-xl bg-[#181622] text-[#d6d3f0] p-2.5 text-[10px] leading-relaxed font-mono whitespace-pre-wrap break-all">
                {JSON.stringify(
                  {
                    pairId: intentLog.pairId,
                    cursor: {
                      lastProcessedMessageId: intentLog.lastProcessedMessageId,
                      totalProcessedMessages: intentLog.totalProcessedMessages,
                      skippedReReadCount: intentLog.skippedReReadCount,
                      backReferenceCount: intentLog.backReferenceCount,
                      lastBackReferencedIds: intentLog.lastBackReferencedIds,
                    },
                    rollingState: intentLog.rollingState,
                    latestBatches: intentLog.entries.slice(0, 3),
                  },
                  null,
                  2,
                )}
              </pre>
            )}
          </div>
        )}

        <div>
          <div className="text-[11px] font-medium text-[#9898a6]">สถานะ</div>
          <div className="mt-0.5 text-[13px] text-[#2a2a33]">{contact.statusText}</div>
        </div>

        <div>
          <div className="text-[11px] font-medium text-[#9898a6]">กลุ่ม</div>
          <div className="mt-0.5 text-[13px] text-[#2a2a33]">{contact.roleLabel}</div>
        </div>

        <div>
          <div className="text-[11px] font-medium text-[#9898a6]">อีเมล</div>
          <div className="mt-0.5 text-[13px] text-[#2a2a33] break-all">
            {contact.emailLabel}
          </div>
        </div>

        <div>
          <div className="text-[11px] font-medium text-[#9898a6]">สถานะการป้องกันแชทนี้</div>
          <div
            className={`mt-0.5 text-[13px] font-medium ${
              aiProtectionEnabled ? 'text-[#5b3fd4]' : 'text-[#757584]'
            }`}
          >
            {aiProtectionEnabled ? 'Protection On' : 'Protection Off'}
          </div>
        </div>

        <div>
          <div className="text-[11px] font-medium text-[#9898a6]">ความปลอดภัยของแชท</div>
          <div className={`mt-0.5 text-[13px] font-medium ${risk.color}`}>{risk.label}</div>
        </div>

        <div>
          <div className="text-[11px] font-medium text-[#9898a6]">ข้อความที่แจ้งเตือน</div>
          <div className="mt-0.5 text-[13px] text-[#2a2a33] tabular-nums">
            {alertCount} รายการ
          </div>
        </div>

        <div>
          <div className="text-[11px] font-medium text-[#9898a6]">เข้าร่วมเมื่อ</div>
          <div className="mt-0.5 text-[13px] text-[#2a2a33] tabular-nums">
            {contact.joinedLabel}
          </div>
        </div>
      </div>

      {/* Calm Report Action matching reference */}
      <div className="px-6 py-6 flex justify-center shrink-0">
        <button
          type="button"
          onClick={onOpenWarningPopup}
          className="h-9 px-6 rounded-full bg-[#fef0f0] hover:bg-[#fee2e2] text-[#c83e3b] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
        >
          <ShieldAlert className="h-3.5 w-3.5" />
          <span>รายงานความเสี่ยง</span>
        </button>
      </div>
    </aside>
  );
}
