"use client";

import { useState, useTransition } from "react";
import { changerStatutAction } from "@/app/actions";
import type { Candidature, StatutCandidature } from "@/lib/candidatures";

const LIBELLES: Record<StatutCandidature, string> = {
  a_envoyer: "À envoyer",
  envoyee: "Envoyée",
};

export function ListeCandidatures({ candidatures }: { candidatures: Candidature[] }) {
  return (
    <ul className="flex flex-col gap-3">
      {candidatures.map((c) => (
        <LigneCandidature key={c.id} candidature={c} />
      ))}
    </ul>
  );
}

function LigneCandidature({ candidature }: { candidature: Candidature }) {
  const [statut, setStatut] = useState(candidature.statut);
  const [erreur, setErreur] = useState(false);
  const [pending, startTransition] = useTransition();

  const changer = (nouveau: StatutCandidature) => {
    const ancien = statut;
    setStatut(nouveau);
    setErreur(false);
    startTransition(async () => {
      const ok = await changerStatutAction(candidature.id, nouveau).catch(() => false);
      if (!ok) {
        setStatut(ancien);
        setErreur(true);
      }
    });
  };

  return (
    <li className="flex flex-wrap items-start justify-between gap-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
      <div className="min-w-0">
        <p className="font-semibold">{candidature.poste}</p>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {candidature.entreprise ?? "Entreprise non précisée"} · ajoutée le{" "}
          {new Date(candidature.createdAt).toLocaleDateString("fr-FR")}
        </p>
        {candidature.note && <p className="mt-1 text-sm">{candidature.note}</p>}
        {erreur && <p className="mt-1 text-sm text-red-700 dark:text-red-300">Le statut n&apos;a pas pu être modifié.</p>}
      </div>
      <label className="flex items-center gap-2 text-sm">
        <span className="text-slate-500 dark:text-slate-400">Statut</span>
        <select
          value={statut}
          disabled={pending}
          onChange={(e) => changer(e.target.value as StatutCandidature)}
          className={`rounded-lg border px-2 py-1 font-medium dark:bg-slate-800 ${
            statut === "envoyee"
              ? "border-emerald-300 text-emerald-700 dark:border-emerald-800 dark:text-emerald-400"
              : "border-amber-300 text-amber-700 dark:border-amber-800 dark:text-amber-400"
          }`}
        >
          {Object.entries(LIBELLES).map(([valeur, libelle]) => (
            <option key={valeur} value={valeur}>
              {libelle}
            </option>
          ))}
        </select>
      </label>
    </li>
  );
}
