import { extractText, getDocumentProxy } from "unpdf";

const MAX_CHARS = 12_000;

export async function textFromPdf(bytes: Uint8Array): Promise<{ text: string; truncated: boolean }> {
  const document = await getDocumentProxy(bytes);
  const extracted = await extractText(document, { mergePages: true });
  const cleaned = extracted.text.replace(/\s+\n/g, "\n").replace(/[ \t]{2,}/g, " ").trim();
  return {
    text: cleaned.slice(0, MAX_CHARS),
    truncated: cleaned.length > MAX_CHARS,
  };
}
