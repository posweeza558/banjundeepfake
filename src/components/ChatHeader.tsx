import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Info,
  MoreVertical,
  Phone,
  Search,
  Settings,
  ShieldCheck,
  ShieldOff,
  Video,
  XCircle,
} from 'lucide-react';
import type { UiContact, UiSecuritySettings } from '../data/mockData';
import type { ContactTrustSummary } from '../lib/trustScoreService';
import { UserAvatar } from './Common';

interface ChatHeaderProps {
  contact: UiContact;
  trustSummary?: ContactTrustSummary;
  securitySettings: UiSecuritySettings;
  chatProtectionEnabled: boolean;
  showSearchBar: boolean;
  isInCall?: boolean;
  onStartCall: (callType: 'voice' | 'video') => void;
  onBack: () => void;
  onToggleSearch: () => void;
  onToggleChatProtection: () => void;
  onOpenSettings: () => void;
  onToggleInfoPanel: () => void;
}

export function ChatHeader({
  contact,
  trustSummary,
  securitySettings,
  chatProtectionEnabled,
  showSearchBar,
  isInCall = false,
  onStartCall,
  onBack,
  onToggleSearch,
  onToggleChatProtection,
  onOpenSettings,
  onToggleInfoPanel,
}: ChatHeaderProps) {
  const [statusOpen, setStatusOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const moreRef = useRef<HTMLDivElement | null>(null);

  const isAppChatRiskEnabled = securitySettings.chatRiskDetection;
  const isChatProtected = isAppChatRiskEnabled && chatProtectionEnabled;
  const enabledAppCount = [
    securitySettings.chatRiskDetection,
    securitySettings.deepfakeDetection,
    securitySettings.threatNotifications,
  ].filter(Boolean).length;

  useEffect(() => {
    setStatusOpen(false);
    setMoreOpen(false);
  }, [contact.id]);

  useEffect(() => {
    if (!statusOpen && !moreOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (statusOpen && popoverRef.current && !popoverRef.current.contains(target)) {
        setStatusOpen(false);
      }
      if (moreOpen && moreRef.current && !moreRef.current.contains(target)) {
        setMoreOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setStatusOpen(false);
        setMoreOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [statusOpen, moreOpen]);

  const appFeatureItems = [
    {
      label: 'Chat Risk Detection',
      enabled: securitySettings.chatRiskDetection,
    },
    {
      label: 'Deepfake Detection',
      enabled: securitySettings.deepfakeDetection,
    },
    {
      label: 'Threat Notifications',
      enabled: securitySettings.threatNotifications,
    },
  ];

  return (
    <header className="h-16 px-3 sm:px-6 bg-white border-b border-[#ededf2] flex items-center justify-between gap-3 shrink-0 relative z-20">
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={onBack}
          aria-label="กลับไปรายการแชท"
          className="md:hidden h-9 w-9 -ml-1 rounded-full flex items-center justify-center text-[#3a3a45] hover:bg-[#f2f2f6] shrink-0"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>

        <UserAvatar
          src={contact.photoURL}
          name={contact.displayName}
          size="sm"
          isOnline={contact.isOnline}
        />

        <div className="min-w-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <h2 className="text-[14.5px] font-semibold text-[#1f1f24] truncate leading-tight">
              {contact.displayName}
            </h2>
            {trustSummary && trustSummary.score < 85 && (
              <span
                title={`คะแนนความน่าเชื่อถือ ${trustSummary.score}/100`}
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-semibold tabular-nums shrink-0 ${
                  trustSummary.score < 60
                    ? 'bg-[#fef3f2] text-[#b42318]'
                    : 'bg-[#fffaeb] text-[#b45309]'
                }`}
              >
                Trust {trustSummary.score}%
              </span>
            )}
          </div>
          <p className="text-[11.5px] text-[#7a7a89] truncate leading-tight mt-0.5">
            {contact.isOnline ? 'ออนไลน์ขณะนี้' : contact.roleLabel}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-0.5 sm:gap-1 shrink-0 relative">
        {/* Voice Call */}
        <button
          type="button"
          disabled={isInCall}
          onClick={() => {
            setStatusOpen(false);
            setMoreOpen(false);
            onStartCall('voice');
          }}
          title="โทรด้วยเสียง"
          aria-label="โทรด้วยเสียง"
          className={`h-8.5 w-8.5 sm:h-9 sm:w-9 rounded-full flex items-center justify-center transition-colors ${
            isInCall
              ? 'text-[#b5b0cc] cursor-not-allowed'
              : 'text-[#5b3fd4] hover:bg-[#f4f1fe]'
          }`}
        >
          <Phone className="h-[18px] w-[18px]" />
        </button>

        {/* Video Call */}
        <button
          type="button"
          disabled={isInCall}
          onClick={() => {
            setStatusOpen(false);
            setMoreOpen(false);
            onStartCall('video');
          }}
          title="วิดีโอคอล"
          aria-label="วิดีโอคอล"
          className={`h-8.5 w-8.5 sm:h-9 sm:w-9 rounded-full flex items-center justify-center transition-colors ${
            isInCall
              ? 'text-[#b5b0cc] cursor-not-allowed'
              : 'text-[#5b3fd4] hover:bg-[#f4f1fe]'
          }`}
        >
          <Video className="h-[19px] w-[19px]" />
        </button>

        {/* Compact Shield Icon + Per-Chat Protection Popover */}
        <div className="relative" ref={popoverRef}>
          <button
            type="button"
            onClick={() => {
              setMoreOpen(false);
              setStatusOpen((prev) => !prev);
            }}
            title={
              isChatProtected
                ? 'Protection On · เปิดระบบป้องกันในบทสนทนานี้'
                : 'Protection Off · บทสนทนานี้ไม่ได้เปิดระบบป้องกัน'
            }
            aria-label="จัดการระบบป้องกันของบทสนทนานี้"
            aria-expanded={statusOpen}
            className={`relative h-8.5 w-8.5 sm:h-9 sm:w-9 rounded-full flex items-center justify-center transition-colors ${
              isChatProtected
                ? statusOpen
                  ? 'bg-[#ebe5fd] text-[#4c32b8]'
                  : 'text-[#5b3fd4] hover:bg-[#f4f1fe]'
                : statusOpen
                ? 'bg-[#e8e8ee] text-[#52525e]'
                : 'text-[#90909f] hover:bg-[#f2f2f6] hover:text-[#52525e]'
            }`}
          >
            {isChatProtected ? (
              <ShieldCheck className="h-4.5 w-4.5" />
            ) : (
              <ShieldOff className="h-4.5 w-4.5" />
            )}
            {isChatProtected && enabledAppCount < 3 && (
              <span
                aria-hidden="true"
                className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-[#d97706] ring-2 ring-white"
              />
            )}
          </button>

          {statusOpen && (
            <div
              role="dialog"
              aria-label="การป้องกันสำหรับบทสนทนานี้"
              className="absolute right-0 mt-2 w-76 max-w-[calc(100vw-24px)] rounded-2xl bg-white border border-[#e6e6ee] shadow-lg p-4 animate-cr-fade-in"
            >
              {/* Per-Chat Protection Status */}
              <div className="flex items-start gap-2.5 pb-3 border-b border-[#f0f0f5]">
                <div
                  className={`h-8 w-8 rounded-xl flex items-center justify-center shrink-0 ${
                    isChatProtected
                      ? 'bg-[#f4f1fe] text-[#5b3fd4]'
                      : 'bg-[#f3f3f7] text-[#757584]'
                  }`}
                >
                  {isChatProtected ? (
                    <ShieldCheck className="h-4.5 w-4.5" />
                  ) : (
                    <ShieldOff className="h-4.5 w-4.5" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-semibold text-[#1f1f24]">
                      {isChatProtected ? 'Protection On' : 'Protection Off'}
                    </span>
                    <span
                      className={`text-[10.5px] font-semibold ${
                        isChatProtected ? 'text-[#5b3fd4]' : 'text-[#757584]'
                      }`}
                    >
                      เฉพาะแชทนี้
                    </span>
                  </div>
                  <p className="text-[11px] text-[#757584] mt-0.5 leading-snug">
                    {isChatProtected
                      ? `เปิดการป้องกันสำหรับบทสนทนากับ ${contact.displayName}`
                      : isAppChatRiskEnabled
                      ? 'บทสนทนานี้ไม่ได้เปิดระบบป้องกัน'
                      : 'ปิดจากระดับแอป — บทสนทนานี้ไม่ได้เปิดระบบป้องกัน'}
                  </p>
                </div>
              </div>

              {/* Per-Chat AI Chat Protection Toggle */}
              <div className="py-3 border-b border-[#f0f0f5]">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#1f1f24]">
                      AI Chat Protection
                    </div>
                    <p className="text-[11px] text-[#757584] mt-0.5">
                      {isAppChatRiskEnabled
                        ? 'ไม่ส่งผลต่อบัญชีหรือห้องแชทอื่น'
                        : 'เปิดระบบป้องกันระดับแอปก่อนใช้งาน'}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={isChatProtected}
                    aria-label={`เปิดหรือปิด AI Chat Protection สำหรับ ${contact.displayName}`}
                    disabled={!isAppChatRiskEnabled}
                    onClick={onToggleChatProtection}
                    className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors ${
                      !isAppChatRiskEnabled
                        ? 'bg-[#e3e3ec] cursor-not-allowed opacity-70'
                        : chatProtectionEnabled
                        ? 'bg-[#5b3fd4]'
                        : 'bg-[#d0d0db]'
                    }`}
                  >
                    <span
                      className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow-xs transition-transform mt-[3px] ${
                        isChatProtected ? 'translate-x-[23px]' : 'translate-x-[3px]'
                      }`}
                    />
                  </button>
                </div>
              </div>

              {/* App-Level Summary */}
              <div className="pt-2.5 pb-2">
                <div className="text-[10.5px] font-semibold text-[#868694] mb-2">
                  การตั้งค่าระดับแอป ({enabledAppCount}/3)
                </div>
                <ul className="space-y-1.5">
                  {appFeatureItems.map((item) => (
                    <li
                      key={item.label}
                      className="flex items-center justify-between gap-2 text-[11.5px]"
                    >
                      <span className="text-[#4a4a57] truncate">{item.label}</span>
                      <span
                        className={`inline-flex items-center gap-1 font-medium shrink-0 ${
                          item.enabled ? 'text-[#5b3fd4]' : 'text-[#868694]'
                        }`}
                      >
                        {item.enabled ? (
                          <>
                            <CheckCircle2 className="h-3 w-3" />
                            <span>เปิด</span>
                          </>
                        ) : (
                          <>
                            <XCircle className="h-3 w-3" />
                            <span>ปิด</span>
                          </>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <button
                type="button"
                onClick={() => {
                  setStatusOpen(false);
                  onOpenSettings();
                }}
                className="mt-1.5 w-full h-9 rounded-xl bg-[#f4f1fe] hover:bg-[#ebe5fd] text-[#4c32b8] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
              >
                <Settings className="h-3.5 w-3.5" />
                <span>จัดการในหน้าตั้งค่า</span>
              </button>
            </div>
          )}
        </div>

        {/* More Options Menu */}
        <div className="relative" ref={moreRef}>
          <button
            type="button"
            onClick={() => {
              setStatusOpen(false);
              setMoreOpen((prev) => !prev);
            }}
            title="เมนูเพิ่มเติม"
            aria-label="เมนูเพิ่มเติม"
            aria-expanded={moreOpen}
            className={`h-8.5 w-8.5 sm:h-9 sm:w-9 rounded-full flex items-center justify-center transition-colors ${
              moreOpen
                ? 'bg-[#f2f2f6] text-[#1f1f24]'
                : 'text-[#666675] hover:bg-[#f2f2f6] hover:text-[#5b3fd4]'
            }`}
          >
            <MoreVertical className="h-4.5 w-4.5" />
          </button>

          {moreOpen && (
            <div
              role="menu"
              aria-label="เมนูเพิ่มเติมของห้องแชท"
              className="absolute right-0 mt-2 w-52 rounded-2xl bg-white border border-[#e6e6ee] shadow-lg p-1.5 animate-cr-fade-in"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMoreOpen(false);
                  onToggleSearch();
                }}
                className={`w-full px-3 py-2 rounded-xl text-left text-xs font-medium flex items-center gap-2.5 transition-colors ${
                  showSearchBar
                    ? 'bg-[#f4f1fe] text-[#5b3fd4]'
                    : 'text-[#2c2c36] hover:bg-[#f4f4f8]'
                }`}
              >
                <Search className="h-4 w-4 shrink-0" />
                <span>{showSearchBar ? 'ปิดการค้นหาข้อความ' : 'ค้นหาข้อความในห้องนี้'}</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMoreOpen(false);
                  onToggleInfoPanel();
                }}
                className="lg:hidden w-full px-3 py-2 rounded-xl text-left text-xs font-medium text-[#2c2c36] hover:bg-[#f4f4f8] flex items-center gap-2.5 transition-colors"
              >
                <Info className="h-4 w-4 shrink-0" />
                <span>ข้อมูลคู่สนทนา</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMoreOpen(false);
                  onOpenSettings();
                }}
                className="w-full px-3 py-2 rounded-xl text-left text-xs font-medium text-[#2c2c36] hover:bg-[#f4f4f8] flex items-center gap-2.5 transition-colors"
              >
                <Settings className="h-4 w-4 shrink-0" />
                <span>ตั้งค่าความปลอดภัย</span>
              </button>
            </div>
          )}
        </div>

      </div>
    </header>
  );
}
