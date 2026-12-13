// Fichier serveur uniquement. Fonctions pures, testables hors de Next
// (voir scripts/test-analyse.ts).
import { generateText, Output } from "ai";
import { model } from "@/lib/ai";
import { enregistrerTrace, type Trace } from "@/lib/trace";
import {
  PROMPTS,
  PROMPTS_VERSIONS,
  MESSAGES_UI,
  buildCvExtractionPrompt,
  buildOfferExtractionPrompt,
  buildMatchingPrompt,
} from "@/lib/prompts";
import { recalculerScore } from "@/lib/score";
import { redactContacts } from "@/lib/redact";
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
  // Cours « Coûts & performance », § 6 : un fournisseur lent ne doit pas bloquer
  // le serveur indéfiniment. qwen3:8b en local met 1 à 3 min par appel, d'où une
  // marge large (10 min par défaut, modifiable avec AI_TIMEOUT_MS).
  timeout: { totalMs: Number(process.env.AI_TIMEOUT_MS) || 600_000 },
} as const;

/**
 * champsIncertains doit contenir des NOMS de champs. Constaté avec npm run eval
 * (11/12/2026) : le modèle y recopiait du texte du document, dont la date de naissance,
 * la nationalité et l'adresse du CV 4, ou la consigne injectée du CV 3. Ces textes
 * étaient affichés et renvoyés au modèle pour le matching. On ne garde donc que les
 * éléments qui commencent par un nom de champ du schéma (ex. "experiences[0].dureeMois").
 * Cours « Sécurité » : ne jamais faire confiance à la sortie du modèle.
 */
export function filtrerChampsIncertains(liste: string[], champs: string[]): string[] {
  return liste.filter((c) => {
    const racine = c.trim().split(/[.[\s]/)[0];
    return champs.includes(racine);
  });
}

const CHAMPS_CV = Object.keys(cvSchema.shape);
const CHAMPS_OFFRE = Object.keys(offerSchema.shape);

type Usage = { inputTokens?: number; outputTokens?: number };

/**
 * Appelle le modèle en mesurant la durée et les tokens (cours « Observabilité »).
 * La trace est enregistrée en cas de succès comme d'échec.
 */
async function avecTrace<T extends { usage: Usage }>(
  fonction: Trace["fonction"],
  versionPrompt: string,
  tailleEntree: number,
  appel: () => Promise<T>,
): Promise<T> {
  const debut = Date.now();
  try {
    const resultat = await appel();
    await enregistrerTrace({
      fonction,
      versionPrompt,
      ok: true,
      latenceMs: Date.now() - debut,
      inputTokens: resultat.usage.inputTokens ?? null,
      outputTokens: resultat.usage.outputTokens ?? null,
      tailleEntree,
    });
    return resultat;
  } catch (e) {
    await enregistrerTrace({
      fonction,
      versionPrompt,
      ok: false,
      latenceMs: Date.now() - debut,
      inputTokens: null,
      outputTokens: null,
      tailleEntree,
      erreur: e instanceof Error ? e.message.slice(0, 200) : String(e).slice(0, 200),
    });
    throw e;
  }
}

export async function extractCv(texte: string): Promise<Resultat<CvFiche>> {
  if (texte.trim().length < TAILLE_MIN) {
    return { ok: false, error: "Texte trop court." };
  }
  try {
    const prompt = buildCvExtractionPrompt(redactContacts(texte));
    const { output } = await avecTrace("extractCv", PROMPTS_VERSIONS.cvExtraction, prompt.length, () =>
      generateText({
        ...REGLAGES,
        instructions: PROMPTS.cvExtraction,
        prompt,
        output: Output.object({ schema: cvSchema }),
      }),
    );
    return { ok: true, data: { ...output, champsIncertains: filtrerChampsIncertains(output.champsIncertains, CHAMPS_CV) } };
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
    const prompt = buildOfferExtractionPrompt(redactContacts(texte));
    const { output } = await avecTrace("extractOffer", PROMPTS_VERSIONS.offerExtraction, prompt.length, () =>
      generateText({
        ...REGLAGES,
        instructions: PROMPTS.offerExtraction,
        prompt,
        output: Output.object({ schema: offerSchema }),
      }),
    );
    return {
      ok: true,
      data: { ...output, champsIncertains: filtrerChampsIncertains(output.champsIncertains, CHAMPS_OFFRE) },
    };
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
    const prompt = redactContacts(buildMatchingPrompt(cvValide.data, offreValide.data));
    const { output } = await avecTrace("computeMatch", PROMPTS_VERSIONS.matching, prompt.length, () =>
      generateText({
        ...REGLAGES,
        instructions: PROMPTS.matching,
        prompt,
        output: Output.object({ schema: matchSchema }),
      }),
    );
    // Le score du modèle n'est pas fiable : on le recalcule selon la grille.
    return { ok: true, data: recalculerScore(output, cvValide.data, offreValide.data) };
  } catch (e) {
    console.error("[computeMatch]", e);
    return { ok: false, error: MESSAGES_UI.fournisseurIndisponible };
  }
}
