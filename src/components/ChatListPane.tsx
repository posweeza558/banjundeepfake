import { useMemo, useState } from 'react';
import { MessageCircle, Search, ShieldAlert, ShieldOff, UserPlus, X } from 'lucide-react';
import type { UiContact, UiConversation } from '../data/mockData';
import { UserAvatar } from './Common';

interface ChatListPaneProps {
  conversations: UiConversation[];
  contacts: UiContact[];
  activeConversationId: string;
  appProtectionEnabled: boolean;
  onSelectConversation: (conversationId: string) => void;
  onStartChatWithContact: (contactId: string) => void;
  onOpenAddFriend: () => void;
}

type ListFilter = 'all' | 'risky';

export function ChatListPane({
  conversations,
  contacts,
  activeConversationId,
  appProtectionEnabled,
  onSelectConversation,
  onStartChatWithContact,
  onOpenAddFriend,
}: ChatListPaneProps) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<ListFilter>('all');

  const contactMap = useMemo(() => {
    const map: Record<string, UiContact> = {};
    for (const c of contacts) map[c.id] = c;
    return map;
  }, [contacts]);

  const riskyCount = useMemo(
    () =>
      conversations.filter(
        (c) => c.latestRiskLevel === 'high' || c.latestRiskLevel === 'medium',
      ).length,
    [conversations],
  );

  const filteredConversations = useMemo(() => {
    const q = search.trim().toLowerCase();
    return conversations.filter((conv) => {
      if (filter === 'risky' && conv.latestRiskLevel === 'safe') return false;
      if (!q) return true;
      const contact = contactMap[conv.contactId];
      return (
        (contact?.displayName || '').toLowerCase().includes(q) ||
        conv.lastMessage.toLowerCase().includes(q)
      );
    });
  }, [conversations, contactMap, search, filter]);

  const onlineContacts = useMemo(
    () => contacts.filter((c) => c.isOnline && !c.isSuspiciousDemo),
    [contacts],
  );

  return (
    <section
      aria-label="รายการแชท"
      className="flex h-full w-full flex-col bg-white border-r border-[#ededf2]"
    >
      {/* Top Heading + Search */}
      <div className="px-4 pt-5 pb-3 space-y-3 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <h1 className="text-[19px] font-semibold tracking-tight text-[#1f1f24]">แชท</h1>
            <button
              type="button"
              onClick={onOpenAddFriend}
              title="เพิ่มเพื่อน"
              aria-label="เพิ่มเพื่อน"
              className="h-7 w-7 rounded-full flex items-center justify-center text-[#5b3fd4] hover:bg-[#f4f1fe] transition-colors shrink-0"
            >
              <UserPlus className="h-4 w-4" />
            </button>
          </div>
          <div className="inline-flex items-center rounded-lg bg-[#f3f3f7] p-0.5 shrink-0">
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={`px-2.5 py-1 rounded-[6px] text-[11px] font-medium transition-colors whitespace-nowrap ${
                filter === 'all'
                  ? 'bg-white text-[#1f1f24] shadow-xs'
                  : 'text-[#6e6e7d] hover:text-[#1f1f24]'
              }`}
            >
              ทั้งหมด
            </button>
            <button
              type="button"
              onClick={() => setFilter('risky')}
              className={`px-2.5 py-1 rounded-[6px] text-[11px] font-medium transition-colors whitespace-nowrap tabular-nums ${
                filter === 'risky'
                  ? 'bg-[#5b3fd4] text-white shadow-xs'
                  : 'text-[#6e6e7d] hover:text-[#1f1f24]'
              }`}
            >
              เสี่ยง ({riskyCount})
            </button>
          </div>
        </div>

        <div className="relative">
          <Search className="h-4 w-4 text-[#9898a6] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ค้นหาชื่อหรือข้อความ"
            aria-label="ค้นหาการสนทนา"
            className="w-full h-10 pl-10 pr-8 rounded-xl bg-[#f4f4f8] text-[13.5px] text-[#1f1f24] placeholder:text-[#9898a6] focus:bg-white focus:ring-1 focus:ring-[#5b3fd4]/50 transition-colors"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="ล้างคำค้นหา"
              className="h-6 w-6 rounded-full flex items-center justify-center text-[#8a8a98] hover:text-[#1f1f24] absolute right-2 top-1/2 -translate-y-1/2"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Subtle Online Strip (classic Messenger/LINE feel) */}
      {!search && filter === 'all' && onlineContacts.length > 0 && (
        <div className="px-4 pb-3 flex items-center gap-3 overflow-x-auto fluent-scroll shrink-0">
          {onlineContacts.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => onStartChatWithContact(c.id)}
              className="flex flex-col items-center gap-1 shrink-0 w-12 group"
            >
              <div className="rounded-full p-[1.5px] group-hover:ring-2 group-hover:ring-[#d9cefb] transition-all">
                <UserAvatar src={c.photoURL} name={c.displayName} size="md" isOnline={true} />
              </div>
              <span className="text-[11px] text-[#555563] truncate w-full text-center">
                {c.displayName.split(' ')[0]}
              </span>
            </button>
          ))}
        </div>
      )}

      {/* Conversation List */}
      <div className="flex-1 overflow-y-auto fluent-scroll px-3 pb-20 md:pb-4">
        {filteredConversations.length === 0 ? (
          <div className="px-4 py-12 text-center">
            <div className="mx-auto mb-2.5 h-11 w-11 rounded-2xl bg-[#f4f1fe] text-[#5b3fd4] flex items-center justify-center">
              <MessageCircle className="h-5 w-5" />
            </div>
            <p className="text-sm font-medium text-[#1f1f24]">ไม่พบการสนทนาที่ตรงกัน</p>
            <p className="mt-1 text-xs text-[#7c7c8c]">ลองล้างตัวกรองหรือค้นหาด้วยคำอื่น</p>
          </div>
        ) : (
          <ul className="space-y-1">
            {filteredConversations.map((conv) => {
              const contact = contactMap[conv.contactId];
              if (!contact) return null;
              const isSelected = activeConversationId === conv.id;
              const isHighRisk = conv.latestRiskLevel === 'high';
              const isMedRisk = conv.latestRiskLevel === 'medium';

              return (
                <li key={conv.id}>
                  <button
                    type="button"
                    onClick={() => onSelectConversation(conv.id)}
                    className={`w-full flex items-center gap-3 px-3.5 py-3 rounded-2xl text-left transition-all min-h-[68px] ${
                      isSelected
                        ? 'bg-gradient-to-r from-[#5b3fd4] to-[#7455ec] text-white shadow-[0_8px_22px_-8px_rgba(91,63,212,0.45)]'
                        : 'bg-white hover:bg-[#f6f6fa] text-[#1f1f24]'
                    }`}
                  >
                    <UserAvatar
                      src={contact.photoURL}
                      name={contact.displayName}
                      size="md"
                      isOnline={contact.isOnline}
                    />

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-[13.5px] font-semibold truncate ${
                            isSelected ? 'text-white' : 'text-[#1f1f24]'
                          }`}
                        >
                          {contact.displayName}
                        </span>
                        <span
                          className={`text-[11px] tabular-nums shrink-0 ${
                            isSelected ? 'text-white/85' : 'text-[#9696a4]'
                          }`}
                        >
                          {conv.lastMessageTime}
                        </span>
                      </div>

                      <div className="mt-0.5 flex items-center justify-between gap-2">
                        <p
                          className={`text-[12.5px] truncate ${
                            isSelected
                              ? 'text-white/85'
                              : conv.unreadCount > 0
                              ? 'text-[#2c2c36] font-medium'
                              : 'text-[#7c7c8c]'
                          }`}
                        >
                          {conv.lastMessageFromMe ? 'คุณ: ' : ''}
                          {conv.lastMessage}
                        </p>

                        <div className="flex items-center gap-1 shrink-0">
                          {(!appProtectionEnabled || !conv.protectionEnabled) && (
                            <span
                              title="Protection Off · บทสนทนานี้ไม่ได้เปิดระบบป้องกัน"
                              className="inline-flex items-center"
                            >
                              <ShieldOff
                                className={`h-3.5 w-3.5 ${
                                  isSelected ? 'text-white/80' : 'text-[#9b9ba8]'
                                }`}
                              />
                            </span>
                          )}
                          {(isHighRisk || isMedRisk) &&
                            appProtectionEnabled &&
                            conv.protectionEnabled && (
                            <span
                              title={isHighRisk ? 'ข้อความความเสี่ยงสูง' : 'ข้อความน่าสงสัย'}
                              className="inline-flex items-center"
                            >
                              <ShieldAlert
                                className={`h-3.5 w-3.5 ${
                                  isSelected
                                    ? 'text-white'
                                    : isHighRisk
                                    ? 'text-[#d92d20]'
                                    : 'text-[#d97706]'
                                }`}
                              />
                            </span>
                          )}
                          {conv.unreadCount > 0 && (
                            <span
                              className={`min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold flex items-center justify-center tabular-nums ${
                                isSelected
                                  ? 'bg-white text-[#5b3fd4]'
                                  : 'bg-[#5b3fd4] text-white'
                              }`}
                            >
                              {conv.unreadCount}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
