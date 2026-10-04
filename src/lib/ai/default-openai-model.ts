import 'server-only'

import { createOpenAI } from '@ai-sdk/openai'
import { openaiFetchWithoutUnsupportedSampling } from '@/lib/ai/openai-sampling'
import { resolveOpenAIModelId } from '@/lib/ai/openai-model-id'

const openai = createOpenAI({
  fetch: openaiFetchWithoutUnsupportedSampling(),
})

/** Use for generateText / streamText `model` across the app unless a route needs a different model. */
export function defaultOpenaiModel() {
  return openaiChatModel(resolveOpenAIModelId())
}

/** Chat Completions model through the Sol-safe OpenAI fetch wrapper. */
export function openaiChatModel(modelId: string) {
  return openai.chat(modelId)
}
