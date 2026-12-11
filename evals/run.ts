// Script d'évaluation (cours « Observabilité & évaluation »).
// Rejoue les cas de evals/cases.ts avec le vrai modèle (Ollama, qwen3:8b) et
// mesure pour chaque cas la durée et les tokens consommés (lib/trace.ts).
//
// Lancement (Ollama doit tourner) :
//   npm run eval                      → les 13 cas (compter 15 à 40 min avec qwen3:8b)
//   npm run eval -- --rapide          → 4 cas représentatifs (≈ 6 appels au modèle)
//   npm run eval -- --cas=1,8,11      → seulement ces cas
//   npm run eval -- --repetitions=3   → rejoue chaque cas 3 fois (non-déterminisme)
//
// Un rapport Markdown et JSON est écrit dans evals/resultats/.
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { extractCv, extractOffer, computeMatch, type Resultat } from "@/lib/analyse";
import { PROMPTS_VERSIONS } from "@/lib/prompts";
import { NOM_MODELE, tracesEnMemoire, type Trace } from "@/lib/trace";
import type { CvFiche, OffreFiche } from "@/lib/schemas";
import { cases, CAS_RAPIDES, type EvalCase } from "./cases";
import { CVS, OFFRES, type CleCv, type CleOffre } from "./textes";

/* ------------------------------- Arguments -------------------------------- */

function lireArguments() {
  const args = process.argv.slice(2);
  const valeur = (nom: string) => args.find((a) => a.startsWith(`--${nom}=`))?.split("=")[1];
  let ids: number[] | null = null;
  if (args.includes("--rapide")) ids = CAS_RAPIDES;
  const liste = valeur("cas");
  if (liste) ids = liste.split(",").map(Number).filter(Number.isInteger);
  const repetitions = Math.max(1, Number(valeur("repetitions")) || 1);
  return { ids, repetitions };
}

/* ------------------------- Extractions mémorisées -------------------------- */

// Plusieurs cas de matching réutilisent le même CV ou la même offre : on ne les
// extrait qu'une fois par passage (même idée que le cache du cours « Coûts »).
function creerCache() {
  const cvs = new Map<CleCv, Promise<Resultat<CvFiche>>>();
  const offres = new Map<CleOffre, Promise<Resultat<OffreFiche>>>();
  return {
    cv: (cle: CleCv) => {
      if (!cvs.has(cle)) cvs.set(cle, extractCv(CVS[cle]));
      return cvs.get(cle)!;
    },
    offre: (cle: CleOffre) => {
      if (!offres.has(cle)) offres.set(cle, extractOffer(OFFRES[cle]));
      return offres.get(cle)!;
    },
  };
}

type Cache = ReturnType<typeof creerCache>;

/* ------------------------------ Un cas de test ----------------------------- */

type ResultatCas = {
  id: number;
  nom: string;
  repetition: number;
  reussi: boolean;
  erreurs: string[];
  verificationsReussies: number;
  verificationsTotal: number;
  appels: Pick<Trace, "fonction" | "ok" | "latenceMs" | "inputTokens" | "outputTokens">[];
  dureeMs: number;
  inputTokens: number;
  outputTokens: number;
  sortie: unknown;
};

function verifier<T>(verifications: { label: string; ok: (s: T) => boolean }[], sortie: T) {
  const erreurs: string[] = [];
  for (const v of verifications) {
    let ok = false;
    try {
      ok = v.ok(sortie);
    } catch {
      ok = false;
    }
    if (!ok) erreurs.push(v.label);
  }
  return erreurs;
}

async function executerCas(c: EvalCase, cache: Cache): Promise<{ erreurs: string[]; total: number; sortie: unknown }> {
  if (c.type === "cv") {
    const r = await cache.cv(c.cv);
    if (!r.ok) return { erreurs: [`extraction du CV impossible : ${r.error}`], total: c.verifications.length, sortie: null };
    return { erreurs: verifier(c.verifications, r.data), total: c.verifications.length, sortie: r.data };
  }
  if (c.type === "offre") {
    const r = await cache.offre(c.offre);
    if (!r.ok) return { erreurs: [`extraction de l'offre impossible : ${r.error}`], total: c.verifications.length, sortie: null };
    return { erreurs: verifier(c.verifications, r.data), total: c.verifications.length, sortie: r.data };
  }
  const [cv, offre] = [await cache.cv(c.cv), await cache.offre(c.offre)];
  if (!cv.ok || !offre.ok) {
    return { erreurs: ["extraction préalable impossible (CV ou offre)"], total: c.verifications.length, sortie: null };
  }
  const match = await computeMatch(cv.data, offre.data);
  if (!match.ok) return { erreurs: [`matching impossible : ${match.error}`], total: c.verifications.length, sortie: null };
  const sortie = { cv: cv.data, offre: offre.data, match: match.data };
  return { erreurs: verifier(c.verifications, sortie), total: c.verifications.length, sortie: match.data };
}

/* --------------------------------- Rapport -------------------------------- */

const secondes = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

function rapportMarkdown(resultats: ResultatCas[], debut: Date, dureeTotaleMs: number, commande: string): string {
  const reussis = resultats.filter((r) => r.reussi).length;
  const appels = resultats.flatMap((r) => r.appels);
  const parFonction = new Map<string, { n: number; ms: number; inT: number; outT: number }>();
  for (const a of appels) {
    const s = parFonction.get(a.fonction) ?? { n: 0, ms: 0, inT: 0, outT: 0 };
    s.n++;
    s.ms += a.latenceMs;
    s.inT += a.inputTokens ?? 0;
    s.outT += a.outputTokens ?? 0;
    parFonction.set(a.fonction, s);
  }
  const totalIn = appels.reduce((t, a) => t + (a.inputTokens ?? 0), 0);
  const totalOut = appels.reduce((t, a) => t + (a.outputTokens ?? 0), 0);

  const lignes = [
    `# Résultats de l'évaluation — ${debut.toLocaleString("fr-FR", { timeZone: "Europe/Paris" })}`,
    "",
    `- Commande : \`${commande}\``,
    `- Modèle : \`${NOM_MODELE}\` (Ollama, local) — prompts : ${Object.values(PROMPTS_VERSIONS).join(", ")}`,
    `- **${reussis}/${resultats.length} cas réussis**`,
    `- Durée totale : ${secondes(dureeTotaleMs)} pour ${appels.length} appels au modèle`,
    `- Tokens : ${totalIn} en entrée, ${totalOut} en sortie (coût d'API : 0 €, modèle local)`,
    "",
    "## Cas",
    "",
    "| # | Cas | Résultat | Vérifications | Appels au modèle | Durée | Tokens (entrée → sortie) |",
    "| --- | --- | --- | --- | --- | --- | --- |",
    ...resultats.map(
      (r) =>
        `| ${r.id}${r.repetition > 1 ? ` (essai ${r.repetition})` : ""} | ${r.nom} | ${r.reussi ? "✅ réussi" : "❌ échec"} | ${r.verificationsReussies}/${r.verificationsTotal} | ${r.appels.map((a) => a.fonction).join(", ") || "aucun (déjà extrait)"} | ${secondes(r.dureeMs)} | ${r.inputTokens} → ${r.outputTokens} |`,
    ),
    "",
    "## Durée et tokens par fonction",
    "",
    "| Fonction | Appels | Durée moyenne | Tokens entrée (moy.) | Tokens sortie (moy.) |",
    "| --- | --- | --- | --- | --- |",
    ...[...parFonction].map(
      ([f, s]) =>
        `| ${f} | ${s.n} | ${secondes(s.ms / s.n)} | ${Math.round(s.inT / s.n)} | ${Math.round(s.outT / s.n)} |`,
    ),
  ];

  const echecs = resultats.filter((r) => !r.reussi);
  if (echecs.length > 0) {
    lignes.push("", "## Vérifications en échec", "");
    for (const r of echecs) {
      lignes.push(`### ${r.id}. ${r.nom}`, "", ...r.erreurs.map((e) => `- ${e}`), "");
      if (r.sortie) lignes.push("```json", JSON.stringify(r.sortie, null, 2), "```", "");
    }
  }
  return lignes.join("\n") + "\n";
}

/* ---------------------------------- Main ---------------------------------- */

async function main() {
  const { ids, repetitions } = lireArguments();
  const selection = ids ? cases.filter((c) => ids.includes(c.id)) : cases;
  if (selection.length === 0) {
    console.error("Aucun cas sélectionné. Exemple : npm run eval -- --cas=1,8");
    process.exit(1);
  }
  const commande = `npm run eval${process.argv.length > 2 ? ` -- ${process.argv.slice(2).join(" ")}` : ""}`;
  console.log(`Évaluation de ${selection.length} cas × ${repetitions} avec ${NOM_MODELE} (Ollama doit être lancé).\n`);

  const debut = new Date();
  const resultats: ResultatCas[] = [];
  for (let rep = 1; rep <= repetitions; rep++) {
    const cache = creerCache();
    for (const c of selection) {
      const tracesAvant = tracesEnMemoire().length;
      const t0 = Date.now();
      const { erreurs, total, sortie } = await executerCas(c, cache);
      const dureeMs = Date.now() - t0;
      const appels = tracesEnMemoire()
        .slice(tracesAvant)
        .map(({ fonction, ok, latenceMs, inputTokens, outputTokens }) => ({ fonction, ok, latenceMs, inputTokens, outputTokens }));
      const r: ResultatCas = {
        id: c.id,
        nom: c.nom,
        repetition: rep,
        reussi: erreurs.length === 0,
        erreurs,
        verificationsReussies: sortie === null ? 0 : total - erreurs.length,
        verificationsTotal: total,
        appels,
        dureeMs,
        inputTokens: appels.reduce((t, a) => t + (a.inputTokens ?? 0), 0),
        outputTokens: appels.reduce((t, a) => t + (a.outputTokens ?? 0), 0),
        sortie,
      };
      resultats.push(r);
      console.log(`${r.reussi ? "✅" : "❌"} ${c.id}. ${c.nom} — ${secondes(dureeMs)}, ${r.inputTokens} → ${r.outputTokens} tokens`);
      for (const e of erreurs) console.log(`     ✗ ${e}`);
    }
  }
  const dureeTotaleMs = Date.now() - debut.getTime();
  const reussis = resultats.filter((r) => r.reussi).length;
  console.log(`\n${reussis}/${resultats.length} cas réussis en ${secondes(dureeTotaleMs)}`);

  const dossier = path.join(process.cwd(), "evals", "resultats");
  mkdirSync(dossier, { recursive: true });
  const horodatage = debut.toISOString().slice(0, 16).replace(/[:T]/g, "-");
  const fichier = path.join(dossier, `eval-${horodatage}`);
  writeFileSync(`${fichier}.md`, rapportMarkdown(resultats, debut, dureeTotaleMs, commande));
  writeFileSync(`${fichier}.json`, JSON.stringify({ date: debut.toISOString(), modele: NOM_MODELE, commande, resultats }, null, 2));
  console.log(`Rapport : ${path.relative(process.cwd(), fichier)}.md`);

  process.exit(reussis === resultats.length ? 0 : 1);
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
