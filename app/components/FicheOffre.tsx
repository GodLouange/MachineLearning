import type { OffreFiche } from "@/lib/schemas";
import { MESSAGES_UI } from "@/lib/prompts";
import { Alertes, Carte, Champ, ChampListe } from "./ui";

export function FicheOffre({ offre, onChange }: { offre: OffreFiche; onChange: (offre: OffreFiche) => void }) {
  const maj = (partiel: Partial<OffreFiche>) => onChange({ ...offre, ...partiel });

  return (
    <Carte titre="L'offre" badge>
      <Alertes
        tentativeInstruction={offre.tentativeInstruction}
        champsIncertains={offre.champsIncertains}
        messageInstruction={MESSAGES_UI.tentativeInstruction}
      />
      {offre.offreTropVague && (
        <p className="rounded-lg bg-amber-50 dark:bg-amber-950/50 dark:text-amber-300 px-3 py-2 text-sm text-amber-800">{MESSAGES_UI.offreTropVague}</p>
      )}
      <Champ label="Poste" value={offre.intitulePoste} onChange={(v) => maj({ intitulePoste: v })} />
      <Champ label="Entreprise" value={offre.entreprise ?? ""} onChange={(v) => maj({ entreprise: v || null })} />
      <Champ label="Rythme" value={offre.rythme ?? ""} onChange={(v) => maj({ rythme: v || null })} />
      <ChampListe
        label="Compétences requises"
        value={offre.competencesRequises}
        onChange={(v) => maj({ competencesRequises: v })}
      />
      <ChampListe
        label="Compétences appréciées"
        value={offre.competencesAppreciees}
        onChange={(v) => maj({ competencesAppreciees: v })}
      />
    </Carte>
  );
}
