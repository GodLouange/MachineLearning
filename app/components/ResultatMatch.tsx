import type { MatchResult } from "@/lib/schemas";
import { MESSAGES_UI } from "@/lib/prompts";
import { Carte } from "./ui";

const CRITERES = [
  { cle: "competencesRequises", label: "Compétences requises", max: 50 },
  { cle: "competencesAppreciees", label: "Compétences appréciées", max: 10 },
  { cle: "missions", label: "Missions déjà pratiquées", max: 20 },
  { cle: "niveau", label: "Niveau de formation", max: 10 },
  { cle: "rythme", label: "Rythme", max: 10 },
] as const;

export function ResultatMatch({ match }: { match: MatchResult }) {
  return (
    <Carte titre="Résultat">
      {match.score === null ? (
        <p className="rounded-lg bg-amber-50 dark:bg-amber-950/50 dark:text-amber-300 px-3 py-2 text-sm text-amber-800">{MESSAGES_UI.offreTropVague}</p>
      ) : (
        <div className="flex flex-col gap-4 md:flex-row">
          <div className="flex flex-col items-center justify-center rounded-xl bg-indigo-50 dark:bg-indigo-950/60 px-8 py-4">
            <span className="text-4xl font-bold text-[#4f46e5] dark:text-indigo-300">{match.score}</span>
            <span className="text-sm text-slate-500 dark:text-slate-400">/ 100</span>
            <span className="mt-1 max-w-32 text-center text-xs text-slate-500 dark:text-slate-400">
              Total calculé par l&apos;application selon la grille
            </span>
          </div>
          <div className="flex flex-1 flex-col gap-2">
            {CRITERES.map(({ cle, label, max }) => {
              const points = match.scoreDetail[cle];
              return (
                <div key={cle} className="text-sm">
                  <div className="flex justify-between">
                    <span>{label}</span>
                    <span className="text-slate-500 dark:text-slate-400">
                      {points} / {max}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className="h-2 rounded-full bg-[#4f46e5]"
                      style={{ width: `${Math.min(100, (points / max) * 100)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <p className="text-sm">{match.explanation}</p>

      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <h3 className="mb-1 text-sm font-semibold text-emerald-700 dark:text-emerald-400">Points forts</h3>
          <ul className="list-disc pl-5 text-sm">
            {match.strengths.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className="mb-1 text-sm font-semibold text-amber-700 dark:text-amber-400">À travailler</h3>
          <ul className="list-disc pl-5 text-sm">
            {match.gaps.map((g, i) => (
              <li key={i}>{g}</li>
            ))}
          </ul>
        </div>
      </div>

      {match.avertissements.length > 0 && (
        <ul className="rounded-lg bg-amber-50 dark:bg-amber-950/50 dark:text-amber-300 px-3 py-2 text-sm text-amber-800">
          {match.avertissements.map((a, i) => (
            <li key={i}>{a}</li>
          ))}
        </ul>
      )}

      <p className="text-xs text-slate-500 dark:text-slate-400">{MESSAGES_UI.mentionIA}</p>
    </Carte>
  );
}
