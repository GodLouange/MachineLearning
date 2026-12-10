import { textFromPdf } from "@/lib/pdf-text";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BYTES = 5_000_000;

export async function POST(request: Request) {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return Response.json({ error: "Le fichier n'a pas pu être lu." }, { status: 400 });
  }

  const file = form.get("cv");
  if (!(file instanceof File)) {
    return Response.json({ error: "Choisis un fichier PDF." }, { status: 400 });
  }
  const name = file.name.toLowerCase();
  const looksLikePdf = name.endsWith(".pdf") || file.type === "application/pdf";
  if (!looksLikePdf) {
    return Response.json({ error: "Le fichier doit être un PDF." }, { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    return Response.json({ error: "Le PDF dépasse 5 Mo. Garde les pages du CV." }, { status: 400 });
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const header = new TextDecoder().decode(bytes.slice(0, 5));
  if (header !== "%PDF-") {
    return Response.json({ error: "Ce fichier n'est pas un PDF lisible." }, { status: 400 });
  }

  try {
    const { text, truncated } = await textFromPdf(bytes);
    if (text.length < 40) {
      return Response.json(
        {
          error:
            "Ce PDF ne contient pas de texte sélectionnable. C'est probablement un scan : copie le texte, ou saisis formation, expériences et compétences.",
        },
        { status: 422 },
      );
    }
    return Response.json({ text, truncated, name: file.name });
  } catch (error) {
    console.error("Lecture PDF interrompue", error instanceof Error ? error.name : "unknown");
    return Response.json(
      { error: "Le PDF n'a pas pu être lu. Colle le texte du CV à la place." },
      { status: 422 },
    );
  }
}
