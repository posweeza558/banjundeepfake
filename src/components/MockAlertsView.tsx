import { AlertTriangle, CheckCircle2, ShieldAlert, ShieldCheck } from 'lucide-react';
import type { UiWarningAlert } from '../data/mockData';

interface MockAlertsViewProps {
  alerts: UiWarningAlert[];
  onInspect: (alert: UiWarningAlert) => void;
  onAcknowledge: (alertId: string) => void;
  onOpenSamplePopup: () => void;
}

export function MockAlertsView({
  alerts,
  onInspect,
  onAcknowledge,
  onOpenSamplePopup,
}: MockAlertsViewProps) {
  return (
    <div className="h-full overflow-y-auto fluent-scroll bg-[#f7f7fa] pb-24 md:pb-8">
      <div className="mx-auto max-w-3xl px-4 sm:px-6 pt-7 space-y-5">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-[#1f1f24]">
              การแจ้งเตือน AI Human Firewall
            </h1>
            <p className="mt-1 text-sm text-[#666675]">
              รายการแจ้งเตือนตัวอย่าง (Mock UI Data) เพื่อทดสอบหน้าต่างเตือนภัยและสถานะรับทราบ
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenSamplePopup}
            className="h-10 px-4 rounded-xl bg-[#5b3fd4] hover:bg-[#4c32b8] text-white text-xs font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap"
          >
            <ShieldAlert className="h-4 w-4" />
            <span>เปิด Popup เตือนภัย</span>
          </button>
        </div>

        <div className="space-y-3">
          {alerts.map((alert) => {
            const isHigh = alert.riskLevel === 'high';
            return (
              <article
                key={alert.id}
                className="bg-white rounded-2xl border border-[#e7e7ef] p-5 space-y-3"
              >
                <div className="flex items-start gap-3">
                  <div
                    className={`h-10 w-10 rounded-xl border flex items-center justify-center shrink-0 ${
                      isHigh
                        ? 'bg-[#fef3f2] border-[#fecdca] text-[#b42318]'
                        : 'bg-[#fffaeb] border-[#fedf89] text-[#b54708]'
                    }`}
                  >
                    {isHigh ? (
                      <ShieldAlert className="h-5 w-5" />
                    ) : (
                      <AlertTriangle className="h-4.5 w-4.5" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-xs flex-wrap">
                      <span
                        className={`font-semibold ${
                          isHigh ? 'text-[#b42318]' : 'text-[#b54708]'
                        }`}
                      >
                        {isHigh ? 'ความเสี่ยงสูง' : 'ความเสี่ยงปานกลาง'}
                      </span>
                      <span aria-hidden="true" className="text-[#c0c0cc]">
                        ·
                      </span>
                      <span className="text-[#787886]">{alert.contactName}</span>
                      <span aria-hidden="true" className="text-[#c0c0cc]">
                        ·
                      </span>
                      <span className="text-[#8e8e9c] tabular-nums">{alert.timeLabel}</span>
                    </div>
                    <h2 className="mt-1 text-[15px] font-semibold text-[#1f1f24]">
                      {alert.title}
                    </h2>
                    <p className="mt-1 text-xs text-[#555563] leading-relaxed">{alert.reason}</p>
                  </div>
                </div>

                <div className="rounded-xl bg-[#f5f5f9] px-3.5 py-2.5 text-xs text-[#3a3a45]">
                  “{alert.messagePreview}”
                </div>

                <div className="flex items-center justify-between gap-3 flex-wrap pt-1">
                  <div className="text-xs">
                    {alert.acknowledged ? (
                      <span className="inline-flex items-center gap-1 text-[#067647] font-medium">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        รับทราบแล้ว
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[#5b3fd4] font-medium">
                        <ShieldCheck className="h-3.5 w-3.5" />
                        รอการตรวจสอบ
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onInspect(alert)}
                      className="h-8 px-3 rounded-lg border border-[#dcdce5] text-xs font-medium text-[#2f2f38] hover:bg-[#f6f6fa]"
                    >
                      ดู Popup
                    </button>
                    {!alert.acknowledged && (
                      <button
                        type="button"
                        onClick={() => onAcknowledge(alert.id)}
                        className="h-8 px-3 rounded-lg bg-[#5b3fd4] hover:bg-[#4c32b8] text-white text-xs font-medium"
                      >
                        รับทราบ
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </div>
  );
}
