// Fichier serveur uniquement.
// Mémoire simple pour la démo (un seul utilisateur, pas de base de données).
// Stockée sur globalThis pour survivre au rechargement à chaud en dev.
// Servira aux outils getCvProfile / getOfferDetails (étape 4).
import type { CvFiche, MatchResult, OffreFiche } from "@/lib/schemas";

export type Session = {
  cv: CvFiche | null;
  offre: OffreFiche | null;
  match: MatchResult | null;
};

const globalStore = globalThis as typeof globalThis & { __altermatch?: Session };

function store(): Session {
  globalStore.__altermatch ??= { cv: null, offre: null, match: null };
  return globalStore.__altermatch;
}

export function getSession(): Session {
  return store();
}

export function setSession(partiel: Partial<Session>): void {
  Object.assign(store(), partiel);
}
