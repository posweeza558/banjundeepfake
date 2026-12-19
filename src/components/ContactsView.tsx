import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  Clock,
  Copy,
  Loader2,
  MessageCircle,
  Search,
  ShieldAlert,
  UserCheck,
  UserPlus,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import type {
  UiContact,
  UiFriendCandidate,
  UiFriendRequest,
  UiFriendRequestStatus,
} from '../data/mockData';
import { UserAvatar } from './Common';

export type ContactsSubTab = 'friends' | 'add' | 'requests';
type FriendListFilter = 'all' | 'online';

interface ContactsViewProps {
  contacts: UiContact[];
  friendCandidates: UiFriendCandidate[];
  friendRequests: UiFriendRequest[];
  currentUserIdLabel: string;
  activeSubTab: ContactsSubTab;
  onChangeSubTab: (tab: ContactsSubTab) => void;
  onStartChat: (contactId: string) => void;
  onStartChatWithUser: (user: {
    id: string;
    userId: string;
    displayName: string;
    roleLabel: string;
    emailLabel: string;
    photoURL: string;
    statusText: string;
    isOnline: boolean;
  }) => void;
  onSendFriendRequest: (candidateId: string) => void;
  onCancelFriendRequest: (candidateId: string) => void;
  onRespondFriendRequest: (
    requestId: string,
    decision: Exclude<UiFriendRequestStatus, 'pending'>,
  ) => void;
  onSearchCandidates?: (term: string) => void;
  isSearchingCandidates?: boolean;
  actionFeedback?: { type: 'error' | 'success'; text: string } | null;
  onClearFeedback?: () => void;
}

function RequestStatusBadge({ status }: { status: UiFriendRequestStatus }) {
  if (status === 'pending') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[#fffbeb] border border-[#fde68a] px-2.5 py-1 text-[11px] font-semibold text-[#b45309] whitespace-nowrap shrink-0">
        <Clock className="h-3 w-3 shrink-0" />
        <span>Pending</span>
      </span>
    );
  }
  if (status === 'accepted') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[#ecfdf3] border border-[#abefc6] px-2.5 py-1 text-[11px] font-semibold text-[#067647] whitespace-nowrap shrink-0">
        <UserCheck className="h-3 w-3 shrink-0" />
        <span>Accepted</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-[#fef3f2] border border-[#fecdca] px-2.5 py-1 text-[11px] font-semibold text-[#b42318] whitespace-nowrap shrink-0">
      <XCircle className="h-3 w-3 shrink-0" />
      <span>Rejected</span>
    </span>
  );
}

export function ContactsView({
  contacts,
  friendCandidates,
  friendRequests,
  currentUserIdLabel,
  activeSubTab,
  onChangeSubTab,
  onStartChat,
  onStartChatWithUser,
  onSendFriendRequest,
  onCancelFriendRequest,
  onRespondFriendRequest,
  onSearchCandidates,
  isSearchingCandidates = false,
  actionFeedback = null,
  onClearFeedback,
}: ContactsViewProps) {
  const [friendQuery, setFriendQuery] = useState('');
  const [friendFilter, setFriendFilter] = useState<FriendListFilter>('all');
  const [addQuery, setAddQuery] = useState('');
  const [selectedFriend, setSelectedFriend] = useState<UiContact | null>(null);
  const [copiedId, setCopiedId] = useState(false);

  const pendingRequestsCount = useMemo(
    () => friendRequests.filter((r) => r.status === 'pending').length,
    [friendRequests],
  );

  const filteredFriends = useMemo(() => {
    const q = friendQuery.trim().toLowerCase();
    return contacts.filter((c) => {
      if (friendFilter === 'online' && !c.isOnline) return false;
      if (!q) return true;
      return (
        c.displayName.toLowerCase().includes(q) ||
        (c.userId || '').toLowerCase().includes(q) ||
        c.roleLabel.toLowerCase().includes(q) ||
        c.statusText.toLowerCase().includes(q)
      );
    });
  }, [contacts, friendQuery, friendFilter]);

  const filteredCandidates = useMemo(() => {
    const q = addQuery.trim().toLowerCase();
    if (!q) return friendCandidates;
    return friendCandidates.filter(
      (u) =>
        u.displayName.toLowerCase().includes(q) ||
        u.userId.toLowerCase().includes(q) ||
        u.roleLabel.toLowerCase().includes(q),
    );
  }, [friendCandidates, addQuery]);

  useEffect(() => {
    if (!onSearchCandidates || activeSubTab !== 'add') return;
    const timer = window.setTimeout(() => {
      onSearchCandidates(addQuery);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [addQuery, activeSubTab, onSearchCandidates]);

  useEffect(() => {
    if (!selectedFriend) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedFriend(null);
    };
    document.addEventListener('keydown', handleEsc);
    return () => document.removeEventListener('keydown', handleEsc);
  }, [selectedFriend]);

  const handleCopyMyId = () => {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(currentUserIdLabel).catch(() => {});
    }
    setCopiedId(true);
    window.setTimeout(() => setCopiedId(false), 1800);
  };

  return (
    <div className="h-full overflow-y-auto fluent-scroll bg-[#f7f7fa] pb-24 md:pb-8">
      <div className="mx-auto max-w-3xl px-4 sm:px-6 pt-7 space-y-5">
        {actionFeedback && (
          <div
            role="status"
            className={`rounded-2xl border px-4 py-3 text-xs flex items-center justify-between gap-3 ${
              actionFeedback.type === 'error'
                ? 'border-[#fecdca] bg-[#fef3f2] text-[#b42318]'
                : 'border-[#abefc6] bg-[#ecfdf3] text-[#067647]'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              {actionFeedback.type === 'error' ? (
                <AlertCircle className="h-4 w-4 shrink-0" />
              ) : (
                <Check className="h-4 w-4 shrink-0" />
              )}
              <span className="truncate sm:whitespace-normal">{actionFeedback.text}</span>
            </div>
            {onClearFeedback && (
              <button
                type="button"
                onClick={onClearFeedback}
                aria-label="ปิดข้อความแจ้งเตือน"
                className="h-6 w-6 rounded-full flex items-center justify-center hover:bg-black/5 shrink-0"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        )}
        {/* Heading & Sub-navigation */}
        <div className="flex flex-col gap-4">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-[#1f1f24]">
                เพื่อนและการติดต่อ
              </h1>
              <p className="mt-1 text-sm text-[#666675]">
                ค้นหาและเพิ่มเพื่อนด้วยชื่อหรือ User ID จัดการคำขอ และเริ่มบทสนทนาได้ทันที
              </p>
            </div>

            <button
              type="button"
              onClick={() => onChangeSubTab('add')}
              className="h-9 px-4 rounded-xl bg-[#5b3fd4] hover:bg-[#4c32b8] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap w-fit shrink-0"
            >
              <UserPlus className="h-4 w-4" />
              <span>เพิ่มเพื่อน</span>
            </button>
          </div>

          <div
            role="tablist"
            aria-label="หมวดหมู่รายชื่อเพื่อน"
            className="inline-flex items-center rounded-xl bg-[#ededf3] p-1 w-full sm:w-fit overflow-x-auto"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeSubTab === 'friends'}
              onClick={() => onChangeSubTab('friends')}
              className={`flex-1 sm:flex-none px-2.5 sm:px-3.5 py-2 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                activeSubTab === 'friends'
                  ? 'bg-white text-[#1f1f24] shadow-xs'
                  : 'text-[#666675] hover:text-[#1f1f24]'
              }`}
            >
              <Users className="h-3.5 w-3.5 shrink-0" />
              <span className="sm:hidden">เพื่อน ({contacts.length})</span>
              <span className="hidden sm:inline">รายชื่อเพื่อน ({contacts.length})</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeSubTab === 'add'}
              onClick={() => onChangeSubTab('add')}
              className={`flex-1 sm:flex-none px-2.5 sm:px-3.5 py-2 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                activeSubTab === 'add'
                  ? 'bg-white text-[#1f1f24] shadow-xs'
                  : 'text-[#666675] hover:text-[#1f1f24]'
              }`}
            >
              <UserPlus className="h-3.5 w-3.5 shrink-0" />
              <span>เพิ่มเพื่อน</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeSubTab === 'requests'}
              onClick={() => onChangeSubTab('requests')}
              className={`flex-1 sm:flex-none px-2.5 sm:px-3.5 py-2 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                activeSubTab === 'requests'
                  ? 'bg-white text-[#1f1f24] shadow-xs'
                  : 'text-[#666675] hover:text-[#1f1f24]'
              }`}
            >
              <Clock className="h-3.5 w-3.5 shrink-0" />
              <span className="sm:hidden">คำขอ</span>
              <span className="hidden sm:inline">คำขอเป็นเพื่อน</span>
              {pendingRequestsCount > 0 && (
                <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#5b3fd4] text-white text-[10px] font-bold inline-flex items-center justify-center tabular-nums">
                  {pendingRequestsCount}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* SUB-TAB 1: FRIENDS LIST */}
        {activeSubTab === 'friends' && (
          <div className="space-y-4 animate-cr-fade-in">
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="h-4.5 w-4.5 text-[#90909f] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={friendQuery}
                  onChange={(e) => setFriendQuery(e.target.value)}
                  placeholder="ค้นหาชื่อเพื่อน หรือ User ID..."
                  aria-label="ค้นหาเพื่อนในรายชื่อ"
                  className="w-full h-11 pl-11 pr-9 rounded-2xl bg-white border border-[#e7e7ef] text-sm text-[#1f1f24] placeholder:text-[#9696a5] focus:border-[#5b3fd4] transition-colors"
                />
                {friendQuery && (
                  <button
                    type="button"
                    onClick={() => setFriendQuery('')}
                    aria-label="ล้างคำค้นหาเพื่อน"
                    className="h-6 w-6 rounded-full flex items-center justify-center text-[#8a8a98] hover:text-[#1f1f24] absolute right-3 top-1/2 -translate-y-1/2"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <div className="inline-flex items-center rounded-xl bg-white border border-[#e7e7ef] p-1 shrink-0 w-fit">
                {(
                  [
                    { id: 'all', label: 'ทั้งหมด' },
                    { id: 'online', label: 'ออนไลน์' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setFriendFilter(item.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                      friendFilter === item.id
                        ? 'bg-[#f4f1fe] text-[#4c32b8]'
                        : 'text-[#666675] hover:text-[#1f1f24]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-[#e7e7ef] overflow-hidden">
              {filteredFriends.length === 0 ? (
                <div className="py-14 px-6 text-center text-sm text-[#787886]">
                  ไม่พบรายชื่อเพื่อนที่ตรงกับเงื่อนไข
                </div>
              ) : (
                <ul className="divide-y divide-[#f0f0f5]">
                  {filteredFriends.map((entry) => (
                    <li
                      key={entry.id}
                      className="px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-[#fafafc] transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedFriend(entry)}
                        className="flex items-center gap-3 min-w-0 flex-1 text-left"
                      >
                        <UserAvatar
                          src={entry.photoURL}
                          name={entry.displayName}
                          size="md"
                          isOnline={entry.isOnline}
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[14.5px] font-semibold text-[#1f1f24] truncate">
                              {entry.displayName}
                            </span>
                            {entry.isSuspiciousDemo && (
                              <ShieldAlert
                                className="h-3.5 w-3.5 text-[#d97706] shrink-0"
                                aria-label="บัญชีเฝ้าระวัง"
                              />
                            )}
                          </div>
                          <div className="text-xs text-[#757584] truncate">
                            {entry.userId ? `${entry.userId} · ` : ''}
                            {entry.isOnline ? 'ออนไลน์' : 'ออฟไลน์'} · {entry.roleLabel}
                          </div>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => onStartChat(entry.id)}
                        className="h-9 px-3.5 sm:px-4 rounded-xl bg-[#5b3fd4] hover:bg-[#4c32b8] text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        <span>เริ่มสนทนา</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}

        {/* SUB-TAB 2: ADD FRIEND */}
        {activeSubTab === 'add' && (
          <div className="space-y-4 animate-cr-fade-in">
            {/* My User ID Card */}
            <div className="bg-white rounded-2xl border border-[#e7e7ef] px-4 py-3.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-[#757584]">
                  User ID ของคุณ (ตัวอย่าง)
                </div>
                <div className="text-sm font-semibold text-[#1f1f24] truncate">
                  {currentUserIdLabel}
                </div>
              </div>
              <button
                type="button"
                onClick={handleCopyMyId}
                className="h-8 px-3 rounded-xl bg-[#f4f1fe] hover:bg-[#ebe5fd] text-[#4c32b8] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors shrink-0"
              >
                {copiedId ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    <span>คัดลอกแล้ว</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>คัดลอก ID</span>
                  </>
                )}
              </button>
            </div>

            {/* Search by Name or User ID */}
            <div className="relative">
              <Search className="h-4.5 w-4.5 text-[#90909f] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={addQuery}
                onChange={(e) => setAddQuery(e.target.value)}
                placeholder="ค้นหาเพื่อนด้วยชื่อหรือ User ID เช่น @somchai.dev"
                aria-label="ค้นหาเพื่อนด้วยชื่อหรือ User ID"
                className="w-full h-11 pl-11 pr-9 rounded-2xl bg-white border border-[#e7e7ef] text-sm text-[#1f1f24] placeholder:text-[#9696a5] focus:border-[#5b3fd4] transition-colors"
              />
              {addQuery && (
                <button
                  type="button"
                  onClick={() => setAddQuery('')}
                  aria-label="ล้างคำค้นหา"
                  className="h-6 w-6 rounded-full flex items-center justify-center text-[#8a8a98] hover:text-[#1f1f24] absolute right-3 top-1/2 -translate-y-1/2"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="bg-white rounded-2xl border border-[#e7e7ef] overflow-hidden">
              <div className="px-4 py-3 border-b border-[#f0f0f5] flex items-center justify-between">
                <h2 className="text-xs font-semibold text-[#555563] inline-flex items-center gap-2">
                  <span>{addQuery.trim() ? 'ผลการค้นหา' : 'ผู้ใช้ในระบบ'}</span>
                  {isSearchingCandidates && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#5b3fd4]" />
                  )}
                </h2>
                <span className="text-[11px] text-[#868694] tabular-nums">
                  {filteredCandidates.length} รายการ
                </span>
              </div>

              {filteredCandidates.length === 0 ? (
                <div className="py-12 px-6 text-center">
                  <p className="text-sm font-medium text-[#1f1f24]">
                    ไม่พบผู้ใช้ที่ตรงกับ &ldquo;{addQuery.trim()}&rdquo;
                  </p>
                  <p className="mt-1 text-xs text-[#787886]">
                    ลองค้นหาด้วยชื่อ หรือ User ID เช่น @somchai.dev หรือ @aranya.ux
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-[#f0f0f5]">
                  {filteredCandidates.map((user) => (
                    <li
                      key={user.id}
                      className="px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <UserAvatar
                          src={user.photoURL}
                          name={user.displayName}
                          size="md"
                          isOnline={user.isOnline}
                        />
                        <div className="min-w-0">
                          <div className="text-[14.5px] font-semibold text-[#1f1f24] truncate">
                            {user.displayName}
                          </div>
                          <div className="text-xs text-[#5b3fd4] font-medium truncate">
                            {user.userId}
                          </div>
                          <div className="text-xs text-[#757584] truncate">
                            {user.roleLabel} · {user.statusText}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 pl-14 sm:pl-0">
                        {user.requestStatus === 'none' && (
                          <button
                            type="button"
                            onClick={() => onSendFriendRequest(user.id)}
                            className="h-9 px-3.5 rounded-xl bg-[#5b3fd4] hover:bg-[#4c32b8] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                          >
                            <UserPlus className="h-3.5 w-3.5" />
                            <span>Add Friend</span>
                          </button>
                        )}

                        {user.requestStatus === 'pending' && (
                          <>
                            <RequestStatusBadge status="pending" />
                            <button
                              type="button"
                              onClick={() => onCancelFriendRequest(user.id)}
                              className="h-8 px-2.5 rounded-lg text-xs font-medium text-[#666675] hover:bg-[#f2f2f6] hover:text-[#1f1f24] transition-colors whitespace-nowrap"
                            >
                              ยกเลิก
                            </button>
                          </>
                        )}

                        {user.requestStatus === 'accepted' && (
                          <>
                            <RequestStatusBadge status="accepted" />
                            <button
                              type="button"
                              onClick={() =>
                                onStartChatWithUser({
                                  id: user.id,
                                  userId: user.userId,
                                  displayName: user.displayName,
                                  roleLabel: user.roleLabel,
                                  emailLabel: user.emailLabel,
                                  photoURL: user.photoURL,
                                  statusText: user.statusText,
                                  isOnline: user.isOnline,
                                })
                              }
                              className="h-8 px-2.5 rounded-lg bg-[#f4f1fe] hover:bg-[#ebe5fd] text-[#4c32b8] text-xs font-semibold inline-flex items-center gap-1 transition-colors whitespace-nowrap"
                            >
                              <MessageCircle className="h-3.5 w-3.5" />
                              <span>แชท</span>
                            </button>
                          </>
                        )}

                        {user.requestStatus === 'rejected' && (
                          <>
                            <RequestStatusBadge status="rejected" />
                            <button
                              type="button"
                              onClick={() => onSendFriendRequest(user.id)}
                              className="h-8 px-2.5 rounded-lg text-xs font-medium text-[#5b3fd4] hover:bg-[#f4f1fe] transition-colors whitespace-nowrap"
                            >
                              ส่งอีกครั้ง
                            </button>
                          </>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}

        {/* SUB-TAB 3: FRIEND REQUESTS */}
        {activeSubTab === 'requests' && (
          <div className="space-y-4 animate-cr-fade-in">
            <div className="bg-white rounded-2xl border border-[#e7e7ef] overflow-hidden">
              <div className="px-4 py-3 border-b border-[#f0f0f5] flex items-center justify-between">
                <h2 className="text-xs font-semibold text-[#555563]">
                  รายการคำขอเป็นเพื่อน
                </h2>
                <span className="text-[11px] text-[#868694] tabular-nums">
                  รอตอบรับ {pendingRequestsCount} รายการ
                </span>
              </div>

              {friendRequests.length === 0 ? (
                <div className="py-12 px-6 text-center text-sm text-[#787886]">
                  ยังไม่มีคำขอเป็นเพื่อนในขณะนี้
                </div>
              ) : (
                <ul className="divide-y divide-[#f0f0f5]">
                  {friendRequests.map((req) => (
                    <li key={req.id} className="p-4 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          <UserAvatar
                            src={req.photoURL}
                            name={req.displayName}
                            size="md"
                            isOnline={req.isOnline}
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-[14.5px] font-semibold text-[#1f1f24] truncate">
                                {req.displayName}
                              </span>
                              <span className="text-[11px] text-[#868694]">
                                {req.timeLabel}
                              </span>
                            </div>
                            <div className="text-xs text-[#5b3fd4] font-medium">
                              {req.userId}
                            </div>
                            <p className="mt-1 text-xs text-[#5c5c69] leading-relaxed">
                              {req.note}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0 pl-14 sm:pl-0">
                          {req.status === 'pending' ? (
                            <>
                              <button
                                type="button"
                                onClick={() => onRespondFriendRequest(req.id, 'accepted')}
                                className="h-9 px-3.5 rounded-xl bg-[#5b3fd4] hover:bg-[#4c32b8] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                              >
                                <Check className="h-3.5 w-3.5" />
                                <span>ยอมรับ</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => onRespondFriendRequest(req.id, 'rejected')}
                                className="h-9 px-3.5 rounded-xl border border-[#e0e0e8] bg-white hover:bg-[#f6f6fa] text-[#4f4f5c] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                              >
                                <X className="h-3.5 w-3.5" />
                                <span>ปฏิเสธ</span>
                              </button>
                            </>
                          ) : req.status === 'accepted' ? (
                            <>
                              <RequestStatusBadge status="accepted" />
                              <button
                                type="button"
                                onClick={() =>
                                  onStartChatWithUser({
                                    id: req.id,
                                    userId: req.userId,
                                    displayName: req.displayName,
                                    roleLabel: req.roleLabel,
                                    emailLabel: req.emailLabel,
                                    photoURL: req.photoURL,
                                    statusText: req.statusText,
                                    isOnline: req.isOnline,
                                  })
                                }
                                className="h-8 px-2.5 rounded-lg bg-[#f4f1fe] hover:bg-[#ebe5fd] text-[#4c32b8] text-xs font-semibold inline-flex items-center gap-1 transition-colors whitespace-nowrap"
                              >
                                <MessageCircle className="h-3.5 w-3.5" />
                                <span>แชท</span>
                              </button>
                            </>
                          ) : (
                            <RequestStatusBadge status={req.status} />
                          )}
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Friend Profile Modal */}
      {selectedFriend && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`โปรไฟล์ของ ${selectedFriend.displayName}`}
          onClick={() => setSelectedFriend(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 backdrop-blur-xs p-4 animate-cr-fade-in"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl bg-white border border-[#e6e6ee] shadow-2xl overflow-hidden"
          >
            <div className="relative pt-7 pb-5 px-6 flex flex-col items-center text-center bg-gradient-to-b from-[#f6f3fe] to-white">
              <button
                type="button"
                onClick={() => setSelectedFriend(null)}
                aria-label="ปิดหน้าต่างโปรไฟล์"
                className="h-8 w-8 rounded-full flex items-center justify-center text-[#666675] hover:bg-white/80 absolute top-3.5 right-3.5 transition-colors"
              >
                <X className="h-4.5 w-4.5" />
              </button>

              <UserAvatar
                src={selectedFriend.photoURL}
                name={selectedFriend.displayName}
                size="xl2"
                isOnline={selectedFriend.isOnline}
              />

              <h3 className="mt-4 text-lg font-semibold text-[#1f1f24]">
                {selectedFriend.displayName}
              </h3>
              {selectedFriend.userId && (
                <p className="text-xs font-medium text-[#5b3fd4] mt-0.5">
                  {selectedFriend.userId}
                </p>
              )}
              <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-[#757584]">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    selectedFriend.isOnline ? 'bg-[#12b76a]' : 'bg-[#c0c0cc]'
                  }`}
                />
                <span>
                  {selectedFriend.isOnline ? 'ออนไลน์ขณะนี้' : 'ออฟไลน์'} ·{' '}
                  {selectedFriend.roleLabel}
                </span>
              </p>
            </div>

            <div className="px-6 py-4 space-y-3 border-t border-[#f0f0f5] text-sm">
              <div>
                <div className="text-[11px] font-medium text-[#9898a6]">สถานะ</div>
                <div className="text-[13px] text-[#2a2a33] mt-0.5">
                  {selectedFriend.statusText}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-medium text-[#9898a6]">อีเมล</div>
                <div className="text-[13px] text-[#2a2a33] mt-0.5 break-all">
                  {selectedFriend.emailLabel}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-medium text-[#9898a6]">
                  เป็นเพื่อนตั้งแต่
                </div>
                <div className="text-[13px] text-[#2a2a33] mt-0.5 tabular-nums">
                  {selectedFriend.joinedLabel}
                </div>
              </div>
            </div>

            <div className="px-6 pb-6 pt-2 flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  const id = selectedFriend.id;
                  setSelectedFriend(null);
                  onStartChat(id);
                }}
                className="flex-1 h-10 rounded-xl bg-[#5b3fd4] hover:bg-[#4c32b8] text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
              >
                <MessageCircle className="h-4 w-4" />
                <span>เริ่มสนทนา</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedFriend(null)}
                className="h-10 px-4 rounded-xl border border-[#e0e0e8] bg-white hover:bg-[#f6f6fa] text-[#4f4f5c] text-sm font-medium transition-colors"
              >
                ปิด
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
