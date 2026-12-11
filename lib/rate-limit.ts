// Fichier serveur uniquement. Limite de requêtes par utilisateur
// (cours « Coûts & performance », § 2 ; même principe que lib/rate-limit.ts de la branche arnold).
//
// Stockage en mémoire : perdu au redémarrage et non partagé entre plusieurs
// instances du serveur. Suffisant pour la démo locale ; en production il faudrait
// un stockage partagé (Redis, table en base), comme le précise le cours.
import { MESSAGES_UI } from "@/lib/prompts";

type Entree = { count: number; resetAt: number };

const globalStore = globalThis as typeof globalThis & { __altermatchRateLimit?: Map<string, Entree> };

function store(): Map<string, Entree> {
  globalStore.__altermatchRateLimit ??= new Map();
  return globalStore.__altermatchRateLimit;
}

export type ResultatLimite = { ok: true; remaining: number } | { ok: false; retryAfter: number };

/** Autorise `limit` requêtes par fenêtre de `windowMs` millisecondes pour une clé donnée. */
export function rateLimit(key: string, limit: number, windowMs: number): ResultatLimite {
  const now = Date.now();
  const entrees = store();
  if (entrees.size > 1000) {
    for (const [k, e] of entrees) if (e.resetAt < now) entrees.delete(k);
  }
  const entry = entrees.get(key);
  if (!entry || entry.resetAt < now) {
    entrees.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true, remaining: limit - 1 };
  }
  if (entry.count >= limit) {
    return { ok: false, retryAfter: Math.ceil((entry.resetAt - now) / 1000) };
  }
  entry.count++;
  return { ok: true, remaining: limit - entry.count };
}

const lireEntier = (valeur: string | undefined, defaut: number) => {
  const n = Number(valeur);
  return Number.isInteger(n) && n > 0 ? n : defaut;
};

const FENETRE_MS = 24 * 60 * 60 * 1000; // 24 h

/**
 * Limites de l'application, modifiables dans .env.local.
 * - analyse : extraction des deux fiches + matching = 2 requêtes par analyse complète,
 *   donc 30 requêtes ≈ 15 analyses par jour.
 * - lettre : 20 générations ou relances de la lettre par jour.
 */
export const LIMITES = {
  analyse: { limit: lireEntier(process.env.RATE_LIMIT_ANALYSES, 30), windowMs: FENETRE_MS },
  lettre: { limit: lireEntier(process.env.RATE_LIMIT_LETTRES, 20), windowMs: FENETRE_MS },
} as const;

/** Identifiant de l'utilisateur : pas de compte dans l'application, donc l'adresse IP. */
export function cleUtilisateur(headers: Headers): string {
  return headers.get("x-forwarded-for")?.split(",")[0]?.trim() || headers.get("x-real-ip") || "anonyme";
}

export function messageLimite(retryAfter: number): string {
  const heures = Math.ceil(retryAfter / 3600);
  const delai = heures <= 1 ? `${Math.max(1, Math.ceil(retryAfter / 60))} min` : `${heures} h`;
  return `${MESSAGES_UI.limiteAtteinte} Réessaie dans environ ${delai}.`;
}
