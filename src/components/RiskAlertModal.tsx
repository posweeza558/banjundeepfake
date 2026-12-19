import { AlertTriangle, Bell, ShieldAlert, ShieldCheck, ShieldOff, Sparkles, X } from 'lucide-react';
import type { DetectionSource, RiskLevel } from '../types';
import { getRiskMeta, type AnalysisStatus } from '../lib/aiFirewall';
import { getAnalysisStatusBadge } from '../lib/hybridFirewall';

export interface ActiveRiskPopup {
  alertId?: string;
  senderName: string;
  messageText: string;
  riskLevel: RiskLevel;
  reason: string;
  advice: string;
  detectionSource: DetectionSource;
  analysisStatus?: AnalysisStatus;
  evidence?: string[];
  aiUnavailableReason?: string;
}

interface RiskAlertModalProps {
  popup: ActiveRiskPopup | null;
  onAcknowledge: () => void;
  onDismiss: () => void;
  onViewHistory: () => void;
}

export function RiskAlertModal({
  popup,
  onAcknowledge,
  onDismiss,
  onViewHistory,
}: RiskAlertModalProps) {
  if (!popup) return null;

  const meta = getRiskMeta(popup.riskLevel);
  const isHigh = popup.riskLevel === 'high';
  const statusBadge = getAnalysisStatusBadge(popup.analysisStatus);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="risk-alert-title"
    >
      <div className="w-full max-w-md bg-white rounded-3xl border border-[#e6e6ee] shadow-xl overflow-hidden animate-cr-modal-in">
        {/* Header */}
        <div className={`px-6 pt-6 pb-4 ${meta.bgColor} border-b ${meta.borderColor}`}>
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div
                className={`h-11 w-11 rounded-2xl bg-white border ${meta.borderColor} flex items-center justify-center shrink-0 ${meta.textColor}`}
              >
                {isHigh ? (
                  <ShieldAlert className="h-6 w-6" />
                ) : (
                  <AlertTriangle className="h-5 w-5" />
                )}
              </div>
              <div>
                <div className={`text-xs font-semibold ${meta.textColor}`}>
                  การแจ้งเตือนความปลอดภัย · {meta.label}
                </div>
                <h2
                  id="risk-alert-title"
                  className="text-[17px] font-semibold text-[#1f1f24] leading-snug mt-0.5"
                >
                  {meta.headline}
                </h2>
              </div>
            </div>
            <button
              type="button"
              onClick={onDismiss}
              aria-label="ปิดหน้าต่างแจ้งเตือน"
              className="h-8 w-8 rounded-full flex items-center justify-center text-[#5c5c66] hover:bg-black/5 shrink-0"
            >
              <X className="h-4.5 w-4.5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="px-6 py-5 space-y-4">
          <div>
            <div className="text-xs font-medium text-[#6b6b78]">
              ข้อความจาก {popup.senderName}
            </div>
            <div className="mt-1.5 rounded-2xl bg-[#f5f5f9] px-4 py-3 text-sm text-[#1f1f24] break-words leading-relaxed">
              “{popup.messageText}”
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <div className="text-xs font-semibold text-[#1f1f24]">เหตุผลที่แจ้งเตือน</div>
              <p className="mt-1 text-sm text-[#4a4a55] leading-relaxed">
                {popup.reason || 'ตรวจพบข้อความที่อาจเข้าข่ายการหลอกลวง'}
              </p>
            </div>
            {popup.evidence && popup.evidence.length > 0 && (
              <div>
                <div className="text-xs font-semibold text-[#1f1f24]">หลักฐานที่พบ</div>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {popup.evidence.slice(0, 4).map((ev, idx) => (
                    <span
                      key={`${ev}-${idx}`}
                      className="rounded-lg bg-[#f5f5f9] border border-[#e6e6ee] px-2.5 py-1 text-[11.5px] text-[#3a3a45]"
                    >
                      “{ev}”
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div>
              <div className="text-xs font-semibold text-[#1f1f24]">คำแนะนำเพื่อความปลอดภัย</div>
              <p className="mt-1 text-sm text-[#4a4a55] leading-relaxed">
                {popup.advice || 'โปรดตรวจสอบตัวตนผู้ส่งก่อนโอนเงินหรือส่งข้อมูลสำคัญ'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {popup.detectionSource === 'simulated' ? (
              <p className="text-[11px] text-[#868694]">
                ตัวอย่างการแสดงผลแจ้งเตือนภายในหน้าต่างแชท (Simulated Demo)
              </p>
            ) : (
              <>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10.5px] font-medium ${
                    statusBadge.tone === 'ai'
                      ? 'bg-[#f4f1fe] text-[#5b3fd4]'
                      : statusBadge.tone === 'unavailable'
                        ? 'bg-[#f2f2f7] text-[#666675]'
                        : 'bg-[#eff6ff] text-[#1d4ed8]'
                  }`}
                >
                  {statusBadge.tone === 'ai' ? (
                    <Sparkles className="h-3 w-3" />
                  ) : statusBadge.tone === 'unavailable' ? (
                    <ShieldOff className="h-3 w-3" />
                  ) : (
                    <ShieldCheck className="h-3 w-3" />
                  )}
                  <span>{statusBadge.label}</span>
                </span>
                {popup.aiUnavailableReason && (
                  <span className="text-[11px] text-[#757584]">
                    {popup.aiUnavailableReason}
                  </span>
                )}
              </>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-6 pb-6 pt-1 flex flex-col sm:flex-row gap-2">
          <button
            type="button"
            onClick={onAcknowledge}
            className="flex-1 h-11 rounded-xl bg-[#5b3fd4] hover:bg-[#4c32b8] text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
          >
            <ShieldCheck className="h-4 w-4" />
            <span>รับทราบและระมัดระวัง</span>
          </button>
          <button
            type="button"
            onClick={onViewHistory}
            className="h-11 px-4 rounded-xl border border-[#dcdce5] bg-white hover:bg-[#f6f6fa] text-[#2a2a33] text-sm font-medium inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <Bell className="h-4 w-4" />
            <span>ดูรายการทั้งหมด</span>
          </button>
        </div>
      </div>
    </div>
  );
}
