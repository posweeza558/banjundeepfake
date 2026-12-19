import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type { SecurityAlert } from '../types';
import { getRiskMeta } from '../lib/aiFirewall';
import { formatThaiDateTime } from '../lib/chatService';

type HistoryFilter = 'all' | 'high' | 'medium' | 'simulated';

interface SecurityHistoryViewProps {
  alerts: SecurityAlert[];
  loading: boolean;
  onAcknowledge: (alertId: string) => Promise<void>;
  onDelete: (alertId: string) => Promise<void>;
  onInspect: (alert: SecurityAlert) => void;
}

export function SecurityHistoryView({
  alerts,
  loading,
  onAcknowledge,
  onDelete,
  onInspect,
}: SecurityHistoryViewProps) {
  const [filter, setFilter] = useState<HistoryFilter>('all');
  const [busyId, setBusyId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    switch (filter) {
      case 'high':
        return alerts.filter((a) => a.riskLevel === 'high');
      case 'medium':
        return alerts.filter((a) => a.riskLevel === 'medium' || a.riskLevel === 'low');
      case 'simulated':
        return alerts.filter((a) => a.detectionSource === 'simulated');
      default:
        return alerts;
    }
  }, [alerts, filter]);

  const handleAck = async (id: string) => {
    setBusyId(id);
    try {
      await onAcknowledge(id);
    } finally {
      setBusyId(null);
    }
  };

  const handleRemove = async (id: string) => {
    setBusyId(id);
    try {
      await onDelete(id);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="h-full overflow-y-auto fluent-scroll bg-[#f5f5f7] pb-24 md:pb-8">
      <div className="mx-auto max-w-3xl px-4 sm:px-6 pt-6 sm:pt-8 space-y-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#1f1f24]">
            ประวัติการแจ้งเตือน
          </h1>
          <p className="mt-1 text-sm text-[#5c5c66]">
            บันทึกเหตุการณ์ความเสี่ยงที่ตรวจพบในบัญชีของคุณ แยกชัดเจนระหว่างการตรวจจับจริง (Rule-based) และข้อมูลจำลอง
          </p>
        </div>

        {/* Interactive Filter Tabs */}
        <div className="inline-flex items-center gap-1 rounded-xl bg-[#ebebf0] p-1 flex-wrap">
          {(
            [
              { id: 'all', label: `ทั้งหมด (${alerts.length})` },
              {
                id: 'high',
                label: `เสี่ยงสูง (${alerts.filter((a) => a.riskLevel === 'high').length})`,
              },
              {
                id: 'medium',
                label: `เฝ้าระวัง (${alerts.filter((a) => a.riskLevel !== 'high').length})`,
              },
              {
                id: 'simulated',
                label: `จำลอง (${alerts.filter((a) => a.detectionSource === 'simulated').length})`,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap tabular-nums ${
                filter === tab.id
                  ? 'bg-white text-[#1f1f24] shadow-xs'
                  : 'text-[#555563] hover:text-[#1f1f24]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* List */}
        {loading ? (
          <div className="bg-white rounded-2xl border border-[#e6e6ee] py-16 flex items-center justify-center gap-2 text-sm text-[#6b6b78]">
            <Loader2 className="h-4.5 w-4.5 animate-spin text-[#5b3fd4]" />
            <span>กำลังโหลดประวัติความปลอดภัย...</span>
          </div>
        ) : filtered.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#e6e6ee] py-16 px-6 text-center">
            <div className="mx-auto mb-3 h-12 w-12 rounded-2xl bg-[#ecfdf3] text-[#067647] flex items-center justify-center">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <p className="text-sm font-medium text-[#1f1f24]">ไม่พบรายการแจ้งเตือนในหมวดนี้</p>
            <p className="mt-1 text-xs text-[#6b6b78]">
              เมื่อมีข้อความที่เข้าข่ายความเสี่ยงส่งเข้ามา AI Human Firewall จะบันทึกเหตุการณ์ไว้ที่นี่ทันที
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filtered.map((alert) => {
              const meta = getRiskMeta(alert.riskLevel);
              const isBusy = busyId === alert.alertId;
              return (
                <article
                  key={alert.alertId}
                  className="bg-white rounded-2xl border border-[#e6e6ee] p-4 sm:p-5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div
                        className={`h-10 w-10 rounded-xl border ${meta.borderColor} ${meta.bgColor} ${meta.textColor} flex items-center justify-center shrink-0`}
                      >
                        {alert.riskLevel === 'high' ? (
                          <ShieldAlert className="h-5 w-5" />
                        ) : (
                          <AlertTriangle className="h-4.5 w-4.5" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap text-xs">
                          <span className={`font-semibold ${meta.textColor}`}>{meta.label}</span>
                          <span aria-hidden="true" className="text-[#b0b0bd]">
                            ·
                          </span>
                          <span className="text-[#5c5c66]">
                            {alert.detectionSource === 'simulated'
                              ? 'ข้อมูลจำลอง (Simulation)'
                              : 'ตรวจจับจริง (Rule-based)'}
                          </span>
                          <span aria-hidden="true" className="text-[#b0b0bd]">
                            ·
                          </span>
                          <span className="text-[#757584] tabular-nums">
                            {formatThaiDateTime(alert.createdAt)}
                          </span>
                        </div>
                        <h3 className="mt-1 text-[14.5px] font-semibold text-[#1f1f24]">
                          ข้อความจาก {alert.senderName}
                        </h3>
                        <p className="mt-1 text-xs text-[#4f4f5c] leading-relaxed">
                          {alert.reason}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleRemove(alert.alertId)}
                      title="ลบรายการนี้"
                      aria-label="ลบรายการแจ้งเตือน"
                      className="h-8 w-8 rounded-lg flex items-center justify-center text-[#7a7a88] hover:text-[#b42318] hover:bg-[#fef3f2] shrink-0"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="mt-3 rounded-xl bg-[#f5f5f8] px-3.5 py-2 text-xs text-[#3a3a45] break-words">
                    “{alert.messagePreview}”
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-2 flex-wrap">
                    <div className="text-xs text-[#666673]">
                      {alert.status === 'acknowledged' ? (
                        <span className="inline-flex items-center gap-1 text-[#067647] font-medium">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          รับทราบแล้ว
                        </span>
                      ) : alert.status === 'dismissed' ? (
                        <span>ปิดการแจ้งเตือนแล้ว</span>
                      ) : (
                        <span className="text-[#5b3fd4] font-medium">รอการตรวจสอบ</span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onInspect(alert)}
                        className="h-8 px-3 rounded-lg border border-[#dcdce5] text-xs font-medium text-[#2f2f38] hover:bg-[#f6f6fa] transition-colors"
                      >
                        ดูรายละเอียด
                      </button>
                      {alert.status !== 'acknowledged' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleAck(alert.alertId)}
                          className="h-8 px-3 rounded-lg bg-[#5b3fd4] hover:bg-[#4c32b8] text-white text-xs font-medium transition-colors"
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
        )}
      </div>
    </div>
  );
}
