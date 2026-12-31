// app/api/ai/ask/route.ts
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { askAI, streamAI, type ChatTurn } from '@/lib/ai-fallback'
import { buildSystemPrompt, buildGeneralSystemPrompt } from '@/lib/prompts'
import { getProjectsByIds, getProjectsByLocation, getProjectsForIntent } from '@/services/projects'
import { generateEmbedding } from '@/services/recommendations'
import { getChatCache, setChatCache, makeCacheKey } from '@/lib/chat-cache'
import { createServerSupabaseClient } from '@/lib/supabase-server'
import { aiAskLimiter, getClientIp, checkRateLimit } from '@/lib/rate-limit'
import { getRedis } from '@/lib/redis'
import {
  extractProjectSearchTerms,
  isRefusalAnswer,
  sanitizeChatHistory,
} from '@/lib/ai-history'
import type { Project } from '@/types/project'
import type { ReferencedProjectCard } from '@/lib/ai-types'
import { logger } from '@/lib/logger'

const schema = z.object({
  question: z.string().trim().min(1).max(500),
  projectId: z.string().uuid().optional(),
  compareProjectIds: z.array(z.string().uuid()).max(5).optional(),
  shortlistProjectIds: z.array(z.string().uuid()).max(6).optional(),
  stream: z.boolean().optional(),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().trim().min(1).max(1200),
      })
    )
    .max(6)
    .optional(),
  userContext: z.object({
    location: z.string().max(200).optional(),
    budget: z.number().min(0).max(1000000000).optional(),
    bhk: z.string().max(50).optional(),
  }).optional(),
})

const DAILY_LIMIT = Number(process.env.AI_DAILY_LIMIT ?? 10)

const LOCATION_KEYWORDS = [
  'hinjewadi', 'kharadi', 'wakad', 'bavdhan', 'baner', 'pimple nilakh',
  'punawale', 'tathawade', 'mahalunge', 'sus', 'balewadi', 'aundh',
  'kothrud', 'deccan', 'swargate', 'katraj', 'undri', 'bibwewadi',
  'hadapsar', 'viman nagar', 'kalyani nagar', 'yewalewadi', 'wagholi',
  'dhayari', 'fursungi', 'talegaon', 'chakan', 'moshi', 'alandi',
  'sangamwadi', 'shivaji nagar', 'koregaon park', 'camp', 'sinhagad road',
  'narhe', 'ambegaon', 'ravet', 'akurdi', 'nigdi', 'pradhikaran',
  'bhosari', 'chikhali', 'dighi', 'charholi', 'manjri', 'handewadi',
]

const hasWord = (text: string, word: string) =>
  new RegExp(`(^|[^a-z])${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z]|$)`, 'i').test(text)

function formatProjectsForPrompt(projects: Project[]): string {
  return projects.map(p => {
    const prices = p.unitConfigs?.map(u => u.price).filter(Boolean) || []
    const priceRange = prices.length
      ? `Rs.${Math.round(Math.min(...prices) / 100000)}L - Rs.${Math.round(Math.max(...prices) / 100000)}L`
      : 'Price on request'
    const unitTypes = p.unitConfigs?.map(u => u.type).join(', ') || 'N/A'
    const reraDetail = p.reraId
      ? `${p.reraStatus || 'registered'} (ID: ${p.reraId})`
      : (p.reraStatus || 'not listed')
    const progress = typeof p.constructionPercent === 'number'
      ? `, Construction: ${p.constructionPercent}%`
      : ''
    const litigation = p.litigation ? ', Litigation: flagged' : ''
    return `- ${p.name} (${p.location}): ${priceRange}, ${unitTypes}, RERA: ${reraDetail}${progress}${litigation}, Possession: ${p.possessionDate || 'TBA'}, Builder: ${p.builderName}, Pros: ${(p.pros || []).slice(0, 2).join('; ')}, Cons: ${(p.cons || []).slice(0, 1).join('; ')}`
  }).join('\n')
}

function toReferencedCard(p: Project): ReferencedProjectCard {
  const prices = (p.unitConfigs ?? []).map(u => u.price).filter((n): n is number => typeof n === 'number' && n > 0)
  const bhkTypes = Array.from(
    new Set(
      (p.unitConfigs ?? [])
        .map(u => (u.type || '').match(/(\d+(?:\.\d+)?\s*BHK)/i)?.[1]?.replace(/\s+/, ' ') || u.type)
        .filter(Boolean)
    )
  )
  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    location: p.location,
    city: p.city,
    minPrice: prices.length ? Math.min(...prices) : null,
    maxPrice: prices.length ? Math.max(...prices) : null,
    bhkSummary: bhkTypes.slice(0, 3).join(', ') || 'Multiple configs',
    reraStatus: p.reraStatus ?? null,
    possessionDate: p.possessionDate ?? null,
    litigation: Boolean(p.litigation),
    builderName: p.builderName,
  }
}

function selectReferencedProjects(candidates: Project[], answer: string): ReferencedProjectCard[] {
  if (!candidates.length || isRefusalAnswer(answer)) return []
  const lowerAnswer = answer.toLowerCase()
  const mentioned = candidates.filter(p => p.name && lowerAnswer.includes(p.name.toLowerCase()))
  const chosen = mentioned.length > 0 ? mentioned : candidates.slice(0, 3)
  return chosen.slice(0, 4).map(toReferencedCard)
}

function buildFollowUps(question: string, referenced: ReferencedProjectCard[], answer?: string): string[] {
  if (isRefusalAnswer(answer)) return []
  const followUps: string[] = []
  if (referenced.length >= 2) {
    followUps.push(`Compare ${referenced[0].name} vs ${referenced[1].name} on pros, cons & possession`)
  }
  if (referenced.length >= 1) {
    followUps.push(`What RERA or builder risks should I verify for ${referenced[0].name}?`)
  }
  if (!/emi|loan|stamp|gst|cost/i.test(question)) {
    followUps.push('Estimate all-in cost (GST, stamp duty & EMI) for these options')
  } else {
    followUps.push('Compare MahaRERA possession dates and litigation status across these options')
  }
  return followUps.slice(0, 3)
}

const quotaKey = (userId: string) => `ai_chats:${userId}:${new Date().toISOString().slice(0, 10)}`

async function getUserChatCount(userId: string): Promise<number> {
  try {
    const redis = getRedis()
    if (!redis) {
      if (process.env.NODE_ENV === 'production') throw new Error('Quota store unavailable')
      return 0
    }
    const count = await redis.get<number>(quotaKey(userId))
    return count ?? 0
  } catch (err) {
    logger.error('[ai/ask] Redis get count failed:', { detail: err })
    throw err
  }
}

/** Atomically takes one slot. Returns ok=false (and gives the slot back) when over the limit. */
async function reserveChat(userId: string): Promise<{ ok: boolean; count: number }> {
  const redis = getRedis()
  if (!redis) {
    if (process.env.NODE_ENV === 'production') throw new Error('Quota store unavailable')
    return { ok: true, count: 1 }
  }
  const key = quotaKey(userId)
  const count = await redis.incr(key)
  await redis.expire(key, 25 * 60 * 60)
  if (count > DAILY_LIMIT) {
    await redis.decr(key)
    return { ok: false, count: DAILY_LIMIT }
  }
  return { ok: true, count }
}

async function releaseChat(userId: string): Promise<void> {
  try {
    const redis = getRedis()
    if (redis) await redis.decr(quotaKey(userId))
  } catch (err) {
    logger.error('[ai/ask] quota release failed:', { detail: err })
  }
}

export async function POST(request: NextRequest) {
  let reservedUserId: string | null = null
  let committed = false
  try {
    if (process.env.NODE_ENV === 'production' && !process.env.UPSTASH_REDIS_REST_URL) {
      logger.error('[SECURITY] UPSTASH_REDIS_REST_URL is not set in production. Rate limiting is DISABLED.')
    }

    const ip = getClientIp(request)
    let rateResult: { limited: boolean; retryAfter?: number }
    try {
      rateResult = await checkRateLimit(aiAskLimiter, ip)
    } catch (err) {
      logger.error('[api/ai/ask] Rate limit check failed:', { detail: err })
      if (process.env.NODE_ENV === 'production') {
        return NextResponse.json(
          { error: 'Service temporarily unavailable. Please try again shortly.' },
          { status: 503 }
        )
      }
      rateResult = { limited: false }
    }
    if (rateResult.limited) {
      return NextResponse.json(
        { error: 'Too many requests.', retryAfter: rateResult.retryAfter },
        { status: 429 }
      )
    }

    const body = await request.json().catch(() => null)
    const parsed = schema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid request' }, { status: 400 })
    }

    const {
      question,
      projectId,
      compareProjectIds,
      shortlistProjectIds,
      userContext,
      history,
      stream: wantsStream,
    } = parsed.data

    const supabase = await createServerSupabaseClient()
    if (!supabase) {
      return NextResponse.json({ error: 'Service unavailable' }, { status: 503 })
    }

    let user: { id: string } | null = null
    try {
      const { data: { user: authUser } } = await supabase.auth.getUser()
      user = authUser
    } catch (err) {
      logger.error('[api/ai/ask] Auth check failed:', { detail: err })
      return NextResponse.json({ error: 'Authentication check failed' }, { status: 401 })
    }
    if (!user) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 })
    }

    const reservation = await reserveChat(user.id)
    if (!reservation.ok) {
      return NextResponse.json(
        {
          error: `You've reached your ${DAILY_LIMIT} daily chat limit. Try again tomorrow.`,
          code: 'daily_limit',
          remainingToday: 0,
          dailyLimit: DAILY_LIMIT,
        },
        { status: 429 }
      )
    }
    reservedUserId = user.id

    const isGeneralChat = !projectId || projectId === '00000000-0000-0000-0000-000000000000'
    const cleanHistory = sanitizeChatHistory(history, 6)
    const hasHistory = cleanHistory.length > 0
    const cacheKey = makeCacheKey(
      question,
      isGeneralChat ? 'general' : projectId!,
      user.id,
      { userContext, compareProjectIds, shortlistProjectIds }
    )

    // Only use response cache for standalone first-turn questions without multi-turn history
    if (!hasHistory && !wantsStream) {
      const cached = await getChatCache(cacheKey)
      if (cached && !isRefusalAnswer(cached.answer)) {
        committed = true
        const { error: historyError } = await supabase.from('ai_chat_messages').insert([
          { user_id: user.id, role: 'user', content: question },
          { user_id: user.id, role: 'assistant', content: cached.answer },
        ])
        if (historyError) {
          logger.error('[ai_chat_messages] cached insert failed:', { detail: historyError })
        }
        return NextResponse.json({
          answer: cached.answer,
          provider: cached.provider,
          cached: true,
          remainingToday: Math.max(0, DAILY_LIMIT - reservation.count),
          dailyLimit: DAILY_LIMIT,
        })
      }
    }

    let systemPrompt: string
    let candidateProjects: Project[] = []

    if (isGeneralChat) {
      const questionLower = question.toLowerCase()
      const searchPromises: Promise<Project[]>[] = []

      // 0. Direct tokenized ILIKE search on project name + location (highest priority when user names a project)
      const searchTerms = extractProjectSearchTerms(question)
      if (searchTerms.length > 0) {
        searchPromises.push(
          (async () => {
            try {
              const clauses = searchTerms.flatMap((term) => [
                `name.ilike.%${term}%`,
                `location.ilike.%${term}%`,
              ])
              const { data } = await supabase
                .from('projects_public')
                .select('id')
                .eq('is_published', true)
                .or(clauses.join(','))
                .limit(8)
              if (!data?.length) return []
              return getProjectsByIds(data.map((d: { id: string }) => d.id))
            } catch {
              return []
            }
          })()
        )
      }

      // 1. Include user's shortlisted projects when provided so AI can reason over their picks
      if (shortlistProjectIds && shortlistProjectIds.length > 0) {
        searchPromises.push(getProjectsByIds(shortlistProjectIds))
      }

      // 2. Location keyword search
      const matchedKeyword = LOCATION_KEYWORDS.find(kw => hasWord(questionLower, kw))
      if (matchedKeyword) {
        searchPromises.push(getProjectsByLocation(matchedKeyword))
      }

      // 3. Intent-based search from user onboarding/brief
      if (userContext) {
        searchPromises.push(
          getProjectsForIntent({
            location: userContext.location,
            budget: userContext.budget,
            bhk: userContext.bhk,
          })
        )
      }

      // 4. Vector similarity search
      searchPromises.push(
        (async () => {
          try {
            const questionEmbedding = await generateEmbedding(question)
            if (!questionEmbedding) return []
            const { data: matches } = await supabase.rpc('match_projects', {
              query_embedding: questionEmbedding,
              match_count: 10,
            })
            if (!matches?.length) return []
            return getProjectsByIds(matches.map((m: { id: string }) => m.id))
          } catch (err) {
            logger.warn('[ai/ask] Vector search failed:', { detail: err })
            return []
          }
        })()
      )

      const results = await Promise.allSettled(searchPromises)
      const seenIds = new Set<string>()
      const mergedProjects: Project[] = []
      for (const result of results) {
        if (result.status === 'fulfilled') {
          for (const p of result.value) {
            if (!seenIds.has(p.id)) {
              seenIds.add(p.id)
              mergedProjects.push(p)
            }
          }
        }
      }

      candidateProjects = mergedProjects
      const nearbyProjects = mergedProjects.length > 0
        ? formatProjectsForPrompt(mergedProjects.slice(0, 15))
        : undefined

      systemPrompt = buildGeneralSystemPrompt({
        ...userContext,
        nearbyProjects,
      })
    } else {
      const project = await getProjectsByIds([projectId!]).then((result) => result[0] || null)
      if (!project) {
        return NextResponse.json({ error: 'Project not found' }, { status: 404 })
      }
      const compareProjects = compareProjectIds?.length
        ? await getProjectsByIds(compareProjectIds)
        : undefined
      candidateProjects = [project, ...(compareProjects ?? [])]
      systemPrompt = buildSystemPrompt(project, compareProjects)
    }

    const remainingToday = Math.max(0, DAILY_LIMIT - reservation.count)

    // ── Streaming NDJSON path for real-time token rendering in /ai-chat ──
    if (wantsStream) {
      const encoder = new TextEncoder()
      const userId = user.id
      const turnHistory: ChatTurn[] | undefined = cleanHistory.length > 0 ? cleanHistory : undefined

      // Mark committed once stream starts so finally() doesn't double-release;
      // the stream catches its own errors and releases quota if 0 chars arrived.
      committed = true

      const readable = new ReadableStream({
        async start(controller) {
          const emit = (payload: Record<string, unknown>) => {
            controller.enqueue(encoder.encode(`${JSON.stringify(payload)}\n`))
          }

          let fullAnswer = ''
          try {
            // Serve cached answer immediately as a stream if available (first turn only, never serve cached refusals)
            if (!hasHistory) {
              const cached = await getChatCache(cacheKey)
              if (cached && !isRefusalAnswer(cached.answer)) {
                fullAnswer = cached.answer
                emit({ type: 'delta', text: cached.answer })

                const { error: historyError } = await supabase.from('ai_chat_messages').insert([
                  { user_id: userId, role: 'user', content: question },
                  { user_id: userId, role: 'assistant', content: fullAnswer },
                ])
                if (historyError) {
                  logger.error('[ai_chat_messages] cached stream insert failed:', { detail: historyError })
                }

                const referenced = selectReferencedProjects(candidateProjects, fullAnswer)
                emit({
                  type: 'done',
                  provider: cached.provider,
                  remainingToday,
                  dailyLimit: DAILY_LIMIT,
                  referencedProjects: referenced,
                  followUps: buildFollowUps(question, referenced, fullAnswer),
                })
                controller.close()
                return
              }
            }

            for await (const delta of streamAI(question, systemPrompt, turnHistory)) {
              fullAnswer += delta
              emit({ type: 'delta', text: delta })
            }

            if (!fullAnswer.trim()) {
              await releaseChat(userId)
              emit({ type: 'error', error: 'The AI assistant is temporarily unavailable. Please try again shortly.' })
              controller.close()
              return
            }

            const refused = isRefusalAnswer(fullAnswer)
            if (!hasHistory && !refused) {
              await setChatCache(cacheKey, fullAnswer, 'openai')
            }

            const { error: historyError } = await supabase.from('ai_chat_messages').insert([
              { user_id: userId, role: 'user', content: question },
              { user_id: userId, role: 'assistant', content: fullAnswer },
            ])
            if (historyError) {
              logger.error('[ai_chat_messages] insert failed:', { detail: historyError })
            }

            const referenced = selectReferencedProjects(candidateProjects, fullAnswer)
            emit({
              type: 'done',
              provider: 'openai',
              remainingToday,
              dailyLimit: DAILY_LIMIT,
              referencedProjects: referenced,
              followUps: buildFollowUps(question, referenced, fullAnswer),
            })
            controller.close()
          } catch (err) {
            logger.error('[api/ai/ask] stream failed:', { detail: err })
            if (!fullAnswer.trim()) {
              await releaseChat(userId)
              emit({ type: 'error', error: 'The AI assistant is temporarily unavailable. Please try again shortly.' })
            } else {
              const referenced = selectReferencedProjects(candidateProjects, fullAnswer)
              emit({
                type: 'done',
                provider: 'openai',
                remainingToday,
                dailyLimit: DAILY_LIMIT,
                referencedProjects: referenced,
                followUps: buildFollowUps(question, referenced, fullAnswer),
              })
            }
            controller.close()
          }
        },
      })

      return new Response(readable, {
        headers: {
          'Content-Type': 'application/x-ndjson; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
        },
      })
    }

    // ── Standard JSON path (AskAIModal & non-streaming callers) ──
    const { answer, provider } = await askAI(question, systemPrompt, cleanHistory)

    if (provider === 'none') {
      return NextResponse.json(
        { error: 'The AI assistant is temporarily unavailable. Please try again shortly.' },
        { status: 503 }
      )
    }

    committed = true
    if (!hasHistory && !isRefusalAnswer(answer)) {
      await setChatCache(cacheKey, answer, provider)
    }

    const { error: historyError } = await supabase.from('ai_chat_messages').insert([
      { user_id: user.id, role: 'user', content: question },
      { user_id: user.id, role: 'assistant', content: answer },
    ])
    if (historyError) {
      logger.error('[ai_chat_messages] insert failed:', { detail: historyError })
    }

    const referencedProjects = selectReferencedProjects(candidateProjects, answer)
    const followUps = buildFollowUps(question, referencedProjects, answer)

    return NextResponse.json({
      answer,
      provider,
      remainingToday,
      dailyLimit: DAILY_LIMIT,
      referencedProjects,
      followUps,
    })
  } catch (err) {
    logger.error('[api/ai/ask] POST failed:', { detail: err })
    return NextResponse.json({ error: 'AI chat temporarily unavailable' }, { status: 500 })
  } finally {
    if (reservedUserId && !committed) await releaseChat(reservedUserId)
  }
}

export async function GET() {
  const supabase = await createServerSupabaseClient()
  if (!supabase) {
    return NextResponse.json({ error: 'Service unavailable' }, { status: 503 })
  }
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 })
  }

  const { data, error } = await supabase
    .from('ai_chat_messages')
    .select('role, content, created_at')
    .eq('user_id', user.id)
    .order('created_at', { ascending: true })
    .limit(100)

  if (error) {
    return NextResponse.json({ error: 'Failed to load chat history' }, { status: 500 })
  }

  const userChatCount = await getUserChatCount(user.id)
  const remainingToday = Math.max(0, DAILY_LIMIT - userChatCount)

  return NextResponse.json({ messages: data ?? [], remainingToday, dailyLimit: DAILY_LIMIT })
}

export async function DELETE() {
  const supabase = await createServerSupabaseClient()
  if (!supabase) {
    return NextResponse.json({ error: 'Service unavailable' }, { status: 503 })
  }
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 })
  }

  const { error } = await supabase.from('ai_chat_messages').delete().eq('user_id', user.id)
  if (error) {
    return NextResponse.json({ error: 'Failed to clear chat history' }, { status: 500 })
  }

  return NextResponse.json({ success: true })
}
