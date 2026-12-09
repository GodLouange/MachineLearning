import 'server-only'
import { createOpenAICompatible } from '@ai-sdk/openai-compatible'

const modelName = process.env.AI_MODEL?.trim() || 'qwen3:8b'
const ollama = createOpenAICompatible({
  name: 'ollama',
  baseURL: process.env.OLLAMA_BASE_URL?.trim() || 'http://127.0.0.1:11434/v1',
  supportsStructuredOutputs: true,
  includeUsage: true,
})

export const model = ollama(modelName)
export const providerOptions = { ollama: { reasoningEffort: 'none' } }

export function recordUsage(route: string, usage: unknown) {
  console.info(JSON.stringify({ event: 'ai_usage', route, model: modelName, usage }))
}
