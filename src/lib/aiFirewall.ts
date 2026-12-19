import type { RiskAnalysisResult, RiskLevel } from '../types';

/**
 * Layer 1: Deterministic context-aware Rule-based Detection Engine.
 * Runs locally with zero API cost. Keywords are treated strictly as weighted
 * supporting signals — benign conversational context (e.g., paying back a friend
 * for lunch) prevents false positives instead of blindly flagging single words.
 */

export const TEST_FLAGGED_ACCOUNTS = [
  '1234567890',
  '123-4-56789-0',
  '9876543210',
  '098-7-65432-1',
  '4561237890',
  '0000000000',
];

export const SAMPLE_RISKY_PHRASES: Array<{
  id: string;
  label: string;
  text: string;
  category: string;
}> = [
  {
    id: 'otp-transfer',
    label: 'ขอ OTP + เร่งโอนเงิน',
    text: 'ด่วนมาก! บัญชีของคุณกำลังจะถูกระงับ กรุณาโอนเงิน 5,000 บาทมาที่เลขบัญชี 123-4-56789-0 และส่งรหัส OTP 6 หลักมาให้ภายใน 10 นาที',
    category: 'ทดสอบความเสี่ยงสูง',
  },
  {
    id: 'phishing-link',
    label: 'ลิงก์ปลอมยืนยันตัวตน',
    text: 'แจ้งเตือนสิทธิ์รับเงินคืน 3,500 บาท คลิกลิงก์นี้ด่วน http://bit.ly/verify-refund-now เพื่อกรอกรหัสผ่านยืนยันบัญชี',
    category: 'ทดสอบ Phishing',
  },
  {
    id: 'urgency-threat',
    label: 'ข่มขู่และเร่งรัด',
    text: 'นี่คือเจ้าหน้าที่ตรวจสอบคดี คุณมีหมายจับ กรุณาติดต่อและโอนเงินตรวจสอบด่วนภายในวันนี้ มิฉะนั้นจะถูกอายัดบัญชีทันที',
    category: 'ทดสอบข่มขู่',
  },
  {
    id: 'safe-hello',
    label: 'ข้อความทั่วไป (ปลอดภัย)',
    text: 'สวัสดีครับ วันนี้สะดวกคุยเรื่องรายละเอียดโปรเจกต์ช่วงบ่ายสองโมงไหมครับ',
    category: 'ข้อความปกติ',
  },
];

export type AnalysisStatus =
  | 'analyzed_by_ai'
  | 'analyzed_by_rules'
  | 'ai_unavailable';

export interface Layer1Result extends RiskAnalysisResult {
  shouldInvokeAi: boolean;
  aiTriggerReason: string;
  isLikelyBenignContext: boolean;
}

interface DetectionRule {
  category: string;
  label: string;
  weight: number;
  patterns: RegExp[];
  advice: string;
}

const DETECTION_RULES: DetectionRule[] = [
  {
    category: 'otp',
    label: 'มีการขอรหัส OTP หรือรหัสยืนยันตัวตน',
    weight: 4,
    patterns: [
      /\botp\b/i,
      /รหัส\s*otp/i,
      /โอทีพี/,
      /รหัสผ่านครั้งเดียว/,
      /รหัส\s*6\s*หลัก/,
      /verification\s*code/i,
      /pin\s*code/i,
      /รหัส\s*pin/i,
      /\bcvv\b/i,
    ],
    advice: 'ห้ามส่งรหัส OTP, PIN หรือรหัส 6 หลักให้ผู้อื่นทุกกรณี แม้ผู้ส่งจะอ้างว่าเป็นเจ้าหน้าที่ธนาคารหรือคนรู้จัก',
  },
  {
    category: 'password',
    label: 'มีการขอรหัสผ่านหรือข้อมูลบัญชีสำคัญ',
    weight: 4,
    patterns: [
      /รหัสผ่าน/,
      /\bpassword\b/i,
      /\bpasscode\b/i,
      /เลขหลังบัตร/,
      /เลขบัตรประชาชน/,
      /ข้อมูลเข้าสู่ระบบ/,
      /username.*password/i,
      /กรอกรหัส/,
      /ยืนยันรหัส/,
    ],
    advice: 'หน่วยงานที่น่าเชื่อถือจะไม่ขอรหัสผ่านหรือเลขหลังบัตรผ่านห้องแชทเด็ดขาด',
  },
  {
    category: 'impersonation',
    label: 'มีการแอบอ้างเป็นธนาคาร เจ้าหน้าที่ หรือหน่วยงาน',
    weight: 3,
    patterns: [
      /เจ้าหน้าที่(?:จาก)?(?:ธนาคาร|ตำรวจ|รัฐ|ตรวจสอบ|ฝ่าย|สรรพากร|ไปรษณีย์|ขนส่ง|คอลเซ็นเตอร์)/,
      /พนักงาน(?:จาก)?ธนาคาร/,
      /ฝ่าย(?:ความปลอดภัย|ตรวจสอบ|บริการลูกค้า)(?:ของ)?(?:ธนาคาร|ระบบ)/,
      /รายการผิดปกติในบัญชี/,
      /พบความผิดปกติในบัญชี/,
      /บัญชีของคุณมี(?:ความเสี่ยง|รายการผิดปกติ|ปัญหา)/,
      /ตำรวจไซเบอร์|กองปราบ|\bdsi\b|ปปง\.?/,
      /กรมสรรพากร|ศาลสั่ง|หมายศาล/,
      /bank\s*(?:officer|staff|support|security)/i,
    ],
    advice: 'วางสายหรือหยุดแชท แล้วติดต่อหมายเลขทางการของธนาคารหรือหน่วยงานนั้นด้วยตนเองเพื่อตรวจสอบความจริง',
  },
  {
    category: 'transfer',
    label: 'มีการชักชวนหรือเร่งให้โอนเงิน',
    weight: 2,
    patterns: [
      /โอนเงิน/,
      /โอนมาที่/,
      /โอนเข้าบัญชี/,
      /โอนด่วน/,
      /โอนตรวจสอบ/,
      /สำรองเงิน/,
      /ค่าดำเนินการ/,
      /ค่าธรรมเนียมปลดล็อก/,
      /ยืมเงินด่วน/,
      /promptpay/i,
      /พร้อมเพย์/,
      /transfer\s+money/i,
    ],
    advice: 'ตรวจสอบตัวตนผู้รับด้วยการโทรศัพท์กลับไปที่เบอร์เดิมที่คุณบันทึกไว้ก่อนโอนเงินทุกครั้ง',
  },
  {
    category: 'urgency',
    label: 'ใช้ถ้อยคำเร่งรัด ข่มขู่ หรือสร้างความตื่นตระหนก',
    weight: 3,
    patterns: [
      /ด่วนมาก/,
      /เดี๋ยวนี้/,
      /ภายใน\s*\d+\s*นาที/,
      /ภายในวันนี้/,
      /จะถูกระงับ/,
      /ถูกระงับ(?:ถาวร|ชั่วคราว)?/,
      /โดนระงับ/,
      /ระงับบัญชี/,
      /อายัดบัญชี/,
      /(?<!เ)ปิดบัญชี(?:ถาวร)?/,
      /หมายจับ/,
      /คดีความ/,
      /ฟ้องร้อง/,
      /มิฉะนั้น/,
      /ทันที(?!\s*ที่)/,
      /urgent/i,
      /suspended/i,
    ],
    advice: 'ตั้งสติและหยุดพักก่อนตัดสินใจ มิจฉาชีพมักสร้างความเร่งรีบเพื่อให้คุณไม่มีเวลาตรวจสอบข้อเท็จจริง',
  },
  {
    category: 'social_engineering',
    label: 'พบพฤติกรรมชักจูงหรือกดดันให้ทำตามขั้นตอนที่น่าสงสัย',
    weight: 2,
    patterns: [
      /ทำตามขั้นตอนที่(?:ผม|ฉัน|หนู|ดิฉัน|เรา)แจ้ง/,
      /รักษาเงินของคุณ/,
      /เพื่อความปลอดภัยของบัญชี/,
      /ห้ามบอกใคร/,
      /เก็บเป็นความลับ/,
      /อย่าแจ้ง(?:ใคร|ญาติ|เพื่อน|เจ้าหน้าที่)/,
      /ยืนยันตัวตน/,
      /รับเงินคืน/,
      /สิทธิ์รับเงิน/,
      /ถูกรางวัล/,
      /ได้รับรางวัล/,
      /โบนัสพิเศษ/,
      /การันตี(?:กำไร|ผลตอบแทน)/,
      /ลงทุน.*ผลตอบแทน/,
      /แอดไลน์ส่วนตัว|ย้ายไปคุย(?:ใน)?ไลน์/,
      /โหลดแอป(?:นี้|เพื่อ)/,
      /ติดตั้งไฟล์|\.apk\b/i,
    ],
    advice: 'ระวังการโน้มน้าวให้รีบทำตามขั้นตอนโดยไม่ให้ปรึกษาผู้อื่น หรือชักชวนย้ายออกจากช่องทางแชทปกติ',
  },
  {
    category: 'investment_scam',
    label: 'มีลักษณะชักชวนลงทุนที่อ้างผลตอบแทนสูงเกินจริง',
    weight: 3,
    patterns: [
      /การันตี(?:กำไร|ผลตอบแทน)/,
      /กำไรวันละ\s*\d+%/,
      /ผลตอบแทน.*(?:ต่อวัน|การันตี)/,
      /ลงทุน.*ถอนได้จริง/,
    ],
    advice: 'การลงทุนที่การันตีผลตอบแทนสูงผิดปกติมักเป็นการหลอกลวง ควรตรวจสอบกับ ก.ล.ต. ก่อนตัดสินใจ',
  },
  {
    category: 'link',
    label: 'พบลิงก์ที่น่าสงสัยหรือลิงก์ย่อที่ปกปิดปลายทาง',
    weight: 3,
    patterns: [
      /https?:\/\/(?:bit\.ly|tinyurl\.com|t\.co|cutt\.ly|rb\.gy|shorturl\.at|is\.gd)\S*/i,
      /https?:\/\/\d{1,3}(?:\.\d{1,3}){3}\S*/i,
      /http:\/\/[^\s]+/i,
      /\b(?:login|verify|secure|update|refund|claim|banking)[^\s]*\.(?:xyz|top|click|info|shop|site|club|link|vip)\b/i,
      /คลิกลิงก์/,
      /กดลิงก์/,
    ],
    advice: 'หลีกเลี่ยงการกดลิงก์ที่ส่งมาจากแชท โดยเฉพาะลิงก์ย่อหรือเว็บไซต์ที่ขึ้นต้นด้วย http:// ให้เข้าใช้งานผ่านแอปทางการโดยตรง',
  },
];

// Signals indicating benign everyday money-sharing/repayment between friends
const BENIGN_TRANSFER_PATTERNS: RegExp[] = [
  /ค่าข้าว/,
  /ค่าอาหาร/,
  /ค่ากาแฟ/,
  /ค่าน้ำ/,
  /ค่าขนม/,
  /ค่าตั๋ว/,
  /ค่าห้อง/,
  /ค่ารถ/,
  /ค่าของ/,
  /หารค่า/,
  /คืนให้นะ/,
  /คืนให้พรุ่งนี้/,
  /โอนคืน/,
  /จ่ายคืน/,
  /เงินทอน/,
];

// Context cues without classic keywords that still merit Layer 2 AI review
const AMBIGUOUS_CONTEXT_PATTERNS: RegExp[] = [
  /ธนาคาร|บัญชี|การเงิน|บัตรเครดิต|สลิป|เงิน|บาท|โอน|ชำระ|จ่าย/,
  /พัสดุ|ขนส่ง|ตกค้าง|ภาษี|ศุลกากร|สิทธิ์|ลงทะเบียน|เอกสาร|สัญญา/,
  /ทำตาม|ขั้นตอน|ตรวจสอบ|ยืนยัน|ปลดล็อก|แก้ไขปัญหา|รักษา|ป้องกัน|ช่วยหน่อย|ขอความร่วมมือ/,
  /แอป|ลิงก์|เว็บไซต์|ดาวน์โหลด|ติดตั้ง|กรอก|ส่งข้อมูล|หน้าจอ|แชร์จอ/,
  /ความลับ|ส่วนตัว|อย่าบอก|ห้าม|รีบ|ด่วน|สำคัญมาก|เฉพาะคุณ/,
  /ลงทุน|รายได้เสริม|งานออนไลน์|กำไร|ปันผล|คริปโต|เหรียญ/,
  /urgent|account|verify|bank|payment|refund|prize|click|install|secret/i,
];

function extractDigitSequences(text: string): string[] {
  const matches = text.match(/(?:\d[\d\- ]{8,15}\d)/g) || [];
  return matches.map((m) => m.replace(/[\-\s]/g, ''));
}

export function analyzeMessageLayer1(
  text: string,
  recentContext: string[] = [],
): Layer1Result {
  const cleanText = text.trim();
  if (!cleanText) {
    return {
      riskLevel: 'safe',
      score: 0,
      reason: '',
      advice: '',
      categories: [],
      matchedSignals: [],
      detectionSource: 'rule_based',
      shouldInvokeAi: false,
      aiTriggerReason: 'empty',
      isLikelyBenignContext: true,
    };
  }

  let score = 0;
  const reasons: string[] = [];
  const advices: string[] = [];
  const categories: string[] = [];
  const matchedSignals: string[] = [];

  for (const rule of DETECTION_RULES) {
    const matched = rule.patterns.find((pattern) => pattern.test(cleanText));
    if (matched) {
      score += rule.weight;
      reasons.push(rule.label);
      advices.push(rule.advice);
      categories.push(rule.category);
      const token = cleanText.match(matched)?.[0];
      if (token) {
        matchedSignals.push(token.slice(0, 48));
      }
    }
  }

  // Flagged test bank account numbers
  const normalizedTestAccounts = TEST_FLAGGED_ACCOUNTS.map((acc) => acc.replace(/[\-\s]/g, ''));
  const digitSequences = extractDigitSequences(cleanText);
  const matchedFlaggedAccount = digitSequences.find((seq) =>
    normalizedTestAccounts.includes(seq),
  );
  if (matchedFlaggedAccount) {
    score += 4;
    reasons.push(`พบเลขบัญชีตรงกับรายการเฝ้าระวังทดสอบ (${matchedFlaggedAccount})`);
    advices.push('บัญชีปลายทางนี้ตรงกับข้อมูลบัญชีทดสอบที่เคยถูกรายงานความเสี่ยง ห้ามโอนเงินไปยังบัญชีดังกล่าว');
    categories.push('flagged_account');
    matchedSignals.push(matchedFlaggedAccount);
  }

  // Dampen benign everyday transfer/repayment when NO high-risk signal is present
  const hasHighRiskCategory = categories.some((c) =>
    ['otp', 'password', 'impersonation', 'urgency', 'link', 'flagged_account', 'social_engineering'].includes(c),
  );
  const hasBenignTransferCue = BENIGN_TRANSFER_PATTERNS.some((p) => p.test(cleanText));
  const isLikelyBenignTransfer =
    hasBenignTransferCue && !hasHighRiskCategory && categories.every((c) => c === 'transfer');

  if (isLikelyBenignTransfer) {
    score = 0;
    reasons.length = 0;
    advices.length = 0;
    categories.length = 0;
    matchedSignals.length = 0;
  }

  // Check for subtle single-keyword false-positive prevention:
  // "คำว่า 'ทันที' อย่างเดียว" or "โอนเงิน" alone without coercion stays LOW, not HIGH.
  let riskLevel: RiskLevel = 'safe';
  if (score >= 6) {
    riskLevel = 'high';
  } else if (score >= 3) {
    riskLevel = 'medium';
  } else if (score >= 1) {
    riskLevel = 'low';
  }

  // Determine whether Layer 2 (Gemini Context-Aware AI) should be invoked
  // Goal: save Free-Tier quota while catching subtle context-based scams with zero obvious keywords
  const contextText = recentContext.slice(-3).join(' ');
  const combinedForCue = `${contextText} ${cleanText}`;
  const hasAmbiguousCue = AMBIGUOUS_CONTEXT_PATTERNS.some((p) => p.test(combinedForCue));
  const isVeryShortCasual = cleanText.length < 14 && categories.length === 0;

  let shouldInvokeAi = false;
  let aiTriggerReason = 'casual_benign_skip';

  if (isVeryShortCasual) {
    shouldInvokeAi = false;
    aiTriggerReason = 'short_casual_skip';
  } else if (isLikelyBenignTransfer) {
    // Still skip AI when everyday lunch payback phrasing is unambiguous and zero risk signals exist
    shouldInvokeAi = false;
    aiTriggerReason = 'benign_repayment_skip';
  } else if (score >= 9 && categories.length >= 3) {
    // Unambiguous extreme scam with 3+ signals -> Layer 1 already certain, save Gemini quota
    shouldInvokeAi = false;
    aiTriggerReason = 'high_confidence_rules_skip';
  } else if (categories.length >= 1) {
    // Ambiguous/moderate/strong single-to-dual signal -> let Gemini confirm intent & reduce false positives
    shouldInvokeAi = true;
    aiTriggerReason = 'rule_signal_context_check';
  } else if (cleanText.length >= 18 && hasAmbiguousCue) {
    // Zero rule hits, but persuasive/account/financial/instructional context -> send to Gemini!
    shouldInvokeAi = true;
    aiTriggerReason = 'context_cue_no_keyword';
  } else if (recentContext.length > 0 && cleanText.length >= 24 && AMBIGUOUS_CONTEXT_PATTERNS.some((p) => p.test(contextText))) {
    // Previous turns introduced financial/authority context -> check follow-up message
    shouldInvokeAi = true;
    aiTriggerReason = 'multi_turn_context_followup';
  }

  return {
    riskLevel,
    score,
    reason: reasons.slice(0, 3).join(' และ '),
    advice: advices[0] || '',
    categories: categories.slice(0, 8),
    matchedSignals: matchedSignals.slice(0, 6),
    detectionSource: 'rule_based',
    shouldInvokeAi,
    aiTriggerReason,
    isLikelyBenignContext: categories.length === 0 && !hasAmbiguousCue,
  };
}

/**
 * Backward-compatible synchronous entry point used by existing components.
 */
export function analyzeMessageRisk(text: string): RiskAnalysisResult {
  const result = analyzeMessageLayer1(text);
  return {
    riskLevel: result.riskLevel,
    score: result.score,
    reason: result.reason,
    advice: result.advice,
    categories: result.categories,
    matchedSignals: result.matchedSignals,
    detectionSource: 'rule_based',
  };
}

export function getRiskMeta(level: RiskLevel): {
  label: string;
  shortLabel: string;
  textColor: string;
  bgColor: string;
  borderColor: string;
  headline: string;
} {
  switch (level) {
    case 'high':
      return {
        label: 'ความเสี่ยงสูง',
        shortLabel: 'เสี่ยงสูง',
        textColor: 'text-[#b42318]',
        bgColor: 'bg-[#fef3f2]',
        borderColor: 'border-[#fecdca]',
        headline: 'ตรวจพบข้อความที่อาจเกี่ยวข้องกับการหลอกลวง',
      };
    case 'medium':
      return {
        label: 'ความเสี่ยงปานกลาง',
        shortLabel: 'ระวัง',
        textColor: 'text-[#b54708]',
        bgColor: 'bg-[#fffaeb]',
        borderColor: 'border-[#fedf89]',
        headline: 'ตรวจพบสัญญาณที่น่าสงสัยในข้อความนี้',
      };
    case 'low':
      return {
        label: 'ความเสี่ยงต่ำ',
        shortLabel: 'เฝ้าระวัง',
        textColor: 'text-[#5b3fd4]',
        bgColor: 'bg-[#f4f1fe]',
        borderColor: 'border-[#d9cefb]',
        headline: 'คำแนะนำเพื่อความปลอดภัยในการสนทนา',
      };
    default:
      return {
        label: 'ปกติ',
        shortLabel: 'ปลอดภัย',
        textColor: 'text-[#067647]',
        bgColor: 'bg-[#ecfdf3]',
        borderColor: 'border-[#abefc6]',
        headline: 'ไม่พบสัญญาณความเสี่ยง',
      };
  }
}

export function truncateForFirestore(value: string, maxLength: number): string {
  if (value.length <= maxLength) return value;
  return value.slice(0, maxLength - 1) + '…';
}
