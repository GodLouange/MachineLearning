// Petits éléments d'interface réutilisés par les fiches et le résultat.
import type { ReactNode } from "react";

export function Carte({ titre, badge, children }: { titre: string; badge?: boolean; children: ReactNode }) {
  return (
    <section className="rounded-2xl bg-white dark:bg-slate-900 p-5 shadow-sm ring-1 ring-slate-200 dark:ring-slate-800 flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-semibold">{titre}</h2>
        {badge && (
          <span className="rounded-full bg-indigo-50 dark:bg-indigo-950/60 px-2.5 py-0.5 text-xs font-medium text-[#4f46e5] dark:text-indigo-300">
            Généré par IA · corrigeable
          </span>
        )}
      </div>
      {children}
    </section>
  );
}

export function Champ({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (valeur: string) => void;
}) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span className="text-slate-500 dark:text-slate-400">{label}</span>
      <input
        className="rounded-lg border border-slate-300 dark:border-slate-700 dark:bg-slate-800 px-2 py-1.5 focus:outline-[#4f46e5]"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}

/** Champ texte pour une liste, séparée par des virgules. */
export function ChampListe({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string[];
  onChange: (valeur: string[]) => void;
}) {
  return (
    <Champ
      label={`${label} (séparées par des virgules)`}
      value={value.join(", ")}
      onChange={(v) => onChange(v.split(",").map((s) => s.trim()).filter(Boolean))}
    />
  );
}

/** Alertes communes aux deux fiches : tentative d'instruction et champs incertains. */
export function Alertes({
  tentativeInstruction,
  champsIncertains,
  messageInstruction,
}: {
  tentativeInstruction: boolean;
  champsIncertains: string[];
  messageInstruction: string;
}) {
  return (
    <>
      {tentativeInstruction && (
        <p className="rounded-lg bg-red-50 dark:bg-red-950/50 dark:text-red-300 px-3 py-2 text-sm text-red-700">{messageInstruction}</p>
      )}
      {champsIncertains.length > 0 && (
        <p className="rounded-lg bg-amber-50 dark:bg-amber-950/50 dark:text-amber-300 px-3 py-2 text-sm text-amber-800">
          À vérifier : {champsIncertains.join(", ")}
        </p>
      )}
    </>
  );
}
