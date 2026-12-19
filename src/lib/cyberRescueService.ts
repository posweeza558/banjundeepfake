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
  type Timestamp,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, hashEmailSHA256, OperationType } from './firebase';

export type AttachmentType = 'none' | 'file' | 'image';
export type RiskLevel = 'safe' | 'low' | 'medium' | 'high';
export type FriendRequestStatus = 'pending' | 'accepted' | 'rejected';

export interface UserAccountDoc {
  uid: string;
  userId?: string;
  userIdLower?: string;
  displayName: string;
  email: string;
  photoURL: string;
  statusText?: string;
  aiProtectionEnabled: boolean;
  popupAlertsEnabled: boolean;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface DirectoryUserDoc {
  uid: string;
  userId?: string;
  userIdLower?: string;
  displayName: string;
  searchName: string;
  emailHash: string;
  photoURL: string;
  statusText?: string;
  isOnline: boolean;
  lastSeenAt: Timestamp | null;
  createdAt: Timestamp | null;
}

export interface UserSettingsDoc {
  userId: string;
  chatRiskDetection: boolean;
  deepfakeDetection: boolean;
  threatNotifications: boolean;
  chatProtections: Record<string, boolean>;
  updatedAt: Timestamp | null;
}

export interface FriendRequestDoc {
  requestId: string;
  fromUid: string;
  toUid: string;
  fromUserId: string;
  toUserId: string;
  fromDisplayName: string;
  toDisplayName: string;
  fromPhotoURL: string;
  toPhotoURL: string;
  note: string;
  status: FriendRequestStatus;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface FriendshipDoc {
  friendshipId: string;
  participants: string[];
  userA: string;
  userB: string;
  createdFromRequestId: string;
  createdAt: Timestamp | null;
}

export interface ChatRoomDoc {
  chatId: string;
  participants: string[];
  participantA: string;
  participantB: string;
  lastMessage: string;
  lastMessageSenderId: string;
  lastMessageRiskLevel: RiskLevel;
  participantALastReadAt?: Timestamp | null;
  participantBLastReadAt?: Timestamp | null;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface ChatRoomMessageDoc {
  messageId: string;
  chatId: string;
  senderId: string;
  text: string;
  attachmentType: AttachmentType;
  attachmentName: string;
  riskLevel: RiskLevel;
  riskReason: string;
  riskAdvice: string;
  createdAt: Timestamp | null;
}

const HANDLE_REGEX = /^[a-zA-Z0-9_.-]{3,32}$/;

export function canonicalPairId(uidA: string, uidB: string): string {
  return uidA < uidB ? `${uidA}_${uidB}` : `${uidB}_${uidA}`;
}

export function normalizeHandleInput(raw: string): string {
  return raw.trim().replace(/^@+/, '');
}

export function isValidHandle(raw: string): boolean {
  return HANDLE_REGEX.test(normalizeHandleInput(raw));
}

export function formatHandle(handle?: string): string {
  if (!handle) return '';
  const clean = normalizeHandleInput(handle);
  return clean ? `@${clean}` : '';
}

function generateDefaultHandle(firebaseUser: User, displayName: string): string {
  const emailPrefix = (firebaseUser.email || '').split('@')[0] || '';
  const baseSource = emailPrefix || displayName || 'user';
  const cleanedBase = baseSource
    .toLowerCase()
    .replace(/[^a-z0-9_.-]/g, '')
    .replace(/^[._-]+|[._-]+$/g, '')
    .slice(0, 18);
  const suffix = firebaseUser.uid.replace(/[^a-zA-Z0-9]/g, '').toLowerCase().slice(0, 5) || '001';
  const base = cleanedBase.length >= 3 ? cleanedBase : `user_${cleanedBase}`;
  return `${base}_${suffix}`.slice(0, 32);
}

function truncateText(value: string, maxLen: number): string {
  if (value.length <= maxLen) return value;
  return value.slice(0, maxLen);
}

function generateMessageId(): string {
  const rand =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 14)
      : Math.random().toString(36).slice(2, 12);
  return `msg_${Date.now()}_${rand}`.slice(0, 128);
}

export function timestampToMillis(ts?: Timestamp | null): number {
  if (!ts || typeof ts.toMillis !== 'function') return 0;
  return ts.toMillis();
}

export function formatThaiTime(ts?: Timestamp | null): string {
  if (!ts || typeof ts.toDate !== 'function') return '';
  return ts.toDate().toLocaleTimeString('th-TH', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatRelativeDate(ts?: Timestamp | null): string {
  if (!ts || typeof ts.toDate !== 'function') return '';
  const date = ts.toDate();
  const now = new Date();
  const sameDay =
    date.getDate() === now.getDate() &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear();
  if (sameDay) return formatThaiTime(ts);
  return date.toLocaleDateString('th-TH', { day: 'numeric', month: 'short' });
}

export function formatThaiDate(ts?: Timestamp | null): string {
  if (!ts || typeof ts.toDate !== 'function') return 'วันนี้';
  return ts.toDate().toLocaleDateString('th-TH', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export async function isUserIdTaken(handle: string, excludeUid?: string): Promise<boolean> {
  if (!auth.currentUser) return false;
  const cleanLower = normalizeHandleInput(handle).toLowerCase();
  if (!cleanLower || !HANDLE_REGEX.test(cleanLower)) return false;
  try {
    const q = query(
      collection(db, 'userDirectory'),
      where('userIdLower', '==', cleanLower),
      limit(2),
    );
    const snap = await getDocs(q);
    return snap.docs.some((d) => d.id !== excludeUid);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'userDirectory');
  }
}

const ensureBootstrapQueueByUid = new Map<string, Promise<unknown>>();

export function ensureAccountAndSettings(
  firebaseUser: User,
  options?: { displayName?: string; preferredUserId?: string },
): Promise<{
  account: UserAccountDoc;
  directory: DirectoryUserDoc;
  settings: UserSettingsDoc;
}> {
  const uid = firebaseUser.uid;
  const previous = ensureBootstrapQueueByUid.get(uid) || Promise.resolve();
  const next = previous
    .catch(() => undefined)
    .then(() => ensureAccountAndSettingsInternal(firebaseUser, options));
  ensureBootstrapQueueByUid.set(uid, next);
  return next.finally(() => {
    if (ensureBootstrapQueueByUid.get(uid) === next) {
      ensureBootstrapQueueByUid.delete(uid);
    }
  });
}

async function ensureAccountAndSettingsInternal(
  firebaseUser: User,
  options?: { displayName?: string; preferredUserId?: string },
): Promise<{
  account: UserAccountDoc;
  directory: DirectoryUserDoc;
  settings: UserSettingsDoc;
}> {
  const uid = firebaseUser.uid;
  const email = truncateText((firebaseUser.email || `${uid}@cyberrescue.local`).trim(), 160);
  const rawName =
    options?.displayName?.trim() ||
    firebaseUser.displayName?.trim() ||
    email.split('@')[0] ||
    'ผู้ใช้งาน';
  const displayName = truncateText(rawName, 80);
  const photoURL = truncateText(firebaseUser.photoURL || '', 500);
  const emailHash = await hashEmailSHA256(email);

  const userRef = doc(db, 'users', uid);
  const dirRef = doc(db, 'userDirectory', uid);
  const settingsRef = doc(db, 'userSettings', uid);

  let existingUser: UserAccountDoc | null = null;
  let existingDir: DirectoryUserDoc | null = null;
  let existingSettings: UserSettingsDoc | null = null;

  try {
    const [uSnap, dSnap, sSnap] = await Promise.all([
      getDoc(userRef),
      getDoc(dirRef),
      getDoc(settingsRef),
    ]);
    if (uSnap.exists()) existingUser = uSnap.data() as UserAccountDoc;
    if (dSnap.exists()) existingDir = dSnap.data() as DirectoryUserDoc;
    if (sSnap.exists()) existingSettings = sSnap.data() as UserSettingsDoc;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${uid}`);
  }

  let resolvedHandle =
    existingUser?.userId || existingDir?.userId || '';
  if (!resolvedHandle) {
    const candidate = options?.preferredUserId
      ? normalizeHandleInput(options.preferredUserId)
      : '';
    if (candidate && isValidHandle(candidate) && !(await isUserIdTaken(candidate, uid))) {
      resolvedHandle = candidate;
    } else {
      resolvedHandle = generateDefaultHandle(firebaseUser, displayName);
    }
  }
  const resolvedHandleLower = resolvedHandle.toLowerCase();

  const batch = writeBatch(db);

  if (!existingUser) {
    batch.set(userRef, {
      uid,
      userId: resolvedHandle,
      userIdLower: resolvedHandleLower,
      displayName,
      email,
      photoURL,
      statusText: 'พร้อมสนทนาอย่างปลอดภัย',
      aiProtectionEnabled: true,
      popupAlertsEnabled: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } else {
    const updates: Record<string, unknown> = { updatedAt: serverTimestamp() };
    let changed = false;
    if (!existingUser.userId || !existingUser.userIdLower) {
      updates.userId = resolvedHandle;
      updates.userIdLower = resolvedHandleLower;
      changed = true;
    }
    if (options?.displayName && options.displayName.trim() !== existingUser.displayName) {
      updates.displayName = displayName;
      changed = true;
    }
    if (changed) {
      batch.update(userRef, updates);
    }
  }

  if (!existingDir) {
    batch.set(dirRef, {
      uid,
      userId: resolvedHandle,
      userIdLower: resolvedHandleLower,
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
    const nextName = options?.displayName ? displayName : existingDir.displayName;
    batch.update(dirRef, {
      userId: existingDir.userId || resolvedHandle,
      userIdLower: existingDir.userIdLower || resolvedHandleLower,
      displayName: nextName,
      searchName: nextName.toLowerCase().slice(0, 80),
      emailHash,
      isOnline: true,
      lastSeenAt: serverTimestamp(),
    });
  }

  if (!existingSettings) {
    batch.set(settingsRef, {
      userId: uid,
      chatRiskDetection: existingUser?.aiProtectionEnabled ?? true,
      deepfakeDetection: existingUser?.aiProtectionEnabled ?? true,
      threatNotifications: existingUser?.popupAlertsEnabled ?? true,
      chatProtections: {},
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }

  const account: UserAccountDoc = existingUser
    ? {
        ...existingUser,
        userId: existingUser.userId || resolvedHandle,
        userIdLower: existingUser.userIdLower || resolvedHandleLower,
        displayName: options?.displayName ? displayName : existingUser.displayName,
      }
    : {
        uid,
        userId: resolvedHandle,
        userIdLower: resolvedHandleLower,
        displayName,
        email,
        photoURL,
        statusText: 'พร้อมสนทนาอย่างปลอดภัย',
        aiProtectionEnabled: true,
        popupAlertsEnabled: true,
        createdAt: null,
        updatedAt: null,
      };

  const directory: DirectoryUserDoc = existingDir
    ? {
        ...existingDir,
        userId: existingDir.userId || resolvedHandle,
        userIdLower: existingDir.userIdLower || resolvedHandleLower,
        isOnline: true,
      }
    : {
        uid,
        userId: resolvedHandle,
        userIdLower: resolvedHandleLower,
        displayName: account.displayName,
        searchName: account.displayName.toLowerCase().slice(0, 80),
        emailHash,
        photoURL: account.photoURL,
        statusText: account.statusText || 'พร้อมสนทนาอย่างปลอดภัย',
        isOnline: true,
        lastSeenAt: null,
        createdAt: null,
      };

  const settings: UserSettingsDoc = existingSettings || {
    userId: uid,
    chatRiskDetection: true,
    deepfakeDetection: true,
    threatNotifications: true,
    chatProtections: {},
    updatedAt: null,
  };

  return { account, directory, settings };
}

export async function setUserPresence(uid: string, isOnline: boolean): Promise<void> {
  if (!uid) return;
  try {
    await updateDoc(doc(db, 'userDirectory', uid), {
      isOnline,
      lastSeenAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking presence update during signOut / unload
  }
}

export async function updateAccountProfile(
  uid: string,
  payload: {
    displayName: string;
    statusText: string;
    photoURL: string;
    userId?: string;
  },
): Promise<{ userId?: string; userIdLower?: string }> {
  const cleanName = truncateText(payload.displayName.trim() || 'ผู้ใช้งาน', 80);
  const cleanStatus = truncateText(payload.statusText.trim(), 120);
  const cleanPhoto = truncateText(payload.photoURL.trim(), 500);

  const userUpdates: Record<string, unknown> = {
    displayName: cleanName,
    statusText: cleanStatus,
    photoURL: cleanPhoto,
    updatedAt: serverTimestamp(),
  };
  const dirUpdates: Record<string, unknown> = {
    displayName: cleanName,
    searchName: cleanName.toLowerCase().slice(0, 80),
    statusText: cleanStatus,
    photoURL: cleanPhoto,
    lastSeenAt: serverTimestamp(),
  };

  let savedUserId: string | undefined;
  let savedUserIdLower: string | undefined;

  if (payload.userId !== undefined) {
    const cleanHandle = normalizeHandleInput(payload.userId);
    if (!isValidHandle(cleanHandle)) {
      throw new Error(
        'User ID ต้องยาว 3–32 ตัวอักษร และใช้ได้เฉพาะภาษาอังกฤษ ตัวเลข _ . -',
      );
    }
    const taken = await isUserIdTaken(cleanHandle, uid);
    if (taken) {
      throw new Error(`User ID "@${cleanHandle}" ถูกใช้งานแล้ว กรุณาเลือกชื่ออื่น`);
    }
    savedUserId = cleanHandle;
    savedUserIdLower = cleanHandle.toLowerCase();
    userUpdates.userId = savedUserId;
    userUpdates.userIdLower = savedUserIdLower;
    dirUpdates.userId = savedUserId;
    dirUpdates.userIdLower = savedUserIdLower;
  }

  const batch = writeBatch(db);
  batch.update(doc(db, 'users', uid), userUpdates);
  batch.update(doc(db, 'userDirectory', uid), dirUpdates);

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }

  return { userId: savedUserId, userIdLower: savedUserIdLower };
}

export async function saveUserSettings(
  uid: string,
  next: {
    chatRiskDetection: boolean;
    deepfakeDetection: boolean;
    threatNotifications: boolean;
    chatProtections: Record<string, boolean>;
  },
): Promise<void> {
  const settingsRef = doc(db, 'userSettings', uid);
  const userRef = doc(db, 'users', uid);

  const boundedMap: Record<string, boolean> = {};
  const entries = Object.entries(next.chatProtections).slice(0, 500);
  for (const [key, val] of entries) {
    if (key && key.length <= 128) {
      boundedMap[key] = Boolean(val);
    }
  }

  const batch = writeBatch(db);
  batch.set(
    settingsRef,
    {
      userId: uid,
      chatRiskDetection: next.chatRiskDetection,
      deepfakeDetection: next.deepfakeDetection,
      threatNotifications: next.threatNotifications,
      chatProtections: boundedMap,
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  );
  batch.update(userRef, {
    aiProtectionEnabled:
      next.chatRiskDetection || next.deepfakeDetection || next.threatNotifications,
    popupAlertsEnabled: next.threatNotifications,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `userSettings/${uid}`);
  }
}

export async function searchDirectoryUsers(
  currentUid: string,
  searchTerm: string,
): Promise<DirectoryUserDoc[]> {
  if (!auth.currentUser || !currentUid) return [];

  const raw = searchTerm.trim();
  const handleNeedle = normalizeHandleInput(raw).toLowerCase();
  const dirCol = collection(db, 'userDirectory');

  try {
    const byHandleMap = new Map<string, DirectoryUserDoc>();

    if (handleNeedle.length >= 3 && !raw.includes(' ') && HANDLE_REGEX.test(handleNeedle)) {
      const exactQ = query(dirCol, where('userIdLower', '==', handleNeedle), limit(5));
      const exactSnap = await getDocs(exactQ);
      for (const d of exactSnap.docs) {
        const entry = d.data() as DirectoryUserDoc;
        if (entry.uid !== currentUid) byHandleMap.set(entry.uid, entry);
      }
    }

    const browseQ = query(
      dirCol,
      where('searchName', '>=', ''),
      where('searchName', '<=', '\uf8ff'),
      limit(30),
    );
    const snap = await getDocs(browseQ);
    for (const d of snap.docs) {
      const entry = d.data() as DirectoryUserDoc;
      if (entry.uid === currentUid) continue;
      if (!raw) {
        byHandleMap.set(entry.uid, entry);
        continue;
      }
      const lowerRaw = raw.toLowerCase();
      if (
        entry.displayName.toLowerCase().includes(lowerRaw) ||
        (entry.userIdLower || '').includes(handleNeedle) ||
        (entry.searchName || '').includes(lowerRaw)
      ) {
        byHandleMap.set(entry.uid, entry);
      }
    }

    return Array.from(byHandleMap.values()).sort((a, b) =>
      a.displayName.localeCompare(b.displayName, 'th'),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'userDirectory');
  }
}

export async function fetchDirectoryUsersByUids(
  uids: string[],
): Promise<Record<string, DirectoryUserDoc>> {
  const unique = Array.from(new Set(uids.filter(Boolean)));
  const result: Record<string, DirectoryUserDoc> = {};
  if (unique.length === 0) return result;

  await Promise.all(
    unique.map(async (uid) => {
      try {
        const snap = await getDoc(doc(db, 'userDirectory', uid));
        if (snap.exists()) {
          result[uid] = snap.data() as DirectoryUserDoc;
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, `userDirectory/${uid}`);
      }
    }),
  );
  return result;
}

export async function sendFriendRequest(params: {
  from: { uid: string; userId: string; displayName: string; photoURL: string };
  to: DirectoryUserDoc;
  note?: string;
}): Promise<FriendRequestDoc> {
  if (!auth.currentUser) {
    throw new Error('กรุณาเข้าสู่ระบบก่อนส่งคำขอเป็นเพื่อน');
  }
  const { from, to } = params;
  if (from.uid === to.uid) {
    throw new Error('ไม่สามารถส่งคำขอเป็นเพื่อนหาตัวเองได้');
  }

  const fId = canonicalPairId(from.uid, to.uid);
  const requestId = `${from.uid}_${to.uid}`;
  const reverseRequestId = `${to.uid}_${from.uid}`;

  let friendExists = false;
  let existingReq: FriendRequestDoc | null = null;
  let reverseReq: FriendRequestDoc | null = null;

  try {
    const [friendSnap, existingReqSnap, reverseReqSnap] = await Promise.all([
      getDoc(doc(db, 'friendships', fId)),
      getDoc(doc(db, 'friendRequests', requestId)),
      getDoc(doc(db, 'friendRequests', reverseRequestId)),
    ]);
    friendExists = friendSnap.exists();
    if (existingReqSnap.exists()) existingReq = existingReqSnap.data() as FriendRequestDoc;
    if (reverseReqSnap.exists()) reverseReq = reverseReqSnap.data() as FriendRequestDoc;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `friendRequests/${requestId}`);
  }

  if (friendExists) {
    throw new Error('คุณและผู้ใช้นี้เป็นเพื่อนกันอยู่แล้ว');
  }

  if (reverseReq && reverseReq.status === 'pending') {
    throw new Error('ผู้ใช้นี้ส่งคำขอเป็นเพื่อนมาหาคุณแล้ว กรุณากดยอมรับที่แท็บคำขอเป็นเพื่อน');
  }

  const cleanNote = truncateText(
    params.note?.trim() || 'ขอเพิ่มเป็นเพื่อนใน CyberRescue',
    200,
  );

  try {
    if (existingReq) {
      if (existingReq.status === 'pending') {
        return existingReq;
      }
      if (existingReq.status === 'accepted') {
        throw new Error('คุณและผู้ใช้นี้เป็นเพื่อนกันอยู่แล้ว');
      }
      await updateDoc(doc(db, 'friendRequests', requestId), {
        status: 'pending',
        note: cleanNote,
        updatedAt: serverTimestamp(),
      });
      return { ...existingReq, status: 'pending', note: cleanNote };
    }

    const payload: FriendRequestDoc = {
      requestId,
      fromUid: from.uid,
      toUid: to.uid,
      fromUserId: truncateText(normalizeHandleInput(from.userId) || from.uid.slice(0, 12), 32),
      toUserId: truncateText(normalizeHandleInput(to.userId || '') || to.uid.slice(0, 12), 32),
      fromDisplayName: truncateText(from.displayName || 'ผู้ใช้งาน', 80),
      toDisplayName: truncateText(to.displayName || 'ผู้ใช้งาน', 80),
      fromPhotoURL: truncateText(from.photoURL || '', 500),
      toPhotoURL: truncateText(to.photoURL || '', 500),
      note: cleanNote,
      status: 'pending',
      createdAt: null,
      updatedAt: null,
    };

    await setDoc(doc(db, 'friendRequests', requestId), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return payload;
  } catch (error) {
    if (error instanceof Error && !error.message.includes('Firebase') && !error.message.includes('Missing')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `friendRequests/${requestId}`);
  }
}

export async function cancelFriendRequest(fromUid: string, toUid: string): Promise<void> {
  const requestId = `${fromUid}_${toUid}`;
  try {
    await deleteDoc(doc(db, 'friendRequests', requestId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `friendRequests/${requestId}`);
  }
}

export async function acceptFriendRequest(request: FriendRequestDoc): Promise<string> {
  const [userA, userB] = [request.fromUid, request.toUid].sort();
  const friendshipId = `${userA}_${userB}`;

  const reqRef = doc(db, 'friendRequests', request.requestId);
  const friendRef = doc(db, 'friendships', friendshipId);

  const batch = writeBatch(db);
  batch.update(reqRef, {
    status: 'accepted',
    updatedAt: serverTimestamp(),
  });
  batch.set(friendRef, {
    friendshipId,
    participants: [userA, userB],
    userA,
    userB,
    createdFromRequestId: request.requestId,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return friendshipId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `friendships/${friendshipId}`);
  }
}

export async function rejectFriendRequest(requestId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'friendRequests', requestId), {
      status: 'rejected',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `friendRequests/${requestId}`);
  }
}

export async function ensureChatRoom(currentUid: string, otherUid: string): Promise<string> {
  const [participantA, participantB] = [currentUid, otherUid].sort();
  const chatId = `${participantA}_${participantB}`;
  const chatRef = doc(db, 'chats', chatId);

  try {
    const snap = await getDoc(chatRef);
    if (!snap.exists()) {
      await setDoc(chatRef, {
        chatId,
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
    return chatId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `chats/${chatId}`);
  }
}

export async function sendRealTimeMessage(params: {
  chatId: string;
  senderId: string;
  recipientId: string;
  text: string;
  attachmentType?: AttachmentType;
  attachmentName?: string;
}): Promise<string> {
  const {
    chatId,
    senderId,
    recipientId,
    text,
    attachmentType = 'none',
    attachmentName = '',
  } = params;

  const cleanText = truncateText(text.trim(), 2000);
  const cleanAttachmentName = truncateText(attachmentName.trim(), 160);
  if (!cleanText && !cleanAttachmentName) {
    throw new Error('กรุณาพิมพ์ข้อความหรือแนบไฟล์ก่อนส่ง');
  }

  const [participantA, participantB] = [senderId, recipientId].sort();
  const chatRef = doc(db, 'chats', chatId);
  const messageId = generateMessageId();
  const msgRef = doc(db, 'chats', chatId, 'messages', messageId);

  const previewText = truncateText(
    cleanText || `แนบไฟล์: ${cleanAttachmentName}`,
    500,
  );
  const ownReadKey =
    senderId === participantA ? 'participantALastReadAt' : 'participantBLastReadAt';

  let exists = false;
  try {
    const snap = await getDoc(chatRef);
    exists = snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `chats/${chatId}`);
  }

  // Privacy: never persist the sender's private pre-send risk analysis into shared Firestore docs.
  // Each participant evaluates messages locally under their own protection settings.
  const riskLevel: RiskLevel = 'safe';
  const riskReason = '';
  const riskAdvice = '';

  const batch = writeBatch(db);
  if (!exists) {
    batch.set(chatRef, {
      chatId,
      participants: [participantA, participantB],
      participantA,
      participantB,
      lastMessage: previewText,
      lastMessageSenderId: senderId,
      lastMessageRiskLevel: riskLevel,
      [ownReadKey]: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.update(chatRef, {
      lastMessage: previewText,
      lastMessageSenderId: senderId,
      lastMessageRiskLevel: riskLevel,
      [ownReadKey]: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  batch.set(msgRef, {
    messageId,
    chatId,
    senderId,
    text: cleanText,
    attachmentType,
    attachmentName: cleanAttachmentName,
    riskLevel,
    riskReason,
    riskAdvice,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return messageId;
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.CREATE,
      `chats/${chatId}/messages/${messageId}`,
    );
  }
}

export async function markChatAsRead(
  chat: ChatRoomDoc,
  currentUid: string,
): Promise<void> {
  const isParticipantA = currentUid === chat.participantA;
  if (!isParticipantA && currentUid !== chat.participantB) return;

  const ownReadKey = isParticipantA ? 'participantALastReadAt' : 'participantBLastReadAt';
  try {
    await updateDoc(doc(db, 'chats', chat.chatId), {
      [ownReadKey]: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking read receipt sync
  }
}
