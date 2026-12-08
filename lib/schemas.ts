import { z } from "zod";

const texte = (description: string) =>
  z.string().min(1).describe(description);

const liste = (description: string) =>
  z.array(z.string().min(1)).max(12).describe(description);

export const cvSchema = z
  .object({
    formation: z
      .object({
        intitule: texte("Diplôme ou formation en cours. « Non indiqué » si le texte ne le dit pas."),
        etablissement: texte("Établissement. « Non indiqué » si absent."),
        niveau: texte("Niveau explicite, par exemple Bac+2 ou Bac+3. « Non indiqué » si absent."),
      })
      .describe("Uniquement ce qui est écrit dans le CV."),
    experiences: z
      .array(
        z.object({
          intitule: texte("Stage, projet, emploi ou activité explicitement nommé."),
          contexte: texte("Organisation et durée si elles sont écrites, sinon « Non indiqué »."),
          faits: z
            .array(z.string().min(1))
            .max(6)
            .describe("Réalisations écrites. Tableau vide si le texte n'en donne pas."),
        }),
      )
      .max(8)
      .describe("Ne pas inventer de stage, de projet ni d'employeur."),
    competences: liste("Compétences, outils ou langages explicitement cités. Tableau vide si aucun."),
    langues: liste("Langues citées avec leur niveau si le texte le donne. Tableau vide si aucune."),
    disponibilite: texte(
      "Rythme, date de début ou mobilité écrits dans le CV. « Non indiqué » si absent.",
    ),
  })
  .describe("Lecture fidèle d'un CV texte. Aucun fait ajouté.");

export const offerSchema = z
  .object({
    intitule: texte("Intitulé du poste. « Non indiqué » si absent."),
    organisation: texte("Entreprise ou organisme. « Non indiqué » si absent."),
    localisation: texte("Ville ou modalité géographique. « Non indiqué » si absente."),
    niveauAttendu: texte("Niveau de diplôme demandé. « Non indiqué » si absent."),
    rythme: texte("Rythme d'alternance et durée du contrat s'ils sont écrits. « Non indiqué » sinon."),
    missions: liste("Missions écrites dans l'offre. Tableau vide si aucune n'est lisible."),
    competencesRequises: liste("Compétences présentées comme nécessaires. Tableau vide si aucune."),
    competencesSouhaitees: liste("Compétences présentées comme un plus. Tableau vide si aucune."),
  })
  .describe("Lecture fidèle d'une offre d'alternance. Aucune exigence ajoutée.");

export const matchSchema = z
  .object({
    score: z
      .number()
      .min(0)
      .max(100)
      .describe(
        "Indice de préparation de 0 à 100 pour cet étudiant face à cette offre. Ce n'est pas une note de recrutement.",
      ),
    strengths: z
      .array(z.string().min(1))
      .min(1)
      .max(5)
      .describe("Appuis déjà présents dans les textes, formulés pour l'étudiant."),
    gaps: z
      .array(z.string().min(1))
      .min(1)
      .max(5)
      .describe("Écarts à préparer avant d'envoyer, sans disqualifier la personne."),
    explanation: z
      .string()
      .min(40)
      .max(1600)
      .describe("Lecture en français, tutoiement, qui aide à décider si l'étudiant postule et quoi travailler."),
  })
  .describe(
    "Indice personnel de préparation. Il aide un étudiant. Il ne classe pas des candidats et ne prédit pas une embauche.",
  );

export type Cv = z.infer<typeof cvSchema>;
export type Offer = z.infer<typeof offerSchema>;
export type Match = z.infer<typeof matchSchema>;
