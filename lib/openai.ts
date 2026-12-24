import OpenAI from 'openai'

export interface ChatTurn {
  role: 'user' | 'assistant'
  content: string
}

function getClient() {
  const apiKey = process.env.OPENAI_API_KEY
  if (!apiKey) {
    throw new Error('OPENAI_API_KEY is not configured')
  }

  return new OpenAI({ apiKey })
}

function buildMessages(
  prompt: string,
  systemPrompt: string,
  history?: ChatTurn[]
): OpenAI.Chat.ChatCompletionMessageParam[] {
  const safeHistory = (history ?? [])
    .slice(-6)
    .filter((m) => (m.role === 'user' || m.role === 'assistant') && m.content.trim().length > 0)
    .map((m) => ({
      role: m.role,
      content: m.content.trim().slice(0, 1200),
    }))

  return [
    { role: 'system', content: systemPrompt },
    ...safeHistory,
    { role: 'user', content: prompt },
  ]
}

export async function askOpenAI(
  prompt: string,
  systemPrompt: string,
  history?: ChatTurn[]
): Promise<string> {
  const response = await getClient().chat.completions.create({
    model: 'gpt-4o',
    temperature: 0.3,
    max_tokens: 650,
    messages: buildMessages(prompt, systemPrompt, history),
  })

  return response.choices[0]?.message?.content || ''
}

export async function* streamOpenAI(
  prompt: string,
  systemPrompt: string,
  history?: ChatTurn[]
): AsyncGenerator<string, void, unknown> {
  const stream = await getClient().chat.completions.create({
    model: 'gpt-4o',
    temperature: 0.3,
    max_tokens: 650,
    stream: true,
    messages: buildMessages(prompt, systemPrompt, history),
  })

  for await (const chunk of stream) {
    const delta = chunk.choices[0]?.delta?.content
    if (delta) yield delta
  }
}
