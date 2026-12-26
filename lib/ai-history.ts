export interface BasicChatTurn {
  role: 'user' | 'assistant'
  content: string
}

const REFUSAL_PATTERNS = [
  /^i can only help with pune real estate questions\.?$/i,
  /^i can only help with questions about this specific property\.?$/i,
]

/**
 * Returns true if an assistant response is one of Propcinity's canned
 * off-topic / security refusal messages.
 */
export function isRefusalAnswer(content: string | null | undefined): boolean {
  if (!content) return false
  const normalized = content.trim()
  return REFUSAL_PATTERNS.some((pattern) => pattern.test(normalized))
}

/**
 * Removes refused assistant replies AND the user message immediately preceding
 * each refusal so an earlier off-topic or security probe never poisons future
 * legitimate real-estate turns via few-shot history repetition.
 */
export function sanitizeChatHistory<T extends BasicChatTurn>(
  history: T[] | undefined,
  maxMessages = 6,
): T[] {
  if (!Array.isArray(history) || history.length === 0) return []

  const cleaned: T[] = []
  for (const turn of history) {
    if (!turn || (turn.role !== 'user' && turn.role !== 'assistant')) continue
    const trimmed = turn.content.trim()
    if (!trimmed) continue

    if (turn.role === 'assistant' && isRefusalAnswer(trimmed)) {
      if (cleaned.length > 0 && cleaned[cleaned.length - 1].role === 'user') {
        cleaned.pop()
      }
      continue
    }

    cleaned.push({
      ...turn,
      content: trimmed.slice(0, 1200),
    })
  }

  return cleaned.slice(-maxMessages)
}

const SEARCH_STOP_WORDS = new Set([
  'a', 'an', 'and', 'any', 'are', 'about', 'all', 'also', 'at', 'be', 'best',
  'bhk', 'budget', 'buy', 'buying', 'can', 'check', 'compare', 'cost', 'crore',
  'cr', 'detail', 'details', 'do', 'does', 'emi', 'explain', 'find', 'flat',
  'flats', 'for', 'from', 'give', 'good', 'have', 'help', 'home', 'homes',
  'how', 'i', 'in', 'info', 'information', 'is', 'it', 'its', 'know', 'lakh',
  'lakhs', 'list', 'loan', 'location', 'maharera', 'me', 'more', 'much', 'my',
  'near', 'of', 'on', 'or', 'please', 'possession', 'price', 'prices', 'pricing',
  'project', 'projects', 'property', 'properties', 'pune', 'real', 'estate',
  'recommend', 'registration', 'rera', 'review', 'reviews', 'safe', 'should',
  'show', 'status', 'tell', 'than', 'that', 'the', 'their', 'there', 'these',
  'this', 'to', 'top', 'under', 'vs', 'want', 'what', 'which', 'with', 'worth',
  'you', 'your',
])

/**
 * Extracts clean project/builder lookup terms (bigrams + single tokens) from a
 * natural-language question like "VTP volare tell me about its rera details"
 * -> ["vtp volare", "volare", "vtp"].
 */
export function extractProjectSearchTerms(question: string): string[] {
  const sanitized = question
    .toLowerCase()
    .replace(/[%_\\,()*.:"'`?!;/[\]{}]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  if (!sanitized) return []

  const tokens = sanitized
    .split(' ')
    .filter((token) => token.length >= 3 && !SEARCH_STOP_WORDS.has(token) && !/^\d+$/.test(token))

  const terms: string[] = []
  const seen = new Set<string>()
  const push = (term: string) => {
    const t = term.trim().slice(0, 60)
    if (t.length >= 3 && !seen.has(t)) {
      seen.add(t)
      terms.push(t)
    }
  }

  // Prefer adjacent two-word project/builder names first (e.g. "vtp volare", "godrej greenfront")
  for (let i = 0; i < tokens.length - 1; i++) {
    push(`${tokens[i]} ${tokens[i + 1]}`)
  }
  // Then individual distinctive tokens (longer tokens first)
  for (const token of [...tokens].sort((a, b) => b.length - a.length)) {
    push(token)
  }

  return terms.slice(0, 5)
}

/**
 * Merges server-persisted chat turns with locally cached turns so client-only
 * enrichments (like referencedProjects cards and followUps) are preserved
 * instead of erased when the page syncs with GET /api/ai/ask.
 */
export function mergeServerMessages<
  T extends BasicChatTurn & { referencedProjects?: unknown; followUps?: unknown }
>(serverMsgs: T[], localMsgs: T[]): T[] {
  if (!serverMsgs.length) return localMsgs

  const localEnrichments = new Map<string, { referencedProjects?: unknown; followUps?: unknown }>()
  for (const msg of localMsgs) {
    if (msg.role === 'assistant' && (msg.referencedProjects || msg.followUps)) {
      localEnrichments.set(msg.content.trim(), {
        referencedProjects: msg.referencedProjects,
        followUps: msg.followUps,
      })
    }
  }

  return serverMsgs.map((msg) => {
    if (msg.role !== 'assistant') return msg
    const extra = localEnrichments.get(msg.content.trim())
    if (!extra) return msg
    return {
      ...msg,
      referencedProjects: msg.referencedProjects ?? extra.referencedProjects,
      followUps: msg.followUps ?? extra.followUps,
    }
  })
}
