import type { RiskLevel } from '../types';
import { analyzeMessageLayer1, type AnalysisStatus, type Layer1Result } from './aiFirewall';
import { redactSensitiveText } from './privacyRedactor';

export interface HybridContextMessage {
  role: 'self' | 'peer';
  text: string;
}

export interface HybridAnalysisResult {
  riskLevel: RiskLevel; // 'safe' (no warning), 'low' (gentle/watch), 'medium', 'high'
  severityLabel: 'LOW' | 'MEDIUM' | 'HIGH';
  score: number;
  reason: string;
  advice: string;
  evidence: string[];
  categories: string[];
  scamType: string;
  analysisStatus: AnalysisStatus;
  detectionSource: 'rule_based' | 'simulated';
  usedAi: boolean;
  cached: boolean;
  errorCode?: string;
  aiUnavailableReason?: string;
  latencyMs: number;
}

interface ServerAiResponse {
  status: 'ok' | 'unavailable';
  cached?: boolean;
  model?: string;
  errorCode?: string;
  message?: string;
  retryAfterMs?: number;
  result?: {
    riskLevel: 'LOW' | 'MEDIUM' | 'HIGH';
    confidence: number;
    reason: string;
    evidence: string[];
    advice: string;
    scamType: string;
  };
}

const CACHE_TTL_MS = 30 * 60 * 1000;
const MAX_CACHE_ENTRIES = 300;
const MAX_CONTEXT_MESSAGES = 3;
const MAX_CONTEXT_CHAR_LEN = 200;
const MIN_REQUEST_INTERVAL_MS = 350;

function resolveAnalyzeRiskEndpoint(): string {
  const rawBase =
    typeof import.meta !== 'undefined' &&
    import.meta.env &&
    typeof import.meta.env.VITE_API_BASE_URL === 'string'
      ? import.meta.env.VITE_API_BASE_URL.trim().replace(/\/+$/, '')
      : '';
  if (!rawBase) return '/api/analyze-risk';
  try {
    const parsed = new URL(rawBase);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return `${parsed.origin}${parsed.pathname.replace(/\/+$/, '')}/api/analyze-risk`;
    }
  } catch {
    // Fall back to same-origin path if invalid URL is supplied
  }
  return '/api/analyze-risk';
}

const ANALYZE_RISK_ENDPOINT = resolveAnalyzeRiskEndpoint();

const resultCache = new Map<string, { value: HybridAnalysisResult; expiresAt: number }>();
const analyzedMessageMap = new Map<string, HybridAnalysisResult>();
const inFlightByKey = new Map<string, Promise<HybridAnalysisResult>>();

let aiCooldownUntilMs = 0;
let lastApiCallAtMs = 0;

function mapSeverityToRiskLevel(
  severity: 'LOW' | 'MEDIUM' | 'HIGH',
  layer1: Layer1Result,
): RiskLevel {
  if (severity === 'HIGH') return 'high';
  if (severity === 'MEDIUM') return 'medium';
  // LOW from AI means "no clear danger" -> keep 'safe' unless Layer 1 flagged something serious
  if (layer1.categories.some((c) => ['otp', 'password', 'flagged_account'].includes(c))) {
    return layer1.riskLevel;
  }
  return 'safe';
}

function mapRiskLevelToSeverity(level: RiskLevel): 'LOW' | 'MEDIUM' | 'HIGH' {
  if (level === 'high') return 'HIGH';
  if (level === 'medium' || level === 'low') return 'MEDIUM';
  return 'LOW';
}

function buildCacheKey(
  direction: 'incoming' | 'outgoing',
  redactedText: string,
  redactedContext: HybridContextMessage[],
): string {
  const ctxKey = redactedContext
    .map((m) => `${m.role}:${m.text.trim().slice(0, 80)}`)
    .join('|');
  return `${direction}::${ctxKey}::${redactedText.trim().toLowerCase()}`;
}

function getCachedResult(key: string): HybridAnalysisResult | null {
  const entry = resultCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    resultCache.delete(key);
    return null;
  }
  return { ...entry.value, cached: true };
}

function setCachedResult(key: string, value: HybridAnalysisResult): void {
  if (resultCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = resultCache.keys().next().value;
    if (oldestKey) resultCache.delete(oldestKey);
  }
  resultCache.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
}

export function getAnalyzedMessageResult(
  chatId: string,
  messageId: string,
): HybridAnalysisResult | undefined {
  return analyzedMessageMap.get(`${chatId}:${messageId}`);
}

export function resetHybridFirewallCache(): void {
  resultCache.clear();
  analyzedMessageMap.clear();
  inFlightByKey.clear();
  aiCooldownUntilMs = 0;
  lastApiCallAtMs = 0;
}

export function getAnalysisStatusBadge(status?: AnalysisStatus): {
  label: string;
  tone: 'ai' | 'rules' | 'unavailable';
} {
  switch (status) {
    case 'analyzed_by_ai':
      return { label: 'Analyzed by AI', tone: 'ai' };
    case 'ai_unavailable':
      return { label: 'AI Analysis Unavailable', tone: 'unavailable' };
    default:
      return { label: 'Analyzed by Rules', tone: 'rules' };
  }
}

function fuseLayer1AndLayer2(
  layer1: Layer1Result,
  aiData: NonNullable<ServerAiResponse['result']>,
  cached: boolean,
  latencyMs: number,
): HybridAnalysisResult {
  const aiRisk = mapSeverityToRiskLevel(aiData.riskLevel, layer1);

  // Choose higher severity if either layer detects strong threat,
  // while allowing AI LOW (benign context) to suppress weak single-keyword false positives.
  let finalRisk: RiskLevel = aiRisk;
  const hasHardEvidence = layer1.categories.some((c) =>
    ['otp', 'password', 'flagged_account'].includes(c),
  );
  if (hasHardEvidence && layer1.riskLevel === 'high') {
    finalRisk = 'high';
  } else if (aiData.riskLevel === 'LOW' && !hasHardEvidence) {
    finalRisk = 'safe';
  } else if (
    (layer1.riskLevel === 'high' && aiData.riskLevel === 'MEDIUM') ||
    (layer1.riskLevel === 'medium' && aiData.riskLevel === 'LOW' && hasHardEvidence)
  ) {
    finalRisk = layer1.riskLevel;
  }

  const evidence = Array.from(
    new Set([
      ...(Array.isArray(aiData.evidence) ? aiData.evidence : []).filter(
        (e): e is string => typeof e === 'string' && e.trim().length > 0,
      ),
      ...layer1.matchedSignals,
    ]),
  ).slice(0, 5);

  const reason =
    aiData.riskLevel === 'LOW' && finalRisk === 'safe'
      ? ''
      : aiData.reason?.trim() || layer1.reason;
  const advice =
    finalRisk === 'safe'
      ? ''
      : aiData.advice?.trim() || layer1.advice;

  return {
    riskLevel: finalRisk,
    severityLabel: mapRiskLevelToSeverity(finalRisk),
    score: Math.max(
      layer1.score,
      finalRisk === 'high' ? 8 : finalRisk === 'medium' ? 4 : 0,
    ),
    reason,
    advice,
    evidence,
    categories: layer1.categories,
    scamType: aiData.scamType || (layer1.categories[0] ?? 'none'),
    analysisStatus: 'analyzed_by_ai',
    detectionSource: 'rule_based',
    usedAi: true,
    cached,
    latencyMs,
  };
}

function buildRuleOnlyResult(
  layer1: Layer1Result,
  status: 'analyzed_by_rules' | 'ai_unavailable',
  latencyMs: number,
  errorCode?: string,
  aiUnavailableReason?: string,
): HybridAnalysisResult {
  const effectiveRisk: RiskLevel = layer1.riskLevel;
  return {
    riskLevel: effectiveRisk,
    severityLabel: mapRiskLevelToSeverity(effectiveRisk),
    score: layer1.score,
    reason: layer1.reason,
    advice: layer1.advice,
    evidence: layer1.matchedSignals,
    categories: layer1.categories,
    scamType: layer1.categories[0] ?? 'none',
    analysisStatus: status,
    detectionSource: 'rule_based',
    usedAi: false,
    cached: false,
    errorCode,
    aiUnavailableReason,
    latencyMs,
  };
}

export async function analyzeMessageHybrid(params: {
  chatId?: string;
  messageId?: string;
  text: string;
  direction: 'incoming' | 'outgoing';
  recentContext?: HybridContextMessage[];
  forceAiIfEligible?: boolean;
  skipAi?: boolean;
}): Promise<HybridAnalysisResult> {
  const startMs = Date.now();
  const {
    chatId,
    messageId,
    text,
    direction,
    recentContext = [],
    skipAi = false,
  } = params;

  const cleanText = text.trim();
  const msgKey = chatId && messageId ? `${chatId}:${messageId}` : '';

  // Prevent duplicate analysis of the exact same messageId
  if (msgKey && analyzedMessageMap.has(msgKey)) {
    return { ...analyzedMessageMap.get(msgKey)!, cached: true };
  }

  const trimmedContext = recentContext
    .slice(-MAX_CONTEXT_MESSAGES)
    .map((m) => ({
      role: m.role,
      text: m.text.trim().slice(0, MAX_CONTEXT_CHAR_LEN),
    }))
    .filter((m) => m.text.length > 0);

  // Layer 1: Local deterministic rule-based screening (0 API tokens)
  const layer1 = analyzeMessageLayer1(
    cleanText,
    trimmedContext.map((c) => c.text),
  );

  // Redact PII / OTP / passwords / secrets before caching or sending to Gemini
  const redactedTarget = redactSensitiveText(cleanText);
  const redactedContext = trimmedContext.map((c) => ({
    role: c.role,
    text: redactSensitiveText(c.text).redactedText,
  }));

  const cacheKey = buildCacheKey(direction, redactedTarget.redactedText, redactedContext);
  const cached = getCachedResult(cacheKey);
  if (cached) {
    if (msgKey) analyzedMessageMap.set(msgKey, cached);
    return cached;
  }

  // Decide whether to invoke Layer 2 (Gemini Context-Aware AI)
  if (skipAi || !layer1.shouldInvokeAi) {
    const ruleOnly = buildRuleOnlyResult(
      layer1,
      'analyzed_by_rules',
      Date.now() - startMs,
    );
    setCachedResult(cacheKey, ruleOnly);
    if (msgKey) analyzedMessageMap.set(msgKey, ruleOnly);
    return ruleOnly;
  }

  // Respect cooldown after HTTP 429 / Quota Exceeded to avoid hammering Free Tier
  if (Date.now() < aiCooldownUntilMs) {
    const fallback = buildRuleOnlyResult(
      layer1,
      'ai_unavailable',
      Date.now() - startMs,
      'COOLDOWN_ACTIVE',
      'AI Analysis Unavailable (อยู่ในช่วงพักหลังเกินโควตาชั่วคราว — ใช้ Rule-based สำรอง)',
    );
    if (msgKey) analyzedMessageMap.set(msgKey, fallback);
    return fallback;
  }

  // Request deduplication for identical in-flight calls
  if (inFlightByKey.has(cacheKey)) {
    const shared = await inFlightByKey.get(cacheKey)!;
    if (msgKey) analyzedMessageMap.set(msgKey, shared);
    return shared;
  }

  // Gentle client-side pacing
  const sinceLast = Date.now() - lastApiCallAtMs;
  if (sinceLast < MIN_REQUEST_INTERVAL_MS) {
    await new Promise((r) => setTimeout(r, MIN_REQUEST_INTERVAL_MS - sinceLast));
  }
  lastApiCallAtMs = Date.now();

  const requestPromise = (async (): Promise<HybridAnalysisResult> => {
    const controller = new AbortController();
    const timeoutId = globalThis.setTimeout(() => controller.abort(), 23_000);

    try {
      const response = await fetch(ANALYZE_RISK_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          messageText: redactedTarget.redactedText,
          direction,
          recentContext: redactedContext,
          ruleSignals: layer1.categories,
          redactionTypes: redactedTarget.redactedTypes,
        }),
      });

      const payload = (await response.json().catch(() => null)) as ServerAiResponse | null;

      if (!response.ok || !payload || payload.status !== 'ok' || !payload.result) {
        const errorCode = payload?.errorCode || `HTTP_${response.status}`;
        if (response.status === 429 || errorCode === 'QUOTA_EXCEEDED' || errorCode === 'RATE_LIMITED') {
          const waitMs = Math.min(Math.max(payload?.retryAfterMs || 60_000, 15_000), 180_000);
          aiCooldownUntilMs = Date.now() + waitMs;
        } else if (errorCode === 'MISSING_KEY') {
          aiCooldownUntilMs = Date.now() + 120_000;
        }

        const unavailable = buildRuleOnlyResult(
          layer1,
          'ai_unavailable',
          Date.now() - startMs,
          errorCode,
          payload?.message || 'AI Analysis Unavailable — ใช้ Rule-based Detection สำรอง',
        );
        if (msgKey) analyzedMessageMap.set(msgKey, unavailable);
        return unavailable;
      }

      const fused = fuseLayer1AndLayer2(
        layer1,
        payload.result,
        Boolean(payload.cached),
        Date.now() - startMs,
      );
      setCachedResult(cacheKey, fused);
      if (msgKey) analyzedMessageMap.set(msgKey, fused);
      return fused;
    } catch (err) {
      const isTimeout = err instanceof Error && err.name === 'AbortError';
      const unavailable = buildRuleOnlyResult(
        layer1,
        'ai_unavailable',
        Date.now() - startMs,
        isTimeout ? 'TIMEOUT' : 'NETWORK_ERROR',
        isTimeout
          ? 'AI Analysis Unavailable (หมดเวลาเชื่อมต่อ — ใช้ Rule-based สำรอง)'
          : 'AI Analysis Unavailable (ไม่สามารถเชื่อมต่อบริการวิเคราะห์ได้ — ใช้ Rule-based สำรอง)',
      );
      if (msgKey) analyzedMessageMap.set(msgKey, unavailable);
      return unavailable;
    } finally {
      globalThis.clearTimeout(timeoutId);
      inFlightByKey.delete(cacheKey);
    }
  })();

  inFlightByKey.set(cacheKey, requestPromise);
  return requestPromise;
}
