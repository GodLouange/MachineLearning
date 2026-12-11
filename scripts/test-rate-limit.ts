// Test de la limite de requêtes, SANS modèle (instantané).
// Lancement : npx tsx scripts/test-rate-limit.ts
import assert from "node:assert/strict";
import { rateLimit, cleUtilisateur, messageLimite } from "../lib/rate-limit";

// 1. 3 requêtes autorisées, la 4e refusée avec un délai.
const cle = `test:${Date.now()}`;
assert.deepEqual(rateLimit(cle, 3, 60_000), { ok: true, remaining: 2 });
assert.deepEqual(rateLimit(cle, 3, 60_000), { ok: true, remaining: 1 });
assert.deepEqual(rateLimit(cle, 3, 60_000), { ok: true, remaining: 0 });
const refus = rateLimit(cle, 3, 60_000);
assert.equal(refus.ok, false);
assert.ok(!refus.ok && refus.retryAfter > 0 && refus.retryAfter <= 60);

// 2. Les utilisateurs sont comptés séparément.
assert.equal(rateLimit(`${cle}-autre`, 3, 60_000).ok, true);

// 3. Fenêtre expirée : le compteur repart de zéro
// (fenêtre négative = déjà expirée au moment de l'appel suivant).
const cleCourte = `${cle}-courte`;
rateLimit(cleCourte, 1, -1000);
assert.equal(rateLimit(cleCourte, 1, -1000).ok, true);

// 4. Clé utilisateur : première adresse de x-forwarded-for, sinon « anonyme ».
assert.equal(cleUtilisateur(new Headers({ "x-forwarded-for": "10.0.0.1, 10.0.0.2" })), "10.0.0.1");
assert.equal(cleUtilisateur(new Headers()), "anonyme");

// 5. Message affiché.
assert.match(messageLimite(90), /2 min/);
assert.match(messageLimite(5 * 3600), /5 h/);

console.log("OK : 5 groupes de vérifications passés.", messageLimite(5 * 3600));
