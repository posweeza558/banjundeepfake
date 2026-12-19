import { AlertTriangle, Send, ShieldAlert, Sparkles, ShieldCheck, ShieldOff, X } from 'lucide-react';
import { getAnalysisStatusBadge, type HybridAnalysisResult } from '../lib/hybridFirewall';

interface OutgoingWarningModalProps {
  open: boolean;
  draftText: string;
  attachmentName?: string;
  analysis: HybridAnalysisResult | null;
  recipientName: string;
  isSending: boolean;
  onCancel: () => void;
  onConfirmSend: () => void;
}

export function OutgoingWarningModal({
  open,
  draftText,
  attachmentName,
  analysis,
  recipientName,
  isSending,
  onCancel,
  onConfirmSend,
}: OutgoingWarningModalProps) {
  if (!open || !analysis) return null;

  const statusBadge = getAnalysisStatusBadge(analysis.analysisStatus);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="outgoing-risk-title"
    >
      <div className="w-full max-w-md bg-white rounded-3xl border border-[#fecdca] shadow-xl overflow-hidden animate-cr-modal-in">
        {/* Header */}
        <div className="px-6 pt-6 pb-4 bg-[#fef3f2] border-b border-[#fecdca]">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="h-11 w-11 rounded-2xl bg-white border border-[#fecdca] flex items-center justify-center shrink-0 text-[#b42318]">
                <ShieldAlert className="h-6 w-6" />
              </div>
              <div>
                <div className="text-xs font-semibold text-[#b42318]">
                  คำเตือนก่อนส่งข้อความ · ความเสี่ยงสูง
                </div>
                <h2
                  id="outgoing-risk-title"
                  className="text-[16.5px] font-semibold text-[#1f1f24] leading-snug mt-0.5"
                >
                  ต้องการส่งข้อความนี้ถึง {recipientName} หรือไม่?
                </h2>
              </div>
            </div>
            <button
              type="button"
              onClick={onCancel}
              disabled={isSending}
              aria-label="ปิดหน้าต่างคำเตือนก่อนส่ง"
              className="h-8 w-8 rounded-full flex items-center justify-center text-[#5c5c66] hover:bg-black/5 shrink-0"
            >
              <X className="h-4.5 w-4.5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="px-6 py-5 space-y-4">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#6b6b78]">ข้อความที่กำลังจะส่ง</span>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-medium ${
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
            </div>
            <div className="mt-1.5 rounded-2xl bg-[#f5f5f9] px-4 py-3 text-sm text-[#1f1f24] break-words leading-relaxed max-h-32 overflow-y-auto fluent-scroll">
              {draftText ? `“${draftText}”` : `แนบไฟล์: ${attachmentName || ''}`}
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <div className="text-xs font-semibold text-[#1f1f24]">เหตุผลที่ระงับการส่งชั่วคราว</div>
              <p className="mt-1 text-sm text-[#4a4a55] leading-relaxed">
                {analysis.reason || 'ตรวจพบข้อความที่มีสัญญาณความเสี่ยงสูง เช่น ข้อมูลลับ ลิงก์น่าสงสัย หรือการเร่งรัด'}
              </p>
            </div>

            {analysis.evidence.length > 0 && (
              <div>
                <div className="text-xs font-semibold text-[#1f1f24]">หลักฐานที่พบ</div>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {analysis.evidence.slice(0, 4).map((item, idx) => (
                    <span
                      key={`${item}-${idx}`}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#fff5f5] border border-[#fed7d7] px-2.5 py-1 text-[11.5px] text-[#b42318]"
                    >
                      <AlertTriangle className="h-3 w-3 shrink-0" />
                      <span className="truncate max-w-[200px]">{item}</span>
                    </span>
                  ))}
                </div>
              </div>
            )}

            {analysis.advice && (
              <div>
                <div className="text-xs font-semibold text-[#1f1f24]">คำแนะนำ</div>
                <p className="mt-1 text-sm text-[#4a4a55] leading-relaxed">{analysis.advice}</p>
              </div>
            )}
          </div>

          <p className="text-[11px] text-[#757584] leading-snug">
            ความเป็นส่วนตัว: ผลการตรวจสอบก่อนส่งนี้แสดงเฉพาะบนเครื่องของคุณ และจะไม่ถูกส่งไปให้คู่สนทนาเห็น
          </p>
        </div>

        {/* Footer */}
        <div className="px-6 pb-6 pt-1 flex flex-col-reverse sm:flex-row gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={isSending}
            className="flex-1 h-11 rounded-xl border border-[#dcdce5] bg-white hover:bg-[#f6f6fa] text-[#1f1f24] text-sm font-semibold transition-colors whitespace-nowrap"
          >
            ยกเลิกการส่ง
          </button>
          <button
            type="button"
            onClick={onConfirmSend}
            disabled={isSending}
            className="flex-1 h-11 rounded-xl bg-[#b42318] hover:bg-[#912018] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
          >
            <Send className="h-4 w-4" />
            <span>{isSending ? 'กำลังส่ง...' : 'ยืนยันส่งข้อความนี้'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
