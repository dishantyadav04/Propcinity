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

const PutBodySchema = z.object({
  userIntent: z.object({
    budget: z.number().min(0).max(1000000000).optional(),
    budgetLabel: z.string().max(100).optional(),
    location: z.string().max(200).optional(),
    propertyTypes: z.array(z.string().max(50)).max(10).optional(),
    purpose: z.string().max(100).optional(),
    bedrooms: z.array(z.number()).max(10).optional(),
    mustHaves: z.array(z.string().max(100)).max(20).optional(),
    dealBreakers: z.array(z.string().max(100)).max(20).optional(),
  }).optional(),
  projects: z.array(z.object({
    id: z.string().uuid(),
  })).max(20).optional(),
})

const DAILY_LIMIT = 5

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

async function getUserChatCount(userId: string): Promise<number> {
  try {
    const redis = getRedis()
    if (!redis) return 0
    const key = `ai_chats:${userId}:${new Date().toISOString().slice(0, 10)}`
    const count = await redis.get<number>(key)
    return count ?? 0
  } catch (err) {
    console.error('[ai/ask] Redis get count failed:', err)
    return 0
  }
}

async function incrementUserChatCount(userId: string): Promise<number> {
  try {
    const redis = getRedis()
    if (!redis) return 1
    const key = `ai_chats:${userId}:${new Date().toISOString().slice(0, 10)}`
    const newCount = await redis.incr(key)
    if (newCount === 1) {
      await redis.expire(key, 25 * 60 * 60)
    }
    return newCount
  } catch (err) {
    console.error('[ai/ask] Redis increment failed:', err)
    return 1
  }
}

export async function POST(request: NextRequest) {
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

    const newCount = await incrementUserChatCount(user.id)
    if (newCount > DAILY_LIMIT) {
      return NextResponse.json(
        { error: `You've reached your ${DAILY_LIMIT} daily chat limit. Try again tomorrow.` },
        { status: 429 }
      )
    }

    const isGeneralChat = !projectId || projectId === '00000000-0000-0000-0000-000000000000'

    // Check cache before hitting AI
    const cacheKey = makeCacheKey(question, isGeneralChat ? 'general' : projectId!, user.id)
    const cached = await getChatCache(cacheKey)
    if (cached) {
      return NextResponse.json({
        answer: cached.answer,
        provider: cached.provider,
        cached: true,
        remainingToday: DAILY_LIMIT - newCount,
      })
    }

    let systemPrompt: string
    if (isGeneralChat) {
      const questionLower = question.toLowerCase()

      // Run ALL search strategies in parallel for speed and reliability
      const searchPromises: Promise<any[]>[] = []

      // 1. Location keyword search
      const matchedKeyword = LOCATION_KEYWORDS.find(kw => questionLower.includes(kw))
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
      searchPromises.push(
        (async () => {
          try {
            const { data } = await supabase
              .from('projects_public')
              .select('id')
              .eq('is_published', true)
              .or(`name.ilike.%${question}%,location.ilike.%${question}%`)
              .limit(5)
            if (!data?.length) return []
            return getProjectsByIds(data.map((d: any) => d.id))
          } catch {
            return []
          }
        })()
      )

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

    // Cache the response for future identical questions
    await setChatCache(cacheKey, answer, provider)

    // Persist to chat history — best-effort, never blocks the response.
    const { error: historyError } = await supabase.from('ai_chat_messages').insert([
      { user_id: user.id, role: 'user', content: question },
      { user_id: user.id, role: 'assistant', content: answer },
    ])
    if (historyError) {
      console.error('[ai_chat_messages] insert failed:', historyError)
    }

    return NextResponse.json({ answer, provider, remainingToday: DAILY_LIMIT - newCount })
  } catch (err) {
    console.error('[api/ai/ask] POST failed:', err)
    const message = err instanceof Error ? err.message : 'AI chat temporarily unavailable'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

export async function PUT(request: NextRequest) {
  if (process.env.NODE_ENV === 'production' && !process.env.UPSTASH_REDIS_REST_URL) {
    console.error('[SECURITY] UPSTASH_REDIS_REST_URL is not set in production. Rate limiting is DISABLED.')
  }

  const ip = getClientIp(request)
  const rateResult = await checkRateLimit(aiAskLimiter, ip)
  if (rateResult.limited) {
    return NextResponse.json(
      { error: 'Too many requests.', retryAfter: rateResult.retryAfter },
      { status: 429 }
    )
  }

  const supabase = await createServerSupabaseClient()
  if (!supabase) {
    return NextResponse.json({ error: 'Service unavailable' }, { status: 503 })
  }
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 })
  }

  const newCount = await incrementUserChatCount(user.id)
  if (newCount > DAILY_LIMIT) {
    return NextResponse.json(
      { error: `You've reached your ${DAILY_LIMIT} daily chat limit. Try again tomorrow.` },
      { status: 429 }
    )
  }

  try {
    const body = await request.json().catch(() => null)
    const parsed = PutBodySchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid request body', details: parsed.error.flatten() }, { status: 400 })
    }
    const { userIntent, projects } = parsed.data

    const projectIds = (projects || []).slice(0, 50)
      .map((p: any) => typeof p?.id === 'string' ? p.id : null)
      .filter((id: string | null): id is string => id !== null && /^[0-9a-f-]{36}$/.test(id))

    if (!projectIds.length) {
      return NextResponse.json({ error: 'No valid projects provided' }, { status: 400 })
    }

    const dbProjects = await getProjectsByIds(projectIds)

    const projectList = dbProjects.map((p) => ({
      id: p.id,
      name: p.name,
      location: p.location,
      unitTypes: (p.unitConfigs || []).map((u: any) => u.type).join(', '),
      priceMin: p.unitConfigs?.[0]?.price || 0,
      possession: p.possessionDate,
      reraStatus: (p as any).reraStatus || 'not_registered',
      pros: (p.pros || []).slice(0, 2).join('; '),
      cons: (p.cons || []).slice(0, 1).join('; '),
    }))

    const systemPrompt = `You are a real estate recommendation engine for Propcinity, a zero-brokerage platform.
Given a buyer's preferences and a list of projects, return a JSON array of recommended project IDs sorted by best match.
Return ONLY valid JSON in this format: { "recommended": ["id1", "id2", ...], "reasoning": {"id1": "reason", ...} }
Do not return more than 10 IDs. Base recommendations on: location, budget, BHK preference, timeline.
Favor projects with reraStatus = "registered". Penalize expired or not_registered RERA status.
Always be honest - if a project doesn't match, don't include it.`

    const userPrompt = `Buyer preferences: ${JSON.stringify(userIntent)}
    
Available projects: ${JSON.stringify(projectList)}

Return JSON with recommended project IDs and a brief reason for each.`

    const result = await askAI(userPrompt, systemPrompt)
    const aiResponse = JSON.parse(result.answer.replace(/```json|```/g, '').trim())

    return NextResponse.json({
      recommended: aiResponse.recommended || [],
      reasoning: aiResponse.reasoning || {},
      provider: result.provider,
    })
  } catch (err) {
    console.error('Recommendation failed:', err)
    return NextResponse.json({ error: 'Recommendation failed' }, { status: 500 })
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

  // Use Redis daily counter — same source as POST for consistency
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
