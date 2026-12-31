import { askOpenAI, streamOpenAI, type ChatTurn } from '@/lib/openai'
import { CircuitBreaker, CircuitOpenError, withRetry } from '@/lib/resilience'
import { logger } from '@/lib/logger'

export type { ChatTurn }

const TIMEOUT_MS = 30000

const openaiBreaker = new CircuitBreaker('openai', {
  failureThreshold: 5,
  resetTimeoutMs: 30_000,
})

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout>
  return Promise.race([
    promise.finally(() => clearTimeout(timer)),
    new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error(`${label} timeout`)), timeoutMs)
    }),
  ])
}

export async function askAI(
  prompt: string,
  systemPrompt: string,
  history?: ChatTurn[]
): Promise<{ answer: string; provider: 'openai' | 'none' }> {
  try {
    const answer = await openaiBreaker.execute(() =>
      withRetry(
        () => withTimeout(askOpenAI(prompt, systemPrompt, history), TIMEOUT_MS, 'OpenAI'),
        { maxAttempts: 2, baseDelayMs: 400, maxDelayMs: 2000 },
      ),
    )
    if (answer) return { answer, provider: 'openai' }
  } catch (error) {
    if (error instanceof CircuitOpenError) {
      logger.warn('OpenAI circuit breaker is open — failing fast')
    } else {
      logger.error('OpenAI request failed', {
        error: error instanceof Error ? error.message : String(error),
      })
    }
  }

  return {
    answer: 'Our AI assistant is temporarily unavailable. Please try again in a moment.',
    provider: 'none',
  }
}

export async function* streamAI(
  prompt: string,
  systemPrompt: string,
  history?: ChatTurn[]
): AsyncGenerator<string, void, unknown> {
  if (openaiBreaker.getState() === 'open') {
    throw new CircuitOpenError('openai')
  }
  yield* streamOpenAI(prompt, systemPrompt, history)
}
