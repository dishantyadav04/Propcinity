import { askOpenAI, streamOpenAI, type ChatTurn } from '@/lib/openai'

export type { ChatTurn }

const TIMEOUT_MS = 30000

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
    const answer = await withTimeout(
      askOpenAI(prompt, systemPrompt, history),
      TIMEOUT_MS,
      'OpenAI'
    )
    if (answer) return { answer, provider: 'openai' }
  } catch (error) {
    console.error('OpenAI failed:', error instanceof Error ? error.message : error)
  }

  return {
    answer: 'Our AI assistant is temporarily unavailable. Please try again in a moment.',
    provider: 'none',
  }
}

export function streamAI(
  prompt: string,
  systemPrompt: string,
  history?: ChatTurn[]
): AsyncGenerator<string, void, unknown> {
  return streamOpenAI(prompt, systemPrompt, history)
}
