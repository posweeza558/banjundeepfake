/**
 * Per-contact Trust Score service with strict once-per-call-session penalty idempotency.
 *
 * Ensures that even if a deepfake alert remains active for an entire video call,
 * a contact's trust score is deducted at most ONCE per unique callId session.
 */

export interface DeepfakeCallPenaltyRecord {
  callId: string;
  peerUid: string;
  peerName: string;
  penalty: number;
  riskScore: number;
  threatType: string;
  reasons: string[];
  confirmedAt: number;
}

export interface TrustStoreState {
  /** Keyed by peerUid */
  penaltiesByPeer: Record<string, DeepfakeCallPenaltyRecord[]>;
}

export interface ContactTrustSummary {
  score: number; // 0..100
  tier: 'trusted' | 'caution' | 'low';
  label: string;
  deepfakeAlertCount: number;
  totalDeepfakePenalty: number;
  latestDeepfakePenalty: DeepfakeCallPenaltyRecord | null;
}

export const DEFAULT_TRUST_SCORE = 100;
export const DEEPFAKE_CALL_PENALTY_POINTS = 25;

function storageKey(ownerUid: string): string {
  return `cyberrescue_trust_v1:${ownerUid}`;
}

export function loadTrustStore(ownerUid: string): TrustStoreState {
  if (!ownerUid || typeof window === 'undefined') {
    return { penaltiesByPeer: {} };
  }
  try {
    const raw = window.localStorage.getItem(storageKey(ownerUid));
    if (!raw) return { penaltiesByPeer: {} };
    const parsed = JSON.parse(raw) as unknown;
    if (
      parsed &&
      typeof parsed === 'object' &&
      'penaltiesByPeer' in parsed &&
      parsed.penaltiesByPeer &&
      typeof parsed.penaltiesByPeer === 'object'
    ) {
      return parsed as TrustStoreState;
    }
  } catch {
    // Ignore storage corruption
  }
  return { penaltiesByPeer: {} };
}

export function saveTrustStore(ownerUid: string, state: TrustStoreState): void {
  if (!ownerUid || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(storageKey(ownerUid), JSON.stringify(state));
  } catch {
    // Ignore quota errors
  }
}

/**
 * Applies a deepfake trust-score penalty AT MOST ONCE for a given (peerUid, callId).
 * Returns whether the penalty was newly applied plus the updated store state.
 */
export function applyDeepfakeCallPenaltyOnce(
  ownerUid: string,
  currentState: TrustStoreState,
  event: {
    callId: string;
    peerUid: string;
    peerName: string;
    riskScore: number;
    threatType: string;
    reasons: string[];
    penalty?: number;
    confirmedAt?: number;
  },
): { applied: boolean; nextState: TrustStoreState; record: DeepfakeCallPenaltyRecord } {
  const existing = currentState.penaltiesByPeer[event.peerUid] || [];
  const already = existing.find((item) => item.callId === event.callId);
  if (already) {
    return { applied: false, nextState: currentState, record: already };
  }

  const record: DeepfakeCallPenaltyRecord = {
    callId: event.callId,
    peerUid: event.peerUid,
    peerName: event.peerName,
    penalty: event.penalty ?? DEEPFAKE_CALL_PENALTY_POINTS,
    riskScore: Math.round(event.riskScore),
    threatType: event.threatType || 'ai_manipulation',
    reasons: event.reasons.slice(0, 3),
    confirmedAt: event.confirmedAt ?? Date.now(),
  };

  const nextState: TrustStoreState = {
    penaltiesByPeer: {
      ...currentState.penaltiesByPeer,
      [event.peerUid]: [record, ...existing].slice(0, 30),
    },
  };

  saveTrustStore(ownerUid, nextState);
  return { applied: true, nextState, record };
}

export function computeContactTrustScore(
  store: TrustStoreState,
  peerUid: string,
  chatRiskCounts?: { highCount?: number; mediumCount?: number },
): ContactTrustSummary {
  const penalties = store.penaltiesByPeer[peerUid] || [];
  const totalDeepfakePenalty = penalties.reduce((sum, item) => sum + Math.max(0, item.penalty), 0);

  const highChatPenalty = Math.min(24, (chatRiskCounts?.highCount || 0) * 8);
  const mediumChatPenalty = Math.min(9, (chatRiskCounts?.mediumCount || 0) * 3);

  const rawScore = DEFAULT_TRUST_SCORE - totalDeepfakePenalty - highChatPenalty - mediumChatPenalty;
  const score = Math.max(0, Math.min(100, Math.round(rawScore)));

  let tier: ContactTrustSummary['tier'] = 'trusted';
  let label = 'น่าเชื่อถือสูง';
  if (score < 60) {
    tier = 'low';
    label = 'ความน่าเชื่อถือต่ำ (ควรตรวจสอบตัวตน)';
  } else if (score < 85) {
    tier = 'caution';
    label = 'ควรระมัดระวัง';
  }

  return {
    score,
    tier,
    label,
    deepfakeAlertCount: penalties.length,
    totalDeepfakePenalty,
    latestDeepfakePenalty: penalties[0] || null,
  };
}

export function listAllDeepfakeAlerts(store: TrustStoreState): DeepfakeCallPenaltyRecord[] {
  const all: DeepfakeCallPenaltyRecord[] = [];
  for (const list of Object.values(store.penaltiesByPeer)) {
    all.push(...list);
  }
  return all.sort((a, b) => b.confirmedAt - a.confirmedAt);
}
