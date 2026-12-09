// Fichier serveur uniquement : extraction du texte d'un PDF (bibliothèque unpdf).
import { extractText, getDocumentProxy } from "unpdf";
import { MESSAGES_UI } from "@/lib/prompts";
import type { Resultat } from "@/lib/analyse";

export const PDF_TAILLE_MAX = 5 * 1024 * 1024; // 5 Mo
const PAGES_MAX = 10; // un CV ou une offre tient en quelques pages
const TEXTE_MIN = 50; // en dessous : PDF scanné (image) ou vide

export async function extrairePdf(fichier: unknown, type: "cv" | "offre"): Promise<Resultat<string>> {
  if (!(fichier instanceof File) || fichier.size === 0) {
    return { ok: false, error: "Aucun fichier reçu." };
  }
  if (fichier.type !== "application/pdf") {
    return { ok: false, error: "Le fichier doit être un PDF." };
  }
  if (fichier.size > PDF_TAILLE_MAX) {
    return { ok: false, error: "PDF trop lourd (5 Mo maximum)." };
  }
  try {
    const pdf = await getDocumentProxy(new Uint8Array(await fichier.arrayBuffer()), {
      maxImageSize: 16_777_216, // protection contre les images géantes (doc unpdf)
    });
    const pages = Array.from({ length: Math.min(pdf.numPages, PAGES_MAX) }, (_, i) => i + 1);
    const { text } = await extractText(pdf, { mergePages: true, pages });
    const texte = text.replace(/[ \t]+\n/g, "\n").trim();
    if (texte.length < TEXTE_MIN) {
      return {
        ok: false,
        error:
          type === "cv"
            ? MESSAGES_UI.cvIlisible
            : "Je n'ai pas réussi à lire cette offre (PDF scanné ?). Colle son texte dans le champ.",
      };
    }
    return { ok: true, data: texte };
  } catch (e) {
    console.error("[extrairePdf]", e);
    return { ok: false, error: "Impossible de lire ce PDF." };
  }
}
