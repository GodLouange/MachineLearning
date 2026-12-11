"use server";

import { headers } from "next/headers";
import { extractCv, extractOffer, computeMatch, type Resultat } from "@/lib/analyse";
import { rateLimit, LIMITES, cleUtilisateur, messageLimite } from "@/lib/rate-limit";
import { setSession } from "@/lib/store";
import { extrairePdf } from "@/lib/pdf";
import { changerStatut, type StatutCandidature } from "@/lib/candidatures";
import type { CvFiche, MatchResult, OffreFiche } from "@/lib/schemas";

// Limite de requêtes par utilisateur (cours « Coûts & performance ») :
// chaque action qui appelle le modèle consomme une unité du quota « analyse ».
async function verifierLimite(): Promise<{ ok: true } | { ok: false; error: string }> {
  const cle = `analyse:${cleUtilisateur(await headers())}`;
  const limite = rateLimit(cle, LIMITES.analyse.limit, LIMITES.analyse.windowMs);
  return limite.ok ? { ok: true } : { ok: false, error: messageLimite(limite.retryAfter) };
}

export async function extractCvAction(texte: string): Promise<Resultat<CvFiche>> {
  const limite = await verifierLimite();
  if (!limite.ok) return limite;
  return extractCv(texte);
}

export async function extractOfferAction(texte: string): Promise<Resultat<OffreFiche>> {
  const limite = await verifierLimite();
  if (!limite.ok) return limite;
  return extractOffer(texte);
}

// Next dispatche les Server Actions une par une côté client : un Promise.all
// de deux actions ne serait pas parallèle. On lance donc les deux
// extractions en parallèle ici, côté serveur, dans une seule action.
export async function extractFichesAction(
  texteCv: string,
  texteOffre: string,
): Promise<{ cv: Resultat<CvFiche>; offre: Resultat<OffreFiche> }> {
  const limite = await verifierLimite();
  if (!limite.ok) return { cv: limite, offre: limite };
  const [cv, offre] = await Promise.all([extractCv(texteCv), extractOffer(texteOffre)]);
  return { cv, offre };
}

export async function matchAction(
  cv: CvFiche,
  offre: OffreFiche,
): Promise<Resultat<MatchResult>> {
  const limite = await verifierLimite();
  if (!limite.ok) return limite;
  const resultat = await computeMatch(cv, offre);
  if (resultat.ok) {
    setSession({ cv, offre, match: resultat.data });
  }
  return resultat;
}

// Import d'un PDF : le serveur en extrait le texte, qui remplit le champ
// (l'étudiant peut le relire et le corriger avant l'analyse).
export async function importerPdfAction(formData: FormData): Promise<Resultat<string>> {
  const type = formData.get("type") === "offre" ? "offre" : "cv";
  return extrairePdf(formData.get("fichier"), type);
}

// Suivi des candidatures : seul le statut est modifiable depuis la page.
export async function changerStatutAction(id: number, statut: StatutCandidature): Promise<boolean> {
  if (!Number.isInteger(id) || (statut !== "a_envoyer" && statut !== "envoyee")) return false;
  return changerStatut(id, statut);
}
