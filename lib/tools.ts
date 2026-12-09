// Fichier serveur uniquement : outils de la lettre de motivation (cours TP 2b).
import { tool } from "ai";
import { z } from "zod";
import { TOOL_DESCRIPTIONS } from "@/lib/prompts";
import { createApplicationInputSchema } from "@/lib/schemas";
import { getSession } from "@/lib/store";
import { ajouterCandidature } from "@/lib/candidatures";

const PAS_D_ANALYSE =
  "Aucune analyse n'a encore été faite. L'étudiant doit d'abord passer par la page Analyse.";

// Lecture seule. En cas d'absence de données, on renvoie une erreur lisible
// par le modèle plutôt que de lever une exception (comme dans le cours).
export const getCvProfile = tool({
  description: TOOL_DESCRIPTIONS.getCvProfile,
  inputSchema: z.object({}),
  execute: async () => {
    const { cv } = getSession();
    return cv ?? { error: PAS_D_ANALYSE };
  },
});

export const getOfferDetails = tool({
  description: TOOL_DESCRIPTIONS.getOfferDetails,
  inputSchema: z.object({}),
  execute: async () => {
    const { offre, match } = getSession();
    if (!offre || !match) return { error: PAS_D_ANALYSE };
    return {
      offre,
      matching: { score: match.score, strengths: match.strengths, gaps: match.gaps },
    };
  },
});

// Écriture : ne s'exécute qu'après validation de l'étudiant
// (toolApproval: "user-approval" dans app/api/lettre/route.ts).
export const createApplication = tool({
  description: TOOL_DESCRIPTIONS.createApplication,
  inputSchema: createApplicationInputSchema,
  execute: async (entree) => {
    const candidature = await ajouterCandidature(entree);
    return { success: true, id: candidature.id };
  },
});
