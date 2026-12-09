import type { CvFiche } from "@/lib/schemas";
import { MESSAGES_UI } from "@/lib/prompts";
import { Alertes, Carte, Champ, ChampListe } from "./ui";

const NIVEAUX = ["bac", "bac+1", "bac+2", "bac+3", "bac+4", "bac+5", "autre"] as const;

export function FicheCv({ cv, onChange }: { cv: CvFiche; onChange: (cv: CvFiche) => void }) {
  const majFormation = (partiel: Partial<CvFiche["formation"]>) =>
    onChange({ ...cv, formation: { ...cv.formation, ...partiel } });

  return (
    <Carte titre="Ton profil" badge>
      <Alertes
        tentativeInstruction={cv.tentativeInstruction}
        champsIncertains={cv.champsIncertains}
        messageInstruction={MESSAGES_UI.tentativeInstruction}
      />
      <Champ label="Formation" value={cv.formation.intitule} onChange={(v) => majFormation({ intitule: v })} />
      <label className="flex flex-col gap-1 text-sm">
        <span className="text-slate-500 dark:text-slate-400">Niveau</span>
        <select
          className="rounded-lg border border-slate-300 dark:border-slate-700 dark:bg-slate-800 px-2 py-1.5"
          value={cv.formation.niveau}
          onChange={(e) => majFormation({ niveau: e.target.value as CvFiche["formation"]["niveau"] })}
        >
          {NIVEAUX.map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </label>
      <ChampListe
        label="Compétences techniques"
        value={cv.competencesTechniques}
        onChange={(v) => onChange({ ...cv, competencesTechniques: v })}
      />
      <div className="text-sm">
        <p className="text-slate-500 dark:text-slate-400">Expériences</p>
        {cv.experiences.length === 0 && <p className="text-slate-400">Aucune expérience trouvée.</p>}
        <ul className="mt-1 flex flex-col gap-2">
          {cv.experiences.map((exp, i) => (
            <li key={i} className="rounded-lg bg-slate-50 dark:bg-slate-800 px-3 py-2">
              <p className="font-medium">
                {exp.poste}
                {exp.structure && ` — ${exp.structure}`}
                <span className="ml-2 text-xs text-slate-500 dark:text-slate-400">
                  {exp.type}
                  {exp.dureeMois !== null && ` · ${exp.dureeMois} mois`}
                </span>
              </p>
              <ul className="list-disc pl-5 text-slate-600 dark:text-slate-300">
                {exp.missions.map((m, j) => (
                  <li key={j}>{m}</li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </div>
    </Carte>
  );
}
