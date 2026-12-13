import {
  streamText,
  convertToModelMessages,
  consumeStream,
  createUIMessageStreamResponse,
  toUIMessageStream,
  isStepCount,
  type UIMessage,
} from "ai";
import { model } from "@/lib/ai";
import { PROMPTS, PROMPTS_VERSIONS, withTon, type TonLettre } from "@/lib/prompts";
import { rateLimit, LIMITES, cleUtilisateur, messageLimite } from "@/lib/rate-limit";
import { enregistrerTrace } from "@/lib/trace";
import { getCvProfile, getOfferDetails, createApplication } from "@/lib/tools";

// Le cours met 30 s ; qwen3:8b en local prend 30 à 60 s (réflexion désactivée).
// maxDuration n'est utilisé que par les plateformes de déploiement
// (en local, pas de limite) : on garde une marge.
export const maxDuration = 600;

export async function POST(req: Request) {
  // Limite de requêtes par utilisateur (cours « Coûts & performance »).
  const limite = rateLimit(`lettre:${cleUtilisateur(req.headers)}`, LIMITES.lettre.limit, LIMITES.lettre.windowMs);
  if (!limite.ok) {
    return Response.json(
      { error: messageLimite(limite.retryAfter) },
      { status: 429, headers: { "Retry-After": String(limite.retryAfter) } },
    );
  }

  const { messages }: { messages: UIMessage[] } = await req.json();
  // Le ton est envoyé dans les métadonnées du message de l'étudiant.
  const premier = messages.find((m) => m.role === "user");
  const ton = (premier?.metadata as { ton?: string } | undefined)?.ton;
  const tonValide: TonLettre = ton === "dynamique" ? "dynamique" : "formel";
  // Bouton « Ajouter au suivi » : le dernier message de l'étudiant le demande.
  const dernier = messages.at(-1);
  const demandeSuivi =
    dernier?.role === "user" && (dernier.metadata as { action?: string } | undefined)?.action === "suivi";

  // Next.js signale la déconnexion avec ResponseAborted. Le modèle reçoit un AbortError standard.
  const interruption = new AbortController();
  if (req.signal.aborted) {
    interruption.abort();
  } else {
    req.signal.addEventListener("abort", () => interruption.abort(), { once: true });
  }

  const debut = Date.now();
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
    abortSignal: interruption.signal,
    // Cours « Coûts & performance », § 6 : abandon si le modèle local ne répond plus.
    timeout: { totalMs: Number(process.env.AI_TIMEOUT_MS) || 600_000 },
    // Cours « Observabilité » : durée, tokens et outils appelés pour chaque lettre.
    onEnd: async ({ totalUsage, steps }) => {
      await enregistrerTrace({
        fonction: "lettre",
        versionPrompt: PROMPTS_VERSIONS.lettre,
        ok: true,
        latenceMs: Date.now() - debut,
        inputTokens: totalUsage.inputTokens ?? null,
        outputTokens: totalUsage.outputTokens ?? null,
        tailleEntree: null,
        outils: steps.flatMap((s) => s.toolCalls.map((c) => c.toolName)),
      });
    },
  });

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({ stream: result.stream }),
    consumeSseStream: consumeStream,
  });
}
