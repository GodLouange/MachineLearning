import { generateText, streamText, tool, type LanguageModelUsage } from "ai";
import { ancrerSurExtraction, referentielInputSchema, referentielResultSchema, type ReferentielResult } from "@/lib/referentiel";
import { getLanguageModel, localModelOptions, modelId, ollamaBaseUrl } from "@/lib/model";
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

const SHAPE_CV =
  '{"formation":{"intitule":"","etablissement":"","niveau":""},"experiences":[{"intitule":"","contexte":"","faits":[""]}],"competences":[""],"langues":[""],"disponibilite":""}';
const SHAPE_OFFER =
  '{"intitule":"","organisation":"","localisation":"","niveauAttendu":"","rythme":"","missions":[""],"competencesRequises":[""],"competencesSouhaitees":[""]}';
const SHAPE_MATCH = '{"score":0,"strengths":[""],"gaps":[""],"explanation":""}';

function callSignal(parent?: AbortSignal): AbortSignal {
  const deadline = AbortSignal.timeout(8 * 60 * 1000);
  return parent ? AbortSignal.any([parent, deadline]) : deadline;
}

function normalizeJson(value: unknown): unknown {
  if (typeof value === "string") return value.trim() || "Non indiqué";
  if (Array.isArray(value)) {
    return value.map(normalizeJson).filter((item) => item !== "Non indiqué");
  }
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, normalizeJson(item)]));
  }
  return value;
}

function normalizeExtraction(tag: "cv" | "offre", value: unknown): unknown {
  const normalized = normalizeJson(value);
  if (!normalized || typeof normalized !== "object" || Array.isArray(normalized)) return normalized;
  const record = normalized as Record<string, unknown>;
  if (tag === "cv" && typeof record.formation === "string") {
    record.formation = {
      intitule: record.formation,
      etablissement: "Non indiqué",
      niveau: "Non indiqué",
    };
  }
  if (tag === "cv" && Array.isArray(record.experiences)) {
    record.experiences = record.experiences.map((item) =>
      typeof item === "string" ? { intitule: item, contexte: "Non indiqué", faits: [] } : item,
    );
  }
  return record;
}

function parseModelJson(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const raw = (fenced?.[1] ?? text).trim();
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start < 0 || end <= start) {
    throw new Error("Réponse sans objet JSON.");
  }
  return JSON.parse(raw.slice(start, end + 1));
}

function isTimeout(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  if (error.name === "TimeoutError") return true;
  const cause = "cause" in error ? error.cause : undefined;
  return cause instanceof Error && cause.name === "TimeoutError";
}

function publicModelError(error: unknown): string {
  const message = error instanceof Error ? error.message : "";
  if (isTimeout(error)) {
    return "Ollama n'a pas fini une étape en 8 minutes. Relance l'analyse. Le compteur doit avancer ; s'il reste à zéro, recharge la page.";
  }
  if (/ECONNREFUSED|fetch failed|ENOTFOUND|network/i.test(message)) {
    return `Ollama ne répond pas sur ${ollamaBaseUrl()}. Ouvre l'application Ollama, puis réessaie.`;
  }
  if (/not found/i.test(message) && /model/i.test(message)) {
    return `Le modèle ${modelId()} n'est pas installé. Dans un terminal : ollama pull ${modelId()}`;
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
    const shape = tag === "cv" ? SHAPE_CV : SHAPE_OFFER;
    const result = await generateText({
      model: getLanguageModel(),
      instructions: `${instructions}\nRéponds uniquement avec un JSON de cette forme, sans markdown : ${shape}`,
      prompt: reminder
        ? `/no_think\n<${tag}>\n${source}\n</${tag}>\n\nLa tentative précédente ne respectait pas le schéma (${lastIssues}). Reprends uniquement les faits du texte.`
        : `/no_think\n<${tag}>\n${source}\n</${tag}>`,
      temperature: 0.2,
      maxOutputTokens: 280,
      providerOptions: localModelOptions(),
      abortSignal: callSignal(signal),
      maxRetries: 0,
    });
    addUsage(totals, result.usage);
    let payload: unknown;
    try {
      payload = normalizeExtraction(tag, parseModelJson(result.text));
    } catch {
      lastIssues = "JSON illisible";
      reminder = lastIssues;
      continue;
    }
    const parsed = schema.safeParse(payload);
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
      prompt: `/no_think\nCV extrait :\n${JSON.stringify(cv)}\n\nOffre extraite :\n${JSON.stringify(offer)}`,
      tools: { consulterReferentiel: referentielTool },
      toolChoice: { type: "tool", toolName: "consulterReferentiel" },
      temperature: 0.2,
      maxOutputTokens: 280,
      providerOptions: localModelOptions(),
      abortSignal: callSignal(signal),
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
    const matchPrompt = `/no_think\nCV extrait :\n${JSON.stringify(cv)}\n\nOffre extraite :\n${JSON.stringify(offer)}\n\nRésultat du référentiel :\n${JSON.stringify(grounded.data)}`;
    const matchResult = await generateText({
      model: getLanguageModel(),
      instructions: `${prompts.match}\nRéponds uniquement avec ce JSON, sans markdown : ${SHAPE_MATCH}`,
      prompt: matchPrompt,
      temperature: 0.2,
      maxOutputTokens: 280,
      providerOptions: localModelOptions(),
      abortSignal: callSignal(signal),
      maxRetries: 0,
    });
    addUsage(totals, matchResult.usage);
    let matchPayload: unknown = null;
    try {
      matchPayload = normalizeJson(parseModelJson(matchResult.text));
      if (matchPayload && typeof matchPayload === "object" && "score" in matchPayload) {
        const score = (matchPayload as { score: unknown }).score;
        if (typeof score === "string") (matchPayload as { score: number }).score = Number(score);
      }
    } catch {
      matchPayload = null;
    }
    let match = matchSchema.safeParse(matchPayload);
    if (!match.success) {
      const repair = await generateText({
        model: getLanguageModel(),
        instructions: `${prompts.match}\nRéponds uniquement avec ce JSON, sans markdown : ${SHAPE_MATCH}`,
        prompt: `${matchPrompt}\n\nLa réponse précédente était invalide (${issuesOf(match.error)}). Reprends sans inventer de faits.`,
        temperature: 0.2,
        maxOutputTokens: 280,
        providerOptions: localModelOptions(),
        abortSignal: callSignal(signal),
        maxRetries: 0,
      });
      addUsage(totals, repair.usage);
      try {
        match = matchSchema.safeParse(parseModelJson(repair.text));
      } catch {
        match = matchSchema.safeParse(null);
      }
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
      temperature: 0.2,
      maxOutputTokens: 280,
      providerOptions: localModelOptions(),
      abortSignal: callSignal(signal),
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
    if (isTimeout(error)) {
      yield {
        type: "error",
        fatal: true,
        message: publicModelError(error),
      };
      return;
    }
    if (signal?.aborted || (error instanceof Error && error.name === "AbortError")) return;
    console.error("Analyse interrompue", error instanceof Error ? error.name : "unknown");
    yield { type: "error", message: publicModelError(error), fatal: true };
  }
}
