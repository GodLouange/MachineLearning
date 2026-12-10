import { createOllama } from "ollama-ai-provider-v2";

export const DEFAULT_MODEL_ID = "qwen3:8b";
export const DEFAULT_OLLAMA_BASE_URL = "http://127.0.0.1:11434";

export function modelId(): string {
  const configured = process.env.OLLAMA_MODEL?.trim();
  return configured || DEFAULT_MODEL_ID;
}

export function ollamaBaseUrl(): string {
  const configured = process.env.OLLAMA_BASE_URL?.trim() || DEFAULT_OLLAMA_BASE_URL;
  return configured.replace(/\/$/, "").replace(/\/(v1|api)$/, "");
}

export function localModelOptions() {
  return {
    ollama: {
      think: false,
      options: {
        num_ctx: 8192,
        num_predict: 280,
        temperature: 0.2,
      },
    },
  };
}

export function getLanguageModel() {
  const ollama = createOllama({
    baseURL: `${ollamaBaseUrl()}/api`,
  });
  return ollama.chat(modelId(), {
    think: false,
    options: {
      num_ctx: 8192,
      num_predict: 600,
      temperature: 0.2,
    },
  });
}
