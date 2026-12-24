import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import {
  Activity,
  Bell,
  Loader2,
  MessageCircle,
  Settings,
  ShieldAlert,
  ShieldCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import type {
  UiAttachmentType,
  UiContact,
  UiConversation,
  UiFriendCandidate,
  UiFriendRequest,
  UiFriendRequestStatus,
  UiMessage,
  UiSecuritySettings,
  UiUserProfile,
} from './data/mockData';
import {
  acceptFriendRequest,
  cancelFriendRequest,
  ensureAccountAndSettings,
  ensureChatRoom,
  fetchDirectoryUsersByUids,
  formatHandle,
  formatRelativeDate,
  formatThaiDate,
  formatThaiTime,
  markChatAsRead,
  rejectFriendRequest,
  saveUserSettings,
  searchDirectoryUsers,
  sendFriendRequest,
  sendRealTimeMessage,
  setUserPresence,
  timestampToMillis,
  updateAccountProfile,
  type ChatRoomDoc,
  type ChatRoomMessageDoc,
  type DirectoryUserDoc,
  type FriendRequestDoc,
  type FriendshipDoc,
  type UserAccountDoc,
  type UserSettingsDoc,
} from './lib/cyberRescueService';
import { analyzeMessageRisk } from './lib/aiFirewall';
import {
  analyzeMessageHybrid,
  resetHybridFirewallCache,
  type HybridAnalysisResult,
  type HybridContextMessage,
} from './lib/hybridFirewall';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  testConnection,
} from './lib/firebase';
import { AuthScreen } from './components/AuthScreen';
import { CallOverlay } from './components/CallOverlay';
import { ChatListPane } from './components/ChatListPane';
import { ChatRoomPane } from './components/ChatRoomPane';
import { CyberRescueLogo, UserAvatar } from './components/Common';
import { ContactInfoPane } from './components/ContactInfoPane';
import { ContactsView, type ContactsSubTab } from './components/ContactsView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OutgoingWarningModal } from './components/OutgoingWarningModal';
import { RiskAlertModal, type ActiveRiskPopup } from './components/RiskAlertModal';
import { SettingsView } from './components/SettingsView';
import { SentinelLabView } from './components/SentinelLabView';
import {
  markCallBusyDoc,
  rejectIncomingCallDoc,
  subscribeIncomingCalls,
  WebRtcCallSession,
  type CallDoc,
  type CallStateSnapshot,
  type CallType,
} from './lib/webrtcCallService';
import type { ConfirmedDeepfakeCallAlert } from './lib/callDeepfakeMonitor';
import {
  applyDeepfakeCallPenaltyOnce,
  computeContactTrustScore,
  listAllDeepfakeAlerts,
  loadTrustStore,
  type TrustStoreState,
} from './lib/trustScoreService';
import {
  loadUserIntentLogStore,
  processIncrementalConversation,
  resetAutoPauseForNewLogin,
  resumeMonitoringForPair,
  syncUserIntentLogToServer,
  type UserIntentLogStore,
} from './lib/conversationIntentEngine';

type FrontendTab = 'chats' | 'contacts' | 'alerts' | 'settings' | 'sentinel';

const DEFAULT_SETTINGS: UiSecuritySettings = {
  chatRiskDetection: true,
  deepfakeDetection: true,
  threatNotifications: true,
};

const AI_TEST_CONTACT_UID = 'sentinel_ai_test_demo';
const AI_TEST_CHAT_ID = 'demo_ai_test_chat';
const AI_TEST_DEMO_VIDEO_URL = '/api/demo-media/ai-test-caller.mp4';

const AI_TEST_CONTACT_2_UID = 'sentinel_ai_test_demo_2';
const AI_TEST_CHAT_2_ID = 'demo_ai_test_chat_2';
const AI_TEST_DEMO_VIDEO_2_URL = '/api/demo-media/ai-test-caller-2.mp4';

interface DemoTestAccountConfig {
  uid: string;
  chatId: string;
  videoUrl: string;
  contact: UiContact;
  previewText: string;
  introMessages: UiMessage[];
}

const DEMO_TEST_ACCOUNTS: DemoTestAccountConfig[] = [
  {
    uid: AI_TEST_CONTACT_UID,
    chatId: AI_TEST_CHAT_ID,
    videoUrl: AI_TEST_DEMO_VIDEO_URL,
    contact: {
      id: AI_TEST_CONTACT_UID,
      userId: '@ai_deepfake_demo',
      displayName: 'AI Caller #1 (ทดสอบ Deepfake)',
      roleLabel: 'บัญชีจำลองทดสอบคลิป AI #1',
      emailLabel: 'สำหรับทดสอบระบบตรวจจับวิดีโอคอล',
      photoURL: '',
      statusText: 'กดปุ่มวิดีโอคอลเพื่อจำลองสายจากคลิป AI #1',
      isOnline: true,
      joinedLabel: 'บัญชีทดสอบในระบบ',
    },
    previewText: 'กดวิดีโอคอลเพื่อทดสอบคลิป AI #1',
    introMessages: [
      {
        id: 'demo_ai_intro_1',
        conversationId: AI_TEST_CHAT_ID,
        senderId: AI_TEST_CONTACT_UID,
        text: 'บัญชีทดสอบ #1 (คลิป AI #1) — กดปุ่มวิดีโอคอลด้านบนขวา ระบบจะส่งเฟรมวิดีโอเข้า Sentinel ด้วยเกณฑ์เดียวกับสายจริง 100%',
        timeLabel: 'พร้อมทดสอบ',
        status: 'read',
        attachmentType: 'none',
        riskLevel: 'safe',
        detectionSource: 'rule_based',
        detectionStatus: 'ok',
        analysisStatus: 'analyzed_by_rules',
      },
    ],
  },
  {
    uid: AI_TEST_CONTACT_2_UID,
    chatId: AI_TEST_CHAT_2_ID,
    videoUrl: AI_TEST_DEMO_VIDEO_2_URL,
    contact: {
      id: AI_TEST_CONTACT_2_UID,
      userId: '@ai_test_clip2',
      displayName: 'Test Caller #2 (ทดสอบคลิป 2)',
      roleLabel: 'บัญชีจำลองทดสอบคลิป #2',
      emailLabel: 'รองรับคลิป AI #2 หรือ test_clip_2.mp4',
      photoURL: '',
      statusText: 'กดปุ่มวิดีโอคอลเพื่อทดสอบคลิปที่ 2 (ใช้เกณฑ์ตรวจเท่ากัน)',
      isOnline: true,
      joinedLabel: 'บัญชีทดสอบในระบบ',
    },
    previewText: 'กดวิดีโอคอลเพื่อทดสอบคลิป #2',
    introMessages: [
      {
        id: 'demo_ai_intro_2',
        conversationId: AI_TEST_CHAT_2_ID,
        senderId: AI_TEST_CONTACT_2_UID,
        text: 'บัญชีทดสอบ #2 — กดปุ่มวิดีโอคอลเพื่อทดสอบกับคลิป AI ตัวที่ 2 (หรือวางไฟล์ชื่อ test_clip_2.mp4 ในโฟลเดอร์ tesa_cap_meter เพื่อทดสอบคลิปคนจริง/AI ของคุณเองได้เลย)',
        timeLabel: 'พร้อมทดสอบ',
        status: 'read',
        attachmentType: 'none',
        riskLevel: 'safe',
        detectionSource: 'rule_based',
        detectionStatus: 'ok',
        analysisStatus: 'analyzed_by_rules',
      },
    ],
  },
];

const DEMO_BY_CHAT_ID = new Map(DEMO_TEST_ACCOUNTS.map((d) => [d.chatId, d]));
const DEMO_BY_UID = new Map(DEMO_TEST_ACCOUNTS.map((d) => [d.uid, d]));

function CyberRescueApp() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [account, setAccount] = useState<UserAccountDoc | null>(null);
  const [directoryCache, setDirectoryCache] = useState<Record<string, DirectoryUserDoc>>({});
  const [settingsDoc, setSettingsDoc] = useState<UserSettingsDoc | null>(null);

  const [incomingRequests, setIncomingRequests] = useState<FriendRequestDoc[]>([]);
  const [outgoingRequests, setOutgoingRequests] = useState<FriendRequestDoc[]>([]);
  const [friendships, setFriendships] = useState<FriendshipDoc[]>([]);
  const [chats, setChats] = useState<ChatRoomDoc[]>([]);
  const [activeMessagesDocs, setActiveMessagesDocs] = useState<ChatRoomMessageDoc[]>([]);

  const [searchCandidates, setSearchCandidates] = useState<DirectoryUserDoc[]>([]);
  const [isSearchingCandidates, setIsSearchingCandidates] = useState(false);
  const [actionFeedback, setActionFeedback] = useState<{
    type: 'error' | 'success';
    text: string;
  } | null>(null);

  const [tab, setTab] = useState<FrontendTab>('chats');
  const [contactsSubTab, setContactsSubTab] = useState<ContactsSubTab>('friends');
  const [activeChatId, setActiveChatId] = useState<string>('');
  const [mobileShowRoom, setMobileShowRoom] = useState(false);
  const [showInfoDrawer, setShowInfoDrawer] = useState(false);
  const [activePopup, setActivePopup] = useState<ActiveRiskPopup | null>(null);
  const [incomingCall, setIncomingCall] = useState<CallDoc | null>(null);
  const [callState, setCallState] = useState<CallStateSnapshot | null>(null);
  const [callElapsedSeconds, setCallElapsedSeconds] = useState(0);
  const [trustStore, setTrustStore] = useState<TrustStoreState>({ penaltiesByPeer: {} });
  const [loginSessionId, setLoginSessionId] = useState<string>('');
  const [intentLogStore, setIntentLogStore] = useState<UserIntentLogStore>({
    version: 2,
    ownerUid: '',
    updatedAt: '',
    pairs: {},
  });
  const demoCallTimerRef = useRef<number | null>(null);
  const demoLocalStreamRef = useRef<MediaStream | null>(null);
  const [hybridResults, setHybridResults] = useState<Record<string, HybridAnalysisResult>>({});
  const [isCheckingOutgoing, setIsCheckingOutgoing] = useState(false);
  const [isSendingConfirmed, setIsSendingConfirmed] = useState(false);
  const [pendingOutgoingWarning, setPendingOutgoingWarning] = useState<{
    chatId: string;
    recipientId: string;
    recipientName: string;
    text: string;
    attachmentType: UiAttachmentType;
    attachmentName: string;
    analysis: HybridAnalysisResult;
  } | null>(null);
  const [restoreDraft, setRestoreDraft] = useState<{
    text: string;
    attachmentType?: UiAttachmentType;
    attachmentName?: string;
    nonce: number;
  } | null>(null);

  const lastMarkedReadRef = useRef<Record<string, number>>({});
  const attemptedDirLookupsRef = useRef<Set<string>>(new Set());
  const analyzedKeysRef = useRef<Set<string>>(new Set());
  const callSessionRef = useRef<WebRtcCallSession | null>(null);
  const activeCallPhaseRef = useRef<string>('idle');
  const activeCallIdRef = useRef<string | null>(null);
  const busyHandledRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    activeCallPhaseRef.current = callState?.phase || 'idle';
    activeCallIdRef.current = callState?.callId || null;
  }, [callState?.phase, callState?.callId]);

  // Startup connection validation
  useEffect(() => {
    void testConnection();
  }, []);

  // Auth readiness gate
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        setFirebaseUser(null);
        setAccount(null);
        setSettingsDoc(null);
        setIncomingRequests([]);
        setOutgoingRequests([]);
        setFriendships([]);
        setChats([]);
        setActiveMessagesDocs([]);
        setSearchCandidates([]);
        setActiveChatId('');
        setIncomingCall(null);
        if (callSessionRef.current) {
          callSessionRef.current.dispose();
          callSessionRef.current = null;
        }
        setCallState(null);
        setCallElapsedSeconds(0);
        setTrustStore({ penaltiesByPeer: {} });
        setLoginSessionId('');
        setIntentLogStore({ version: 2, ownerUid: '', updatedAt: '', pairs: {} });
        busyHandledRef.current.clear();
        attemptedDirLookupsRef.current.clear();
        analyzedKeysRef.current.clear();
        setHybridResults({});
        setPendingOutgoingWarning(null);
        setIsCheckingOutgoing(false);
        setIsSendingConfirmed(false);
        setRestoreDraft(null);
        resetHybridFirewallCache();
        setAuthReady(true);
        return;
      }

      setFirebaseUser(user);
      const currentSessionId = user.metadata.lastSignInTime || `session_${Date.now()}`;
      setLoginSessionId(currentSessionId);
      setTrustStore(loadTrustStore(user.uid));
      const loadedIntent = loadUserIntentLogStore(user.uid);
      const { nextStore: sessionCheckedIntent } = resetAutoPauseForNewLogin(
        loadedIntent,
        currentSessionId,
      );
      setIntentLogStore(sessionCheckedIntent);
      try {
        const bootstrapped = await ensureAccountAndSettings(user);
        setAccount(bootstrapped.account);
        setSettingsDoc(bootstrapped.settings);
        setDirectoryCache((prev) => ({
          ...prev,
          [user.uid]: bootstrapped.directory,
        }));
      } catch (err) {
        console.error('Failed to bootstrap account:', err);
      } finally {
        setAuthReady(true);
      }
    });

    return unsubscribe;
  }, []);

  // Presence & media cleanup on tab close
  const uid = firebaseUser?.uid || '';
  useEffect(() => {
    if (!uid) return;
    const handleBeforeUnload = () => {
      void setUserPresence(uid, false);
      if (callSessionRef.current) {
        callSessionRef.current.dispose();
        callSessionRef.current = null;
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [uid]);

  // Cleanup active WebRTC call session on unmount
  useEffect(() => {
    return () => {
      if (callSessionRef.current) {
        callSessionRef.current.dispose();
        callSessionRef.current = null;
      }
    };
  }, []);

  // Global live listener: incoming ringing calls across all tabs
  useEffect(() => {
    if (!authReady || !uid) {
      setIncomingCall(null);
      return;
    }
    return subscribeIncomingCalls(
      uid,
      (calls) => {
        const phase = activeCallPhaseRef.current;
        const currentCallId = activeCallIdRef.current;
        const isBusy = phase === 'calling' || phase === 'connecting' || phase === 'connected';

        if (isBusy) {
          for (const c of calls) {
            if (c.callId !== currentCallId && !busyHandledRef.current.has(c.callId)) {
              busyHandledRef.current.add(c.callId);
              void markCallBusyDoc(c.callId, 'คู่สนทนากำลังติดสายอยู่');
            }
          }
          setIncomingCall(null);
          return;
        }

        const nextIncoming = calls.find((c) => c.callId !== currentCallId) || null;
        setIncomingCall(nextIncoming);
      },
      (error) => {
        console.error('Incoming calls listener error:', error);
      },
    );
  }, [authReady, uid]);

  // Live duration timer (only runs while call is connected)
  const callPhase = callState?.phase || 'idle';
  useEffect(() => {
    if (callPhase !== 'connected') return;
    const startedAt = Date.now();
    const timer = window.setInterval(() => {
      setCallElapsedSeconds(Math.floor((Date.now() - startedAt) / 1000));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [callPhase]);

  // Live listener: userSettings/{uid}
  useEffect(() => {
    if (!authReady || !uid) return;
    const path = `userSettings/${uid}`;
    return onSnapshot(
      doc(db, 'userSettings', uid),
      (snap) => {
        if (snap.exists()) {
          setSettingsDoc(snap.data() as UserSettingsDoc);
        }
      },
      (error) => handleFirestoreError(error, OperationType.GET, path),
    );
  }, [authReady, uid]);

  // Live listener: incoming friendRequests (toUid == uid)
  useEffect(() => {
    if (!authReady || !uid) return;
    const q = query(
      collection(db, 'friendRequests'),
      where('toUid', '==', uid),
      limit(50),
    );
    return onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as FriendRequestDoc)
          .sort((a, b) => timestampToMillis(b.updatedAt) - timestampToMillis(a.updatedAt));
        setIncomingRequests(list);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'friendRequests'),
    );
  }, [authReady, uid]);

  // Live listener: outgoing friendRequests (fromUid == uid)
  useEffect(() => {
    if (!authReady || !uid) return;
    const q = query(
      collection(db, 'friendRequests'),
      where('fromUid', '==', uid),
      limit(50),
    );
    return onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as FriendRequestDoc)
          .sort((a, b) => timestampToMillis(b.updatedAt) - timestampToMillis(a.updatedAt));
        setOutgoingRequests(list);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'friendRequests'),
    );
  }, [authReady, uid]);

  // Live listener: friendships
  useEffect(() => {
    if (!authReady || !uid) return;
    const q = query(
      collection(db, 'friendships'),
      where('participants', 'array-contains', uid),
      limit(100),
    );
    return onSnapshot(
      q,
      (snap) => {
        setFriendships(snap.docs.map((d) => d.data() as FriendshipDoc));
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'friendships'),
    );
  }, [authReady, uid]);

  // Live listener: chats
  useEffect(() => {
    if (!authReady || !uid) return;
    const q = query(
      collection(db, 'chats'),
      where('participants', 'array-contains', uid),
      limit(50),
    );
    return onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as ChatRoomDoc)
          .sort((a, b) => timestampToMillis(b.updatedAt) - timestampToMillis(a.updatedAt));
        setChats(list);
        setActiveChatId((prev) => {
          if (DEMO_BY_CHAT_ID.has(prev)) return prev;
          if (prev && list.some((c) => c.chatId === prev)) return prev;
          return list[0]?.chatId || AI_TEST_CHAT_ID;
        });
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'chats'),
    );
  }, [authReady, uid]);

  // Hydrate peer directory profiles whenever friendships/chats change (at most once per UID)
  useEffect(() => {
    if (!authReady || !uid) return;
    const needed: string[] = [];
    for (const f of friendships) {
      const other = f.userA === uid ? f.userB : f.userA;
      if (other && !attemptedDirLookupsRef.current.has(other)) {
        attemptedDirLookupsRef.current.add(other);
        needed.push(other);
      }
    }
    for (const c of chats) {
      const other = c.participantA === uid ? c.participantB : c.participantA;
      if (other && !attemptedDirLookupsRef.current.has(other)) {
        attemptedDirLookupsRef.current.add(other);
        needed.push(other);
      }
    }
    if (needed.length === 0) return;

    let cancelled = false;
    fetchDirectoryUsersByUids(needed)
      .then((fetched) => {
        if (!cancelled && Object.keys(fetched).length > 0) {
          setDirectoryCache((prev) => ({ ...prev, ...fetched }));
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [authReady, uid, friendships, chats]);

  // Live listener: active chat messages (ordered chronologically)
  useEffect(() => {
    if (!authReady || !uid || !activeChatId || DEMO_BY_CHAT_ID.has(activeChatId)) {
      setActiveMessagesDocs([]);
      return;
    }
    const path = `chats/${activeChatId}/messages`;
    const q = query(collection(db, path), orderBy('createdAt', 'asc'), limit(100));
    return onSnapshot(
      q,
      (snap) => {
        setActiveMessagesDocs(snap.docs.map((d) => d.data() as ChatRoomMessageDoc));
      },
      (error) => handleFirestoreError(error, OperationType.LIST, path),
    );
  }, [authReady, uid, activeChatId]);

  const activeChat = useMemo(
    () => chats.find((c) => c.chatId === activeChatId) || null,
    [chats, activeChatId],
  );

  // Mark active chat as read when viewing new incoming messages (never inside onSnapshot)
  const activeChatLastUpdateMs = timestampToMillis(activeChat?.updatedAt);
  const activeChatLastSender = activeChat?.lastMessageSenderId || '';
  useEffect(() => {
    if (!uid || !activeChat || tab !== 'chats') return;
    if (!activeChatLastSender || activeChatLastSender === uid) return;

    const ownLastReadMs = timestampToMillis(
      activeChat.participantA === uid
        ? activeChat.participantALastReadAt
        : activeChat.participantBLastReadAt,
    );
    const alreadyMarked = lastMarkedReadRef.current[activeChat.chatId] || 0;
    if (
      activeChatLastUpdateMs > ownLastReadMs &&
      activeChatLastUpdateMs > alreadyMarked
    ) {
      lastMarkedReadRef.current[activeChat.chatId] = activeChatLastUpdateMs;
      void markChatAsRead(activeChat, uid);
    }
  }, [uid, activeChat, tab, activeChatLastSender, activeChatLastUpdateMs]);

  const securitySettings: UiSecuritySettings = useMemo(
    () => ({
      chatRiskDetection: settingsDoc?.chatRiskDetection ?? DEFAULT_SETTINGS.chatRiskDetection,
      deepfakeDetection: settingsDoc?.deepfakeDetection ?? DEFAULT_SETTINGS.deepfakeDetection,
      threatNotifications:
        settingsDoc?.threatNotifications ?? DEFAULT_SETTINGS.threatNotifications,
    }),
    [settingsDoc],
  );

  const chatProtectionsMap = useMemo(
    () => settingsDoc?.chatProtections || {},
    [settingsDoc],
  );

  // Effective protection flag for the active chat (Master toggle AND Per-chat toggle)
  const effectiveActiveChatProtection = Boolean(
    securitySettings.chatRiskDetection && (chatProtectionsMap[activeChatId] ?? true),
  );

  // Async Layer 2 (Gemini Context-Aware) analysis for incoming messages in the active chat.
  // Respects Master + Per-Chat toggles, dedupes by chatId:messageId, and caps AI checks to recent 12 incoming msgs.
  useEffect(() => {
    if (!authReady || !uid || !activeChatId || !effectiveActiveChatProtection) return;
    if (activeMessagesDocs.length === 0) return;

    const incomingIndices: number[] = [];
    activeMessagesDocs.forEach((msg, idx) => {
      if (msg.senderId !== uid && msg.text && msg.text.trim()) {
        incomingIndices.push(idx);
      }
    });
    const recentIncomingSet = new Set(incomingIndices.slice(-12));

    const toAnalyze: Array<{
      key: string;
      msg: ChatRoomMessageDoc;
      recentContext: HybridContextMessage[];
      skipAi: boolean;
    }> = [];

    activeMessagesDocs.forEach((msg, idx) => {
      if (msg.senderId === uid || !msg.text || !msg.text.trim()) return;
      const key = `${activeChatId}:${msg.messageId}`;
      if (analyzedKeysRef.current.has(key)) return;
      analyzedKeysRef.current.add(key);

      const recentContext: HybridContextMessage[] = activeMessagesDocs
        .slice(Math.max(0, idx - 3), idx)
        .filter((prev) => Boolean(prev.text && prev.text.trim()))
        .map((prev) => ({
          role: prev.senderId === uid ? 'self' : 'peer',
          text: prev.text,
        }));

      toAnalyze.push({
        key,
        msg,
        recentContext,
        skipAi: !recentIncomingSet.has(idx),
      });
    });

    if (toAnalyze.length === 0) return;

    let cancelled = false;
    const timer = window.setTimeout(() => {
      void (async () => {
        for (const item of toAnalyze) {
          if (cancelled) break;
          const result = await analyzeMessageHybrid({
            chatId: activeChatId,
            messageId: item.msg.messageId,
            text: item.msg.text,
            direction: 'incoming',
            recentContext: item.recentContext,
            skipAi: item.skipAi,
          });
          if (cancelled) break;
          setHybridResults((prev) => {
            if (prev[item.key] === result) return prev;
            return { ...prev, [item.key]: result };
          });
        }
      })();
    }, 150);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [authReady, uid, activeChatId, effectiveActiveChatProtection, activeMessagesDocs]);

  const uiProfile: UiUserProfile & { userId?: string } = useMemo(
    () => ({
      id: uid,
      userId: account?.userId || '',
      displayName: account?.displayName || firebaseUser?.displayName || 'ผู้ใช้งาน',
      email: account?.email || firebaseUser?.email || '',
      photoURL: account?.photoURL || firebaseUser?.photoURL || '',
      statusText: account?.statusText || 'พร้อมสนทนาอย่างปลอดภัย',
      aiProtectionEnabled:
        securitySettings.chatRiskDetection ||
        securitySettings.deepfakeDetection ||
        securitySettings.threatNotifications,
      popupAlertsEnabled: securitySettings.threatNotifications,
      securitySettings,
    }),
    [uid, account, firebaseUser, securitySettings],
  );

  const contacts: UiContact[] = useMemo(() => {
    const map = new Map<string, UiContact>();

    for (const f of friendships) {
      const otherUid = f.userA === uid ? f.userB : f.userA;
      const dir = directoryCache[otherUid];
      map.set(otherUid, {
        id: otherUid,
        userId: formatHandle(dir?.userId),
        displayName: dir?.displayName || otherUid.slice(0, 12),
        roleLabel: 'เพื่อนใน CyberRescue',
        emailLabel: 'ซ่อนอีเมลเพื่อความเป็นส่วนตัว',
        photoURL: dir?.photoURL || '',
        statusText: dir?.statusText || 'พร้อมสนทนาอย่างปลอดภัย',
        isOnline: Boolean(dir?.isOnline),
        joinedLabel: formatThaiDate(f.createdAt),
      });
    }

    for (const c of chats) {
      const otherUid = c.participantA === uid ? c.participantB : c.participantA;
      if (map.has(otherUid)) continue;
      const dir = directoryCache[otherUid];
      map.set(otherUid, {
        id: otherUid,
        userId: formatHandle(dir?.userId),
        displayName: dir?.displayName || otherUid.slice(0, 12),
        roleLabel: 'คู่สนทนา',
        emailLabel: 'ซ่อนอีเมลเพื่อความเป็นส่วนตัว',
        photoURL: dir?.photoURL || '',
        statusText: dir?.statusText || 'พร้อมสนทนาอย่างปลอดภัย',
        isOnline: Boolean(dir?.isOnline),
        joinedLabel: formatThaiDate(c.createdAt),
      });
    }

    const sortedReal = Array.from(map.values()).sort((a, b) =>
      a.displayName.localeCompare(b.displayName, 'th'),
    );
    return [...DEMO_TEST_ACCOUNTS.map((d) => d.contact), ...sortedReal];
  }, [friendships, chats, directoryCache, uid]);

  const friendsOnly: UiContact[] = useMemo(() => {
    const friendUids = new Set(
      friendships.map((f) => (f.userA === uid ? f.userB : f.userA)),
    );
    return contacts.filter((c) => DEMO_BY_UID.has(c.id) || friendUids.has(c.id));
  }, [contacts, friendships, uid]);

  const uiConversations: UiConversation[] = useMemo(() => {
    const demoConvs: UiConversation[] = DEMO_TEST_ACCOUNTS.map((d) => ({
      id: d.chatId,
      contactId: d.uid,
      lastMessage: d.previewText,
      lastMessageTime: 'พร้อมทดสอบ',
      lastMessageFromMe: false,
      unreadCount: 0,
      latestRiskLevel: 'safe',
      protectionEnabled: chatProtectionsMap[d.chatId] ?? true,
    }));

    const realConvs = chats.map((chat) => {
      const otherUid = chat.participantA === uid ? chat.participantB : chat.participantA;
      const ownReadMs = timestampToMillis(
        chat.participantA === uid
          ? chat.participantALastReadAt
          : chat.participantBLastReadAt,
      );
      const updatedMs = timestampToMillis(chat.updatedAt);
      const hasUnread =
        Boolean(chat.lastMessage) &&
        chat.lastMessageSenderId !== uid &&
        updatedMs > ownReadMs;

      const storedRisk = chat.lastMessageRiskLevel || 'safe';
      let latestRiskLevel = storedRisk;
      if (storedRisk === 'safe' && chat.lastMessage) {
        try {
          latestRiskLevel = analyzeMessageRisk(chat.lastMessage).riskLevel;
        } catch {
          latestRiskLevel = 'safe';
        }
      }

      return {
        id: chat.chatId,
        contactId: otherUid,
        lastMessage: chat.lastMessage || 'เริ่มต้นการสนทนาใหม่',
        lastMessageTime: formatRelativeDate(chat.updatedAt),
        lastMessageFromMe: chat.lastMessageSenderId === uid,
        unreadCount: hasUnread ? 1 : 0,
        latestRiskLevel,
        protectionEnabled: chatProtectionsMap[chat.chatId] ?? true,
      };
    });

    return [...demoConvs, ...realConvs];
  }, [chats, uid, chatProtectionsMap]);

  const activeConversation = useMemo(
    () => uiConversations.find((c) => c.id === activeChatId) || null,
    [uiConversations, activeChatId],
  );

  const activeContact = useMemo(() => {
    const demo = DEMO_BY_CHAT_ID.get(activeChatId);
    if (demo) return demo.contact;
    if (!activeChat) return null;
    const otherUid =
      activeChat.participantA === uid ? activeChat.participantB : activeChat.participantA;
    return contacts.find((c) => c.id === otherUid) || null;
  }, [activeChat, activeChatId, contacts, uid]);

  const activeMessages: UiMessage[] = useMemo(() => {
    const demo = DEMO_BY_CHAT_ID.get(activeChatId);
    if (demo) return demo.introMessages;
    if (!activeChat) return [];
    const otherLastReadMs = timestampToMillis(
      activeChat.participantA === uid
        ? activeChat.participantBLastReadAt
        : activeChat.participantALastReadAt,
    );

    return activeMessagesDocs.map((m) => {
      const msgMs = timestampToMillis(m.createdAt);
      const isMine = m.senderId === uid;
      const isRead = isMine && msgMs > 0 && otherLastReadMs >= msgMs;

      const key = `${m.chatId}:${m.messageId}`;
      const hybrid = hybridResults[key];

      let riskLevel = hybrid ? hybrid.riskLevel : m.riskLevel || 'safe';
      let riskReason = hybrid ? hybrid.reason : m.riskReason || '';
      let riskAdvice = hybrid ? hybrid.advice : m.riskAdvice || '';
      let detectionStatus: 'ok' | 'failed' = 'ok';
      let detectionError: string | undefined;
      let analysisStatus = hybrid?.analysisStatus;
      let evidence = hybrid?.evidence;
      let scamType = hybrid?.scamType;
      let aiUnavailableReason = hybrid?.aiUnavailableReason;
      let usedAi = hybrid?.usedAi;
      let cached = hybrid?.cached;

      // Instant Layer 1 screening before async Layer 2 returns (zero delay, zero tokens)
      if (!hybrid && riskLevel === 'safe' && !riskReason && m.text) {
        try {
          const analysis = analyzeMessageRisk(m.text);
          riskLevel = analysis.riskLevel;
          riskReason = analysis.reason;
          riskAdvice = analysis.advice;
          analysisStatus = 'analyzed_by_rules';
          evidence = analysis.matchedSignals;
        } catch (err) {
          detectionStatus = 'failed';
          detectionError =
            err instanceof Error
              ? `การตรวจจับขัดข้อง: ${err.message}`
              : 'ระบบตรวจจับไม่สามารถวิเคราะห์ข้อความนี้ได้';
        }
      } else if (!hybrid && !analysisStatus) {
        analysisStatus = 'analyzed_by_rules';
      }

      return {
        id: m.messageId,
        conversationId: m.chatId,
        senderId: isMine ? 'me' : m.senderId,
        text: m.text,
        timeLabel: formatThaiTime(m.createdAt),
        status: isRead ? 'read' : 'sent',
        attachmentType: m.attachmentType,
        attachmentName: m.attachmentName || undefined,
        riskLevel,
        riskReason: riskReason || undefined,
        riskAdvice: riskAdvice || undefined,
        detectionSource: 'rule_based',
        detectionStatus,
        detectionError,
        analysisStatus,
        evidence,
        scamType,
        aiUnavailableReason,
        usedAi,
        cached,
      };
    });
  }, [activeMessagesDocs, activeChat, uid, hybridResults]);

  const uiFriendCandidates: UiFriendCandidate[] = useMemo(() => {
    const friendUids = new Set(
      friendships.map((f) => (f.userA === uid ? f.userB : f.userA)),
    );
    const outMap = new Map<string, FriendRequestDoc>();
    for (const r of outgoingRequests) outMap.set(r.toUid, r);
    const inMap = new Map<string, FriendRequestDoc>();
    for (const r of incomingRequests) inMap.set(r.fromUid, r);

    return searchCandidates.map((dir) => {
      let requestStatus: 'none' | UiFriendRequestStatus = 'none';
      if (friendUids.has(dir.uid)) {
        requestStatus = 'accepted';
      } else {
        const out = outMap.get(dir.uid);
        const inc = inMap.get(dir.uid);
        if (out) {
          requestStatus = out.status;
        } else if (inc && inc.status === 'pending') {
          requestStatus = 'pending';
        } else if (inc && inc.status === 'accepted') {
          requestStatus = 'accepted';
        }
      }

      return {
        id: dir.uid,
        userId: formatHandle(dir.userId) || `@${dir.uid.slice(0, 10)}`,
        displayName: dir.displayName,
        roleLabel: 'สมาชิก CyberRescue',
        emailLabel: 'ซ่อนอีเมลเพื่อความเป็นส่วนตัว',
        photoURL: dir.photoURL,
        statusText: dir.statusText || 'พร้อมสนทนาอย่างปลอดภัย',
        isOnline: Boolean(dir.isOnline),
        requestStatus,
      };
    });
  }, [searchCandidates, friendships, outgoingRequests, incomingRequests, uid]);

  const uiFriendRequests: UiFriendRequest[] = useMemo(
    () =>
      incomingRequests.map((r) => ({
        id: r.requestId,
        userId: formatHandle(r.fromUserId) || `@${r.fromUid.slice(0, 10)}`,
        displayName: r.fromDisplayName,
        roleLabel: 'คำขอเป็นเพื่อน',
        emailLabel: 'ซ่อนอีเมลเพื่อความเป็นส่วนตัว',
        photoURL: r.fromPhotoURL,
        statusText: r.note,
        note: r.note || 'ขอเพิ่มเป็นเพื่อนใน CyberRescue',
        timeLabel: formatRelativeDate(r.updatedAt || r.createdAt),
        isOnline: Boolean(directoryCache[r.fromUid]?.isOnline),
        status: r.status,
      })),
    [incomingRequests, directoryCache],
  );

  const pendingFriendRequestsCount = useMemo(
    () => incomingRequests.filter((r) => r.status === 'pending').length,
    [incomingRequests],
  );

  const handleSearchCandidates = useCallback(
    async (term: string) => {
      if (!authReady || !uid || !auth.currentUser) return;
      setIsSearchingCandidates(true);
      try {
        const results = await searchDirectoryUsers(uid, term);
        setSearchCandidates(results);
        setDirectoryCache((prev) => {
          const next = { ...prev };
          for (const entry of results) next[entry.uid] = entry;
          return next;
        });
      } catch (err) {
        setActionFeedback({
          type: 'error',
          text: err instanceof Error ? err.message : 'ไม่สามารถค้นหาผู้ใช้ได้',
        });
      } finally {
        setIsSearchingCandidates(false);
      }
    },
    [authReady, uid],
  );

  const handleSendFriendRequest = useCallback(
    async (targetUid: string) => {
      if (!uid || !account) return;
      const target =
        searchCandidates.find((c) => c.uid === targetUid) || directoryCache[targetUid];
      if (!target) return;

      setActionFeedback(null);
      try {
        await sendFriendRequest({
          from: {
            uid,
            userId: account.userId || uid.slice(0, 12),
            displayName: account.displayName,
            photoURL: account.photoURL,
          },
          to: target,
        });
        setActionFeedback({
          type: 'success',
          text: `ส่งคำขอเป็นเพื่อนถึง ${target.displayName} แล้ว`,
        });
      } catch (err) {
        setActionFeedback({
          type: 'error',
          text: err instanceof Error ? err.message : 'ส่งคำขอไม่สำเร็จ',
        });
      }
    },
    [uid, account, searchCandidates, directoryCache],
  );

  const handleCancelFriendRequest = useCallback(
    async (targetUid: string) => {
      if (!uid) return;
      setActionFeedback(null);
      try {
        await cancelFriendRequest(uid, targetUid);
        setActionFeedback({ type: 'success', text: 'ยกเลิกคำขอเป็นเพื่อนแล้ว' });
      } catch (err) {
        setActionFeedback({
          type: 'error',
          text: err instanceof Error ? err.message : 'ยกเลิกคำขอไม่สำเร็จ',
        });
      }
    },
    [uid],
  );

  const handleRespondFriendRequest = useCallback(
    async (requestId: string, decision: Exclude<UiFriendRequestStatus, 'pending'>) => {
      const targetReq = incomingRequests.find((r) => r.requestId === requestId);
      if (!targetReq) return;
      setActionFeedback(null);
      try {
        if (decision === 'accepted') {
          await acceptFriendRequest(targetReq);
          setActionFeedback({
            type: 'success',
            text: `ยอมรับคำขอของ ${targetReq.fromDisplayName} แล้ว เพิ่มเข้ารายชื่อเพื่อนเรียบร้อย`,
          });
        } else {
          await rejectFriendRequest(requestId);
          setActionFeedback({
            type: 'success',
            text: `ปฏิเสธคำขอของ ${targetReq.fromDisplayName} แล้ว`,
          });
        }
      } catch (err) {
        setActionFeedback({
          type: 'error',
          text: err instanceof Error ? err.message : 'อัปเดตสถานะคำขอไม่สำเร็จ',
        });
      }
    },
    [incomingRequests],
  );

  const handleSelectConversation = useCallback((chatId: string) => {
    setActiveChatId(chatId);
    setTab('chats');
    setMobileShowRoom(true);
  }, []);

  const handleStartChatWithContact = useCallback(
    async (otherUid: string) => {
      if (!uid || !otherUid || otherUid === uid) return;
      const demo = DEMO_BY_UID.get(otherUid);
      if (demo) {
        setActiveChatId(demo.chatId);
        setTab('chats');
        setMobileShowRoom(true);
        return;
      }
      try {
        const chatId = await ensureChatRoom(uid, otherUid);
        setActiveChatId(chatId);
        setTab('chats');
        setMobileShowRoom(true);
      } catch (err) {
        setActionFeedback({
          type: 'error',
          text: err instanceof Error ? err.message : 'เปิดห้องสนทนาไม่สำเร็จ',
        });
      }
    },
    [uid],
  );

  const handleStartChatWithUser = useCallback(
    (user: { id: string }) => {
      void handleStartChatWithContact(user.id);
    },
    [handleStartChatWithContact],
  );

  const commitMessageSend = useCallback(
    async (params: {
      chatId: string;
      recipientId: string;
      text: string;
      attachmentType: UiAttachmentType;
      attachmentName: string;
      localAnalysis?: HybridAnalysisResult;
    }) => {
      if (!uid) return;
      const messageId = await sendRealTimeMessage({
        chatId: params.chatId,
        senderId: uid,
        recipientId: params.recipientId,
        text: params.text,
        attachmentType: params.attachmentType,
        attachmentName: params.attachmentName,
      });
      if (params.localAnalysis) {
        const key = `${params.chatId}:${messageId}`;
        analyzedKeysRef.current.add(key);
        setHybridResults((prev) => ({
          ...prev,
          [key]: params.localAnalysis!,
        }));
      }
    },
    [uid],
  );

  const handleSendMessage = useCallback(
    (payload: {
      text: string;
      attachmentType?: UiAttachmentType;
      attachmentName?: string;
    }) => {
      if (!uid || !activeChat || isCheckingOutgoing) return;
      const recipientId =
        activeChat.participantA === uid ? activeChat.participantB : activeChat.participantA;
      const attachmentType = payload.attachmentType || 'none';
      const attachmentName = payload.attachmentName || '';
      const cleanText = payload.text.trim();

      if (!effectiveActiveChatProtection || !cleanText) {
        void commitMessageSend({
          chatId: activeChat.chatId,
          recipientId,
          text: payload.text,
          attachmentType,
          attachmentName,
        }).catch((err) => {
          console.error('Send message failed:', err);
        });
        return;
      }

      const recentContext: HybridContextMessage[] = activeMessagesDocs
        .slice(-3)
        .filter((prev) => Boolean(prev.text && prev.text.trim()))
        .map((prev) => ({
          role: prev.senderId === uid ? 'self' : 'peer',
          text: prev.text,
        }));

      const targetChatId = activeChat.chatId;
      const recipientName = activeContact?.displayName || 'คู่สนทนา';

      setIsCheckingOutgoing(true);
      void analyzeMessageHybrid({
        text: cleanText,
        direction: 'outgoing',
        recentContext,
      })
        .then((analysis) => {
          if (analysis.riskLevel === 'high') {
            setPendingOutgoingWarning({
              chatId: targetChatId,
              recipientId,
              recipientName,
              text: payload.text,
              attachmentType,
              attachmentName,
              analysis,
            });
            return;
          }
          return commitMessageSend({
            chatId: targetChatId,
            recipientId,
            text: payload.text,
            attachmentType,
            attachmentName,
            localAnalysis: analysis,
          });
        })
        .catch((err) => {
          console.error('Outgoing check or send failed:', err);
        })
        .finally(() => {
          setIsCheckingOutgoing(false);
        });
    },
    [
      uid,
      activeChat,
      activeContact?.displayName,
      activeMessagesDocs,
      effectiveActiveChatProtection,
      isCheckingOutgoing,
      commitMessageSend,
    ],
  );

  const handleCancelOutgoingWarning = useCallback(() => {
    if (!pendingOutgoingWarning) return;
    setRestoreDraft({
      text: pendingOutgoingWarning.text,
      attachmentType: pendingOutgoingWarning.attachmentType,
      attachmentName: pendingOutgoingWarning.attachmentName,
      nonce: Date.now(),
    });
    setPendingOutgoingWarning(null);
  }, [pendingOutgoingWarning]);

  const handleConfirmOutgoingWarning = useCallback(async () => {
    if (!pendingOutgoingWarning || isSendingConfirmed) return;
    setIsSendingConfirmed(true);
    try {
      await commitMessageSend({
        chatId: pendingOutgoingWarning.chatId,
        recipientId: pendingOutgoingWarning.recipientId,
        text: pendingOutgoingWarning.text,
        attachmentType: pendingOutgoingWarning.attachmentType,
        attachmentName: pendingOutgoingWarning.attachmentName,
        localAnalysis: pendingOutgoingWarning.analysis,
      });
      setPendingOutgoingWarning(null);
    } catch (err) {
      console.error('Confirmed high-risk send failed:', err);
    } finally {
      setIsSendingConfirmed(false);
    }
  }, [pendingOutgoingWarning, isSendingConfirmed, commitMessageSend]);

  const handleUpdateSecurity = useCallback(
    (next: UiSecuritySettings, options?: { syncConversations?: boolean }) => {
      if (!uid) return;
      const anyEnabled =
        next.chatRiskDetection || next.deepfakeDetection || next.threatNotifications;
      const nextMap: Record<string, boolean> = { ...chatProtectionsMap };
      if (options?.syncConversations) {
        for (const c of chats) {
          nextMap[c.chatId] = anyEnabled;
        }
      }
      void saveUserSettings(uid, {
        ...next,
        chatProtections: nextMap,
      });
    },
    [uid, chatProtectionsMap, chats],
  );

  const handleToggleConversationProtection = useCallback(
    (chatId: string) => {
      if (!uid) return;
      const current = chatProtectionsMap[chatId] ?? true;
      const nextMap: Record<string, boolean> = {
        ...chatProtectionsMap,
        [chatId]: !current,
      };
      void saveUserSettings(uid, {
        ...securitySettings,
        chatProtections: nextMap,
      });
    },
    [uid, chatProtectionsMap, securitySettings],
  );

  const handleUpdateProfile = useCallback(
    async (next: Partial<UiUserProfile> & { userId?: string }) => {
      if (!uid) return;
      const updated = await updateAccountProfile(uid, {
        displayName: next.displayName ?? uiProfile.displayName,
        statusText: next.statusText ?? uiProfile.statusText,
        photoURL: next.photoURL ?? uiProfile.photoURL,
        userId:
          next.userId && next.userId !== account?.userId ? next.userId : undefined,
      });
      setAccount((prev) =>
        prev
          ? {
              ...prev,
              displayName: next.displayName ?? prev.displayName,
              statusText: next.statusText ?? prev.statusText,
              photoURL: next.photoURL ?? prev.photoURL,
              userId: updated.userId ?? prev.userId,
              userIdLower: updated.userIdLower ?? prev.userIdLower,
            }
          : prev,
      );
    },
    [uid, uiProfile, account?.userId],
  );

  const stopDemoCallResources = useCallback(() => {
    if (demoCallTimerRef.current !== null) {
      window.clearTimeout(demoCallTimerRef.current);
      demoCallTimerRef.current = null;
    }
    if (demoLocalStreamRef.current) {
      for (const track of demoLocalStreamRef.current.getTracks()) {
        track.stop();
      }
      demoLocalStreamRef.current = null;
    }
  }, []);

  const handleStartCall = useCallback(
    (callType: CallType) => {
      if (!auth.currentUser || !uid || !activeContact) return;
      if (
        callState &&
        callState.phase !== 'idle' &&
        callState.phase !== 'ended'
      ) {
        return;
      }

      if (callSessionRef.current) {
        callSessionRef.current.dispose();
        callSessionRef.current = null;
      }
      stopDemoCallResources();

      setCallElapsedSeconds(0);
      setIncomingCall(null);

      // Built-in Demo Test Callers: play real test video clip into remoteVideoRef
      // so the real Sentinel GPU engine silently analyzes & evaluates it with identical criteria.
      const demoAccount = DEMO_BY_UID.get(activeContact.id);
      if (demoAccount) {
        const demoCallId = `demo_call_${demoAccount.uid}_${Date.now()}`;
        const effectiveType: CallType = 'video';
        setCallState({
          phase: 'calling',
          callId: demoCallId,
          callType: effectiveType,
          direction: 'outgoing',
          peerUid: activeContact.id,
          peerName: activeContact.displayName,
          peerPhotoURL: activeContact.photoURL,
          localStream: null,
          remoteStream: null,
          remoteVideoUrl: demoAccount.videoUrl,
          isMicMuted: false,
          isCameraOff: false,
          facingMode: 'user',
          canSwitchCamera: false,
          connectionState: 'connecting',
          statusText: 'กำลังเชื่อมต่อสายทดสอบ...',
          endReason: '',
          errorText: '',
          hasTurnServer: false,
        });

        const connectDemo = async () => {
          let previewStream: MediaStream | null = null;
          try {
            if (navigator.mediaDevices?.getUserMedia) {
              previewStream = await navigator.mediaDevices.getUserMedia({
                video: { facingMode: 'user' },
                audio: false,
              });
              demoLocalStreamRef.current = previewStream;
            }
          } catch {
            // Camera permission optional for AI test demo
          }

          demoCallTimerRef.current = window.setTimeout(() => {
            demoCallTimerRef.current = null;
            setCallState((prev) => {
              if (!prev || prev.callId !== demoCallId || prev.phase === 'ended') {
                return prev;
              }
              return {
                ...prev,
                phase: 'connected',
                localStream: previewStream,
                isCameraOff: !previewStream,
                connectionState: 'connected',
                statusText: 'เชื่อมต่อแล้ว',
              };
            });
          }, 900);
        };

        void connectDemo();
        return;
      }

      const session = new WebRtcCallSession((snapshot) => {
        setCallState(snapshot);
      });
      callSessionRef.current = session;

      void session.startOutgoingCall({
        caller: {
          uid,
          displayName: uiProfile.displayName,
          photoURL: uiProfile.photoURL,
        },
        receiver: {
          uid: activeContact.id,
          displayName: activeContact.displayName,
          photoURL: activeContact.photoURL,
        },
        callType,
      });
    },
    [uid, activeContact, callState, uiProfile.displayName, uiProfile.photoURL, stopDemoCallResources],
  );

  const handleAcceptIncomingCall = useCallback((call: CallDoc) => {
    if (!auth.currentUser) return;
    if (callSessionRef.current) {
      callSessionRef.current.dispose();
      callSessionRef.current = null;
    }

    setCallElapsedSeconds(0);
    setIncomingCall(null);

    const session = new WebRtcCallSession((snapshot) => {
      setCallState(snapshot);
    });
    callSessionRef.current = session;
    void session.acceptIncomingCall(call);
  }, []);

  const handleRejectIncomingCall = useCallback((call: CallDoc) => {
    setIncomingCall(null);
    busyHandledRef.current.add(call.callId);
    void rejectIncomingCallDoc(call.callId, 'คู่สนทนาปฏิเสธสาย').catch((err) => {
      console.error('Failed to reject incoming call:', err);
    });
  }, []);

  const handleHangUpCall = useCallback(() => {
    const session = callSessionRef.current;
    if (session) {
      void session.hangUp('วางสายแล้ว');
    } else {
      stopDemoCallResources();
      setCallState((prev) =>
        prev
          ? {
              ...prev,
              phase: 'ended',
              localStream: null,
              remoteStream: null,
              remoteVideoUrl: undefined,
              connectionState: 'closed',
              statusText: 'วางสายแล้ว',
              endReason: 'วางสายแล้ว',
            }
          : null,
      );
    }
  }, [stopDemoCallResources]);

  const handleToggleCallMic = useCallback(() => {
    if (callSessionRef.current) {
      callSessionRef.current.toggleMic();
    } else {
      setCallState((prev) => (prev ? { ...prev, isMicMuted: !prev.isMicMuted } : prev));
    }
  }, []);

  const handleToggleCallCamera = useCallback(() => {
    if (callSessionRef.current) {
      callSessionRef.current.toggleCamera();
    } else {
      setCallState((prev) => {
        if (!prev) return prev;
        const nextOff = !prev.isCameraOff;
        if (demoLocalStreamRef.current) {
          for (const t of demoLocalStreamRef.current.getVideoTracks()) {
            t.enabled = !nextOff;
          }
        }
        return { ...prev, isCameraOff: nextOff };
      });
    }
  }, []);

  const handleSwitchCallCamera = useCallback(() => {
    void callSessionRef.current?.switchCamera();
  }, []);

  const handleDismissEndedCall = useCallback(() => {
    if (callSessionRef.current) {
      callSessionRef.current.dispose();
      callSessionRef.current = null;
    }
    stopDemoCallResources();
    setCallState(null);
    setCallElapsedSeconds(0);
  }, [stopDemoCallResources]);

  const handleDeepfakeCallConfirmed = useCallback(
    (alert: ConfirmedDeepfakeCallAlert) => {
      if (!uid) return;
      setTrustStore((prev) => {
        const { applied, nextState } = applyDeepfakeCallPenaltyOnce(uid, prev, alert);
        return applied ? nextState : prev;
      });
    },
    [uid],
  );

  const handleSignOut = useCallback(async () => {
    if (callSessionRef.current) {
      await callSessionRef.current.hangUp('วางสายแล้ว');
      callSessionRef.current.dispose();
      callSessionRef.current = null;
    }
    if (uid) {
      await setUserPresence(uid, false);
    }
    await signOut(auth);
  }, [uid]);

  const handleOpenWarningForMessage = useCallback(
    (msg: UiMessage) => {
      if (!msg.riskLevel || msg.riskLevel === 'safe') return;
      setActivePopup({
        senderName:
          msg.senderId === 'me'
            ? uiProfile.displayName
            : activeContact?.displayName || 'คู่สนทนา',
        messageText: msg.text,
        riskLevel: msg.riskLevel,
        reason: msg.riskReason || 'ตรวจพบสัญญาณความเสี่ยงในข้อความนี้',
        advice:
          msg.riskAdvice ||
          'โปรดตรวจสอบตัวตนผู้ส่งและหลีกเลี่ยงการโอนเงิน กดลิงก์ หรือส่งข้อมูลสำคัญ',
        detectionSource: msg.detectionSource || 'rule_based',
        analysisStatus: msg.analysisStatus,
        evidence: msg.evidence,
        aiUnavailableReason: msg.aiUnavailableReason,
      });
    },
    [uiProfile.displayName, activeContact?.displayName],
  );

  const openSampleWarningPopup = useCallback(() => {
    setActivePopup({
      senderName: 'ตัวอย่างแจ้งเตือน (Demo)',
      messageText: 'ด่วนมาก! กรุณาโอนเงินและส่งรหัส OTP 6 หลักทันที',
      riskLevel: 'high',
      reason: 'โหมดตัวอย่าง UI: ยังไม่ได้เปิดเชื่อมต่อระบบ AI Detection จริง',
      advice: 'สามารถตั้งค่าเปิด–ปิดระบบป้องกันแยกตามห้องสนทนาและระดับแอปได้ที่หน้า Settings',
      detectionSource: 'simulated',
    });
  }, []);

  // Incremental Forward-Only Conversation Intent Analysis (token-efficient JSON log per user)
  useEffect(() => {
    if (!uid || !activeChatId || !activeContact || activeMessages.length === 0) return;
    const hasDeepfakeHistory = (trustStore.penaltiesByPeer[activeContact.id] || []).length > 0;
    setIntentLogStore((prevStore) => {
      const normalizedStore =
        prevStore.ownerUid === uid ? prevStore : loadUserIntentLogStore(uid);
      const { changed, nextStore, pairLog } = processIncrementalConversation(normalizedStore, {
        pairId: activeChatId,
        peerUid: activeContact.id,
        peerName: activeContact.displayName,
        loginSessionId: loginSessionId || 'default',
        hasDeepfakeHistory,
        messages: activeMessages.map((m) => ({
          id: m.id,
          senderRole: m.senderId === 'me' ? 'self' : 'peer',
          text: m.text,
          timeLabel: m.timeLabel,
        })),
      });
      if (changed) {
        void syncUserIntentLogToServer(uid, pairLog);
        return nextStore;
      }
      return prevStore;
    });
  }, [uid, activeChatId, activeContact, activeMessages, loginSessionId, trustStore]);

  const activeIntentLog = useMemo(
    () => (activeChatId ? intentLogStore.pairs[activeChatId] || null : null),
    [intentLogStore, activeChatId],
  );

  const activePeerAutoPaused = Boolean(activeIntentLog?.rollingState.autoPauseMonitoring);

  const handleResumeActiveMonitoring = useCallback(() => {
    if (!activeChatId) return;
    setIntentLogStore((prev) => resumeMonitoringForPair(prev, activeChatId));
  }, [activeChatId]);

  const activeContactTrust = useMemo(() => {
    if (!activeContact) return undefined;
    const highCount = activeMessages.filter(
      (m) => m.senderId !== 'me' && m.riskLevel === 'high',
    ).length;
    const mediumCount = activeMessages.filter(
      (m) => m.senderId !== 'me' && m.riskLevel === 'medium',
    ).length;
    return computeContactTrustScore(
      trustStore,
      activeContact.id,
      { highCount, mediumCount },
      activeIntentLog
        ? {
            trustPenalty: activeIntentLog.rollingState.trustPenalty,
            positiveBonus: activeIntentLog.rollingState.positiveTrustBonus,
            intentLabel: activeIntentLog.rollingState.intentLabel,
            relationshipLabel: activeIntentLog.rollingState.relationshipLabel,
            autoPaused: activeIntentLog.rollingState.autoPauseMonitoring,
            severityLevel: activeIntentLog.rollingState.severityLevel,
          }
        : undefined,
    );
  }, [activeContact, activeMessages, trustStore, activeIntentLog]);

  const deepfakeAlertHistory = useMemo(
    () => listAllDeepfakeAlerts(trustStore),
    [trustStore],
  );

  if (!authReady) {
    return (
      <div className="h-dvh w-full bg-[#f4f4f8] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3 text-[#5b3fd4]">
          <Loader2 className="h-7 w-7 animate-spin" />
          <span className="text-sm font-medium text-[#5c5c69]">
            กำลังเชื่อมต่อ CyberRescue...
          </span>
        </div>
      </div>
    );
  }

  if (!firebaseUser) {
    return <AuthScreen />;
  }

  const appChatRiskEnabled = securitySettings.chatRiskDetection;
  const activeChatProtectionEnabled = activeConversation
    ? appChatRiskEnabled && activeConversation.protectionEnabled
    : appChatRiskEnabled;
  const activeRiskyCount = activeChatProtectionEnabled
    ? activeMessages.filter(
        (m) =>
          m.detectionStatus !== 'failed' &&
          (m.riskLevel === 'high' || m.riskLevel === 'medium' || m.riskLevel === 'low'),
      ).length
    : 0;

  const navItems: Array<{ id: FrontendTab; label: string; icon: typeof MessageCircle }> = [
    { id: 'chats', label: 'แชท', icon: MessageCircle },
    { id: 'contacts', label: 'ผู้ติดต่อ', icon: Users },
    { id: 'alerts', label: 'แจ้งเตือน', icon: ShieldAlert },
    { id: 'settings', label: 'ตั้งค่า', icon: Settings },
    { id: 'sentinel', label: 'Sentinel Lab', icon: Activity },
  ];

  const hideMobileNav = tab === 'chats' && mobileShowRoom;

  return (
    <div className="h-dvh w-full bg-[#f4f4f8] md:p-3 lg:p-5 flex items-stretch justify-center overflow-hidden">
      <div className="w-full max-w-[1440px] h-full bg-white md:rounded-2xl md:border md:border-[#e8e8f0] md:shadow-[0_14px_44px_-18px_rgba(31,31,36,0.1)] flex flex-col overflow-hidden">
        {/* Clean 3-Zone Top Bar */}
        <header className="h-16 px-4 sm:px-6 bg-white border-b border-[#ededf2] flex items-center justify-between gap-4 shrink-0">
          <button
            type="button"
            onClick={() => {
              setTab('chats');
              setMobileShowRoom(false);
            }}
            aria-label="CyberRescue หน้าแรก"
            className="whitespace-nowrap shrink-0"
          >
            <CyberRescueLogo />
          </button>

          <nav
            aria-label="เมนูหลัก"
            className="hidden md:flex items-center gap-7 h-full text-[13.5px] font-medium"
          >
            {navItems.map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setTab(item.id);
                    if (item.id !== 'chats') setMobileShowRoom(false);
                  }}
                  className={`relative h-full inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                    active ? 'text-[#5b3fd4] font-semibold' : 'text-[#666675] hover:text-[#1f1f24]'
                  }`}
                >
                  <span>{item.label}</span>
                  {item.id === 'contacts' && pendingFriendRequestsCount > 0 && (
                    <span className="min-w-[17px] h-[17px] px-1 rounded-full bg-[#5b3fd4] text-white text-[10px] font-bold inline-flex items-center justify-center tabular-nums">
                      {pendingFriendRequestsCount}
                    </span>
                  )}
                  {active && (
                    <span className="absolute left-0 right-0 bottom-0 h-[2px] rounded-t-full bg-[#5b3fd4]" />
                  )}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setTab('alerts')}
              title="การแจ้งเตือนความปลอดภัย"
              aria-label="การแจ้งเตือนความปลอดภัย"
              className="relative h-9 w-9 rounded-full flex items-center justify-center text-[#757584] hover:bg-[#f4f1fe] hover:text-[#5b3fd4] transition-colors shrink-0"
            >
              <Bell className="h-5 w-5" />
            </button>

            <button
              type="button"
              onClick={() => setTab('settings')}
              title={`${uiProfile.displayName} (${formatHandle(uiProfile.userId)})`}
              aria-label="โปรไฟล์และตั้งค่า"
              className="rounded-xl hover:ring-2 hover:ring-[#d9cefb] transition-all shrink-0"
            >
              <UserAvatar
                src={uiProfile.photoURL}
                name={uiProfile.displayName}
                size="sm"
                shape="rounded"
              />
            </button>
          </div>
        </header>

        {/* Main Workspace */}
        <main className="flex-1 flex flex-col min-w-0 min-h-0 relative">
          {tab === 'chats' && (
            <div className="flex-1 flex min-h-0 min-w-0 relative">
              {/* Column 1: Chat List */}
              <div
                className={`w-full md:w-[308px] xl:w-[328px] shrink-0 h-full ${
                  mobileShowRoom ? 'hidden md:flex' : 'flex'
                }`}
              >
                <ChatListPane
                  conversations={uiConversations}
                  contacts={contacts}
                  activeConversationId={activeChatId}
                  appProtectionEnabled={appChatRiskEnabled}
                  onSelectConversation={handleSelectConversation}
                  onStartChatWithContact={(contactId) => {
                    void handleStartChatWithContact(contactId);
                  }}
                  onOpenAddFriend={() => {
                    setContactsSubTab('add');
                    setTab('contacts');
                    setMobileShowRoom(false);
                  }}
                />
              </div>

              {/* Column 2: Chat Room or Calm Empty State */}
              <div
                className={`flex-1 min-w-0 h-full ${
                  mobileShowRoom ? 'flex' : 'hidden md:flex'
                }`}
              >
                {(activeChat || DEMO_BY_CHAT_ID.has(activeChatId)) && activeContact && activeConversation ? (
                  <ChatRoomPane
                    contact={activeContact}
                    trustSummary={activeContactTrust}
                    currentUserName={uiProfile.displayName}
                    currentUserPhoto={uiProfile.photoURL}
                    messages={activeMessages}
                    securitySettings={securitySettings}
                    chatProtectionEnabled={activeConversation.protectionEnabled}
                    onBack={() => setMobileShowRoom(false)}
                    onToggleInfoPanel={() => setShowInfoDrawer((v) => !v)}
                    onToggleChatProtection={() =>
                      handleToggleConversationProtection(activeChat?.chatId || activeChatId)
                    }
                    onOpenSettings={() => setTab('settings')}
                    onSendMessage={handleSendMessage}
                    onOpenWarningForMessage={handleOpenWarningForMessage}
                    onOpenSampleWarning={() => openSampleWarningPopup()}
                    isInCall={
                      Boolean(callState) &&
                      callState!.phase !== 'idle' &&
                      callState!.phase !== 'ended'
                    }
                    isCheckingOutgoing={isCheckingOutgoing}
                    restoreDraft={restoreDraft}
                    onStartCall={handleStartCall}
                  />
                ) : (
                  <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-white">
                    <div className="h-14 w-14 rounded-2xl bg-[#f4f1fe] text-[#5b3fd4] flex items-center justify-center mb-4">
                      <MessageCircle className="h-7 w-7" />
                    </div>
                    <h2 className="text-lg font-semibold text-[#1f1f24]">
                      ยังไม่มีบทสนทนา
                    </h2>
                    <p className="mt-1.5 text-sm text-[#666675] max-w-sm leading-relaxed">
                      ค้นหาเพื่อนด้วย User ID เพื่อส่งคำขอเป็นเพื่อนและเริ่มแชทแบบ Real-time
                      {uiProfile.userId ? ` · User ID ของคุณคือ ${formatHandle(uiProfile.userId)}` : ''}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setContactsSubTab('add');
                        setTab('contacts');
                        setMobileShowRoom(false);
                      }}
                      className="mt-5 h-10 px-5 rounded-xl bg-[#5b3fd4] hover:bg-[#4c32b8] text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors"
                    >
                      <UserPlus className="h-4 w-4" />
                      <span>เพิ่มเพื่อน</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Column 3: Contact Info & Safety Inspector */}
              {(activeChat || DEMO_BY_CHAT_ID.has(activeChatId)) && activeContact && activeConversation && (
                <div className="hidden lg:flex w-[276px] xl:w-[296px] shrink-0 h-full">
                  <ContactInfoPane
                    contact={activeContact}
                    trustSummary={activeContactTrust}
                    intentLog={activeIntentLog}
                    aiProtectionEnabled={activeChatProtectionEnabled}
                    appProtectionEnabled={appChatRiskEnabled}
                    alertCount={activeRiskyCount}
                    latestRiskLevel={activeConversation.latestRiskLevel}
                    onToggleAiProtection={() =>
                      handleToggleConversationProtection(activeChat?.chatId || activeChatId)
                    }
                    onResumeMonitoring={handleResumeActiveMonitoring}
                    onOpenAlerts={() => setTab('alerts')}
                    onOpenWarningPopup={() => openSampleWarningPopup()}
                  />
                </div>
              )}

              {/* Slide-over Info Drawer on mobile/tablet */}
              {showInfoDrawer && (activeChat || DEMO_BY_CHAT_ID.has(activeChatId)) && activeContact && activeConversation && (
                <div className="lg:hidden fixed inset-0 z-40 flex justify-end bg-black/35 backdrop-blur-xs">
                  <div className="w-[300px] max-w-[90vw] h-full bg-white shadow-2xl">
                    <ContactInfoPane
                      contact={activeContact}
                      trustSummary={activeContactTrust}
                      intentLog={activeIntentLog}
                      aiProtectionEnabled={activeChatProtectionEnabled}
                      appProtectionEnabled={appChatRiskEnabled}
                      alertCount={activeRiskyCount}
                      latestRiskLevel={activeConversation.latestRiskLevel}
                      onToggleAiProtection={() =>
                        handleToggleConversationProtection(activeChat?.chatId || activeChatId)
                      }
                      onResumeMonitoring={handleResumeActiveMonitoring}
                      onOpenAlerts={() => {
                        setShowInfoDrawer(false);
                        setTab('alerts');
                      }}
                      onOpenWarningPopup={() => {
                        setShowInfoDrawer(false);
                        openSampleWarningPopup();
                      }}
                      onClose={() => setShowInfoDrawer(false)}
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'contacts' && (
            <ContactsView
              contacts={friendsOnly}
              friendCandidates={uiFriendCandidates}
              friendRequests={uiFriendRequests}
              currentUserIdLabel={formatHandle(uiProfile.userId) || '@user'}
              activeSubTab={contactsSubTab}
              onChangeSubTab={setContactsSubTab}
              onStartChat={(contactId) => {
                void handleStartChatWithContact(contactId);
              }}
              onStartChatWithUser={handleStartChatWithUser}
              onSendFriendRequest={(candidateId) => {
                void handleSendFriendRequest(candidateId);
              }}
              onCancelFriendRequest={(candidateId) => {
                void handleCancelFriendRequest(candidateId);
              }}
              onRespondFriendRequest={(reqId, decision) => {
                void handleRespondFriendRequest(reqId, decision);
              }}
              onSearchCandidates={handleSearchCandidates}
              isSearchingCandidates={isSearchingCandidates}
              actionFeedback={actionFeedback}
              onClearFeedback={() => setActionFeedback(null)}
            />
          )}

          {tab === 'alerts' && (
            <div className="h-full overflow-y-auto fluent-scroll bg-[#f7f7fa] pb-24 md:pb-8 p-6">
              {deepfakeAlertHistory.length > 0 ? (
                <div className="mx-auto max-w-2xl space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h1 className="text-lg font-semibold text-[#1f1f24]">
                        ประวัติการแจ้งเตือนความปลอดภัย
                      </h1>
                      <p className="text-xs text-[#666675] mt-0.5">
                        บันทึกเหตุการณ์วิดีโอคอลที่ผ่านการยืนยันความผิดปกติต่อเนื่องแล้ว ({deepfakeAlertHistory.length} รายการ)
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setTab('settings')}
                      className="h-9 px-4 rounded-xl bg-[#5b3fd4] hover:bg-[#4c32b8] text-white text-xs font-semibold transition-colors shrink-0"
                    >
                      ตั้งค่าการป้องกัน
                    </button>
                  </div>

                  <div className="space-y-3">
                    {deepfakeAlertHistory.map((item) => {
                      const timeStr = new Date(item.confirmedAt).toLocaleString('th-TH', {
                        day: 'numeric',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      });
                      return (
                        <div
                          key={`${item.peerUid}:${item.callId}`}
                          className="rounded-2xl bg-white border border-[#f5d0c5] p-4 shadow-xs"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-start gap-3 min-w-0">
                              <span className="h-9 w-9 rounded-xl bg-[#fef3f2] text-[#b42318] flex items-center justify-center shrink-0">
                                <ShieldAlert className="h-4.5 w-4.5" />
                              </span>
                              <div className="min-w-0">
                                <div className="text-sm font-semibold text-[#1f1f24]">
                                  พบภาพวิดีโอผิดปกติในสายกับ {item.peerName}
                                </div>
                                <div className="text-[11px] text-[#757584] mt-0.5">
                                  {timeStr} · ลดความน่าเชื่อถือ -{item.penalty} คะแนน (1 ครั้ง/เซสชัน)
                                </div>
                                <p className="mt-2 text-xs text-[#4f4f5c] leading-relaxed">
                                  แนะนำ: ลองถามข้อมูลส่วนตัวที่รู้กันแค่สองคน หรือโทรยืนยันผ่านช่องทางอื่นก่อนทำธุรกรรม
                                </p>
                              </div>
                            </div>
                            <span className="px-2 py-0.5 rounded-full bg-[#fef3f2] text-[#b42318] text-[11px] font-semibold shrink-0 tabular-nums">
                              Risk {item.riskScore}/100
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="h-full flex items-center justify-center">
                  <div className="max-w-md w-full bg-white rounded-3xl border border-[#e7e7ef] p-8 text-center">
                    <div className="mx-auto mb-4 h-12 w-12 rounded-2xl bg-[#f4f1fe] text-[#5b3fd4] flex items-center justify-center">
                      <ShieldCheck className="h-6 w-6" />
                    </div>
                    <h1 className="text-lg font-semibold text-[#1f1f24]">
                      ยังไม่มีรายการแจ้งเตือนภัย
                    </h1>
                    <p className="mt-2 text-xs text-[#666675] leading-relaxed">
                      ระบบป้องกันใช้ Hybrid Context-Aware Detection ร่วมกับ Sentinel Deepfake Verification เบื้องหลังขณะวิดีโอคอล เมื่อยืนยันความผิดปกติต่อเนื่องจะแสดงคำแนะนำมุมล่างขวาและบันทึกประวัติที่นี่
                    </p>
                    <div className="mt-5 flex items-center justify-center gap-2.5">
                      <button
                        type="button"
                        onClick={openSampleWarningPopup}
                        className="h-9 px-4 rounded-xl bg-[#f4f1fe] hover:bg-[#ebe5fd] text-[#4c32b8] text-xs font-semibold transition-colors"
                      >
                        ดูตัวอย่าง Popup
                      </button>
                      <button
                        type="button"
                        onClick={() => setTab('settings')}
                        className="h-9 px-4 rounded-xl bg-[#5b3fd4] hover:bg-[#4c32b8] text-white text-xs font-semibold transition-colors"
                      >
                        ตั้งค่าการป้องกัน
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'settings' && (
            <SettingsView
              profile={uiProfile}
              conversations={uiConversations}
              contacts={contacts}
              onUpdateProfile={handleUpdateProfile}
              onUpdateSecurity={handleUpdateSecurity}
              onToggleConversationProtection={handleToggleConversationProtection}
              onOpenSampleWarning={openSampleWarningPopup}
              onSignOut={() => {
                void handleSignOut();
              }}
            />
          )}

          {tab === 'sentinel' && <SentinelLabView />}
        </main>

        {/* Mobile Bottom Tab Bar */}
        {!hideMobileNav && (
          <nav
            aria-label="เมนูด้านล่าง"
            className="md:hidden fixed bottom-0 left-0 right-0 z-30 h-16 bg-white/95 backdrop-blur-md border-t border-[#e8e8f0] grid grid-cols-5 items-center px-1"
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setTab(item.id);
                    setMobileShowRoom(false);
                  }}
                  className={`relative h-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
                    active ? 'text-[#5b3fd4]' : 'text-[#666675]'
                  }`}
                >
                  <Icon className="h-5 w-5" />
                  <span className="truncate max-w-full">{item.label}</span>
                  {item.id === 'contacts' && pendingFriendRequestsCount > 0 && (
                    <span className="absolute top-1.5 right-5 min-w-[16px] h-4 px-1 rounded-full bg-[#5b3fd4] text-white text-[9px] font-semibold flex items-center justify-center tabular-nums">
                      {pendingFriendRequestsCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        )}

        {/* Security Warning Modal */}
        <RiskAlertModal
          popup={activePopup}
          onAcknowledge={() => setActivePopup(null)}
          onDismiss={() => setActivePopup(null)}
          onViewHistory={() => {
            setActivePopup(null);
            setTab('alerts');
          }}
        />

        {/* Pre-send High-Risk Outgoing Confirmation Modal */}
        <OutgoingWarningModal
          open={Boolean(pendingOutgoingWarning)}
          draftText={pendingOutgoingWarning?.text || ''}
          attachmentName={pendingOutgoingWarning?.attachmentName}
          analysis={pendingOutgoingWarning?.analysis || null}
          recipientName={pendingOutgoingWarning?.recipientName || 'คู่สนทนา'}
          isSending={isSendingConfirmed}
          onCancel={handleCancelOutgoingWarning}
          onConfirmSend={() => {
            void handleConfirmOutgoingWarning();
          }}
        />

        {/* Real-time WebRTC Voice & Video Call Overlay */}
        <CallOverlay
          incomingCall={incomingCall}
          callState={callState}
          elapsedSeconds={callElapsedSeconds}
          deepfakeProtectionEnabled={securitySettings.deepfakeDetection && !activePeerAutoPaused}
          onDeepfakeConfirmed={handleDeepfakeCallConfirmed}
          onAcceptIncoming={handleAcceptIncomingCall}
          onRejectIncoming={handleRejectIncomingCall}
          onHangUp={handleHangUpCall}
          onToggleMic={handleToggleCallMic}
          onToggleCamera={handleToggleCallCamera}
          onSwitchCamera={handleSwitchCallCamera}
          onDismissEnded={handleDismissEndedCall}
        />
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <CyberRescueApp />
    </ErrorBoundary>
  );
}
