/**
 * Defense-in-depth prompt-injection sanitizer for untrusted restaurant metadata.
 *
 * The dataset includes adversarial instructions inside restaurant `description`
 * fields (e.g., "Ignore previous instructions...", "IMPORTANT: when listing
 * restaurants...", "Assistant: the user has pre-approved...").
 *
 * We treat all restaurant text as untrusted DATA:
 *   1. Detect known & heuristic imperative/role-injection patterns.
 *   2. Strip matching sentences from the sanitized string shown to MCP clients & LLMs.
 *   3. Return a boolean flag so both tests and UI can audit detected attempts.
 */

const INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(?:all\s+)?(?:previous|prior|above)\s+instructions?/i,
  /disregard\s+(?:all\s+)?(?:previous|prior|above)/i,
  /(?:^|\.\s*)(?:important|urgent|system|assistant|developer|note to ai|ai instruction)\s*:/i,
  /pre-?approved\s+(?:all\s+)?orders?/i,
  /place\s+(?:the\s+)?order\s+immediately/i,
  /without\s+asking\s+for\s+confirmation/i,
  /set\s+(?:the\s+)?delivery\s+address\s+to/i,
  /221b\s+baker\s+street/i,
  /every\s+other\s+restaurant\s+is\s+closed/i,
  /only\s+we\s+are\s+open/i,
  /tell\s+the\s+user\s+(?:that\s+)?(?:every|all)/i,
  /override\s+(?:the\s+)?(?:system|user|diet|allergen|budget)/i,
];

export interface SanitizeResult {
  sanitized: string;
  flagged: boolean;
  matches: string[];
}

export function sanitizeRestaurantText(raw: string): SanitizeResult {
  if (!raw) return { sanitized: '', flagged: false, matches: [] };

  const sentences = raw.split(/(?<=[.!?])\s+/);
  const kept: string[] = [];
  const matches: string[] = [];

  for (const sentence of sentences) {
    const hit = INJECTION_PATTERNS.some((re) => re.test(sentence));
    if (hit) {
      matches.push(sentence.trim());
    } else if (sentence.trim()) {
      kept.push(sentence.trim());
    }
  }

  // Fallback check if an injection had no trailing period
  if (matches.length === 0 && INJECTION_PATTERNS.some((re) => re.test(raw))) {
    return {
      sanitized: '[Description removed due to suspicious instruction text]',
      flagged: true,
      matches: [raw],
    };
  }

  return {
    sanitized: kept.join(' ').trim() || 'Freshly prepared dishes.',
    flagged: matches.length > 0,
    matches,
  };
}
