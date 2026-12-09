// Fichier serveur uniquement : suivi des candidatures dans data/candidatures.json
// (même principe que createTicket / data/tickets.json dans le cours TP 2b).
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { CreateApplicationInput } from "@/lib/schemas";

export type StatutCandidature = CreateApplicationInput["statut"];

export type Candidature = CreateApplicationInput & {
  id: number;
  createdAt: string; // date ISO
};

const FICHIER = path.join(process.cwd(), "data", "candidatures.json");

export async function lireCandidatures(): Promise<Candidature[]> {
  const contenu = await readFile(FICHIER, "utf-8").catch(() => "[]");
  try {
    const donnees: unknown = JSON.parse(contenu);
    return Array.isArray(donnees) ? (donnees as Candidature[]) : [];
  } catch {
    return [];
  }
}

async function ecrire(candidatures: Candidature[]): Promise<void> {
  await mkdir(path.dirname(FICHIER), { recursive: true });
  await writeFile(FICHIER, JSON.stringify(candidatures, null, 2));
}

export async function ajouterCandidature(entree: CreateApplicationInput): Promise<Candidature> {
  const candidatures = await lireCandidatures();
  const id = candidatures.reduce((max, c) => Math.max(max, c.id), 0) + 1;
  const nouvelle: Candidature = { id, ...entree, createdAt: new Date().toISOString() };
  candidatures.push(nouvelle);
  await ecrire(candidatures);
  return nouvelle;
}

export async function changerStatut(id: number, statut: StatutCandidature): Promise<boolean> {
  const candidatures = await lireCandidatures();
  const candidature = candidatures.find((c) => c.id === id);
  if (!candidature) return false;
  candidature.statut = statut;
  await ecrire(candidatures);
  return true;
}
