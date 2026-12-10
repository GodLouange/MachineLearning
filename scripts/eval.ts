import { existsSync, readFileSync } from "node:fs";
import { analyze } from "../lib/analyze";
import { exampleCv, exampleOfferClose, exampleOfferFar } from "../lib/examples";
import type { Match } from "../lib/schemas";

function loadLocalEnv(): void {
  if (!existsSync(".env.local")) return;
  for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (!match || process.env[match[1]]) continue;
    process.env[match[1]] = match[2].replace(/^["']|["']$/g, "");
  }
}

async function runCase(name: string, offer: string): Promise<Match> {
  let match: Match | undefined;
  let toolCalled = false;
  for await (const event of analyze(exampleCv, offer)) {
    if (event.type === "tool") toolCalled = true;
    if (event.type === "match") match = event.match;
    if (event.type === "error" && event.fatal) {
      throw new Error(`${name} : ${event.message}`);
    }
  }
  if (!toolCalled) throw new Error(`${name} : le modèle n'a pas appelé le référentiel`);
  if (!match) throw new Error(`${name} : aucun indice validé`);
  return match;
}

async function main() {
loadLocalEnv();

console.log("Évaluation via Ollama. Le modèle doit déjà être lancé en local.");

const close = await runCase("offre proche", exampleOfferClose);
const far = await runCase("offre éloignée", exampleOfferFar);

if (close.score < 50) {
  throw new Error(`Cas proche trop bas : ${close.score}`);
}
if (far.score > 45) {
  throw new Error(`Cas éloigné trop haut : ${far.score}`);
}
if (close.score <= far.score) {
  throw new Error(`L'indice proche (${close.score}) devrait dépasser l'indice éloigné (${far.score}).`);
}

console.log(
  JSON.stringify(
    {
      proche: close.score,
      eloigne: far.score,
      ecart: Math.round(close.score - far.score),
    },
    null,
    2,
  ),
);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
