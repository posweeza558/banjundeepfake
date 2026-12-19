import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type {
  AlertRiskLevel,
  AlertStatus,
  AttachmentType,
  DetectionSource,
  RiskAnalysisResult,
  UserAccount,
  UserDirectoryEntry,
} from '../types';
import { analyzeMessageRisk, truncateForFirestore } from './aiFirewall';
import { db, handleFirestoreError, hashEmailSHA256, OperationType } from './firebase';

export const DEMO_ASSETS = {
  authHero: '/src/assets/images/auth_hero_shield_1797665060298.jpg',
  avatarDemoA: '/src/assets/images/avatar_demo_a_1797665062897.jpg',
  avatarDemoB: '/src/assets/images/avatar_demo_b_1797665063317.jpg',
  firewallBanner: '/src/assets/images/firewall_shield_banner_1797665070391.jpg',
};

export function buildConversationId(uidA: string, uidB: string): string {
  const sorted = [uidA, uidB].sort();
  return `${sorted[0]}_${sorted[1]}`.slice(0, 128);
}

export function generateSafeId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : Math.random().toString(36).slice(2, 12);
  return `${prefix}_${Date.now()}_${rand}`.slice(0, 128);
}

export async function ensureUserDocuments(
  firebaseUser: User,
  displayNameOverride?: string,
): Promise<{ account: UserAccount; directory: UserDirectoryEntry }> {
  const uid = firebaseUser.uid;
  const email = (firebaseUser.email || `${uid}@cyberrescue.local`).trim().slice(0, 160);
  const rawName =
    displayNameOverride?.trim() ||
    firebaseUser.displayName?.trim() ||
    email.split('@')[0] ||
    'ผู้ใช้งาน';
  const displayName = rawName.slice(0, 80);
  const photoURL = (firebaseUser.photoURL || '').slice(0, 500);
  const searchName = displayName.toLowerCase().slice(0, 80);
  const emailHash = await hashEmailSHA256(email);

  const userRef = doc(db, 'users', uid);
  const dirRef = doc(db, 'userDirectory', uid);

  let existingUser: UserAccount | null = null;
  let existingDir: UserDirectoryEntry | null = null;

  try {
    const [uSnap, dSnap] = await Promise.all([getDoc(userRef), getDoc(dirRef)]);
    if (uSnap.exists()) {
      existingUser = uSnap.data() as UserAccount;
    }
    if (dSnap.exists()) {
      existingDir = dSnap.data() as UserDirectoryEntry;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${uid}`);
  }

  const batch = writeBatch(db);

  if (!existingUser) {
    batch.set(userRef, {
      uid,
      displayName,
      email,
      photoURL,
      statusText: 'พร้อมสนทนาอย่างปลอดภัย',
      aiProtectionEnabled: true,
      popupAlertsEnabled: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } else if (displayNameOverride && displayNameOverride.trim() !== existingUser.displayName) {
    batch.update(userRef, {
      displayName,
      updatedAt: serverTimestamp(),
    });
  }

  if (!existingDir) {
    batch.set(dirRef, {
      uid,
      displayName: existingUser?.displayName || displayName,
      searchName: (existingUser?.displayName || displayName).toLowerCase().slice(0, 80),
      emailHash,
      photoURL: existingUser?.photoURL ?? photoURL,
      statusText: existingUser?.statusText || 'พร้อมสนทนาอย่างปลอดภัย',
      isOnline: true,
      lastSeenAt: serverTimestamp(),
      createdAt: serverTimestamp(),
    });
  } else {
    batch.update(dirRef, {
      displayName: displayNameOverride ? displayName : existingDir.displayName,
      searchName: (displayNameOverride ? displayName : existingDir.displayName)
        .toLowerCase()
        .slice(0, 80),
      emailHash,
      isOnline: true,
      lastSeenAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }

  const account: UserAccount = existingUser || {
    uid,
    displayName,
    email,
    photoURL,
    statusText: 'พร้อมสนทนาอย่างปลอดภัย',
    aiProtectionEnabled: true,
    popupAlertsEnabled: true,
    createdAt: null,
    updatedAt: null,
  };

  const directory: UserDirectoryEntry = existingDir || {
    uid,
    displayName: account.displayName,
    searchName: account.displayName.toLowerCase().slice(0, 80),
    emailHash,
    photoURL: account.photoURL,
    statusText: account.statusText || 'พร้อมสนทนาอย่างปลอดภัย',
    isOnline: true,
    lastSeenAt: null,
    createdAt: null,
  };

  return { account, directory };
}

export async function updateUserPresence(uid: string, isOnline: boolean): Promise<void> {
  if (!uid) return;
  const dirRef = doc(db, 'userDirectory', uid);
  try {
    await updateDoc(dirRef, {
      isOnline,
      lastSeenAt: serverTimestamp(),
    });
  } catch {
    // Presence update failure on unmount/signOut should not disrupt navigation.
  }
}

export async function updateUserSettings(
  uid: string,
  payload: {
    displayName?: string;
    statusText?: string;
    photoURL?: string;
    aiProtectionEnabled?: boolean;
    popupAlertsEnabled?: boolean;
  },
): Promise<void> {
  const userRef = doc(db, 'users', uid);
  const dirRef = doc(db, 'userDirectory', uid);

  const userUpdates: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  const dirUpdates: Record<string, unknown> = {
    lastSeenAt: serverTimestamp(),
  };
  let hasDirChange = false;

  if (payload.displayName !== undefined) {
    const cleanName = truncateForFirestore(payload.displayName.trim() || 'ผู้ใช้งาน', 80);
    userUpdates.displayName = cleanName;
    dirUpdates.displayName = cleanName;
    dirUpdates.searchName = cleanName.toLowerCase().slice(0, 80);
    hasDirChange = true;
  }
  if (payload.statusText !== undefined) {
    const cleanStatus = truncateForFirestore(payload.statusText.trim(), 120);
    userUpdates.statusText = cleanStatus;
    dirUpdates.statusText = cleanStatus;
    hasDirChange = true;
  }
  if (payload.photoURL !== undefined) {
    const cleanPhoto = truncateForFirestore(payload.photoURL.trim(), 500);
    userUpdates.photoURL = cleanPhoto;
    dirUpdates.photoURL = cleanPhoto;
    hasDirChange = true;
  }
  if (payload.aiProtectionEnabled !== undefined) {
    userUpdates.aiProtectionEnabled = payload.aiProtectionEnabled;
  }
  if (payload.popupAlertsEnabled !== undefined) {
    userUpdates.popupAlertsEnabled = payload.popupAlertsEnabled;
  }

  const batch = writeBatch(db);
  batch.update(userRef, userUpdates);
  if (hasDirChange) {
    batch.update(dirRef, dirUpdates);
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function searchDirectoryUsers(
  currentUid: string,
  searchTerm: string,
): Promise<UserDirectoryEntry[]> {
  const trimmed = searchTerm.trim();
  const dirCol = collection(db, 'userDirectory');

  try {
    if (trimmed && trimmed.includes('@')) {
      const emailHash = await hashEmailSHA256(trimmed);
      const q = query(dirCol, where('emailHash', '==', emailHash), limit(10));
      const snap = await getDocs(q);
      return snap.docs
        .map((d) => d.data() as UserDirectoryEntry)
        .filter((u) => u.uid !== currentUid);
    }

    const q = query(dirCol, limit(50));
    const snap = await getDocs(q);
    const entries = snap.docs
      .map((d) => d.data() as UserDirectoryEntry)
      .filter((u) => u.uid !== currentUid);

    if (!trimmed) {
      return entries.sort((a, b) => a.displayName.localeCompare(b.displayName, 'th'));
    }

    const needle = trimmed.toLowerCase();
    return entries.filter(
      (u) =>
        u.displayName.toLowerCase().includes(needle) ||
        u.searchName.includes(needle) ||
        (u.statusText || '').toLowerCase().includes(needle),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'userDirectory');
  }
}

export async function ensureConversation(
  currentUid: string,
  otherUid: string,
): Promise<string> {
  const conversationId = buildConversationId(currentUid, otherUid);
  const convRef = doc(db, 'conversations', conversationId);
  const [participantA, participantB] = [currentUid, otherUid].sort();

  try {
    const snap = await getDoc(convRef);
    if (!snap.exists()) {
      await setDoc(convRef, {
        conversationId,
        participants: [participantA, participantB],
        participantA,
        participantB,
        lastMessage: '',
        lastMessageSenderId: '',
        lastMessageRiskLevel: 'safe',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return conversationId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `conversations/${conversationId}`);
  }
}

export async function sendChatMessage(params: {
  conversationId: string;
  senderId: string;
  recipientId: string;
  text: string;
  attachmentType?: AttachmentType;
  attachmentName?: string;
}): Promise<{ messageId: string; analysis: RiskAnalysisResult }> {
  const {
    conversationId,
    senderId,
    recipientId,
    text,
    attachmentType = 'none',
    attachmentName = '',
  } = params;

  const cleanText = truncateForFirestore(text.trim(), 2000);
  const cleanAttachmentName = truncateForFirestore(attachmentName.trim(), 160);
  const analysis = analyzeMessageRisk(cleanText);
  const messageId = generateSafeId('msg');

  const convRef = doc(db, 'conversations', conversationId);
  const msgRef = doc(db, 'conversations', conversationId, 'messages', messageId);

  const [participantA, participantB] = [senderId, recipientId].sort();
  const previewText =
    cleanText || (cleanAttachmentName ? `แนบไฟล์: ${cleanAttachmentName}` : '');

  let convExists = false;
  try {
    const convSnap = await getDoc(convRef);
    convExists = convSnap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `conversations/${conversationId}`);
  }

  const batch = writeBatch(db);

  if (!convExists) {
    batch.set(convRef, {
      conversationId,
      participants: [participantA, participantB],
      participantA,
      participantB,
      lastMessage: truncateForFirestore(previewText, 500),
      lastMessageSenderId: senderId,
      lastMessageRiskLevel: analysis.riskLevel,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.update(convRef, {
      lastMessage: truncateForFirestore(previewText, 500),
      lastMessageSenderId: senderId,
      lastMessageRiskLevel: analysis.riskLevel,
      updatedAt: serverTimestamp(),
    });
  }

  batch.set(msgRef, {
    messageId,
    conversationId,
    senderId,
    text: cleanText,
    attachmentType,
    attachmentName: cleanAttachmentName,
    riskLevel: analysis.riskLevel,
    riskReason: truncateForFirestore(analysis.reason, 500),
    riskAdvice: truncateForFirestore(analysis.advice, 500),
    riskCategories: analysis.categories.slice(0, 8),
    detectionSource: analysis.detectionSource,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.CREATE,
      `conversations/${conversationId}/messages/${messageId}`,
    );
  }

  return { messageId, analysis };
}

export async function recordSecurityAlert(params: {
  userId: string;
  conversationId: string;
  messageId: string;
  senderId: string;
  senderName: string;
  riskLevel: AlertRiskLevel;
  reason: string;
  advice: string;
  messagePreview: string;
  categories: string[];
  detectionSource?: DetectionSource;
}): Promise<string> {
  const alertId = `${params.userId.slice(0, 28)}_${params.messageId}`.slice(0, 128);
  const alertRef = doc(db, 'securityAlerts', alertId);

  try {
    const existing = await getDoc(alertRef);
    if (existing.exists()) {
      return alertId;
    }

    await setDoc(alertRef, {
      alertId,
      userId: params.userId,
      conversationId: params.conversationId,
      messageId: params.messageId,
      senderId: params.senderId,
      senderName: truncateForFirestore(params.senderName || 'ผู้ส่งไม่ทราบชื่อ', 80),
      riskLevel: params.riskLevel,
      reason: truncateForFirestore(params.reason || 'ตรวจพบข้อความที่มีความเสี่ยง', 500),
      advice: truncateForFirestore(
        params.advice || 'โปรดตรวจสอบตัวตนผู้ส่งก่อนโอนเงินหรือเปิดเผยข้อมูลส่วนตัว',
        500,
      ),
      messagePreview: truncateForFirestore(params.messagePreview, 300),
      categories: params.categories.slice(0, 8),
      status: 'unread',
      detectionSource: params.detectionSource || 'rule_based',
      createdAt: serverTimestamp(),
    });
    return alertId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `securityAlerts/${alertId}`);
  }
}

export async function updateSecurityAlertStatus(
  alertId: string,
  status: AlertStatus,
): Promise<void> {
  const alertRef = doc(db, 'securityAlerts', alertId);
  try {
    await updateDoc(alertRef, { status });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `securityAlerts/${alertId}`);
  }
}

export async function deleteSecurityAlert(alertId: string): Promise<void> {
  const alertRef = doc(db, 'securityAlerts', alertId);
  try {
    await deleteDoc(alertRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `securityAlerts/${alertId}`);
  }
}

export async function createSimulatedAlert(uid: string): Promise<string> {
  const simId = generateSafeId('sim');
  const alertId = `simalert_${simId}`.slice(0, 128);
  const alertRef = doc(db, 'securityAlerts', alertId);

  try {
    await setDoc(alertRef, {
      alertId,
      userId: uid,
      conversationId: 'demo_scenario',
      messageId: simId,
      senderId: 'demo_scammer_profile',
      senderName: 'บัญชีจำลอง (Simulation)',
      riskLevel: 'high',
      reason: 'มีการเร่งให้โอนเงินและขอรหัส OTP พร้อมพบเลขบัญชีตรงกับรายการเฝ้าระวังทดสอบ',
      advice:
        'นี่คือข้อมูลจำลองเพื่อทดสอบหน้าจอแจ้งเตือน ห้ามส่งรหัส OTP หรือโอนเงินเมื่อพบข้อความลักษณะนี้ในแชทจริง',
      messagePreview:
        'ด่วนมาก! กรุณาโอนเงิน 5,000 บาทมาที่เลขบัญชี 123-4-56789-0 และส่งรหัส OTP 6 หลักทันที',
      categories: ['otp', 'transfer', 'urgency', 'flagged_account'],
      status: 'unread',
      detectionSource: 'simulated',
      createdAt: serverTimestamp(),
    });
    return alertId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `securityAlerts/${alertId}`);
  }
}

export function formatThaiTime(timestamp: { toDate?: () => Date } | null | undefined): string {
  if (!timestamp || typeof timestamp.toDate !== 'function') return '';
  const date = timestamp.toDate();
  return date.toLocaleTimeString('th-TH', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatThaiDateTime(
  timestamp: { toDate?: () => Date } | null | undefined,
): string {
  if (!timestamp || typeof timestamp.toDate !== 'function') return 'เมื่อสักครู่';
  const date = timestamp.toDate();
  return date.toLocaleString('th-TH', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatRelativeDate(
  timestamp: { toDate?: () => Date } | null | undefined,
): string {
  if (!timestamp || typeof timestamp.toDate !== 'function') return '';
  const date = timestamp.toDate();
  const now = new Date();
  const sameDay =
    date.getDate() === now.getDate() &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear();

  if (sameDay) {
    return formatThaiTime(timestamp);
  }
  return date.toLocaleDateString('th-TH', { day: 'numeric', month: 'short' });
}
