import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Bell,
  Check,
  Loader2,
  LogOut,
  MessageSquareWarning,
  ScanFace,
  ShieldCheck,
  ShieldOff,
} from 'lucide-react';
import {
  MOCK_ASSETS,
  type UiContact,
  type UiConversation,
  type UiSecuritySettings,
  type UiUserProfile,
} from '../data/mockData';
import { UserAvatar } from './Common';
import { SystemPipelineDiagram } from './SystemPipelineDiagram';

interface SettingsViewProps {
  profile: UiUserProfile & { userId?: string };
  conversations: UiConversation[];
  contacts: UiContact[];
  onUpdateProfile: (
    next: Partial<UiUserProfile> & { userId?: string },
  ) => Promise<void> | void;
  onUpdateSecurity: (
    next: UiSecuritySettings,
    options?: { syncConversations?: boolean },
  ) => void;
  onToggleConversationProtection: (conversationId: string) => void;
  onOpenSampleWarning: () => void;
  onSignOut?: () => void;
}

const PRESET_AVATARS = [
  { id: 'b', label: 'รูปตัวอย่าง 1', url: MOCK_ASSETS.avatarB },
  { id: 'a', label: 'รูปตัวอย่าง 2', url: MOCK_ASSETS.avatarA },
  { id: 'none', label: 'อักษรย่อ', url: '' },
];

function SwitchControl({
  checked,
  disabled = false,
  label,
  onChange,
}: {
  checked: boolean;
  disabled?: boolean;
  label: string;
  onChange: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={onChange}
      className={`relative inline-flex h-7 w-12 shrink-0 rounded-full transition-colors ${
        disabled
          ? 'bg-[#e3e3ec] cursor-not-allowed opacity-70'
          : checked
          ? 'bg-[#5b3fd4]'
          : 'bg-[#d0d0db]'
      }`}
    >
      <span
        className={`inline-block h-5.5 w-5.5 transform rounded-full bg-white shadow-xs transition-transform mt-[3px] ${
          checked ? 'translate-x-[23px]' : 'translate-x-[3px]'
        }`}
      />
    </button>
  );
}

export function SettingsView({
  profile,
  conversations,
  contacts,
  onUpdateProfile,
  onUpdateSecurity,
  onToggleConversationProtection,
  onOpenSampleWarning,
  onSignOut,
}: SettingsViewProps) {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [userIdInput, setUserIdInput] = useState(profile.userId || '');
  const [statusText, setStatusText] = useState(profile.statusText);
  const [photoURL, setPhotoURL] = useState(profile.photoURL);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setDisplayName(profile.displayName);
    setUserIdInput(profile.userId || '');
    setStatusText(profile.statusText);
    setPhotoURL(profile.photoURL);
  }, [profile.displayName, profile.userId, profile.statusText, profile.photoURL]);

  const security = profile.securitySettings;
  const enabledCount = [
    security.chatRiskDetection,
    security.deepfakeDetection,
    security.threatNotifications,
  ].filter(Boolean).length;
  const masterOn = enabledCount > 0;
  const allOff = enabledCount === 0;
  const appChatRiskEnabled = security.chatRiskDetection;

  const contactMap: Record<string, UiContact> = {};
  for (const c of contacts) contactMap[c.id] = c;

  const protectedConvCount = appChatRiskEnabled
    ? conversations.filter((c) => c.protectionEnabled).length
    : 0;

  const handleMasterToggle = () => {
    const nextValue = !masterOn;
    onUpdateSecurity(
      {
        chatRiskDetection: nextValue,
        deepfakeDetection: nextValue,
        threatNotifications: nextValue,
      },
      { syncConversations: true },
    );
  };

  const handleIndividualToggle = (key: keyof UiSecuritySettings) => {
    onUpdateSecurity({
      ...security,
      [key]: !security[key],
    });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaveError('');
    if (!displayName.trim()) {
      setSaveError('กรุณากรอกชื่อที่แสดง');
      return;
    }
    setSaving(true);
    try {
      await onUpdateProfile({
        displayName: displayName.trim(),
        statusText: statusText.trim(),
        photoURL,
        userId: userIdInput.trim().replace(/^@+/, '') || undefined,
      });
      setSaved(true);
      setTimeout(() => setSaved(false), 2200);
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : 'ไม่สามารถบันทึกโปรไฟล์ได้ กรุณาลองใหม่',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto fluent-scroll bg-[#f7f7fa] pb-24 md:pb-8">
      <div className="mx-auto max-w-2xl px-4 sm:px-6 pt-7 space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#1f1f24]">
            โปรไฟล์และตั้งค่า
          </h1>
          <p className="mt-1 text-sm text-[#666675]">
            จัดการข้อมูลโปรไฟล์และการเปิด–ปิดระบบป้องกันภัยของ CyberRescue ได้อย่างอิสระ
          </p>
        </div>

        {/* App-Level Security Settings Section */}
        <section aria-labelledby="security-settings-heading" className="space-y-3">
          <div className="flex items-center justify-between gap-2 px-1">
            <div>
              <h2
                id="security-settings-heading"
                className="text-sm font-semibold text-[#1f1f24]"
              >
                การตั้งค่าระดับแอป (App-Level)
              </h2>
              <p className="text-[11.5px] text-[#757584]">
                ควบคุมระบบป้องกันหลักที่มีผลกับทั้งแอปและทุกบทสนทนา
              </p>
            </div>
            <span
              className={`text-xs font-medium tabular-nums ${
                allOff ? 'text-[#757584]' : 'text-[#5b3fd4]'
              }`}
            >
              {allOff ? 'ปิดทั้งหมด' : `เปิดอยู่ ${enabledCount}/3 ฟังก์ชัน`}
            </span>
          </div>

          <div className="bg-white rounded-2xl border border-[#e7e7ef] overflow-hidden divide-y divide-[#f0f0f5]">
            {/* Master Toggle */}
            <div className={`p-4 sm:p-5 flex items-center justify-between gap-4 ${allOff ? 'bg-[#fafafc]' : 'bg-[#f8f6ff]'}`}>
              <div className="flex items-start gap-3 min-w-0">
                <div
                  className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${
                    masterOn
                      ? 'bg-[#5b3fd4] text-white'
                      : 'bg-[#e9e9f0] text-[#757584]'
                  }`}
                >
                  {masterOn ? (
                    <ShieldCheck className="h-5 w-5" />
                  ) : (
                    <ShieldOff className="h-5 w-5" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="text-[14.5px] font-semibold text-[#1f1f24]">
                    เปิด/ปิดระบบป้องกันทั้งหมด
                  </div>
                  <p className="mt-0.5 text-xs text-[#606070] leading-relaxed">
                    {allOff
                      ? 'ระบบป้องกันถูกปิดอยู่ — สามารถเปิดทั้งหมดหรือเลือกเปิดทีละฟังก์ชันด้านล่าง'
                      : 'ปิดสวิตช์นี้เพื่อหยุดการทำงานของทุกฟังก์ชันป้องกันพร้อมกัน'}
                  </p>
                </div>
              </div>

              <SwitchControl
                checked={masterOn}
                label="เปิดหรือปิดระบบป้องกันทั้งหมด"
                onChange={handleMasterToggle}
              />
            </div>

            {/* Individual Toggle 1: Chat Risk Detection */}
            <div className="p-4 sm:p-5 flex items-center justify-between gap-4">
              <div className="flex items-start gap-3 min-w-0">
                <div
                  className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${
                    security.chatRiskDetection
                      ? 'bg-[#f4f1fe] text-[#5b3fd4]'
                      : 'bg-[#f2f2f6] text-[#858594]'
                  }`}
                >
                  <MessageSquareWarning className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[#1f1f24]">
                    Chat Risk Detection
                  </div>
                  <p className="mt-0.5 text-xs text-[#6e6e7c]">
                    เปิด/ปิดการตรวจจับความเสี่ยงในข้อความและบทสนทนา
                  </p>
                </div>
              </div>

              <SwitchControl
                checked={security.chatRiskDetection}
                label="เปิดหรือปิด Chat Risk Detection"
                onChange={() => handleIndividualToggle('chatRiskDetection')}
              />
            </div>

            {/* Individual Toggle 2: Deepfake Detection */}
            <div className="p-4 sm:p-5 flex items-center justify-between gap-4">
              <div className="flex items-start gap-3 min-w-0">
                <div
                  className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${
                    security.deepfakeDetection
                      ? 'bg-[#f4f1fe] text-[#5b3fd4]'
                      : 'bg-[#f2f2f6] text-[#858594]'
                  }`}
                >
                  <ScanFace className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[#1f1f24]">
                    Deepfake Detection
                  </div>
                  <p className="mt-0.5 text-xs text-[#6e6e7c]">
                    เปิด/ปิดการตรวจจับสื่อหรือใบหน้าที่อาจถูกสังเคราะห์ (Deepfake)
                  </p>
                </div>
              </div>

              <SwitchControl
                checked={security.deepfakeDetection}
                label="เปิดหรือปิด Deepfake Detection"
                onChange={() => handleIndividualToggle('deepfakeDetection')}
              />
            </div>

            {/* Individual Toggle 3: Threat Notifications */}
            <div className="p-4 sm:p-5 flex items-center justify-between gap-4">
              <div className="flex items-start gap-3 min-w-0">
                <div
                  className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${
                    security.threatNotifications
                      ? 'bg-[#f4f1fe] text-[#5b3fd4]'
                      : 'bg-[#f2f2f6] text-[#858594]'
                  }`}
                >
                  <Bell className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[#1f1f24]">
                    Threat Notifications
                  </div>
                  <p className="mt-0.5 text-xs text-[#6e6e7c]">
                    เปิด/ปิดการแจ้งเตือนเมื่อตรวจพบภัยคุกคามในบทสนทนา
                  </p>
                </div>
              </div>

              <SwitchControl
                checked={security.threatNotifications}
                label="เปิดหรือปิด Threat Notifications"
                onChange={() => handleIndividualToggle('threatNotifications')}
              />
            </div>
          </div>

          {/* Quiet Status Note when all disabled */}
          {allOff && (
            <div
              role="status"
              className="rounded-xl border border-[#e3e3ec] bg-white px-4 py-3 flex items-center gap-2.5 text-xs text-[#5c5c69]"
            >
              <ShieldOff className="h-4 w-4 text-[#757584] shrink-0" />
              <span>
                ระบบป้องกันถูกปิดอยู่ คุณสามารถเปิดกลับเป็นรายฟังก์ชันหรือกดสวิตช์ด้านบนเพื่อเปิดทั้งหมดได้ทันที
              </span>
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="button"
              onClick={onOpenSampleWarning}
              className="text-xs font-medium text-[#5b3fd4] hover:underline"
            >
              ดูตัวอย่างหน้าต่างแจ้งเตือน
            </button>
          </div>
        </section>

        {/* Per-Chat Protection Section */}
        <section aria-labelledby="per-chat-protection-heading" className="space-y-3">
          <div className="flex items-center justify-between gap-2 px-1">
            <div>
              <h2
                id="per-chat-protection-heading"
                className="text-sm font-semibold text-[#1f1f24]"
              >
                การตั้งค่าแยกตามบทสนทนา (Per-Chat Protection)
              </h2>
              <p className="text-[11.5px] text-[#757584]">
                เปิดหรือปิด AI Chat Protection แยกตามบัญชีได้โดยไม่กระทบห้องแชทอื่น
              </p>
            </div>
            <span
              className={`text-xs font-medium tabular-nums shrink-0 ${
                protectedConvCount === 0 ? 'text-[#757584]' : 'text-[#5b3fd4]'
              }`}
            >
              เปิดอยู่ {protectedConvCount}/{conversations.length} บทสนทนา
            </span>
          </div>

          <div className="bg-white rounded-2xl border border-[#e7e7ef] overflow-hidden divide-y divide-[#f0f0f5]">
            {conversations.map((conv) => {
              const contact = contactMap[conv.contactId];
              if (!contact) return null;
              const isEffectiveOn = appChatRiskEnabled && conv.protectionEnabled;

              return (
                <div
                  key={conv.id}
                  className="p-4 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <UserAvatar
                      src={contact.photoURL}
                      name={contact.displayName}
                      size="sm"
                      isOnline={contact.isOnline}
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[#1f1f24] truncate">
                        {contact.displayName}
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-xs">
                        {isEffectiveOn ? (
                          <span className="inline-flex items-center gap-1 text-[#5b3fd4] font-medium">
                            <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                            <span>Protection On</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[#757584]">
                            <ShieldOff className="h-3.5 w-3.5 shrink-0" />
                            <span>
                              Protection Off
                              {!appChatRiskEnabled ? ' · ปิดจากระดับแอป' : ''}
                            </span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <SwitchControl
                    checked={isEffectiveOn}
                    disabled={!appChatRiskEnabled}
                    label={`เปิดหรือปิด AI Chat Protection สำหรับ ${contact.displayName}`}
                    onChange={() => onToggleConversationProtection(conv.id)}
                  />
                </div>
              );
            })}
          </div>

          {!appChatRiskEnabled && (
            <p className="text-[11.5px] text-[#757584] px-1">
              หากต้องการเปิดใช้งานเฉพาะบางบทสนทนา กรุณาเปิดสวิตช์ Chat Risk Detection หรือ Master Toggle ในการตั้งค่าระดับแอปด้านบนก่อน
            </p>
          )}
        </section>

        {/* Profile Editor */}
        <form
          onSubmit={handleSubmit}
          className="bg-white rounded-2xl border border-[#e7e7ef] p-5 sm:p-6 space-y-5"
        >
          <div className="flex items-center gap-4">
            <UserAvatar
              src={photoURL}
              name={displayName || profile.displayName}
              size="lg"
              isOnline={true}
            />
            <div className="min-w-0">
              <div className="text-base font-semibold text-[#1f1f24] truncate">
                {displayName || profile.displayName}
              </div>
              <div className="text-xs text-[#757584] truncate">{profile.email}</div>
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-[#44444f] mb-2">
              รูปโปรไฟล์
            </span>
            <div className="flex items-center gap-2 flex-wrap">
              {PRESET_AVATARS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setPhotoURL(item.url)}
                  className={`px-3 py-1.5 rounded-xl border text-xs font-medium transition-colors ${
                    photoURL === item.url
                      ? 'border-[#5b3fd4] bg-[#f4f1fe] text-[#4c32b8]'
                      : 'border-[#e0e0e8] bg-white text-[#4f4f5c] hover:bg-[#f6f6fa]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#44444f] mb-1.5">
              ชื่อที่แสดง
            </label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl border border-[#d6d6df] text-sm text-[#1f1f24] focus:border-[#5b3fd4] transition-colors"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#44444f] mb-1.5">
              User ID (ใช้ให้เพื่อนค้นหา)
            </label>
            <div className="relative">
              <span className="text-sm font-medium text-[#80808f] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none">
                @
              </span>
              <input
                type="text"
                value={userIdInput}
                onChange={(e) => setUserIdInput(e.target.value.replace(/^@+/, ''))}
                placeholder="somchai_dev"
                maxLength={32}
                className="w-full h-11 pl-8 pr-3.5 rounded-xl border border-[#d6d6df] text-sm text-[#1f1f24] focus:border-[#5b3fd4] transition-colors"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#44444f] mb-1.5">
              ข้อความสถานะ
            </label>
            <input
              type="text"
              value={statusText}
              onChange={(e) => setStatusText(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl border border-[#d6d6df] text-sm text-[#1f1f24] focus:border-[#5b3fd4] transition-colors"
            />
          </div>

          {saveError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-[#fecdca] bg-[#fef3f2] px-3.5 py-2.5 text-xs text-[#b42318]"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{saveError}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-3">
              <button
                type="submit"
                disabled={saving}
                className="h-10 px-5 rounded-xl bg-[#5b3fd4] hover:bg-[#4c32b8] text-white text-sm font-medium inline-flex items-center gap-2 transition-colors disabled:opacity-60"
              >
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>บันทึกโปรไฟล์</span>
              </button>
              {saved && (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-[#067647]">
                  <Check className="h-4 w-4" />
                  บันทึกเรียบร้อยแล้ว
                </span>
              )}
            </div>

            {onSignOut && (
              <button
                type="button"
                onClick={onSignOut}
                className="h-10 px-4 rounded-xl border border-[#e0e0e8] bg-white hover:bg-[#fef3f2] hover:border-[#fecdca] hover:text-[#b42318] text-[#4f4f5c] text-sm font-medium inline-flex items-center gap-1.5 transition-colors"
              >
                <LogOut className="h-4 w-4" />
                <span>ออกจากระบบ</span>
              </button>
            )}
          </div>
        </form>

        {/* End-to-End Deepfake + Intent Trend -> Trust Score Pipeline */}
        <SystemPipelineDiagram compact />
      </div>
    </div>
  );
}
