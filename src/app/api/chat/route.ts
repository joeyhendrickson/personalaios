import { streamText } from 'ai'
import { createClient } from '@/lib/supabase/server'
import { assembleAIContext } from '@/lib/ai-context/assemble-context'
import { defaultOpenaiModel } from '@/lib/ai/default-openai-model'
import { resolveOpenAIModelId } from '@/lib/ai/openai-model-id'
import {
  ADVISOR_MAX_OUTPUT_TOKENS_DEFAULT,
  ADVISOR_MAX_OUTPUT_TOKENS_DETAILED,
} from '@/lib/ai/token-efficiency-constants'
import { logAfterVercelSdkCall } from '@/lib/ai/usage-logger'
import { buildAdvisorSystemPrompt } from '@/lib/advisor/advisor-static-instructions'
import { buildAdvisorChatHeaders } from '@/lib/advisor/chat-response-headers'
import { shouldSkipAdvisorRag, truncateAdvisorMessages } from '@/lib/advisor/chat-efficiency'
import {
  buildAdvisorLengthInstructions,
  isFactualDataQuestion,
  userWantsMoreDetail,
} from '@/lib/advisor/response-length'
import { runAboutMeAdvisorTurn } from '@/lib/about-me/advisor-turn'

/** Stream `error` parts are often plain objects, not `Error` — `String(obj)` becomes "[object Object]". */
function formatStreamError(err: unknown): string {
  if (err instanceof Error) return err.message
  if (typeof err === 'string') return err
  if (err != null && typeof err === 'object') {
    const o = err as Record<string, unknown>
    if (typeof o.message === 'string' && o.message.trim()) return o.message
    try {
      return JSON.stringify(err)
    } catch {
      return 'Unknown error'
    }
  }
  return String(err)
}

/**
 * AI SDK normalizes many chunks to `text`; OpenAI still emits `delta` (string or, for some APIs, structured parts).
 * Missing array-shaped deltas produced empty chat bubbles in production.
 */
function textFromStreamPart(part: unknown): string {
  if (part == null || typeof part !== 'object') return ''
  const p = part as Record<string, unknown>

  if (typeof p.text === 'string' && p.text.length > 0) return p.text

  const delta = p.delta
  if (typeof delta === 'string' && delta.length > 0) return delta
  if (Array.isArray(delta) && delta.length > 0) {
    return delta
      .map((block: unknown) => {
        if (typeof block === 'string') return block
        if (block != null && typeof block === 'object') {
          const b = block as Record<string, unknown>
          if (typeof b.text === 'string') return b.text
          if (b.type === 'text' && typeof b.text === 'string') return b.text
        }
        return ''
      })
      .join('')
  }

  return ''
}

/** Strip UI-only fields (`id`) so OpenAI / the AI SDK always get valid chat messages. */
function sanitizeChatMessages(
  raw: unknown
): { role: 'user' | 'assistant' | 'system'; content: string }[] {
  if (!Array.isArray(raw)) return []
  const out: { role: 'user' | 'assistant' | 'system'; content: string }[] = []
  for (const m of raw) {
    if (m == null || typeof m !== 'object') continue
    const role = (m as { role?: string }).role
    const content = (m as { content?: unknown }).content
    if (role !== 'user' && role !== 'assistant' && role !== 'system') continue
    const text = typeof content === 'string' ? content : ''
    out.push({ role, content: text })
  }
  return out
}

function looksLikeProductivityChallenge(text: string): boolean {
  const t = text.toLowerCase()
  if (t.length < 20) return false
  const hits = [
    'overwhelmed',
    'burnout',
    'burned out',
    'procrast',
    'stuck',
    "can't focus",
    'cant focus',
    'too many',
    'unmotivated',
    'anxious',
    'stress',
    'behind',
    'avoid',
    'adhd',
    'time management',
    'no time',
    'not finishing',
    'not completing',
    'not making progress',
  ]
  return hits.some((h) => t.includes(h))
}

export const maxDuration = 60

export async function POST(req: Request) {
  const requestStartMs = Date.now()
  let logUserId: string | null = null
  try {
    const {
      messages: rawMessages,
      language = 'en',
      currentModule,
      contextAdjustments,
    } = await req.json()
    const sanitized = sanitizeChatMessages(rawMessages)
    const messages = truncateAdvisorMessages(sanitized)
    console.log('Chat API called with messages:', messages.length, 'language:', language)

    if (messages.length === 0) {
      return Response.json({ error: 'No valid messages' }, { status: 400 })
    }

    // Get user data for context
    const supabase = await createClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      console.error('Chat API auth error:', authError)
      return new Response('Unauthorized', { status: 401 })
    }

    logUserId = user.id
    console.log('Chat API user authenticated:', user.id)

    // Best-effort: log user-reported productivity challenges for admin review.
    const lastUserMsg = [...messages].reverse().find((m) => m.role === 'user')?.content || ''
    if (looksLikeProductivityChallenge(lastUserMsg)) {
      try {
        await supabase.from('user_reported_challenges').insert({
          user_id: user.id,
          source: 'productivity_advisor',
          message: lastUserMsg.slice(0, 4000),
          context: 'Captured from Productivity Advisor conversation',
          tags: ['productivity', 'coaching'],
          severity: lastUserMsg.toLowerCase().includes('burnout') ? 'high' : 'normal',
          status: 'open',
        })
      } catch {
        // ignore
      }
    }

    let systemContext = ''
    let usedCache = false
    let sourceChips: Awaited<ReturnType<typeof assembleAIContext>>['sourceChips']
    let evidence: Awaited<ReturnType<typeof assembleAIContext>>['evidence']
    const skipRag = shouldSkipAdvisorRag(lastUserMsg)
    try {
      const assembled = await assembleAIContext(user.id, {
        messages: messages.map((m: { role: string; content: string }) => ({
          role: m.role,
          content: typeof m.content === 'string' ? m.content : '',
        })),
        currentModule: typeof currentModule === 'string' ? currentModule : undefined,
        contextAdjustments: typeof contextAdjustments === 'string' ? contextAdjustments : undefined,
        skipRag,
      })
      systemContext = assembled.systemContext
      usedCache = assembled.usedCache
      sourceChips = assembled.sourceChips
      evidence = assembled.evidence
    } catch (error) {
      console.error('Chat API context assembly failed; answering without user context:', error)
      systemContext =
        'USER CONTEXT: Unavailable this turn. Answer helpfully from the conversation without inventing dashboard facts.'
    }

    if (usedCache) {
      console.log('Chat API using cached context')
    }

    console.log('Calling OpenAI with user context...')

    const wantsMoreDetail = userWantsMoreDetail(messages)
    const factualQuestion = isFactualDataQuestion(lastUserMsg)
    const lengthInstructions = buildAdvisorLengthInstructions(
      language,
      wantsMoreDetail,
      factualQuestion
    )

    const startMs = Date.now()
    const modelId = resolveOpenAIModelId()
    const lang = language === 'es' ? 'es' : 'en'
    const result = await streamText({
      model: defaultOpenaiModel(),
      messages,
      maxOutputTokens: wantsMoreDetail
        ? ADVISOR_MAX_OUTPUT_TOKENS_DETAILED
        : ADVISOR_MAX_OUTPUT_TOKENS_DEFAULT,
      system: buildAdvisorSystemPrompt({
        language: lang,
        systemContext,
        lengthInstructions,
      }),
      onFinish: async (event) => {
        const assistantMessage = typeof event.text === 'string' ? event.text : ''
        void runAboutMeAdvisorTurn({
          userId: user.id,
          userMessage: lastUserMsg,
          assistantMessage,
        }).catch((err) => console.error('[Advisor About Me post-turn]', err))
        await logAfterVercelSdkCall({
          startMs,
          userId: user.id,
          module: 'chat',
          action: 'generate_chat_response',
          route: '/api/chat',
          model: modelId,
          description: 'Generated chat response using current user context.',
          result: { usage: event.usage },
        })
      },
    })

    console.log('OpenAI response generated successfully')

    // Single consumer of `fullStream` only. Do not call `await result.text` after — it runs `consumeStream()`
    // again on a fresh tee of the same pipeline and often returns empty (blank bubbles on Vercel).
    // GPT-5 / Responses API: assistant text may stream as text-delta and/or reasoning-delta; both use `text` or `delta`.
    const encoder = new TextEncoder()
    const plainTextStream = new ReadableStream({
      async start(controller) {
        let wrote = false
        try {
          for await (const part of result.fullStream) {
            if (part.type === 'error') {
              const msg = formatStreamError(part.error)
              controller.enqueue(encoder.encode(`\n[Error] ${msg}`))
              wrote = true
              break
            }
            if (part.type === 'text-delta' || part.type === 'reasoning-delta') {
              const chunk = textFromStreamPart(part)
              if (chunk) {
                wrote = true
                controller.enqueue(encoder.encode(chunk))
              }
            }
          }
          if (!wrote) {
            controller.enqueue(
              encoder.encode(
                'No response text was streamed. Check Vercel function logs for /api/chat, OPENAI_API_KEY, and model access. If this persists, try again in a minute.'
              )
            )
          }
        } catch (e) {
          const msg = formatStreamError(e)
          controller.enqueue(encoder.encode(`\n[Error] ${msg}`))
        }
        controller.close()
      },
    })

    return new Response(plainTextStream, {
      headers: buildAdvisorChatHeaders({ sourceChips, evidence }),
    })
  } catch (error) {
    console.error('Chat API error:', error)
    if (logUserId) {
      try {
        await logAfterVercelSdkCall({
          startMs: requestStartMs,
          userId: logUserId,
          module: 'chat',
          action: 'generate_chat_response',
          route: '/api/chat',
          model: resolveOpenAIModelId(),
          description: 'Generated chat response using current user context.',
          status: 'failed',
          error: error instanceof Error ? error.message : 'Unknown error',
        })
      } catch (logError) {
        console.error('Chat API failed to log error:', logError)
      }
    }
    return new Response(`Error: ${error instanceof Error ? error.message : 'Unknown error'}`, {
      status: 500,
    })
  }
}
