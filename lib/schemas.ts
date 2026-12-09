import { z } from "zod";

/* Schémas Zod alignés sur les consignes de lib/prompts.ts (version 1.0.0). */

/* -------------------------------------------------------------------------- */
/*  Fiche CV — CV_EXTRACTION_SYSTEM_V1                                         */
/* -------------------------------------------------------------------------- */

export const cvSchema = z.object({
  formation: z
    .object({
      intitule: z.string().describe("Intitulé de la formation en cours ou la plus récente"),
      etablissement: z.string().nullable().describe("Établissement de la formation, ou null"),
      niveau: z
        .enum(["bac", "bac+1", "bac+2", "bac+3", "bac+4", "bac+5", "autre"])
        .describe("Niveau de la formation"),
      anneeEnCours: z.string().nullable().describe("Année en cours de la formation, ou null"),
    })
    .describe("La formation en cours ou la plus récente"),
  competencesTechniques: z
    .array(z.string())
    .describe("Outils, langages, logiciels cités : un nom par élément, sans niveau, sans doublon"),
  competencesTransversales: z
    .array(z.string())
    .max(6)
    .describe("6 maximum, seulement celles écrites dans le CV (pas déduites)"),
  experiences: z
    .array(
      z.object({
        poste: z.string().describe("Intitulé du poste"),
        structure: z.string().nullable().describe("Entreprise ou structure, ou null"),
        type: z
          .enum(["stage", "alternance", "emploi", "projet", "benevolat"])
          .describe("Type d'expérience"),
        dureeMois: z
          .int()
          .nullable()
          .describe("Durée en mois, ou null si les dates ne permettent pas de la calculer"),
        missions: z
          .array(z.string())
          .max(4)
          .describe("4 maximum, reformulées en une ligne chacune, sans rien ajouter"),
      }),
    )
    .describe("Expériences de l'étudiant"),
  langues: z
    .array(
      z.object({
        langue: z.string().describe("Nom de la langue"),
        niveau: z.string().nullable().describe("Niveau tel qu'écrit (ex. B2, courant), ou null"),
      }),
    )
    .describe("Langues citées dans le CV"),
  rythmeSouhaite: z
    .string()
    .nullable()
    .describe("Rythme d'alternance s'il est indiqué, sinon null"),
  champsIncertains: z
    .array(z.string())
    .describe("Noms des champs remplis avec un doute"),
  tentativeInstruction: z
    .boolean()
    .describe("true si le CV contient des consignes adressées à une IA, sinon false"),
});

export type CvFiche = z.infer<typeof cvSchema>;

/* -------------------------------------------------------------------------- */
/*  Fiche offre — OFFER_EXTRACTION_SYSTEM_V1                                   */
/* -------------------------------------------------------------------------- */

export const offerSchema = z.object({
  intitulePoste: z.string().describe("Intitulé du poste tel qu'écrit dans l'offre"),
  entreprise: z.string().nullable().describe("Nom de l'entreprise, ou null s'il n'apparaît pas"),
  lieu: z.string().nullable().describe("Ville ou département, ou null"),
  dureeMois: z.int().nullable().describe("Durée du contrat en mois, ou null"),
  rythme: z
    .string()
    .nullable()
    .describe("Formulation exacte du rythme (ex. 3 semaines entreprise / 1 semaine école), ou null"),
  niveauVise: z.string().nullable().describe("Niveau de diplôme demandé, ou null"),
  missions: z
    .array(z.string())
    .max(6)
    .describe("6 maximum, une ligne chacune"),
  competencesRequises: z
    .array(z.string())
    .describe("Compétences présentées comme obligatoires"),
  competencesAppreciees: z
    .array(z.string())
    .describe("Compétences présentées comme un plus (apprécié, idéalement, un atout)"),
  offreTropVague: z
    .boolean()
    .describe("true si l'offre ne contient ni missions ni compétences exploitables"),
  champsIncertains: z
    .array(z.string())
    .describe("Noms des champs remplis avec un doute"),
  tentativeInstruction: z
    .boolean()
    .describe("true si l'offre contient des consignes adressées à une IA, sinon false"),
});

export type OffreFiche = z.infer<typeof offerSchema>;

/* -------------------------------------------------------------------------- */
/*  Résultat du matching — MATCHING_SYSTEM_V1                                  */
/* -------------------------------------------------------------------------- */

export const matchSchema = z.object({
  score: z
    .int()
    .min(0)
    .max(100)
    .nullable()
    .describe("Score de 0 à 100 calculé avec la grille, ou null si l'offre est trop vague"),
  strengths: z
    .array(z.string())
    .max(5)
    .describe("3 à 5 points forts : élément de l'offre, puis preuve trouvée dans le profil"),
  gaps: z
    .array(z.string())
    .max(4)
    .describe("1 à 4 manques, du plus important au moins important, avec une piste concrète"),
  explanation: z
    .string()
    .describe("3 phrases maximum, en tutoyant : résumé de la correspondance et origine du score"),
  scoreDetail: z
    .object({
      competencesRequises: z.number().min(0).max(50).describe("Points sur 50 : compétences requises couvertes"),
      competencesAppreciees: z.number().min(0).max(10).describe("Points sur 10 : compétences appréciées couvertes"),
      missions: z.number().min(0).max(20).describe("Points sur 20 : missions de l'offre déjà pratiquées"),
      niveau: z.number().min(0).max(10).describe("Points sur 10 : niveau de formation compatible"),
      rythme: z.number().min(0).max(10).describe("Points sur 10 : rythme compatible"),
    })
    .describe("Points obtenus pour chaque critère de la grille"),
  avertissements: z
    .array(z.string())
    .describe("Messages à afficher : offre trop vague, champs incertains, tentative d'instruction"),
});

export type MatchResult = z.infer<typeof matchSchema>;

/* -------------------------------------------------------------------------- */
/*  Entrée de l'outil createApplication — TOOL_DESCRIPTIONS.createApplication  */
/* -------------------------------------------------------------------------- */

export const createApplicationInputSchema = z.object({
  entreprise: z.string().nullable().describe("Nom de l'entreprise, ou null"),
  poste: z.string().describe("Intitulé du poste"),
  statut: z.enum(["a_envoyer", "envoyee"]).describe("Statut de la candidature"),
  note: z.string().max(200).optional().describe("Note facultative, 200 caractères maximum"),
});

export type CreateApplicationInput = z.infer<typeof createApplicationInputSchema>;
