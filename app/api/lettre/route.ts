import {
  streamText,
  convertToModelMessages,
  createUIMessageStreamResponse,
  toUIMessageStream,
  isStepCount,
  type UIMessage,
} from "ai";
import { model } from "@/lib/ai";
import { PROMPTS, withTon, type TonLettre } from "@/lib/prompts";
import { getCvProfile, getOfferDetails, createApplication } from "@/lib/tools";

// Le cours met 30 s ; qwen3:8b en local prend 30 à 60 s (réflexion désactivée).
// maxDuration n'est utilisé que par les plateformes de déploiement
// (en local, pas de limite) : on garde une marge.
export const maxDuration = 600;

export async function POST(req: Request) {
  const { messages }: { messages: UIMessage[] } = await req.json();
  // Le ton est envoyé dans les métadonnées du message de l'étudiant.
  const premier = messages.find((m) => m.role === "user");
  const ton = (premier?.metadata as { ton?: string } | undefined)?.ton;
  const tonValide: TonLettre = ton === "dynamique" ? "dynamique" : "formel";
  // Bouton « Ajouter au suivi » : le dernier message de l'étudiant le demande.
  const dernier = messages.at(-1);
  const demandeSuivi =
    dernier?.role === "user" && (dernier.metadata as { action?: string } | undefined)?.action === "suivi";

  const result = streamText({
    model,
    instructions: withTon(PROMPTS.lettre, tonValide),
    messages: await convertToModelMessages(messages),
    tools: { getCvProfile, getOfferDetails, createApplication },
    // createApplication ne s'exécute qu'après accord de l'étudiant.
    toolApproval: { createApplication: "user-approval" },
    stopWhen: isStepCount(5),
    // Sur demande explicite de l'étudiant, la première étape doit appeler
    // createApplication ; l'outil reste soumis à sa validation.
    prepareStep: ({ stepNumber }) =>
      demandeSuivi && stepNumber === 0
        ? { toolChoice: { type: "tool", toolName: "createApplication" }, activeTools: ["createApplication"] }
        : undefined,
    maxOutputTokens: 4000,
  });

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({ stream: result.stream }),
  });
}
