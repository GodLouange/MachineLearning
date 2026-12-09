// Fichier serveur uniquement : ne pas importer depuis un composant client.
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";

// Fournisseur gratuit et local : Ollama, via son endpoint compatible OpenAI.
const ollama = createOpenAICompatible({
  name: "ollama",
  baseURL: process.env.OLLAMA_BASE_URL ?? "http://localhost:11434/v1",
  // Ollama accepte response_format "json_schema" : le schéma Zod est alors
  // envoyé au modèle. Sans cette option, seul "json_object" est envoyé
  // et le modèle doit deviner les noms des champs.
  supportsStructuredOutputs: true,
});

export const model = ollama(process.env.AI_MODEL ?? "qwen3:8b");
