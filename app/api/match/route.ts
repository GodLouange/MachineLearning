import { analyze, type AnalyzeEvent } from "@/lib/analyze";
import { consumeRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function clientKey(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || "local";
}

export async function POST(request: Request) {
  const limit = consumeRateLimit(clientKey(request));
  if (!limit.ok) {
    return Response.json(
      {
        error: `Trop d'analyses pour l'instant. Réessaie dans ${limit.retryMinutes} min. Aucun dossier n'est conservé.`,
      },
      { status: 429 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Requête illisible." }, { status: 400 });
  }

  const cvText = typeof (body as { cvText?: unknown }).cvText === "string" ? (body as { cvText: string }).cvText : "";
  const offerText =
    typeof (body as { offerText?: unknown }).offerText === "string"
      ? (body as { offerText: string }).offerText
      : "";

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: AnalyzeEvent) => {
        controller.enqueue(
          encoder.encode(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`),
        );
      };
      const ping = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(`: ping\n\n`));
        } catch {
          clearInterval(ping);
        }
      }, 3000);
      try {
        for await (const event of analyze(cvText, offerText, request.signal)) {
          send(event);
        }
      } catch (error) {
        if (!request.signal.aborted) {
          console.error("Flux HTTP interrompu", error instanceof Error ? error.name : "unknown");
          send({
            type: "error",
            fatal: true,
            message: "Le flux a été coupé. Si un indice validé était déjà affiché, il reste valable.",
          });
        }
      } finally {
        clearInterval(ping);
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
