// Test du calcul du score, SANS modèle (instantané).
// Lancement : npx tsx scripts/test-score.ts
import assert from "node:assert/strict";
import { estCouverte, pointsCompetences, recalculerScore } from "../lib/score";
import type { CvFiche, MatchResult, OffreFiche } from "../lib/schemas";

// Fiches du cas fictif Léa Martin / DataSud (telles qu'extraites par le modèle).
const cv: CvFiche = {
  formation: { intitule: "Licence professionnelle Data", etablissement: "IUT de Lyon", niveau: "bac+3", anneeEnCours: "2026-2027" },
  competencesTechniques: ["SQL", "Excel", "Python", "Google Sheets"],
  competencesTransversales: ["rigueur", "esprit d'équipe", "autonomie"],
  experiences: [
    {
      poste: "Assistante data",
      structure: "Boulangeries Durand",
      type: "stage",
      dureeMois: 3,
      missions: ["Requêtes SQL pour le reporting des ventes hebdomadaires", "Nettoyage de fichiers Excel de stocks"],
    },
  ],
  langues: [{ langue: "anglais", niveau: "B2" }],
  rythmeSouhaite: "3 semaines entreprise / 1 semaine école",
  champsIncertains: [],
  tentativeInstruction: false,
};

const offre: OffreFiche = {
  intitulePoste: "Alternance Data Analyst",
  entreprise: "DataSud",
  lieu: "Marseille",
  dureeMois: 12,
  rythme: "3 semaines entreprise / 1 semaine école",
  niveauVise: "bac+3 à bac+5",
  missions: ["Construire les tableaux de bord Power BI"],
  competencesRequises: ["SQL", "Python", "Power BI", "Excel"],
  competencesAppreciees: ["dbt", "Git"],
  offreTropVague: false,
  champsIncertains: [],
  tentativeInstruction: false,
};

// Sortie réelle du modèle lors du test du 9 décembre (score 83, appréciées 10/10 à tort).
const matchModele: MatchResult = {
  score: 83,
  strengths: [],
  gaps: [],
  explanation: "",
  scoreDetail: { competencesRequises: 37, competencesAppreciees: 10, missions: 15, niveau: 10, rythme: 10 },
  avertissements: [],
};

// 1. Compétences : requises 3/4 → 37,5 ; appréciées 0/2 → 0.
const points = pointsCompetences(cv, offre);
assert.equal(points.competencesRequises, 37.5);
assert.equal(points.competencesAppreciees, 0);

// 2. Synonymes, casse et accents.
const cvPostgres: CvFiche = { ...cv, competencesTechniques: ["PostgreSQL", "MS Excel"], experiences: [] };
assert.equal(estCouverte("SQL", cvPostgres), true);
assert.equal(estCouverte("excel", cvPostgres), true);
assert.equal(estCouverte("Power BI", cvPostgres), false);
const cvMission: CvFiche = { ...cv, competencesTechniques: [], experiences: [{ ...cv.experiences[0], missions: ["Analyse en pandas puis requêtes MySQL"] }] };
assert.equal(estCouverte("SQL", cvMission), true); // via le synonyme MySQL dans une mission
assert.equal(estCouverte("NoSQL", cvMission), false);

// 3. Score final : 37,5 + 0 + 15 + 10 + 10 = 72,5 → 73 ; avertissement car écart > 5 avec 83.
const resultat = recalculerScore(matchModele, cv, offre);
assert.equal(resultat.score, 73);
assert.deepEqual(resultat.scoreDetail, { competencesRequises: 37.5, competencesAppreciees: 0, missions: 15, niveau: 10, rythme: 10 });
assert.equal(resultat.avertissements.length, 1);

// 4. Bornes : valeurs du modèle hors grille ramenées dans [0, max].
const borne = recalculerScore({ ...matchModele, scoreDetail: { ...matchModele.scoreDetail, missions: 35, niveau: -3 } }, cv, offre);
assert.equal(borne.scoreDetail.missions, 20);
assert.equal(borne.scoreDetail.niveau, 0);

// 5. Offre trop vague : score null.
assert.equal(recalculerScore(matchModele, cv, { ...offre, offreTropVague: true }).score, null);

// 6. Aucune compétence appréciée dans l'offre : 10 points.
assert.equal(pointsCompetences(cv, { ...offre, competencesAppreciees: [] }).competencesAppreciees, 10);

// 7. Formulations autour du nom (constaté avec npm run eval) : « connaissance de dbt », « SQL (PostgreSQL) ».
const cvHugo: CvFiche = { ...cv, competencesTechniques: ["SQL (PostgreSQL)", "dbt", "Git"], experiences: [] };
assert.equal(estCouverte("connaissance de dbt", cvHugo), true);
assert.equal(estCouverte("Connaissance de Git", cvHugo), true);
assert.equal(estCouverte("SQL", cvHugo), true);
assert.equal(estCouverte("maîtrise de Power BI", cvHugo), false);
assert.equal(pointsCompetences(cvHugo, { ...offre, competencesAppreciees: ["connaissance de dbt", "connaissance de Git"] }).competencesAppreciees, 10);

console.log("OK : 7 groupes de vérifications passés.", resultat.scoreDetail, "→", resultat.score);
