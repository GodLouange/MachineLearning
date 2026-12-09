"use server";

import { extractCv, extractOffer, computeMatch, type Resultat } from "@/lib/analyse";
import { setSession } from "@/lib/store";
import type { CvFiche, MatchResult, OffreFiche } from "@/lib/schemas";

export async function extractCvAction(texte: string): Promise<Resultat<CvFiche>> {
  return extractCv(texte);
}

export async function extractOfferAction(texte: string): Promise<Resultat<OffreFiche>> {
  return extractOffer(texte);
}

// Next dispatche les Server Actions une par une côté client : un Promise.all
// de deux actions ne serait pas parallèle. On lance donc les deux
// extractions en parallèle ici, côté serveur, dans une seule action.
export async function extractFichesAction(
  texteCv: string,
  texteOffre: string,
): Promise<{ cv: Resultat<CvFiche>; offre: Resultat<OffreFiche> }> {
  const [cv, offre] = await Promise.all([extractCv(texteCv), extractOffer(texteOffre)]);
  return { cv, offre };
}

export async function matchAction(
  cv: CvFiche,
  offre: OffreFiche,
): Promise<Resultat<MatchResult>> {
  const resultat = await computeMatch(cv, offre);
  if (resultat.ok) {
    setSession({ cv, offre, match: resultat.data });
  }
  return resultat;
}
