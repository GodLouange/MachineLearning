import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { lireCandidatures } from "@/lib/candidatures";
import { ListeCandidatures } from "../components/ListeCandidatures";

export const metadata: Metadata = { title: "Candidatures · AlterMatch" };

export default function CandidaturesPage() {
  return (
    <main className="mx-auto flex max-w-4xl flex-col gap-6 p-8">
      <header>
        <h1 className="text-2xl font-bold">Candidatures</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Les candidatures que tu as validées depuis la page Lettre. Le score n&apos;est volontairement pas affiché ici :
          il sert à te situer, pas à classer des offres ou des candidats.
        </p>
      </header>
      <Suspense fallback={<p className="text-sm text-slate-500 dark:text-slate-400">Chargement…</p>}>
        <Contenu />
      </Suspense>
    </main>
  );
}

async function Contenu() {
  await connection(); // le fichier change à chaque validation : lecture à chaque requête
  const candidatures = await lireCandidatures();

  if (candidatures.length === 0) {
    return (
      <section className="rounded-2xl bg-white p-8 text-center shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
        <p className="font-medium">Aucune candidature pour l&apos;instant.</p>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Analyse une offre, rédige ta lettre, puis valide l&apos;ajout au suivi.
        </p>
        <Link href="/lettre" className="mt-4 inline-block text-sm font-medium text-[#4f46e5] dark:text-indigo-300">
          Aller à la page Lettre →
        </Link>
      </section>
    );
  }

  // Plus récentes en premier.
  return <ListeCandidatures candidatures={[...candidatures].reverse()} />;
}
