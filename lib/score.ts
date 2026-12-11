// Calcul du score dans le code, selon la grille de MATCHING_SYSTEM_V1.
// Le modèle se trompait parfois (ex. 83 au lieu de 72) : les points de
// compétences sont recalculés ici de façon déterministe, les autres critères
// du modèle sont bornés, et le total est toujours la somme du détail.
// Fonctions pures : testables sans modèle (scripts/test-score.ts).
import type { CvFiche, MatchResult, OffreFiche } from "@/lib/schemas";

/** Synonymes évidents : variante (normalisée) → compétence de référence. */
export const SYNONYMES: Record<string, string> = {
  postgresql: "sql",
  postgres: "sql",
  mysql: "sql",
  "sql server": "sql",
  sqlite: "sql",
  "ms excel": "excel",
  "microsoft excel": "excel",
  powerbi: "power bi",
  "microsoft power bi": "power bi",
  "python 3": "python",
  github: "git",
  gitlab: "git",
};

/** Minuscules, sans accents, espaces simplifiés. */
export function normaliser(texte: string): string {
  return texte
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Formulations qui entourent le nom d'une compétence dans une offre ou un CV.
 * Constaté avec npm run eval (11/12/2026) : l'offre « Idéalement : connaissance de dbt
 * et de Git » est extraite en ["connaissance de dbt", "connaissance de Git"], et le CV 2
 * en "SQL (PostgreSQL)" : sans ce nettoyage, dbt et Git n'étaient pas reconnus.
 */
const FORMULATIONS = /^(une |la )?(bonne |solide )?(connaissances?|maitrise|notions|pratique|experience)( de la| de l'| des| du| de| d'| en)?\s*/;

function canonique(competence: string): string {
  const n = normaliser(competence)
    .replace(/\s*\([^)]*\)/g, "") // « SQL (PostgreSQL) » → « sql »
    .replace(FORMULATIONS, "")
    .trim();
  return SYNONYMES[n] ?? n;
}

/** Recherche d'un mot entier dans un texte normalisé (« sql » ne trouve pas « nosql »). */
function contientMot(texte: string, mot: string): boolean {
  const echappe = mot.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^a-z0-9])${echappe}($|[^a-z0-9])`).test(texte);
}

/**
 * Une compétence est couverte si elle figure dans competencesTechniques
 * (au synonyme près) ou si une mission d'expérience la mentionne.
 */
export function estCouverte(competence: string, cv: CvFiche): boolean {
  const cible = canonique(competence);
  if (cv.competencesTechniques.some((c) => canonique(c) === cible)) return true;

  // Dans les missions : la compétence elle-même ou l'un de ses synonymes.
  const variantes = [cible, ...Object.keys(SYNONYMES).filter((v) => SYNONYMES[v] === cible)];
  const missions = cv.experiences.flatMap((e) => e.missions).map(normaliser);
  return missions.some((m) => variantes.some((v) => contientMot(m, v)));
}

const borner = (valeur: number, max: number) =>
  Number.isFinite(valeur) ? Math.min(max, Math.max(0, valeur)) : 0;

export type DetailCompetences = {
  requisesCouvertes: string[];
  requisesManquantes: string[];
  apprecieesCouvertes: string[];
  apprecieesManquantes: string[];
};

export function detailCompetences(cv: CvFiche, offre: OffreFiche): DetailCompetences {
  const partager = (liste: string[]) => ({
    oui: liste.filter((c) => estCouverte(c, cv)),
    non: liste.filter((c) => !estCouverte(c, cv)),
  });
  const requises = partager(offre.competencesRequises);
  const appreciees = partager(offre.competencesAppreciees);
  return {
    requisesCouvertes: requises.oui,
    requisesManquantes: requises.non,
    apprecieesCouvertes: appreciees.oui,
    apprecieesManquantes: appreciees.non,
  };
}

/** Points de compétences (requises sur 50, appréciées sur 10). */
export function pointsCompetences(cv: CvFiche, offre: OffreFiche) {
  const d = detailCompetences(cv, offre);
  const nbRequises = offre.competencesRequises.length;
  const nbAppreciees = offre.competencesAppreciees.length;
  return {
    // Sans compétence requise listée, rien ne peut manquer : 50 points.
    competencesRequises: nbRequises === 0 ? 50 : (50 * d.requisesCouvertes.length) / nbRequises,
    // Grille : « S'il n'y en a aucune, accorde les 10 points. »
    competencesAppreciees: nbAppreciees === 0 ? 10 : (10 * d.apprecieesCouvertes.length) / nbAppreciees,
  };
}

export const ECART_MAX = 5;

/**
 * Remplace score et scoreDetail du modèle par le calcul selon la grille.
 * missions, niveau et rythme restent ceux du modèle, bornés.
 */
export function recalculerScore(match: MatchResult, cv: CvFiche, offre: OffreFiche): MatchResult {
  if (offre.offreTropVague) {
    return { ...match, score: null };
  }

  const competences = pointsCompetences(cv, offre);
  const scoreDetail = {
    competencesRequises: Math.round(competences.competencesRequises * 10) / 10,
    competencesAppreciees: Math.round(competences.competencesAppreciees * 10) / 10,
    missions: borner(match.scoreDetail.missions, 20),
    niveau: borner(match.scoreDetail.niveau, 10),
    rythme: borner(match.scoreDetail.rythme, 10),
  };
  const total =
    competences.competencesRequises +
    competences.competencesAppreciees +
    scoreDetail.missions +
    scoreDetail.niveau +
    scoreDetail.rythme;
  const score = Math.round(total);

  const avertissements = [...match.avertissements];
  if (match.score !== null && Math.abs(match.score - score) > ECART_MAX) {
    avertissements.push(
      `Score recalculé selon la grille : ${score}/100 (le modèle proposait ${match.score}/100).`,
    );
  }

  return { ...match, score, scoreDetail, avertissements };
}
