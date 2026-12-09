import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { getSession } from "@/lib/store";
import { RedactionLettre } from "../components/RedactionLettre";

export const metadata: Metadata = { title: "Lettre · AlterMatch" };

export default function LettrePage() {
  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-6 p-8">
      <header>
        <h1 className="text-2xl font-bold">Lettre de motivation</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          L&apos;IA rédige un brouillon à partir de ton profil et de l&apos;offre analysés. Tu restes l&apos;auteur de ta
          candidature.
        </p>
      </header>
      <Suspense fallback={<p className="text-sm text-slate-500 dark:text-slate-400">Chargement…</p>}>
        <Contenu />
      </Suspense>
    </main>
  );
}

async function Contenu() {
  await connection(); // l'analyse est en mémoire serveur : lecture à chaque requête
  const { cv, offre, match } = getSession();

  if (!cv || !offre || !match) {
    return (
      <section className="rounded-2xl bg-white p-8 text-center shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
        <p className="font-medium">Aucune analyse pour l&apos;instant.</p>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Commence par comparer ton CV à une offre et calculer le score : la lettre s&apos;appuie sur ce résultat.
        </p>
        <Link href="/" className="mt-4 inline-block text-sm font-medium text-[#4f46e5] dark:text-indigo-300">
          Aller à la page Analyse →
        </Link>
      </section>
    );
  }

  return <RedactionLettre poste={offre.intitulePoste} entreprise={offre.entreprise} />;
}
