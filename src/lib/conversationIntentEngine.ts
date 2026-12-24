/**
 * Incremental Conversation Intent, Relationship Trust & Auto-Pause Engine
 * (integrated & enhanced from KKU Hack Scam Guard).
 *
 * Key design principles:
 *  1. Forward-only incremental cursor per (ownerUid, pairId) — never re-reads the whole chat.
 *  2. Selective back-reference — pulls only 2-3 relevant archived messages when new text refers back.
 *  3. Multi-factor severity levels (0..3) — a single generic word like "โอนเงิน" NEVER deducts trust
 *     on its own; trust deduction requires corroborated multi-factor scam signals.
 *  4. Positive relationship & benign trust growth — natural family/close-friend cues and sustained
 *     safe conversation increase trust & relationship confidence.
 *  5. Auto-pause when confident (session-scoped) — once the system is confident the contact is
 *     genuinely trusted (e.g. parent/close family + high trust), it pauses further AI/Deepfake
 *     inspection for that contact to save tokens/GPU, and AUTOMATICALLY re-enables inspection
 *     whenever a new login session occurs.
 */

export type ScamScriptType =
  | 'none'
  | 'call_center_authority'
  | 'online_job_task'
  | 'malware_remote_access'
  | 'financial_transfer'
  | 'credential_theft'
  | 'suspicious_unknown';

export type TrendDirection = 'rising' | 'stable' | 'falling';

export type RelationshipType = 'unknown' | 'acquaintance' | 'close_friend' | 'family';

export type SeverityLevel = 0 | 1 | 2 | 3;

export interface ConversationMessageInput {
  id: string;
  senderRole: 'self' | 'peer';
  text: string;
  timeLabel?: string;
}

export interface ArchivedMessageIndex {
  id: string;
  senderRole: 'self' | 'peer';
  snippet: string;
  tactics: string[];
  stage: number;
  score: number;
  hasAccountOrLink: boolean;
}

export interface IntentLogBatchEntry {
  batchId: string;
  analyzedAt: string;
  newMessageIds: string[];
  backReferencedIds: string[];
  persuasionScore: number;
  severityLevel: SeverityLevel;
  alertLevel: number; // 0..3
  stage: number; // 0..5
  scamScript: ScamScriptType;
  intentLabel: string;
  tactics: string[];
  trendDirection: TrendDirection;
  relationshipType: RelationshipType;
  source: 'rule-based-incremental';
}

export interface ConversationRollingState {
  pairId: string;
  peerUid: string;
  peerName: string;
  scamScript: ScamScriptType;
  intentLabel: string;
  stage: number; // 0..5
  persuasionScore: number; // 0..100
  severityLevel: SeverityLevel; // 0=benign, 1=mild, 2=multi-factor suspicious, 3=critical
  severityLabel: string;
  alertLevel: number; // 0..3
  tactics: string[];
  victimSignals: string[];
  nextExpected: string;
  trendDirection: TrendDirection;
  scoreDelta: number;
  topicTimeline: ScamScriptType[];
  persuasionHistory: number[];
  evidenceMessageIds: string[];
  // Positive relationship & trust recovery
  relationshipType: RelationshipType;
  relationshipLabel: string;
  relationshipConfidence: number; // 0..100
  safeStreakCount: number;
  positiveTrustBonus: number; // 0..15 (helps recover/maintain high trust on family/safe chats)
  trustPenalty: number; // 0..35 (strictly multi-factor; never flickers on single keyword)
  // Auto-pause monitoring when trusted (resets automatically on new login session!)
  autoPauseMonitoring: boolean;
  autoPausedAtLoginSession: string | null;
  autoPauseReason: string;
  updatedAt: string;
}

export interface PairIntentLog {
  pairId: string;
  peerUid: string;
  peerName: string;
  processedMessageIds: string[];
  lastProcessedMessageId: string | null;
  totalProcessedMessages: number;
  skippedReReadCount: number;
  backReferenceCount: number;
  lastBackReferencedIds: string[];
  rollingState: ConversationRollingState;
  messageArchive: ArchivedMessageIndex[];
  entries: IntentLogBatchEntry[];
}

export interface UserIntentLogStore {
  version: 2;
  ownerUid: string;
  updatedAt: string;
  pairs: Record<string, PairIntentLog>;
}

const THAI_DIGITS = '๐๑๒๓๔๕๖๗๘๙';

function normalizeDigits(text: string): string {
  return text.replace(/[๐-๙]/g, (ch) => String(THAI_DIGITS.indexOf(ch)));
}

const SCAM_RULES: ReadonlyArray<{ pattern: RegExp; tactic: string; weight: number }> = [
  {
    pattern:
      /ตำรวจ|dsi|ปปง|เจ้าหน้าที่|ศาล|ธนาคารแห่งประเทศไทย|\b(?:police|officer|federal agent|bank official)\b/i,
    tactic: 'authority',
    weight: 20,
  },
  {
    pattern:
      /ด่วนมาก|ทันที|ภายในวันนี้|ภายใน\s*\d+\s*นาที|ห้ามวางสาย|หมดเวลา|\b(?:urgent|immediately|right now|don't hang up)\b/i,
    tactic: 'urgency',
    weight: 14,
  },
  {
    pattern:
      /ห้ามบอกใคร|อย่าบอกใคร|เป็นความลับ|อยู่คนเดียว|\b(?:don't tell anyone|keep this secret|do not tell anyone)\b/i,
    tactic: 'isolation',
    weight: 20,
  },
  {
    pattern:
      /จับกุม|ฟอกเงิน|คดีความ|อายัดบัญชี|ติดคุก|หมายจับ|\b(?:arrest|money laundering|warrant|freeze your account)\b/i,
    tactic: 'fear',
    weight: 20,
  },
  {
    pattern:
      /โอนเงิน|โอนตัง|โอนตังค์|บัญชีปลอดภัย|บัญชีตรวจสอบ|ค่าธรรมเนียม|ลงทุน|กำไร|กู้เงิน|พร้อมเพย์|\b(?:transfer money|wire money|send money|safe account|verification account|investment|fee)\b/i,
    tactic: 'financial',
    weight: 16,
  },
  {
    pattern:
      /otp|รหัสผ่าน|รหัส\s*pin|เลขหลังบัตร|cvv|\b(?:password|verification code|one.time code)\b/i,
    tactic: 'credential',
    weight: 30,
  },
  {
    pattern:
      /กดลิงก์|ดาวน์โหลดแอป|ติดตั้งแอป|แชร์หน้าจอ|รีโมต|\b(?:click the link|install the app|share your screen|remote access)\b/i,
    tactic: 'malware',
    weight: 24,
  },
  {
    pattern:
      /งานออนไลน์|ภารกิจ|กดรับออเดอร์|เติมเครดิต|\b(?:online job|complete tasks|top up credit)\b/i,
    tactic: 'job_scam',
    weight: 18,
  },
];

// Close family / parent-child cues (Thai & English)
const FAMILY_CUES_PATTERN =
  /คุณพ่อ|คุณแม่|พ่อครับ|แม่ครับ|พ่อคะ|แม่คะ|ป๊า|ม๊า|หม่าม๊า|ปะป๊า|ลูกชาย|ลูกสาว|กลับบ้าน|ถึงบ้านยัง|กินข้าวหรือยัง|กินข้าวยัง|ห่มผ้า|ดูแลตัวเอง|บ้านเรา|ยาย|ตา|ลุง|ป้า|\b(?:mom|dad|mother|father|family|home safe)\b/i;

// Close friend / casual everyday banter cues
const FRIEND_CUES_PATTERN =
  /555+|ฮ่าๆ|มึง|กู|บัก|อิ[ก-ฮ]|เพื่อนรัก|เจอกัน|ไปกินข้าว|เรียนเสร็จยัง|อยู่หอ|ฝันดี|คิดถึงนะ|ไว้เจอกัน|ขอบคุณนะ|โอเคจ้า|ได้เลยครับ|ได้เลยค่ะ|\b(?:haha|lol|bro|bestie|see you|good night)\b/i;

const BACK_REFERENCE_PATTERN =
  /ตามที่บอก|เมื่อกี้|ด้านบน|ข้างบน|ก่อนหน้า|อันเดิม|เลขบัญชีนั้น|บัญชีเดิม|ลิงก์นั้น|ลิงก์ข้างบน|เหมือนที่คุย|ตามนั้น|โอนแล้ว|กำลังโอน|ส่งรหัสแล้ว|บอก\s*otp\s*แล้ว|\b(?:as mentioned|above|earlier|previous|that link|that account|already sent)\b/i;

const ACCOUNT_PATTERN = /(?<!\d)\d{10,12}(?!\d)/g;
const LINK_OR_APK_PATTERN = /https?:\/\/\S+|www\.\S+|\S+\.apk\b/i;

export const TACTIC_LABELS_TH: Record<string, string> = {
  authority: 'แอบอ้างเจ้าหน้าที่',
  urgency: 'เร่งรัดเวลา',
  isolation: 'ห้ามบอกคนอื่น',
  fear: 'ข่มขู่ให้กลัว',
  financial: 'ชักชวนโอนเงิน/ลงทุน',
  credential: 'ขอรหัส OTP/ข้อมูลลับ',
  malware: 'ชวนกดลิงก์/ติดตั้งแอป',
  job_scam: 'งานออนไลน์/ภารกิจ',
};

export const SCRIPT_INTENT_LABELS_TH: Record<ScamScriptType, string> = {
  none: 'สนทนาทั่วไป (ยังไม่พบเจตนาหลอกลวง)',
  call_center_authority: 'แอบอ้างเจ้าหน้าที่/หน่วยงานเพื่อหลอกโอนเงิน',
  online_job_task: 'ชักชวนทำงานออนไลน์/เติมเครดิตทำภารกิจ',
  malware_remote_access: 'หลอกให้กดลิงก์/ติดตั้งแอปควบคุมเครื่อง',
  financial_transfer: 'มีการพูดถึงการโอนเงิน/บัญชีปลายทาง',
  credential_theft: 'หลอกขอรหัส OTP / รหัสผ่าน / ข้อมูลบัตร',
  suspicious_unknown: 'พบพฤติกรรมโน้มน้าว/เร่งรัดน่าสงสัย',
};

export const RELATIONSHIP_LABELS_TH: Record<RelationshipType, string> = {
  unknown: 'คู่สนทนาทั่วไป',
  acquaintance: 'คนรู้จัก / สนทนาปกติ',
  close_friend: 'เพื่อนสนิท / คุยเป็นกันเอง',
  family: 'ครอบครัว / พ่อแม่-ญาติใกล้ชิด',
};

export const SEVERITY_LABELS_TH: Record<SeverityLevel, string> = {
  0: 'ระดับ 0 · ปกติ (ไม่หักคะแนน)',
  1: 'ระดับ 1 · เฝ้าระวังเล็กน้อย',
  2: 'ระดับ 2 · น่าสงสัยหลายองค์ประกอบ',
  3: 'ระดับ 3 · ความเสี่ยงสูงมาก',
};

function nextExpectedThai(stage: number): string {
  if (stage >= 5) return 'อาจขอรหัส OTP ข้อมูลส่วนตัว หรือยืนยันสลิปโอนเงิน';
  if (stage === 4) return 'อาจขอให้โอนเงินเข้าบัญชีตรวจสอบ หรือกดลิงก์/ติดตั้งแอป';
  if (stage === 3) return 'อาจเพิ่มแรงกดดัน เร่งเวลา หรือห้ามบอกคนรอบตัว';
  if (stage === 2) return 'อาจอ้างชื่อหน่วยงาน/คดีความเพื่อสร้างความน่าเชื่อถือ';
  if (stage === 1) return 'เฝ้าระวังคำขอเรื่องเงิน ลิงก์ หรือข้อมูลส่วนตัวเพิ่มเติม';
  return 'ยังไม่พบสัญญาณโน้มน้าวที่ชัดเจน';
}

function analyzeExcerpt(text: string): {
  score: number;
  alertLevel: number;
  scamScript: ScamScriptType;
  stage: number;
  tactics: string[];
  hasAccountOrLink: boolean;
  hasCriticalAsset: boolean;
} {
  const normalized = normalizeDigits(text);
  const tacticsSet = new Set<string>();
  let score = 0;

  for (const rule of SCAM_RULES) {
    if (rule.pattern.test(normalized)) {
      tacticsSet.add(rule.tactic);
      score += rule.weight;
    }
  }

  const accounts = normalized.match(ACCOUNT_PATTERN) || [];
  const hasLink = LINK_OR_APK_PATTERN.test(normalized);
  if (accounts.length > 0) {
    score += 24;
    tacticsSet.add('financial');
  }
  if (hasLink) {
    score += 22;
    tacticsSet.add('malware');
  }

  const tactics = Array.from(tacticsSet);
  if (tactics.length >= 3) score += 18;
  else if (tactics.length === 2) score += 8;
  score = Math.min(100, score);

  const hasCriticalAsset = accounts.length > 0 || tacticsSet.has('credential') || hasLink;

  // Single generic financial word ("โอนเงิน") without account/link/urgency/authority/fear
  // is treated as Level 0 (mild mention only, never high alert).
  let alertLevel = score < 40 ? 0 : score < 70 ? 1 : 2;
  if (
    alertLevel === 2 &&
    /(?:otp|pin|cvv|รหัส)[^\d]{0,10}\d{4,8}|โอนแล้ว|กำลังโอน/i.test(normalized)
  ) {
    alertLevel = 3;
  }

  let scamScript: ScamScriptType = 'none';
  if (tacticsSet.has('authority') && tacticsSet.has('financial')) {
    scamScript = 'call_center_authority';
  } else if (tacticsSet.has('job_scam')) {
    scamScript = 'online_job_task';
  } else if (tacticsSet.has('malware')) {
    scamScript = 'malware_remote_access';
  } else if (tacticsSet.has('credential')) {
    scamScript = 'credential_theft';
  } else if (tacticsSet.has('financial') && (tactics.length >= 2 || accounts.length > 0)) {
    scamScript = 'financial_transfer';
  } else if (tactics.length >= 2) {
    scamScript = 'suspicious_unknown';
  }

  const stage =
    accounts.length > 0 || tacticsSet.has('credential')
      ? 5
      : (tacticsSet.has('financial') && tactics.length >= 2) || tacticsSet.has('malware')
      ? 4
      : tacticsSet.has('urgency') || tacticsSet.has('fear') || tacticsSet.has('isolation')
      ? 3
      : tacticsSet.has('authority')
      ? 2
      : tactics.length > 0
      ? 1
      : 0;

  return {
    score,
    alertLevel,
    scamScript,
    stage,
    tactics,
    hasAccountOrLink: accounts.length > 0 || hasLink,
    hasCriticalAsset,
  };
}

/**
 * Multi-factor severity classification (0..3) & stable penalty mapping.
 * Ensures a single casual mention like "โอนเงินมาหน่อย" does NOT deduct trust score!
 */
function evaluateMultiFactorSeverity(params: {
  persuasionScore: number;
  stage: number;
  tactics: string[];
  hasCriticalAsset: boolean;
  trendDirection: TrendDirection;
}): { severityLevel: SeverityLevel; trustPenalty: number } {
  const { persuasionScore, stage, tactics, hasCriticalAsset, trendDirection } = params;
  const distinctTactics = tactics.length;

  // Level 3 (Critical): Stage 5 (OTP/Account) + multiple tactics, or score >= 78 with >=2 tactics
  if (
    (stage >= 5 && distinctTactics >= 2) ||
    (persuasionScore >= 78 && distinctTactics >= 2) ||
    (tactics.includes('credential') && persuasionScore >= 50)
  ) {
    return {
      severityLevel: 3,
      trustPenalty: trendDirection === 'rising' ? 32 : 28,
    };
  }

  // Level 2 (Multi-Factor Suspicious): >=2 distinct tactics AND score >= 45, OR stage >= 4 with critical asset
  if (
    (distinctTactics >= 2 && persuasionScore >= 45) ||
    (stage >= 4 && hasCriticalAsset)
  ) {
    return {
      severityLevel: 2,
      trustPenalty: 16,
    };
  }

  // Level 1 (Mild Caution): Stage >= 2 (e.g. authority/fear/isolation) or score >= 36
  // Note: A single "financial" word like "โอนเงิน" alone has score=16, stage=1 -> falls to Level 0!
  if (stage >= 2 && persuasionScore >= 32) {
    return {
      severityLevel: 1,
      trustPenalty: 6,
    };
  }

  // Level 0 (Benign / Single weak keyword): ZERO trust penalty!
  return {
    severityLevel: 0,
    trustPenalty: 0,
  };
}

function createEmptyPairLog(pairId: string, peerUid: string, peerName: string): PairIntentLog {
  const now = new Date().toISOString();
  return {
    pairId,
    peerUid,
    peerName,
    processedMessageIds: [],
    lastProcessedMessageId: null,
    totalProcessedMessages: 0,
    skippedReReadCount: 0,
    backReferenceCount: 0,
    lastBackReferencedIds: [],
    rollingState: {
      pairId,
      peerUid,
      peerName,
      scamScript: 'none',
      intentLabel: SCRIPT_INTENT_LABELS_TH.none,
      stage: 0,
      persuasionScore: 0,
      severityLevel: 0,
      severityLabel: SEVERITY_LABELS_TH[0],
      alertLevel: 0,
      tactics: [],
      victimSignals: [],
      nextExpected: nextExpectedThai(0),
      trendDirection: 'stable',
      scoreDelta: 0,
      topicTimeline: [],
      persuasionHistory: [],
      evidenceMessageIds: [],
      relationshipType: 'unknown',
      relationshipLabel: RELATIONSHIP_LABELS_TH.unknown,
      relationshipConfidence: 0,
      safeStreakCount: 0,
      positiveTrustBonus: 0,
      trustPenalty: 0,
      autoPauseMonitoring: false,
      autoPausedAtLoginSession: null,
      autoPauseReason: '',
      updatedAt: now,
    },
    messageArchive: [],
    entries: [],
  };
}

// --- Storage Helpers ---

function storageKey(ownerUid: string): string {
  return `cyberrescue_intent_log_v2:${ownerUid}`;
}

export function loadUserIntentLogStore(ownerUid: string): UserIntentLogStore {
  const empty: UserIntentLogStore = {
    version: 2,
    ownerUid,
    updatedAt: new Date().toISOString(),
    pairs: {},
  };
  if (!ownerUid || typeof window === 'undefined') return empty;
  try {
    const raw = window.localStorage.getItem(storageKey(ownerUid));
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as unknown;
    if (
      parsed &&
      typeof parsed === 'object' &&
      'pairs' in parsed &&
      parsed.pairs &&
      typeof parsed.pairs === 'object'
    ) {
      return parsed as UserIntentLogStore;
    }
  } catch {
    // Ignore storage corruption
  }
  return empty;
}

export function saveUserIntentLogStore(store: UserIntentLogStore): void {
  if (!store.ownerUid || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(storageKey(store.ownerUid), JSON.stringify(store));
  } catch {
    // Ignore quota errors
  }
}

/**
 * Resets autoPauseMonitoring on any pair that was auto-paused in an OLDER login session.
 * Called on login so previously trusted contacts are re-verified after a fresh sign-in!
 */
export function resetAutoPauseForNewLogin(
  store: UserIntentLogStore,
  currentLoginSessionId: string,
): { changed: boolean; nextStore: UserIntentLogStore } {
  if (!currentLoginSessionId) return { changed: false, nextStore: store };
  let changed = false;
  const nextPairs: Record<string, PairIntentLog> = {};

  for (const [pairId, pairLog] of Object.entries(store.pairs)) {
    const rs = pairLog.rollingState;
    if (
      rs.autoPauseMonitoring &&
      rs.autoPausedAtLoginSession &&
      rs.autoPausedAtLoginSession !== currentLoginSessionId
    ) {
      changed = true;
      nextPairs[pairId] = {
        ...pairLog,
        rollingState: {
          ...rs,
          autoPauseMonitoring: false,
          autoPausedAtLoginSession: null,
          autoPauseReason: 'กลับมาตรวจสอบใหม่หลังการล็อกอินรอบใหม่',
          // Keep relationship history, require a few fresh safe turns before pausing again
          safeStreakCount: Math.min(rs.safeStreakCount, 2),
          updatedAt: new Date().toISOString(),
        },
      };
    } else {
      nextPairs[pairId] = pairLog;
    }
  }

  if (!changed) return { changed: false, nextStore: store };
  const nextStore: UserIntentLogStore = {
    ...store,
    updatedAt: new Date().toISOString(),
    pairs: nextPairs,
  };
  saveUserIntentLogStore(nextStore);
  return { changed: true, nextStore };
}

/**
 * Allows the user to manually resume monitoring for an auto-paused trusted contact.
 */
export function resumeMonitoringForPair(
  store: UserIntentLogStore,
  pairId: string,
): UserIntentLogStore {
  const existing = store.pairs[pairId];
  if (!existing) return store;
  const nextStore: UserIntentLogStore = {
    ...store,
    updatedAt: new Date().toISOString(),
    pairs: {
      ...store.pairs,
      [pairId]: {
        ...existing,
        rollingState: {
          ...existing.rollingState,
          autoPauseMonitoring: false,
          autoPausedAtLoginSession: null,
          autoPauseReason: 'ผู้ใช้เปิดการตรวจสอบใหม่อีกครั้ง',
          safeStreakCount: 0,
          updatedAt: new Date().toISOString(),
        },
      },
    },
  };
  saveUserIntentLogStore(nextStore);
  return nextStore;
}

/**
 * Incrementally analyzes ONLY unseen messages for a conversation pair.
 * Respects auto-pause when a contact is verified trusted for the current login session.
 */
export function processIncrementalConversation(
  currentStore: UserIntentLogStore,
  params: {
    pairId: string;
    peerUid: string;
    peerName: string;
    messages: ConversationMessageInput[];
    loginSessionId: string;
    hasDeepfakeHistory?: boolean;
  },
): { changed: boolean; nextStore: UserIntentLogStore; pairLog: PairIntentLog } {
  const existingPair =
    currentStore.pairs[params.pairId] ||
    createEmptyPairLog(params.pairId, params.peerUid, params.peerName);

  // If this contact is already verified trusted for this login session (and has no deepfake history),
  // skip scanning to save tokens & avoid unnecessary warnings!
  if (
    existingPair.rollingState.autoPauseMonitoring &&
    existingPair.rollingState.autoPausedAtLoginSession === params.loginSessionId &&
    !params.hasDeepfakeHistory
  ) {
    return { changed: false, nextStore: currentStore, pairLog: existingPair };
  }

  const processedSet = new Set(existingPair.processedMessageIds);
  const unseen = params.messages.filter(
    (m) => m.id && m.text.trim().length > 0 && !processedSet.has(m.id),
  );

  if (unseen.length === 0) {
    return { changed: false, nextStore: currentStore, pairLog: existingPair };
  }

  const skippedThisRun = Math.max(0, params.messages.length - unseen.length);

  // Selective back-reference only when new messages refer to earlier context
  const needsBackRef = unseen.some((m) => BACK_REFERENCE_PATTERN.test(m.text));
  const backReferencedItems: ArchivedMessageIndex[] = [];
  if (needsBackRef && existingPair.messageArchive.length > 0) {
    const flaggedPrior = existingPair.messageArchive
      .filter((item) => item.senderRole === 'peer' && (item.score > 0 || item.hasAccountOrLink))
      .slice(-3);
    if (flaggedPrior.length > 0) {
      backReferencedItems.push(...flaggedPrior);
    } else {
      backReferencedItems.push(
        ...existingPair.messageArchive.filter((item) => item.senderRole === 'peer').slice(-2),
      );
    }
  }

  const peerUnseen = unseen.filter((m) => m.senderRole === 'peer');
  const selfUnseen = unseen.filter((m) => m.senderRole === 'self');
  const allUnseenText = unseen.map((m) => m.text).join('\n');

  const newArchiveItems: ArchivedMessageIndex[] = unseen.map((m) => {
    const single = analyzeExcerpt(m.text);
    return {
      id: m.id,
      senderRole: m.senderRole,
      snippet: m.text.trim().slice(0, 140),
      tactics: single.tactics,
      stage: single.stage,
      score: single.score,
      hasAccountOrLink: single.hasAccountOrLink,
    };
  });

  const combinedPeerText = [
    ...backReferencedItems.map((b) => b.snippet),
    ...peerUnseen.map((m) => m.text),
  ].join('\n');

  const prev = existingPair.rollingState;
  const priorStage = prev.stage;
  const priorScore =
    prev.persuasionHistory.length > 0
      ? prev.persuasionHistory[prev.persuasionHistory.length - 1]
      : 0;

  let batchScore = priorScore;
  let batchAlert = prev.alertLevel;
  let batchStage = priorStage;
  let batchScript: ScamScriptType = prev.scamScript;
  let batchTactics: string[] = [];
  let hasCriticalAsset = false;
  let peerHadSeriousScam = false;
  const newEvidenceIds: string[] = [];

  if (combinedPeerText.trim().length > 0) {
    const analyzed = analyzeExcerpt(combinedPeerText);
    hasCriticalAsset = analyzed.hasCriticalAsset;
    batchTactics = analyzed.tactics;

    // Only escalate score/stage if there is genuine multi-factor or high-signal risk
    if (analyzed.tactics.length >= 2 || analyzed.hasCriticalAsset || analyzed.stage >= 2) {
      peerHadSeriousScam = true;
      batchScore = analyzed.score;
      batchAlert = analyzed.alertLevel;
      batchStage = Math.max(analyzed.stage, priorStage);

      if (batchScore > 0 && batchStage > priorStage) {
        batchScore = Math.min(100, Math.max(batchScore, priorScore + 10));
        if (batchScore >= 70) batchAlert = Math.max(batchAlert, 2);
        else if (batchScore >= 40) batchAlert = Math.max(batchAlert, 1);
      }

      if (analyzed.scamScript !== 'none') {
        batchScript = analyzed.scamScript;
      }

      for (const item of newArchiveItems) {
        if (item.senderRole === 'peer' && item.score >= 30) {
          newEvidenceIds.push(item.id);
        }
      }
    } else {
      // Benign or single weak keyword (e.g. casual "โอนเงิน") -> do NOT escalate or randomly jump!
      batchScore = priorScore;
      batchAlert = prev.alertLevel;
      batchStage = priorStage;
    }
  }

  // Victim signals from self messages
  const ownText = selfUnseen.map((m) => m.text).join('\n');
  const ownSignals: string[] = [];
  if (/กลัว|กังวล|ไม่สบายใจ|ตกใจ/i.test(ownText)) ownSignals.push('fear');
  if (/ทำตาม|โอนแล้ว|กำลังโอน|บอก\s*otp\s*แล้ว|ส่งรหัสแล้ว/i.test(ownText)) {
    ownSignals.push('compliance');
    if (batchAlert >= 2) batchAlert = 3;
  }

  const mergedVictimSignals = Array.from(
    new Set([...prev.victimSignals, ...ownSignals]),
  ).slice(-12);
  const mergedTactics = peerHadSeriousScam
    ? Array.from(new Set([...prev.tactics, ...batchTactics])).slice(-12)
    : prev.tactics;
  const history = [...prev.persuasionHistory, batchScore].slice(-12);
  const scoreDelta = batchScore - priorScore;

  let trendDirection: TrendDirection =
    scoreDelta >= 10 || batchStage > priorStage
      ? 'rising'
      : scoreDelta <= -10
      ? 'falling'
      : 'stable';
  if (
    history.length >= 3 &&
    history[history.length - 3] < history[history.length - 2] &&
    history[history.length - 2] < history[history.length - 1]
  ) {
    trendDirection = 'rising';
  }

  // Evaluate multi-factor severity (monotonic stable: never jumps randomly up & down!)
  const { severityLevel, trustPenalty: computedPenalty } = evaluateMultiFactorSeverity({
    persuasionScore: batchScore,
    stage: batchStage,
    tactics: mergedTactics,
    hasCriticalAsset,
    trendDirection,
  });

  // Positive Relationship Detection & Safe Streak Growth
  let relationshipType: RelationshipType = prev.relationshipType;
  let relationshipConfidence = prev.relationshipConfidence;
  let safeStreakCount = peerHadSeriousScam ? 0 : prev.safeStreakCount + unseen.length;

  if (!peerHadSeriousScam) {
    let familyHits = 0;
    let friendHits = 0;
    for (const m of unseen) {
      if (FAMILY_CUES_PATTERN.test(m.text)) familyHits += 1;
      if (FRIEND_CUES_PATTERN.test(m.text)) friendHits += 1;
    }

    if (familyHits > 0) {
      relationshipType = 'family';
      relationshipConfidence = Math.min(
        100,
        Math.max(relationshipConfidence + familyHits * 22 + unseen.length * 6, 50 + familyHits * 12),
      );
    } else if (friendHits > 0) {
      if (relationshipType !== 'family') relationshipType = 'close_friend';
      relationshipConfidence = Math.min(
        100,
        Math.max(relationshipConfidence + friendHits * 16 + unseen.length * 6, 40 + friendHits * 10),
      );
    } else {
      if (relationshipType === 'unknown' && safeStreakCount >= 3) {
        relationshipType = 'acquaintance';
      }
      relationshipConfidence = Math.min(100, relationshipConfidence + unseen.length * 10);
    }
  } else {
    // Serious multi-factor scam signal reduces relationship confidence
    relationshipConfidence = Math.max(0, relationshipConfidence - 35);
  }

  // Positive trust bonus (+2 to +15 pts) from verified close relationship / safe conversation history
  const positiveTrustBonus =
    peerHadSeriousScam || severityLevel >= 2
      ? 0
      : Math.min(
          15,
          Math.round(
            (relationshipType === 'family' ? 8 : relationshipType === 'close_friend' ? 5 : 0) +
              Math.min(7, Math.floor(safeStreakCount / 2) * 2),
          ),
        );

  // Smooth penalty recovery ONLY after sustained safe streak (>= 6 safe messages with 0 scam)
  let finalTrustPenalty = computedPenalty;
  if (!peerHadSeriousScam && prev.trustPenalty > 0 && safeStreakCount >= 6) {
    finalTrustPenalty = Math.max(0, prev.trustPenalty - 6);
  } else if (!peerHadSeriousScam) {
    // Keep previous penalty stable (prevents erratic jumping!)
    finalTrustPenalty = Math.max(prev.trustPenalty, computedPenalty);
  }

  // Auto-Pause Monitoring when system is confident this is a genuine trusted contact
  // (Family/Close friend with >=80% confidence & >=4 safe messages, OR >=8 safe messages with 0 risk)
  const canAutoPause =
    !params.hasDeepfakeHistory &&
    severityLevel === 0 &&
    finalTrustPenalty === 0 &&
    ((relationshipType === 'family' && relationshipConfidence >= 80 && safeStreakCount >= 4) ||
      (relationshipType === 'close_friend' && relationshipConfidence >= 85 && safeStreakCount >= 6) ||
      (relationshipConfidence >= 90 && safeStreakCount >= 8));

  const autoPauseMonitoring = canAutoPause;
  const autoPausedAtLoginSession = canAutoPause ? params.loginSessionId : null;
  const autoPauseReason = canAutoPause
    ? relationshipType === 'family'
      ? 'มั่นใจว่าเป็นคนในครอบครัว/พ่อแม่ — พักการตรวจอัตโนมัติ (จะตรวจใหม่เมื่อล็อกอินใหม่)'
      : 'สนทนาปลอดภัยต่อเนื่องจนมั่นใจ — พักการตรวจอัตโนมัติ (จะตรวจใหม่เมื่อล็อกอินใหม่)'
    : prev.autoPauseReason;

  const topicTimeline =
    batchScript !== 'none'
      ? Array.from(new Set([...prev.topicTimeline, batchScript])).slice(-8)
      : prev.topicTimeline;

  const evidenceMessageIds = Array.from(
    new Set([
      ...prev.evidenceMessageIds,
      ...backReferencedItems.map((b) => b.id),
      ...newEvidenceIds,
    ]),
  ).slice(-20);

  const nowIso = new Date().toISOString();
  const intentLabel = SCRIPT_INTENT_LABELS_TH[batchScript];

  const nextRollingState: ConversationRollingState = {
    pairId: params.pairId,
    peerUid: params.peerUid,
    peerName: params.peerName,
    scamScript: batchScript,
    intentLabel,
    stage: batchStage,
    persuasionScore: batchScore,
    severityLevel,
    severityLabel: SEVERITY_LABELS_TH[severityLevel],
    alertLevel: batchAlert,
    tactics: mergedTactics,
    victimSignals: mergedVictimSignals,
    nextExpected: nextExpectedThai(batchStage),
    trendDirection,
    scoreDelta,
    topicTimeline,
    persuasionHistory: history,
    evidenceMessageIds,
    relationshipType,
    relationshipLabel: RELATIONSHIP_LABELS_TH[relationshipType],
    relationshipConfidence,
    safeStreakCount,
    positiveTrustBonus,
    trustPenalty: finalTrustPenalty,
    autoPauseMonitoring,
    autoPausedAtLoginSession,
    autoPauseReason,
    updatedAt: nowIso,
  };

  const backReferencedIds = backReferencedItems.map((b) => b.id);
  const batchEntry: IntentLogBatchEntry = {
    batchId: `batch_${Date.now()}_${unseen.length}`,
    analyzedAt: nowIso,
    newMessageIds: unseen.map((m) => m.id),
    backReferencedIds,
    persuasionScore: batchScore,
    severityLevel,
    alertLevel: batchAlert,
    stage: batchStage,
    scamScript: batchScript,
    intentLabel,
    tactics: mergedTactics,
    trendDirection,
    relationshipType,
    source: 'rule-based-incremental',
  };

  const nextPairLog: PairIntentLog = {
    pairId: params.pairId,
    peerUid: params.peerUid,
    peerName: params.peerName,
    processedMessageIds: [
      ...existingPair.processedMessageIds,
      ...unseen.map((m) => m.id),
    ].slice(-200),
    lastProcessedMessageId: unseen[unseen.length - 1].id,
    totalProcessedMessages: existingPair.totalProcessedMessages + unseen.length,
    skippedReReadCount: existingPair.skippedReReadCount + skippedThisRun,
    backReferenceCount:
      existingPair.backReferenceCount + (backReferencedIds.length > 0 ? 1 : 0),
    lastBackReferencedIds: backReferencedIds,
    rollingState: nextRollingState,
    messageArchive: [...existingPair.messageArchive, ...newArchiveItems].slice(-60),
    entries: [batchEntry, ...existingPair.entries].slice(0, 25),
  };

  const nextStore: UserIntentLogStore = {
    version: 2,
    ownerUid: currentStore.ownerUid,
    updatedAt: nowIso,
    pairs: {
      ...currentStore.pairs,
      [params.pairId]: nextPairLog,
    },
  };

  saveUserIntentLogStore(nextStore);
  return { changed: true, nextStore, pairLog: nextPairLog };
}

export async function syncUserIntentLogToServer(
  ownerUid: string,
  pairLog: PairIntentLog,
): Promise<void> {
  if (!ownerUid || !pairLog.pairId) return;
  try {
    await fetch('/api/conversation-log/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ownerUid, pairLog }),
    });
  } catch {
    // Non-blocking: localStorage already holds the authoritative copy
  }
}
