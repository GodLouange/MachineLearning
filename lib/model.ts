import { google } from "@ai-sdk/google";

export const DEFAULT_MODEL_ID = "gemini-3.6-flash";

export function modelId(): string {
  const configured = process.env.GEMINI_MODEL?.trim();
  return configured || DEFAULT_MODEL_ID;
}

export function assertModelConfigured(): void {
  if (!process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim()) {
    throw new Error(
      "Clé API manquante. Copie .env.example vers .env.local, renseigne GOOGLE_GENERATIVE_AI_API_KEY, puis relance npm run dev.",
    );
  }
}

export function getLanguageModel() {
  assertModelConfigured();
  return google(modelId());
}

export function thinking(level: "minimal" | "low") {
  return {
    google: {
      thinkingConfig: {
        thinkingLevel: level,
      },
    },
  };
}
