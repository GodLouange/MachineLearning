"use client";

import { useState, useTransition } from "react";
import { extractFichesAction, matchAction } from "./actions";
import type { CvFiche, MatchResult, OffreFiche } from "@/lib/schemas";
import { MESSAGES_UI } from "@/lib/prompts";
import { FicheCv } from "./components/FicheCv";
import { FicheOffre } from "./components/FicheOffre";
import { ResultatMatch } from "./components/ResultatMatch";
import { ThemeToggle } from "./components/ThemeToggle";
import { ImportPdf } from "./components/ImportPdf";

const TAILLE_MIN = 50; // identique à lib/analyse.ts

const BOUTON =
  "rounded-lg bg-[#4f46e5] px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50";

const EXEMPLE_CV = "Léa Martin\nÉtudiante en Licence professionnelle Métiers de la data\nIUT de Lyon, année 2026-2027\nRecherche une alternance de 12 mois, rythme 3 semaines en entreprise / 1 semaine à l'école.\n\nCOMPÉTENCES\nSQL, Excel (tableaux croisés dynamiques), Python (pandas), Google Sheets\nTravail en équipe, rigueur, communication\n\nEXPÉRIENCES\nStage – Assistante data, Coop'Lumière (Villeurbanne), avril 2026 à juin 2026\n- Écriture de requêtes SQL pour le reporting mensuel des ventes\n- Création de tableaux de bord Excel suivis par l'équipe commerciale\n- Nettoyage de fichiers clients avec Python (pandas)\n\nProjet universitaire – Analyse de la fréquentation des bibliothèques, 2025\n- Analyse de données ouvertes avec Python et visualisation des résultats\n\nLANGUES\nAnglais B2, Espagnol A2";
const EXEMPLE_OFFRE = "Alternance – Data Analyst (H/F)\nDataSud – Marseille\nDurée : 12 mois, rythme 3 semaines en entreprise / 1 semaine à l'école\nNiveau : bac+3 à bac+5\n\nMissions :\n- Concevoir et maintenir les tableaux de bord de suivi de l'activité\n- Écrire des requêtes SQL pour extraire et préparer les données\n- Automatiser des traitements récurrents en Python\n- Présenter les résultats aux équipes métier\n\nCompétences requises : SQL, Python, Power BI, Excel\nIdéalement : connaissance de dbt et de Git";

export default function AnalysePage() {
  const [texteCv, setTexteCv] = useState("");
  const [texteOffre, setTexteOffre] = useState("");
  const [cv, setCv] = useState<CvFiche | null>(null);
  const [offre, setOffre] = useState<OffreFiche | null>(null);
  const [match, setMatch] = useState<MatchResult | null>(null);
  const [erreurs, setErreurs] = useState<string[]>([]);
  const [pending, startTransition] = useTransition();

  // Étape 1 : l'IA pré-remplit les deux fiches (en parallèle côté serveur).
  const chargerExemple = () => {
    setTexteCv(EXEMPLE_CV);
    setTexteOffre(EXEMPLE_OFFRE);
    setCv(null);
    setOffre(null);
    setMatch(null);
    setErreurs([]);
  };

  const extraire = () => {
    setMatch(null);
    // Vérification immédiate, pour ne pas attendre le serveur pour rien.
    const tropCourts: string[] = [];
    if (texteCv.trim().length < TAILLE_MIN) tropCourts.push(`CV : texte trop court (${TAILLE_MIN} caractères minimum).`);
    if (texteOffre.trim().length < TAILLE_MIN) tropCourts.push(`Offre : texte trop court (${TAILLE_MIN} caractères minimum).`);
    setErreurs(tropCourts);
    if (tropCourts.length > 0) return;

    startTransition(async () => {
      try {
        const resultat = await extractFichesAction(texteCv, texteOffre);
        const nouvellesErreurs: string[] = [];
        if (resultat.cv.ok) setCv(resultat.cv.data);
        else nouvellesErreurs.push(`CV : ${resultat.cv.error}`);
        if (resultat.offre.ok) setOffre(resultat.offre.data);
        else nouvellesErreurs.push(`Offre : ${resultat.offre.error}`);
        setErreurs(nouvellesErreurs);
      } catch (e) {
        console.error(e);
        setErreurs([MESSAGES_UI.fournisseurIndisponible]);
      }
    });
  };

  // Étape 2 : l'étudiant a vérifié / corrigé les fiches, on calcule le score.
  const calculer = () => {
    if (!cv || !offre) return;
    setErreurs([]);
    startTransition(async () => {
      try {
        const resultat = await matchAction(cv, offre);
        if (resultat.ok) setMatch(resultat.data);
        else setErreurs([resultat.error]);
      } catch (e) {
        console.error(e);
        setErreurs([MESSAGES_UI.fournisseurIndisponible]);
      }
    });
  };

  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-6 p-8">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Analyse</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Colle ton CV et une offre d&apos;alternance. L&apos;IA pré-remplit les fiches, tu les corriges, puis
            tu obtiens un score indicatif.
          </p>
        </div>
        <ThemeToggle />
      </header>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="flex flex-col gap-2">
          <label className="flex flex-col gap-1 text-sm font-medium">
            Ton CV (texte ou PDF)
            <textarea
              rows={12}
              value={texteCv}
              onChange={(e) => setTexteCv(e.target.value)}
              className="rounded-2xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 font-normal"
              placeholder="Colle ici le contenu de ton CV"
            />
          </label>
          <ImportPdf type="cv" onTexte={setTexteCv} disabled={pending} />
        </div>
        <div className="flex flex-col gap-2">
          <label className="flex flex-col gap-1 text-sm font-medium">
            L&apos;offre d&apos;alternance (texte ou PDF)
            <textarea
              rows={12}
              value={texteOffre}
              onChange={(e) => setTexteOffre(e.target.value)}
              className="rounded-2xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 font-normal"
              placeholder="Colle ici le texte de l'offre"
            />
          </label>
          <ImportPdf type="offre" onTexte={setTexteOffre} disabled={pending} />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button onClick={extraire} disabled={pending} className={BOUTON}>
          {pending ? "Analyse en cours…" : "Extraire les fiches"}
        </button>
        <button
          type="button"
          onClick={chargerExemple}
          disabled={pending}
          className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium disabled:opacity-50 dark:border-slate-700"
        >
          Charger un exemple fictif
        </button>
        {pending && <EnCours />}
      </div>

      {erreurs.length > 0 && (
        <div className="rounded-lg bg-red-50 dark:bg-red-950/50 dark:text-red-300 px-3 py-2 text-sm text-red-700">
          {erreurs.map((e, i) => (
            <p key={i}>{e}</p>
          ))}
        </div>
      )}

      {(cv || offre) && (
        <div className="grid gap-4 md:grid-cols-2">
          {cv && <FicheCv cv={cv} onChange={setCv} />}
          {offre && <FicheOffre offre={offre} onChange={setOffre} />}
        </div>
      )}

      {cv && offre && (
        <div className="flex flex-wrap items-center gap-3">
          <button onClick={calculer} disabled={pending} className={BOUTON}>
            {pending ? "Analyse en cours…" : "Calculer le score"}
          </button>
          {pending && <EnCours />}
        </div>
      )}

      {match && <ResultatMatch match={match} />}

      <p className="text-xs text-slate-400">{MESSAGES_UI.mentionIA}</p>
    </main>
  );
}

/** Retour visible pendant l'attente : le modèle local est lent. */
function EnCours() {
  return (
    <p role="status" className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#4f46e5] border-t-transparent" />
      Analyse en cours… cela peut prendre 2 à 4 minutes avec le modèle local.
    </p>
  );
}
