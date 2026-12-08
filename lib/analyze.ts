import {
  generateText,
  Output,
  streamText,
  tool,
  type LanguageModelUsage,
} from "ai";
import { ancrerSurExtraction, referentielInputSchema, referentielResultSchema, type ReferentielResult } from "@/lib/referentiel";
import { getLanguageModel, modelId, thinking } from "@/lib/model";
import { prompts, PROMPT_VERSION } from "@/lib/prompts";
import { assertPasteable, redactContacts } from "@/lib/redact";
import { cvSchema, matchSchema, offerSchema, type Cv, type Match, type Offer } from "@/lib/schemas";

export type AnalyzeEvent =
  | { type: "status"; phase: Phase; label: string }
  | { type: "privacy"; emails: number; phones: number }
  | { type: "extraction"; cv: Cv; offer: Offer }
  | { type: "tool"; name: "consulterReferentiel"; output: ReferentielResult }
  | {
      type: "match-partial";
      strengths?: string[];
      gaps?: string[];
      explanation?: string;
    }
  | { type: "match"; match: Match }
  | { type: "letter"; delta: string }
  | { type: "warning"; message: string }
  | {
      type: "done";
      modelId: string;
      promptVersion: string;
      usage: { inputTokens: number; outputTokens: number };
    }
  | { type: "error"; message: string; fatal: boolean };

export type Phase = "extract-cv" | "extract-offer" | "referentiel" | "analyse" | "lettre";

const usageTotals = () => ({ inputTokens: 0, outputTokens: 0 });

function addUsage(totals: { inputTokens: number; outputTokens: number }, usage?: LanguageModelUsage) {
  totals.inputTokens += usage?.inputTokens ?? 0;
  totals.outputTokens += usage?.outputTokens ?? 0;
}

function issuesOf(error: { issues: { path: PropertyKey[]; message: string }[] }): string {
  return error.issues
    .slice(0, 6)
    .map((issue) => `${issue.path.join(".") || "objet"} : ${issue.message}`)
    .join(" ; ");
}

function publicModelError(error: unknown): string {
  const message = error instanceof Error ? error.message : "";
  if (message.startsWith("Clé API manquante")) return message;
  if (/API key|API_KEY|permission|unauth/i.test(message)) {
    return "La clé API a été refusée. Vérifie GOOGLE_GENERATIVE_AI_API_KEY dans .env.local.";
  }
  if (/quota|429|resource exhausted/i.test(message)) {
    return "Le quota du modèle est atteint. Réessaie plus tard : aucun indice n'a été retenu pour cet essai.";
  }
  if (error instanceof Error && /^(Le CV|L'offre|Ce champ)/.test(error.message)) {
    return error.message;
  }
  return "Le modèle n'a pas pu terminer l'analyse. Aucun indice non validé n'est affiché comme résultat.";
}

async function extractObject<T>(
  schema: { safeParse: (value: unknown) => { success: true; data: T } | { success: false; error: { issues: { path: PropertyKey[]; message: string }[] } } },
  instructions: string,
  source: string,
  tag: "cv" | "offre",
  totals: { inputTokens: number; outputTokens: number },
  signal?: AbortSignal,
): Promise<T> {
  let reminder = "";
  let lastIssues = "objet illisible";
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const result = await generateText({
      model: getLanguageModel(),
      output: Output.object({ schema: schema as never }),
      instructions,
      prompt: reminder
        ? `<${tag}>\n${source}\n</${tag}>\n\nLa tentative précédente ne respectait pas le schéma (${lastIssues}). Reprends uniquement les faits du texte.`
        : `<${tag}>\n${source}\n</${tag}>`,
      providerOptions: thinking("minimal"),
      maxOutputTokens: 4096,
      abortSignal: signal,
      maxRetries: 1,
    });
    addUsage(totals, result.usage);
    const parsed = schema.safeParse(result.output);
    if (parsed.success) return parsed.data;
    lastIssues = issuesOf(parsed.error);
    reminder = lastIssues;
  }
  throw new Error(
    tag === "cv"
      ? "CV illisible pour l'extraction. Colle un texte plus simple (formation, expériences, compétences), ou saisis-le à la main."
      : "L'offre est illisible pour l'extraction. Colle les missions et les compétences demandées en texte.",
  );
}

function stringsOf(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const items = value.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
  return items.length ? items : undefined;
}

export async function* analyze(
  cvText: string,
  offerText: string,
  signal?: AbortSignal,
): AsyncGenerator<AnalyzeEvent> {
  const totals = usageTotals();
  try {
    const cvSource = assertPasteable(cvText, "Le CV");
    const offerSource = assertPasteable(offerText, "L'offre");
    const cvRedacted = redactContacts(cvSource);
    const offerRedacted = redactContacts(offerSource);
    yield {
      type: "privacy",
      emails: cvRedacted.emails + offerRedacted.emails,
      phones: cvRedacted.phones + offerRedacted.phones,
    };

    yield { type: "status", phase: "extract-cv", label: "Lecture du CV" };
    const cv = await extractObject(cvSchema, prompts.extractCv, cvRedacted.text, "cv", totals, signal);

    yield { type: "status", phase: "extract-offer", label: "Lecture de l'offre" };
    const offer = await extractObject(
      offerSchema,
      prompts.extractOffer,
      offerRedacted.text,
      "offre",
      totals,
      signal,
    );
    yield { type: "extraction", cv, offer };

    yield { type: "status", phase: "referentiel", label: "Appel du référentiel" };
    const referentielTool = tool({
      description:
        "Compare des libellés de compétences déjà extraits et le rythme d'alternance. À appeler avant toute conclusion. N'ajoute aucune compétence absente des textes.",
      inputSchema: referentielInputSchema,
      execute: async (input) =>
        ancrerSurExtraction(
          input,
          cv.competences,
          [...offer.competencesRequises, ...offer.competencesSouhaitees],
          cv.disponibilite,
          offer.rythme,
        ),
    });

    const toolPass = await generateText({
      model: getLanguageModel(),
      instructions: prompts.callReferentiel,
      prompt: `CV extrait :\n${JSON.stringify(cv)}\n\nOffre extraite :\n${JSON.stringify(offer)}`,
      tools: { consulterReferentiel: referentielTool },
      toolChoice: { type: "tool", toolName: "consulterReferentiel" },
      providerOptions: thinking("minimal"),
      maxOutputTokens: 2048,
      abortSignal: signal,
      maxRetries: 1,
    });
    addUsage(totals, toolPass.usage);

    const toolResult = toolPass.toolResults.find((item) => item.toolName === "consulterReferentiel");
    const grounded = referentielResultSchema.safeParse(toolResult?.output);
    if (!toolResult || !grounded.success) {
      yield {
        type: "error",
        fatal: true,
        message:
          "Le modèle n'a pas appelé le référentiel de façon exploitable. Aucun indice n'a été calculé.",
      };
      return;
    }
    yield { type: "tool", name: "consulterReferentiel", output: grounded.data };

    yield { type: "status", phase: "analyse", label: "Indice de préparation" };
    const matchPrompt = `CV extrait :\n${JSON.stringify(cv)}\n\nOffre extraite :\n${JSON.stringify(offer)}\n\nRésultat du référentiel :\n${JSON.stringify(grounded.data)}`;
    const matchStream = streamText({
      model: getLanguageModel(),
      instructions: prompts.match,
      prompt: matchPrompt,
      output: Output.object({
        schema: matchSchema,
        name: "indice_de_preparation",
        description:
          "Indice personnel pour préparer une candidature. Pas une décision de recrutement.",
      }),
      providerOptions: thinking("low"),
      maxOutputTokens: 4096,
      abortSignal: signal,
      maxRetries: 1,
    });

    try {
      for await (const partial of matchStream.partialOutputStream) {
        if (!partial || typeof partial !== "object") continue;
        const record = partial as Record<string, unknown>;
        yield {
          type: "match-partial",
          strengths: stringsOf(record.strengths),
          gaps: stringsOf(record.gaps),
          explanation: typeof record.explanation === "string" ? record.explanation : undefined,
        };
      }
    } catch (error) {
      if (signal?.aborted) return;
      console.error("Flux d'indice interrompu", error instanceof Error ? error.name : "unknown");
    }
    addUsage(totals, await matchStream.usage);

    let match = matchSchema.safeParse(await matchStream.output);
    if (!match.success) {
      const repair = await generateText({
        model: getLanguageModel(),
        instructions: prompts.match,
        prompt: `${matchPrompt}\n\nLa réponse précédente ne respectait pas le schéma (${issuesOf(match.error)}). Produis un objet valide, sans inventer de faits.`,
        output: Output.object({ schema: matchSchema, name: "indice_de_preparation" }),
        providerOptions: thinking("low"),
        maxOutputTokens: 4096,
        abortSignal: signal,
        maxRetries: 1,
      });
      addUsage(totals, repair.usage);
      match = matchSchema.safeParse(repair.output);
    }
    if (!match.success) {
      yield {
        type: "error",
        fatal: true,
        message:
          "L'indice produit n'a pas passé la validation. Il n'est pas affiché, pour éviter un chiffre faux.",
      };
      return;
    }
    yield { type: "match", match: match.data };

    yield { type: "status", phase: "lettre", label: "Brouillon de lettre" };
    const letterStream = streamText({
      model: getLanguageModel(),
      instructions: prompts.letter,
      prompt: `${matchPrompt}\n\nIndice validé :\n${JSON.stringify(match.data)}`,
      providerOptions: thinking("minimal"),
      maxOutputTokens: 2048,
      abortSignal: signal,
      maxRetries: 1,
    });

    let letterChars = 0;
    try {
      for await (const delta of letterStream.textStream) {
        letterChars += delta.length;
        yield { type: "letter", delta };
      }
    } catch (error) {
      if (signal?.aborted) return;
      console.error("Flux de lettre interrompu", error instanceof Error ? error.name : "unknown");
    }
    addUsage(totals, await letterStream.usage);
    if (letterChars < 40) {
      yield {
        type: "warning",
        message:
          "L'indice validé reste affiché. Le brouillon de lettre est incomplet : tu peux relancer seulement si tu en as besoin.",
      };
    }

    yield {
      type: "done",
      modelId: modelId(),
      promptVersion: PROMPT_VERSION,
      usage: totals,
    };
  } catch (error) {
    if (signal?.aborted || (error instanceof Error && error.name === "AbortError")) return;
    console.error("Analyse interrompue", error instanceof Error ? error.name : "unknown");
    yield { type: "error", message: publicModelError(error), fatal: true };
  }
}
