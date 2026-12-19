import { useState } from 'react';
import {
  Bell,
  History,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type { SecurityAlert, UserAccount } from '../types';
import {
  SAMPLE_RISKY_PHRASES,
  TEST_FLAGGED_ACCOUNTS,
  analyzeMessageRisk,
  getRiskMeta,
} from '../lib/aiFirewall';
import { DEMO_ASSETS } from '../lib/chatService';

interface ProtectionViewProps {
  account: UserAccount | null;
  alerts: SecurityAlert[];
  saving: boolean;
  onToggleAiProtection: (enabled: boolean) => Promise<void>;
  onTogglePopupAlerts: (enabled: boolean) => Promise<void>;
  onCreateSimulatedAlert: () => Promise<void>;
  onOpenHistory: () => void;
}

export function ProtectionView({
  account,
  alerts,
  saving,
  onToggleAiProtection,
  onTogglePopupAlerts,
  onCreateSimulatedAlert,
  onOpenHistory,
}: ProtectionViewProps) {
  const [sampleInput, setSampleInput] = useState(SAMPLE_RISKY_PHRASES[0].text);
  const [bannerError, setBannerError] = useState(false);
  const [simLoading, setSimLoading] = useState(false);

  const aiEnabled = account?.aiProtectionEnabled ?? true;
  const popupEnabled = account?.popupAlertsEnabled ?? true;
  const testResult = analyzeMessageRisk(sampleInput);
  const testMeta = getRiskMeta(testResult.riskLevel);

  const highCount = alerts.filter((a) => a.riskLevel === 'high').length;
  const unreadCount = alerts.filter((a) => a.status === 'unread').length;

  const handleSimClick = async () => {
    setSimLoading(true);
    try {
      await onCreateSimulatedAlert();
    } finally {
      setSimLoading(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto fluent-scroll bg-[#f5f5f7] pb-24 md:pb-8">
      <div className="mx-auto max-w-3xl px-4 sm:px-6 pt-6 sm:pt-8 space-y-6">
        {/* Hero Banner */}
        <div className="rounded-3xl bg-white border border-[#e6e6ee] overflow-hidden grid grid-cols-1 sm:grid-cols-12">
          <div className="sm:col-span-7 p-6 flex flex-col justify-center">
            <div className="text-xs font-medium text-[#5b3fd4]">AI Human Firewall</div>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#1f1f24]">
              ระบบป้องกันภัยไซเบอร์
            </h1>
            <p className="mt-2 text-sm text-[#5c5c66] leading-relaxed">
              ตรวจจับข้อความเสี่ยงเฉพาะฝั่งผู้รับด้วย Rule-based Detection และแยกผลจำลองออกจากผลการตรวจจับจริงอย่างชัดเจน
            </p>
            <div className="mt-4 flex items-center gap-4 text-xs text-[#555563] tabular-nums">
              <span>แจ้งเตือนทั้งหมด {alerts.length}</span>
              <span aria-hidden="true">·</span>
              <span>เสี่ยงสูง {highCount}</span>
              <span aria-hidden="true">·</span>
              <span>รอรับทราบ {unreadCount}</span>
            </div>
          </div>
          <div className="sm:col-span-5 bg-[#f4f1fe] min-h-[160px]">
            {!bannerError ? (
              <img
                src={DEMO_ASSETS.firewallBanner}
                alt="AI Human Firewall layered shield graphic"
                referrerPolicy="no-referrer"
                onError={() => setBannerError(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="h-full w-full flex items-center justify-center text-[#5b3fd4]">
                <ShieldCheck className="h-14 w-14" />
              </div>
            )}
          </div>
        </div>

        {/* Protection Toggles */}
        <div className="bg-white rounded-2xl border border-[#e6e6ee] divide-y divide-[#f0f0f4]">
          <div className="p-4 sm:p-5 flex items-center justify-between gap-4">
            <div className="flex items-start gap-3 min-w-0">
              <div
                className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${
                  aiEnabled ? 'bg-[#f4f1fe] text-[#5b3fd4]' : 'bg-[#f2f2f6] text-[#757584]'
                }`}
              >
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <div className="text-[14.5px] font-semibold text-[#1f1f24]">
                  เปิดใช้งาน AI Protection
                </div>
                <p className="mt-0.5 text-xs text-[#666673] leading-relaxed">
                  วิเคราะห์ข้อความที่ได้รับแบบอัตโนมัติเพื่อตรวจจับ OTP รหัสผ่าน ลิงก์น่าสงสัย และบัญชีเฝ้าระวัง
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={aiEnabled}
              disabled={saving}
              onClick={() => void onToggleAiProtection(!aiEnabled)}
              className={`relative inline-flex h-7 w-12 shrink-0 rounded-full transition-colors ${
                aiEnabled ? 'bg-[#5b3fd4]' : 'bg-[#d0d0db]'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5.5 w-5.5 transform rounded-full bg-white shadow-xs transition-transform mt-[3px] ${
                  aiEnabled ? 'translate-x-[23px]' : 'translate-x-[3px]'
                }`}
              />
            </button>
          </div>

          <div className="p-4 sm:p-5 flex items-center justify-between gap-4">
            <div className="flex items-start gap-3 min-w-0">
              <div
                className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${
                  popupEnabled && aiEnabled
                    ? 'bg-[#f4f1fe] text-[#5b3fd4]'
                    : 'bg-[#f2f2f6] text-[#757584]'
                }`}
              >
                <Bell className="h-5 w-5" />
              </div>
              <div>
                <div className="text-[14.5px] font-semibold text-[#1f1f24]">
                  แสดง Popup แจ้งเตือนทันที
                </div>
                <p className="mt-0.5 text-xs text-[#666673] leading-relaxed">
                  เปิดหน้าต่างเตือนภัยทันทีฝั่งผู้รับเมื่อพบข้อความระดับความเสี่ยงต่ำ ปานกลาง หรือสูง
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={popupEnabled}
              disabled={saving || !aiEnabled}
              onClick={() => void onTogglePopupAlerts(!popupEnabled)}
              className={`relative inline-flex h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-50 ${
                popupEnabled ? 'bg-[#5b3fd4]' : 'bg-[#d0d0db]'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5.5 w-5.5 transform rounded-full bg-white shadow-xs transition-transform mt-[3px] ${
                  popupEnabled ? 'translate-x-[23px]' : 'translate-x-[3px]'
                }`}
              />
            </button>
          </div>
        </div>

        {/* Interactive Rule-Based Detection Tester */}
        <div className="bg-white rounded-2xl border border-[#e6e6ee] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div>
              <h2 className="text-[15px] font-semibold text-[#1f1f24]">
                ทดลองตรวจจับข้อความ (Rule-based Sandbox)
              </h2>
              <p className="text-xs text-[#6b6b78] mt-0.5">
                ผลลัพธ์ด้านล่างคำนวณด้วยชุดกฎเดียวกับที่ใช้ในห้องแชทจริง
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleSimClick()}
              disabled={simLoading}
              className="h-9 px-3.5 rounded-xl border border-[#d9cefb] bg-[#f4f1fe] text-[#4c32b8] hover:bg-[#ebe5fd] text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              {simLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              <span>สร้างแจ้งเตือนจำลอง</span>
            </button>
          </div>

          <textarea
            rows={3}
            value={sampleInput}
            onChange={(e) => setSampleInput(e.target.value)}
            placeholder="พิมพ์หรือวางข้อความที่ต้องการตรวจสอบ..."
            className="w-full rounded-xl border border-[#dcdce5] bg-[#fafafc] px-3.5 py-2.5 text-sm text-[#1f1f24] focus:bg-white focus:border-[#5b3fd4] transition-colors"
          />

          <div className="flex flex-wrap gap-1.5">
            {SAMPLE_RISKY_PHRASES.map((phrase) => (
              <button
                key={phrase.id}
                type="button"
                onClick={() => setSampleInput(phrase.text)}
                className="px-3 py-1.5 rounded-lg bg-[#f3f3f7] hover:bg-[#ebe5fd] hover:text-[#4c32b8] text-xs text-[#44444f] transition-colors whitespace-nowrap"
              >
                {phrase.label}
              </button>
            ))}
          </div>

          <div className={`rounded-xl border p-4 ${testMeta.bgColor} ${testMeta.borderColor}`}>
            <div className={`flex items-center gap-2 text-sm font-semibold ${testMeta.textColor}`}>
              {testResult.riskLevel === 'safe' ? (
                <ShieldCheck className="h-4.5 w-4.5" />
              ) : (
                <ShieldAlert className="h-4.5 w-4.5" />
              )}
              <span>{testMeta.label}</span>
              <span aria-hidden="true">·</span>
              <span className="text-xs font-normal">Rule-based Detection</span>
            </div>
            <p className="mt-1.5 text-xs text-[#3f3f4a] leading-relaxed">
              {testResult.reason || 'ไม่พบรูปแบบข้อความที่เข้าข่ายความเสี่ยงในระบบกฎปัจจุบัน'}
            </p>
            {testResult.advice && (
              <p className="mt-1.5 text-xs text-[#555563] leading-relaxed">
                คำแนะนำ: {testResult.advice}
              </p>
            )}
          </div>
        </div>

        {/* Watchlist test accounts & History Shortcut */}
        <div className="bg-white rounded-2xl border border-[#e6e6ee] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-[#1f1f24]">
              เลขบัญชีเฝ้าระวังสำหรับทดสอบ (Test Dataset)
            </h3>
            <p className="mt-1 text-xs text-[#666673] font-mono tabular-nums break-words">
              {TEST_FLAGGED_ACCOUNTS.slice(0, 4).join('  ·  ')}
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenHistory}
            className="h-10 px-4 rounded-xl bg-[#5b3fd4] hover:bg-[#4c32b8] text-white text-xs font-medium inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0"
          >
            <History className="h-4 w-4" />
            <span>ดูประวัติแจ้งเตือน</span>
          </button>
        </div>
      </div>
    </div>
  );
}
