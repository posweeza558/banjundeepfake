/**
 * Privacy-first PII & secret redaction utility shared by browser and server.
 * Ensures passwords, OTP codes, tokens, phone numbers, emails, ID numbers, and
 * bank account digits are masked before calling Gemini or storing cache keys.
 */

export interface RedactionResult {
  redactedText: string;
  redactionCount: number;
  redactedTypes: string[];
}

const SECRET_PATTERNS: Array<{ type: string; regex: RegExp; replacement: string }> = [
  // API keys and bearer tokens
  {
    type: 'token',
    regex: /\bAIza[0-9A-Za-z_\-]{20,}\b/g,
    replacement: '[REDACTED_TOKEN]',
  },
  {
    type: 'token',
    regex: /\bsk-[0-9A-Za-z_\-]{16,}\b/g,
    replacement: '[REDACTED_TOKEN]',
  },
  {
    type: 'token',
    regex: /\bgh[pousr]_[0-9A-Za-z]{20,}\b/g,
    replacement: '[REDACTED_TOKEN]',
  },
  {
    type: 'token',
    regex: /\bBearer\s+[0-9A-Za-z\-._~+/]+=*/gi,
    replacement: 'Bearer [REDACTED_TOKEN]',
  },
  // URL query tokens/secrets (keep origin + path for phishing inspection)
  {
    type: 'url_query',
    regex: /(https?:\/\/[^\s?#]+)\?([^\s#]+)/gi,
    replacement: '$1?[REDACTED_QUERY]',
  },
  // Explicit password values
  {
    type: 'password',
    regex: /(รหัสผ่าน|password|passcode)\s*(?:คือ|เป็น|:|=)\s*([^\s,]{3,64})/gi,
    replacement: '$1: [REDACTED_SECRET]',
  },
  // Explicit OTP / verification code numeric values (4-8 digits)
  {
    type: 'otp',
    regex: /((?:otp|โอทีพี|รหัส\s*pin|pin\s*code|verification\s*code|cvv|รหัส\s*6\s*หลัก)[^\d\n]{0,20})(\b\d{3,8}\b)/gi,
    replacement: '$1[REDACTED_OTP]',
  },
  // Thai 13-digit national ID
  {
    type: 'national_id',
    regex: /\b\d{1}[-\s]?\d{4}[-\s]?\d{5}[-\s]?\d{2}[-\s]?\d{1}\b/g,
    replacement: '[REDACTED_ID]',
  },
  // Credit card numbers (13-19 digits grouped or continuous)
  {
    type: 'card',
    regex: /\b(?:\d{4}[-\s]?){3}\d{1,4}\b/g,
    replacement: '[REDACTED_CARD]',
  },
  // Email addresses
  {
    type: 'email',
    regex: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
    replacement: '[REDACTED_EMAIL]',
  },
  // Bank account numbers (10-12 digits with optional dashes/spaces)
  {
    type: 'bank_account',
    regex: /\b\d{3}[-\s]?\d{1}[-\s]?\d{5}[-\s]?\d{1}\b/g,
    replacement: '[REDACTED_ACCOUNT]',
  },
  // Phone numbers (Thai 06/08/09/02 or international)
  {
    type: 'phone',
    regex: /(?:\+66[-\s]?|0)[2689]\d{1}[-\s]?\d{3}[-\s]?\d{3,4}\b/g,
    replacement: '[REDACTED_PHONE]',
  },
];

export function redactSensitiveText(input: string): RedactionResult {
  let output = input || '';
  let redactionCount = 0;
  const typesSet = new Set<string>();

  for (const rule of SECRET_PATTERNS) {
    rule.regex.lastIndex = 0;
    const matches = output.match(rule.regex);
    if (matches && matches.length > 0) {
      redactionCount += matches.length;
      typesSet.add(rule.type);
      output = output.replace(rule.regex, rule.replacement);
    }
  }

  return {
    redactedText: output,
    redactionCount,
    redactedTypes: Array.from(typesSet),
  };
}
