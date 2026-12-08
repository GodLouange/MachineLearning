import { z } from "zod";

type Family = {
  id: string;
  label: string;
  synonyms: string[];
};

const FAMILIES: Family[] = [
  { id: "javascript", label: "JavaScript", synonyms: ["javascript", "js", "ecmascript"] },
  { id: "typescript", label: "TypeScript", synonyms: ["typescript"] },
  { id: "react", label: "React", synonyms: ["react", "react.js", "reactjs"] },
  { id: "node", label: "Node.js", synonyms: ["node", "node.js", "nodejs"] },
  { id: "html", label: "HTML", synonyms: ["html", "html5"] },
  { id: "css", label: "CSS", synonyms: ["css", "css3"] },
  { id: "sql", label: "SQL", synonyms: ["sql", "postgresql", "postgres", "mysql"] },
  { id: "api", label: "API REST", synonyms: ["api rest", "rest", "api"] },
  { id: "git", label: "Git", synonyms: ["git", "github", "gitlab"] },
  { id: "tests", label: "Tests", synonyms: ["tests", "test", "jest", "vitest"] },
  { id: "python", label: "Python", synonyms: ["python"] },
  { id: "java", label: "Java", synonyms: ["java"] },
  { id: "docker", label: "Docker", synonyms: ["docker"] },
  { id: "accessibilite", label: "Accessibilité", synonyms: ["accessibilite", "a11y"] },
  { id: "figma", label: "Figma", synonyms: ["figma"] },
  { id: "excel", label: "Tableur", synonyms: ["excel", "tableur"] },
  { id: "compta", label: "Comptabilité", synonyms: ["comptabilite", "comptable", "tva", "sage"] },
  { id: "marketing", label: "Marketing", synonyms: ["marketing", "seo"] },
  { id: "data", label: "Données", synonyms: ["power bi", "pandas", "analyse de donnees"] },
  { id: "anglais", label: "Anglais", synonyms: ["anglais", "english"] },
  { id: "equipe", label: "Travail en équipe", synonyms: ["travail en equipe", "equipe"] },
];

const STOPWORDS = new Set(["de", "du", "des", "et", "en", "au", "aux", "la", "le", "les"]);

export function normalizeSkill(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[.+#]/g, " ")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function skillTokens(value: string): string[] {
  return normalizeSkill(value)
    .split(" ")
    .filter((token) => token.length >= 2 && !STOPWORDS.has(token));
}

export function familyOf(skill: string): Family | undefined {
  const tokens = skillTokens(skill);
  if (!tokens.length) return undefined;
  return FAMILIES.find((family) =>
    family.synonyms.some((synonym) => {
      const synonymTokens = skillTokens(synonym);
      return synonymTokens.length > 0 && synonymTokens.every((token) => tokens.includes(token));
    }),
  );
}

export function skillsAlign(left: string, right: string): boolean {
  const leftFamily = familyOf(left);
  const rightFamily = familyOf(right);
  if (leftFamily && rightFamily && leftFamily.id === rightFamily.id) return true;
  const leftTokens = skillTokens(left);
  const rightTokens = skillTokens(right);
  if (!leftTokens.length || !rightTokens.length) return false;
  const [small, big] =
    leftTokens.length <= rightTokens.length
      ? [leftTokens, rightTokens]
      : [rightTokens, leftTokens];
  return small.every((token) => big.includes(token));
}

export const referentielInputSchema = z.object({
  competencesCv: z
    .array(z.string())
    .max(30)
    .describe("Compétences citées dans le CV extrait, sans en ajouter."),
  competencesOffre: z
    .array(z.string())
    .max(30)
    .describe("Compétences requises ou souhaitées de l'offre extraite, sans en ajouter."),
  rythmeCv: z.string().describe("Disponibilité extraite du CV."),
  rythmeOffre: z.string().describe("Rythme extrait de l'offre."),
});

export type ReferentielInput = z.infer<typeof referentielInputSchema>;

const correspondanceSchema = z.object({
  demande: z.string(),
  trouveDansCv: z.string(),
  famille: z.string(),
});

export const referentielResultSchema = z.object({
  correspondances: z.array(correspondanceSchema),
  demandesSansEquivalent: z.array(z.string()),
  competencesCvHorsDemande: z.array(z.string()),
  rythme: z.object({
    detail: z.string(),
  }),
  propositionsIgnorees: z.array(z.string()),
  avertissement: z.string(),
});

export type ReferentielResult = z.infer<typeof referentielResultSchema>;

function dayMarks(text: string): number[] {
  const normalized = normalizeSkill(text);
  const marks = new Set<number>();
  for (const match of normalized.matchAll(/(\d)\s*(?:j|jour)/g)) {
    marks.add(Number(match[1]));
  }
  return [...marks].sort();
}

function rhythmDetail(cvRhythm: string, offerRhythm: string): string {
  const cvDays = dayMarks(cvRhythm);
  const offerDays = dayMarks(offerRhythm);
  if (!cvDays.length || !offerDays.length) {
    return "Au moins un des deux textes ne donne pas de volume en jours. À vérifier avec l'école et l'entreprise. Ce référentiel ne dit pas si un contrat est juridiquement possible.";
  }
  const same =
    cvDays.length === offerDays.length && cvDays.every((day, index) => day === offerDays[index]);
  if (same) {
    return `Les deux textes mentionnent les mêmes volumes de jours (${cvDays.join(" et ")}). Confirme le calendrier exact : ce référentiel ne valide pas un contrat.`;
  }
  return `Les volumes de jours diffèrent (CV : ${cvDays.join(" et ")}, offre : ${offerDays.join(" et ")}). C'est un point à clarifier avant d'envoyer, pas un refus automatique.`;
}

export function consulterReferentiel(
  input: ReferentielInput & { propositionsIgnorees?: string[] },
): ReferentielResult {
  const correspondances: ReferentielResult["correspondances"] = [];
  const demandesSansEquivalent: string[] = [];

  for (const demande of input.competencesOffre) {
    const trouveDansCv = input.competencesCv.find((skill) => skillsAlign(demande, skill));
    if (trouveDansCv) {
      correspondances.push({
        demande,
        trouveDansCv,
        famille: familyOf(demande)?.label ?? familyOf(trouveDansCv)?.label ?? "Libellé proche",
      });
    } else {
      demandesSansEquivalent.push(demande);
    }
  }

  const competencesCvHorsDemande = input.competencesCv.filter(
    (skill) => !input.competencesOffre.some((demande) => skillsAlign(skill, demande)),
  );

  return referentielResultSchema.parse({
    correspondances: correspondances.slice(0, 12),
    demandesSansEquivalent: demandesSansEquivalent.slice(0, 12),
    competencesCvHorsDemande: competencesCvHorsDemande.slice(0, 12),
    rythme: { detail: rhythmDetail(input.rythmeCv, input.rythmeOffre) },
    propositionsIgnorees: input.propositionsIgnorees ?? [],
    avertissement:
      "Référentiel pédagogique partiel. Il rapproche des libellés, il ne mesure pas une personne et il ne tranche pas une embauche.",
  });
}

export function ancrerSurExtraction(
  proposed: ReferentielInput,
  extractedCv: string[],
  extractedOffer: string[],
  rythmeCv: string,
  rythmeOffre: string,
): ReferentielResult {
  const corpus = [...extractedCv, ...extractedOffer];
  const propositionsIgnorees = [...proposed.competencesCv, ...proposed.competencesOffre].filter(
    (skill) => skill.trim().length > 0 && !corpus.some((item) => skillsAlign(skill, item)),
  );

  return consulterReferentiel({
    competencesCv: extractedCv,
    competencesOffre: extractedOffer,
    rythmeCv,
    rythmeOffre,
    propositionsIgnorees,
  });
}
