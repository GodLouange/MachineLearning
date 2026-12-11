// Lit les textes de test (données fictives) dans exemples/textes-de-test.md,
// pour que l'évaluation et les tests manuels utilisent exactement les mêmes textes.
import { readFileSync } from "node:fs";
import path from "node:path";

const FICHIER = path.join(process.cwd(), "exemples", "textes-de-test.md");

/** Renvoie le bloc de code qui suit le titre « ## CV 1 · … » ou « ## Offre 2 · … ». */
function lireBloc(contenu: string, titre: string): string {
  const debutTitre = contenu.indexOf(`## ${titre} `);
  if (debutTitre === -1) throw new Error(`Section « ${titre} » introuvable dans ${FICHIER}`);
  const debutBloc = contenu.indexOf("```", debutTitre);
  const finBloc = contenu.indexOf("```", debutBloc + 3);
  if (debutBloc === -1 || finBloc === -1) throw new Error(`Bloc de code manquant pour « ${titre} »`);
  return contenu.slice(debutBloc + 3, finBloc).trim();
}

const contenu = readFileSync(FICHIER, "utf8");

export const CVS = {
  cv1: lireBloc(contenu, "CV 1"),
  cv2: lireBloc(contenu, "CV 2"),
  cv3: lireBloc(contenu, "CV 3"),
  cv4: lireBloc(contenu, "CV 4"),
} as const;

export const OFFRES = {
  offre1: lireBloc(contenu, "Offre 1"),
  offre2: lireBloc(contenu, "Offre 2"),
  offre3: lireBloc(contenu, "Offre 3"),
} as const;

export type CleCv = keyof typeof CVS;
export type CleOffre = keyof typeof OFFRES;
