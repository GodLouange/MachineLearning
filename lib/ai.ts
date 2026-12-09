// Fichier serveur uniquement : ne pas importer depuis un composant client.
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { defaultSettingsMiddleware, wrapLanguageModel } from "ai";

// Fournisseur gratuit et local : Ollama, via son endpoint compatible OpenAI.
const ollama = createOpenAICompatible({
  name: "ollama",
  baseURL: process.env.OLLAMA_BASE_URL ?? "http://localhost:11434/v1",
  // Ollama accepte response_format "json_schema" : le schéma Zod est alors
  // envoyé au modèle. Sans cette option, seul "json_object" est envoyé
  // et le modèle doit deviner les noms des champs.
  supportsStructuredOutputs: true,
});

// qwen3 « réfléchit » avant chaque réponse, ce qui multiplie le temps de calcul.
// On désactive ce mode pour tous les appels : le fournisseur envoie
// providerOptions.ollama.reasoningEffort dans le corps sous la forme
// "reasoning_effort": "none", qu'Ollama comprend (mesuré : plus de champ
// "reasoning", JSON toujours valide, réponse ~6x plus rapide sur un test court).
export const model = wrapLanguageModel({
  model: ollama(process.env.AI_MODEL ?? "qwen3:8b"),
  middleware: defaultSettingsMiddleware({
    settings: { providerOptions: { ollama: { reasoningEffort: "none" } } },
  }),
});
