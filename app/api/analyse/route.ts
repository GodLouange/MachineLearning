import { generateText, Output } from 'ai'
import { z } from 'zod'
import { model, providerOptions, recordUsage } from '@/lib/ollama'
import { extractionPrompt, matchPrompt } from '@/lib/prompts'
import { matchSchema, maxDocumentLength, profilesSchema } from '@/lib/schemas'

const document = z.string().trim().min(20).max(maxDocumentLength)
const requestSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('extract'), cv: document, offer: document }),
  z.object({
    action: z.literal('match'),
    profiles: profilesSchema.refine(({ cv, offer }) =>
      Boolean(cv.formation.trim() || cv.competences.length || cv.experiences.length) &&
      Boolean(offer.exigences.length || offer.missions.length)),
  }),
])

export async function POST(request: Request) {
  const input = requestSchema.safeParse(await request.json().catch(() => null))
  if (!input.success) {
    return Response.json({ error: 'Complète les deux documents ou les fiches avant de continuer.' }, { status: 400 })
  }

  const data = input.data
  const options = { model, providerOptions, maxOutputTokens: 2000, maxRetries: 0, abortSignal: request.signal }

  try {
    if (data.action === 'extract') {
      const result = await generateText({
        ...options,
        system: extractionPrompt,
        prompt: JSON.stringify({ cv: data.cv, offre: data.offer }),
        output: Output.object({ schema: profilesSchema }),
      })
      recordUsage('extract', result.usage)
      return Response.json(result.output)
    }

    const result = await generateText({
      ...options,
      system: matchPrompt,
      prompt: JSON.stringify(data.profiles),
      output: Output.object({ schema: matchSchema }),
    })
    recordUsage('match', result.usage)
    return Response.json(result.output)
  } catch {
    return Response.json({ error: 'Analyse indisponible. Vérifie qu’Ollama fonctionne, puis réessaie.' }, { status: 502 })
  }
}
