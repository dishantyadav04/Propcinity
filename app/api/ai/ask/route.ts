// app/api/ai/ask/route.ts
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { askAI } from '@/lib/ai-fallback'
import { buildSystemPrompt, buildGeneralSystemPrompt } from '@/lib/prompts'
import { getProjectsByIds, getProjectsByLocation, getProjectsForIntent } from '@/services/projects'
import { generateEmbedding } from '@/services/recommendations'
import { getChatCache, setChatCache, makeCacheKey } from '@/lib/chat-cache'
import { createServerSupabaseClient } from '@/lib/supabase-server'
import { aiAskLimiter, getClientIp, checkRateLimit } from '@/lib/rate-limit'
import { getRedis } from '@/lib/redis'

const schema = z.object({
  question: z.string().trim().min(1).max(500),
  projectId: z.string().uuid().optional(),
  compareProjectIds: z.array(z.string().uuid()).max(5).optional(),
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

function formatProjectsForPrompt(projects: any[]): string {
  return projects.map(p => {
    const prices = p.unitConfigs?.map((u: any) => u.price).filter(Boolean) || []
    const priceRange = prices.length
      ? `Rs.${Math.round(Math.min(...prices) / 100000)}L - Rs.${Math.round(Math.max(...prices) / 100000)}L`
      : 'Price on request'
    const unitTypes = p.unitConfigs?.map((u: any) => u.type).join(', ') || 'N/A'
    return `- ${p.name} (${p.location}): ${priceRange}, ${unitTypes}, RERA: ${p.reraStatus}, Possession: ${p.possessionDate || 'TBA'}, Builder: ${p.builderName} (Score: ${p.builderScore}/100), Pros: ${(p.pros || []).slice(0, 2).join('; ')}, Cons: ${(p.cons || []).slice(0, 1).join('; ')}`
  }).join('\n')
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
    console.error('[ai/ask] Redis get count failed:', err)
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
  await redis.expire(key, 25 * 60 * 60) // every time: a crash after INCR can no longer leak the key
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
    console.error('[ai/ask] quota release failed:', err)
  }
}

export async function POST(request: NextRequest) {
  let reservedUserId: string | null = null
  let committed = false
  try {
    if (process.env.NODE_ENV === 'production' && !process.env.UPSTASH_REDIS_REST_URL) {
      console.error('[SECURITY] UPSTASH_REDIS_REST_URL is not set in production. Rate limiting is DISABLED.')
    }

    const ip = getClientIp(request)
    let rateResult: { limited: boolean; retryAfter?: number }
    try {
      rateResult = await checkRateLimit(aiAskLimiter, ip)
    } catch (err) {
      console.error('[api/ai/ask] Rate limit check failed:', err)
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

    const { question, projectId, compareProjectIds, userContext } = parsed.data

    const supabase = await createServerSupabaseClient()
    if (!supabase) {
      return NextResponse.json({ error: 'Service unavailable' }, { status: 503 })
    }

    let user: { id: string } | null = null
    try {
      const { data: { user: authUser } } = await supabase.auth.getUser()
      user = authUser
    } catch (err) {
      console.error('[api/ai/ask] Auth check failed:', err)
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
        },
        { status: 429 }
      )
    }
    reservedUserId = user.id

    const isGeneralChat = !projectId || projectId === '00000000-0000-0000-0000-000000000000'

    // Check cache before hitting AI
    const cacheKey = makeCacheKey(question, isGeneralChat ? 'general' : projectId!, user.id, { userContext, compareProjectIds })
    const cached = await getChatCache(cacheKey)
    if (cached) {
      committed = true
      return NextResponse.json({
        answer: cached.answer,
        provider: cached.provider,
        cached: true,
        remainingToday: Math.max(0, DAILY_LIMIT - reservation.count),
      })
    }

    let systemPrompt: string
    if (isGeneralChat) {
      const questionLower = question.toLowerCase()

      // Run ALL search strategies in parallel for speed and reliability
      const searchPromises: Promise<any[]>[] = []

      // 1. Location keyword search
      const matchedKeyword = LOCATION_KEYWORDS.find(kw => hasWord(questionLower, kw))
      if (matchedKeyword) {
        searchPromises.push(getProjectsByLocation(matchedKeyword))
      }

      // 2. Intent-based search from user onboarding
      if (userContext) {
        searchPromises.push(
          getProjectsForIntent({
            location: userContext.location,
            budget: userContext.budget,
            bhk: userContext.bhk,
          })
        )
      }

      // 3. Vector similarity search (always run as parallel fallback)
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
            return getProjectsByIds(matches.map((m: any) => m.id))
          } catch (err) {
            console.warn('[ai/ask] Vector search failed:', err)
            return []
          }
        })()
      )

      // 4. Direct ILIKE search on name + location as catch-all
      // strip PostgREST/ILIKE metacharacters so user text can't alter the filter
      const safeTerm = question.replace(/[%_\\,()*.:"'`]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80)
      if (safeTerm.length >= 3) {
        searchPromises.push(
          (async () => {
            try {
              const { data } = await supabase
                .from('projects_public')
                .select('id')
                .eq('is_published', true)
                .or(`name.ilike.%${safeTerm}%,location.ilike.%${safeTerm}%`)
                .limit(5)
              if (!data?.length) return []
              return getProjectsByIds(data.map((d: any) => d.id))
            } catch {
              return []
            }
          })()
        )
      }

      // Execute all searches in parallel and deduplicate by ID
      const results = await Promise.allSettled(searchPromises)
      const seenIds = new Set<string>()
      const mergedProjects: any[] = []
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

      let nearbyProjects: string | undefined
      if (mergedProjects.length > 0) {
        nearbyProjects = formatProjectsForPrompt(mergedProjects.slice(0, 15))
      }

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
      systemPrompt = buildSystemPrompt(project, compareProjects)
    }
    const { answer, provider } = await askAI(question, systemPrompt)

    if (provider === 'none') {
      // AI down: nothing cached, nothing saved, quota not consumed
      return NextResponse.json(
        { error: 'The AI assistant is temporarily unavailable. Please try again shortly.' },
        { status: 503 }
      )
    }

    const newCount = reservation.count
    committed = true
    await setChatCache(cacheKey, answer, provider)

    // Persist to chat history â€” best-effort, never blocks the response.
    const { error: historyError } = await supabase.from('ai_chat_messages').insert([
      { user_id: user.id, role: 'user', content: question },
      { user_id: user.id, role: 'assistant', content: answer },
    ])
    if (historyError) {
      console.error('[ai_chat_messages] insert failed:', historyError)
    }

    return NextResponse.json({ answer, provider, remainingToday: Math.max(0, DAILY_LIMIT - newCount) })
  } catch (err) {
    console.error('[api/ai/ask] POST failed:', err)
    return NextResponse.json({ error: 'AI chat temporarily unavailable' }, { status: 500 })
  } finally {
    if (reservedUserId && !committed) await releaseChat(reservedUserId)
  }
}

export async function GET(request: NextRequest) {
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

  // Use Redis daily counter â€” same source as POST for consistency
  const userChatCount = await getUserChatCount(user.id)
  const remainingToday = Math.max(0, DAILY_LIMIT - userChatCount)

  return NextResponse.json({ messages: data ?? [], remainingToday })
}

export async function DELETE(request: NextRequest) {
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
