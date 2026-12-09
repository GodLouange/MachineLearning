import { generateText } from "ai";
import { model } from "@/lib/ai";

export async function GET() {
  const { text, usage } = await generateText({
    model,
    instructions: "Tu es un assistant concis. Tu réponds en une phrase.",
    prompt: "Qu'est-ce qu'un token ?",
    temperature: 0.2,
    maxOutputTokens: 2000,
  });

  return Response.json({ text, usage });
}
