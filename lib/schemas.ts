import { z } from 'zod'

export const maxDocumentLength = 10000
const field = z.string().max(600)
const items = z.array(field).max(15)

export const cvSchema = z.object({
  formation: field,
  competences: items,
  experiences: items,
})

export const offerSchema = z.object({
  poste: field,
  entreprise: field,
  missions: items,
  exigences: items,
})

export const profilesSchema = z.object({
  cv: cvSchema,
  offer: offerSchema,
})

export const matchSchema = z.object({
  score: z.number().int().min(0).max(100),
  strengths: z.array(field).max(6),
  gaps: z.array(field).max(6),
  explanation: field,
})

export type Profiles = z.infer<typeof profilesSchema>
export type Match = z.infer<typeof matchSchema>
