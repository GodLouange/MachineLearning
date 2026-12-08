import { MatchWorkspace } from "@/components/match-workspace";

export default function HomePage() {
  return (
    <main className="mx-auto max-w-6xl px-4 py-10">
      <p className="text-xs font-medium uppercase tracking-[0.18em] text-ember">Un dossier, une offre</p>
      <h1 className="mt-3 max-w-3xl font-serif text-4xl leading-tight text-ink sm:text-5xl">
        Voir si ton CV répond à cette offre, et quoi préparer avant d&apos;envoyer.
      </h1>
      <p className="mt-4 max-w-2xl text-lg leading-relaxed text-muted">
        Repère lit un CV et une offre en texte, appelle un référentiel de compétences, puis te
        donne un indice de préparation, tes appuis, tes écarts, et un brouillon de lettre à
        reprendre.
      </p>
      <p className="mt-4 max-w-2xl border-l-2 border-ember pl-4 text-sm leading-relaxed text-ink">
        L&apos;indice t&apos;aide à préparer. Il ne trie personne, il ne prédit pas une embauche, et
        il ne remplace ni ta décision ni celle des recruteurs.
      </p>
      <div className="mt-10">
        <MatchWorkspace />
      </div>
    </main>
  );
}
