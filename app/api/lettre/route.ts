import { convertToModelMessages, stepCountIs, streamText, tool } from 'ai'
import { z } from 'zod'
import { model, providerOptions, recordUsage } from '@/lib/ollama'
import { letterPrompt } from '@/lib/prompts'
import { profilesSchema } from '@/lib/schemas'

const letterError = 'La rédaction a échoué. Vérifie qu’Ollama fonctionne, puis réessaie.'
const requestSchema = z.object({
  profiles: profilesSchema,
  messages: z.array(z.object({
    role: z.enum(['user', 'assistant']),
    parts: z.array(z.object({ type: z.string(), text: z.string().max(8000).optional() })).max(60),
  })).min(1).max(7),
})

export async function POST(request: Request) {
  const input = requestSchema.safeParse(await request.json().catch(() => null))
  if (!input.success || input.data.messages.at(-1)?.role !== 'user') {
    return Response.json({ error: 'La demande de lettre est invalide.' }, { status: 400 })
  }

  const history = input.data.messages.slice(-7).map(({ role, parts }) => ({
    role,
    parts: parts.flatMap(({ type, text }) => type === 'text' && text
      ? [{ type: 'text' as const, text }]
      : []),
  })).filter(({ parts }) => parts.length > 0)

  if (history.at(-1)?.role !== 'user') {
    return Response.json({ error: 'Indique ce que tu veux rédiger.' }, { status: 400 })
  }

  const tools = {
    lireDossier: tool({
      description: 'Consulte les fiches CV et offre relues par l’étudiant.',
      inputSchema: z.object({}),
      execute: async () => input.data.profiles,
    }),
  }

  try {
    const result = streamText({
      model,
      providerOptions,
      system: letterPrompt,
      messages: await convertToModelMessages(history),
      tools,
      prepareStep: ({ stepNumber }) => ({
        toolChoice: stepNumber === 0 ? { type: 'tool', toolName: 'lireDossier' } : 'none',
      }),
      stopWhen: stepCountIs(2),
      maxRetries: 0,
      maxOutputTokens: 1400,
      abortSignal: request.signal,
      onFinish: ({ totalUsage }) => recordUsage('lettre', totalUsage),
    })
    return result.toUIMessageStreamResponse({ onError: () => letterError })
  } catch {
    return Response.json({ error: letterError }, { status: 502 })
  }
}
