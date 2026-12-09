import Link from 'next/link'

const limits = [
  ['Extraction incomplète', 'Un CV scanné ou une mise en page complexe fournit peu de texte exploitable.', 'Colle le texte récupéré ou saisis les fiches à la main. Tu peux modifier chaque champ avant la comparaison.'],
  ['Score variable', 'Deux analyses peuvent pondérer différemment une compétence secondaire.', 'Le bilan affiche les arguments et les écarts avec le score. Utilise-les pour préparer ta candidature.'],
  ['Information inventée', 'Le brouillon peut attribuer au candidat une réalisation absente du CV.', 'Le brouillon s’appuie sur les fiches relues. Vérifie chaque affirmation avant de réutiliser le texte.'],
  ['Document contenant des consignes', 'Une offre peut inclure une instruction destinée au modèle.', 'Le serveur traite les documents comme des données. Le seul outil disponible lit les fiches et ne peut effectuer aucune écriture.'],
  ['Modèle indisponible ou lent', 'Ollama est arrêté ou le modèle configuré est manquant.', 'L’interface signale l’erreur et permet de refaire la demande. Le bouton Stop interrompt la lecture du flux.'],
]

export default function Limits() {
  return <main className="mx-auto max-w-4xl space-y-6 p-6 sm:p-10">
    <Link href="/" className="text-sm underline underline-offset-4">Retour à Matching alternance</Link>
    <h1 className="text-4xl font-semibold tracking-tight">Limites connues</h1>
    <div className="overflow-x-auto rounded-2xl border border-emerald-950/15 bg-white">
      <table className="w-full min-w-xl text-left text-sm">
        <thead className="bg-emerald-950 text-white"><tr>
          {['Limite', 'Exemple', 'Comment l’interface la gère'].map((heading) => <th key={heading} scope="col" className="p-4">{heading}</th>)}
        </tr></thead>
        <tbody>{limits.map(([limit, example, response]) =>
          <tr className="border-t border-emerald-950/10 align-top" key={limit}>
            <th scope="row" className="p-4 font-semibold">{limit}</th>
            <td className="p-4">{example}</td>
            <td className="p-4">{response}</td>
          </tr>,
        )}</tbody>
      </table>
    </div>
  </main>
}
