// Fichier serveur uniquement. Observabilité (cours « Observabilité & évaluation ») :
// pour chaque appel au modèle on garde la fonction, le modèle, la version du prompt,
// la latence et les tokens consommés.
//
// Différence avec le cours : pas de base de données dans ce projet, les traces sont
// écrites dans la console et dans data/traces.jsonl (une ligne JSON par appel,
// fichier ignoré par git). Le texte du CV et de l'offre n'est PAS enregistré
// (données personnelles, cf. RGPD dans le cours) : seule sa longueur l'est.
import { appendFile, mkdir } from "node:fs/promises";
import path from "node:path";

export type Trace = {
  date: string;
  fonction: "extractCv" | "extractOffer" | "computeMatch" | "lettre";
  modele: string;
  versionPrompt: string;
  ok: boolean;
  latenceMs: number;
  inputTokens: number | null;
  outputTokens: number | null;
  tailleEntree: number | null; // nombre de caractères envoyés (pas le texte)
  outils?: string[];
  erreur?: string;
};

export const NOM_MODELE = process.env.AI_MODEL ?? "qwen3:8b";

const FICHIER = path.join(process.cwd(), "data", "traces.jsonl");

// Les traces de l'exécution en cours, lues par le script d'évaluation.
const globalTraces = globalThis as typeof globalThis & { __altermatchTraces?: Trace[] };

export function tracesEnMemoire(): Trace[] {
  globalTraces.__altermatchTraces ??= [];
  return globalTraces.__altermatchTraces;
}

export async function enregistrerTrace(trace: Omit<Trace, "date" | "modele">): Promise<void> {
  const complete: Trace = { date: new Date().toISOString(), modele: NOM_MODELE, ...trace };
  const memoire = tracesEnMemoire();
  memoire.push(complete);
  if (memoire.length > 500) memoire.splice(0, memoire.length - 500);

  const tokens = `${complete.inputTokens ?? "?"} → ${complete.outputTokens ?? "?"} tokens`;
  console.info(
    `[IA] ${complete.fonction} ${complete.ok ? "ok" : "ÉCHEC"} — ${(complete.latenceMs / 1000).toFixed(1)} s, ${tokens} (${complete.versionPrompt})`,
  );

  if (process.env.TRACES_FICHIER === "off") return;
  try {
    await mkdir(path.dirname(FICHIER), { recursive: true });
    await appendFile(FICHIER, JSON.stringify(complete) + "\n", "utf8");
  } catch (e) {
    // La trace ne doit jamais faire échouer la fonctionnalité.
    console.warn("[trace] écriture impossible", e);
  }
}
