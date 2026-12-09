// Fichier serveur uniquement. Fonctions pures, testables hors de Next
// (voir scripts/test-analyse.ts).
import { generateText, Output } from "ai";
import { model } from "@/lib/ai";
import {
  PROMPTS,
  MESSAGES_UI,
  buildCvExtractionPrompt,
  buildOfferExtractionPrompt,
  buildMatchingPrompt,
} from "@/lib/prompts";
import { recalculerScore } from "@/lib/score";
import {
  cvSchema,
  offerSchema,
  matchSchema,
  type CvFiche,
  type OffreFiche,
  type MatchResult,
} from "@/lib/schemas";

export type Resultat<T> = { ok: true; data: T } | { ok: false; error: string };

const TAILLE_MIN = 50;

// Réglages communs : extraction et matching veulent de la stabilité.
const REGLAGES = {
  model,
  temperature: 0,
  maxRetries: 2,
  maxOutputTokens: 4000,
} as const;

export async function extractCv(texte: string): Promise<Resultat<CvFiche>> {
  if (texte.trim().length < TAILLE_MIN) {
    return { ok: false, error: "Texte trop court." };
  }
  try {
    const { output } = await generateText({
      ...REGLAGES,
      instructions: PROMPTS.cvExtraction,
      prompt: buildCvExtractionPrompt(texte),
      output: Output.object({ schema: cvSchema }),
    });
    return { ok: true, data: output };
  } catch (e) {
    console.error("[extractCv]", e);
    return { ok: false, error: MESSAGES_UI.fournisseurIndisponible };
  }
}

export async function extractOffer(texte: string): Promise<Resultat<OffreFiche>> {
  if (texte.trim().length < TAILLE_MIN) {
    return { ok: false, error: "Texte trop court." };
  }
  try {
    const { output } = await generateText({
      ...REGLAGES,
      instructions: PROMPTS.offerExtraction,
      prompt: buildOfferExtractionPrompt(texte),
      output: Output.object({ schema: offerSchema }),
    });
    return { ok: true, data: output };
  } catch (e) {
    console.error("[extractOffer]", e);
    return { ok: false, error: MESSAGES_UI.fournisseurIndisponible };
  }
}

export async function computeMatch(
  cv: unknown,
  offre: unknown,
): Promise<Resultat<MatchResult>> {
  // Les fiches ont pu être corrigées par l'utilisateur : on les revalide.
  const cvValide = cvSchema.safeParse(cv);
  const offreValide = offerSchema.safeParse(offre);
  if (!cvValide.success || !offreValide.success) {
    return { ok: false, error: "Une des fiches est incomplète ou invalide." };
  }
  try {
    const { output } = await generateText({
      ...REGLAGES,
      instructions: PROMPTS.matching,
      prompt: buildMatchingPrompt(cvValide.data, offreValide.data),
      output: Output.object({ schema: matchSchema }),
    });
    // Le score du modèle n'est pas fiable : on le recalcule selon la grille.
    return { ok: true, data: recalculerScore(output, cvValide.data, offreValide.data) };
  } catch (e) {
    console.error("[computeMatch]", e);
    return { ok: false, error: MESSAGES_UI.fournisseurIndisponible };
  }
}
