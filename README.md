# Matching alternance

Matching alternance aide un étudiant à repérer les attentes d’une offre auxquelles son CV répond déjà, les points à vérifier et les arguments qu’il peut reprendre dans sa lettre de motivation.

## Équipe

Membres à renseigner par l’équipe avant la remise.

## Démarrage local

Prérequis : Node.js 22 ou supérieur, npm et Ollama installé. Lance l’application Ollama ou exécute `ollama serve` si le serveur est arrêté. Dans PowerShell, depuis le dossier du projet :

```powershell
ollama pull qwen3:8b
Copy-Item .env.example .env.local
npm ci
npm run dev
```

Ouvre [Matching alternance](http://127.0.0.1:3000). Le serveur utilise `AI_MODEL` pour choisir le modèle et `OLLAMA_BASE_URL` pour joindre son API compatible OpenAI. Redémarre Next.js après avoir modifié `.env.local`.

## Architecture

```text
Navigateur ── CV + offre ──────────► POST /api/analyse ─► Ollama
Navigateur ◄── fiches Zod ──────────┘
Navigateur ── fiches relues ───────► POST /api/analyse ─► Ollama
Navigateur ◄── bilan Zod ───────────┘
Navigateur ── historique + fiches ─► POST /api/lettre ──► Ollama
                                         │              │
                                         ◄── lireDossier┘
Navigateur ◄── texte streamé ────────┘
```

- Next.js App Router, TypeScript, Tailwind et ESLint. Le fournisseur est configuré côté serveur dans `lib/ollama.ts`, les prompts dans `lib/prompts.ts` et les schémas dans `lib/schemas.ts`.
- `generateText` et `Output.object` produisent les deux fiches modifiables puis l’estimation de correspondance. Zod valide les entrées et les résultats structurés.
- `useChat` affiche le texte fourni par `streamText`. Le serveur convertit l’historique récent avec `convertToModelMessages`. L’outil `lireDossier` fournit les fiches relues au modèle et fonctionne en lecture seule.
- `qwen3:8b` est le modèle local de référence du cours. Un autre modèle doit prendre en charge les sorties JSON structurées et les appels d’outils sur l’API compatible OpenAI d’Ollama.

## Données et transparence

Le serveur envoie à Ollama le texte collé pour l’extraction, les fiches relues pour le bilan, ainsi que l’historique récent et les fiches utiles à la rédaction. Avec l’adresse par défaut, le traitement reste sur la machine. L’application conserve le parcours en mémoire dans la page. Les journaux applicatifs de consommation contiennent la route, le modèle et les compteurs disponibles. Les fichiers d’environnement locaux sont ignorés par Git.

L’interface signale les productions de l’IA. Le score est une estimation destinée à l’étudiant pour préparer sa candidature. La lettre reste un brouillon à vérifier. La page [Limites connues](http://127.0.0.1:3000/limites) donne des exemples d’erreurs et les moyens de les corriger.

## Démonstration

1. Clique sur **Charger un exemple fictif**, puis **Extraire avec l’IA**. Vérifie que le formulaire restitue React, TypeScript et Git et que la formation vient du CV.
2. Corrige les fiches, puis clique sur **Valider les fiches et comparer**. Vérifie que le bilan rapproche les compétences documentées et signale les tests automatisés comme un point à vérifier.
3. Clique sur **Générer un brouillon**. Vérifie que le texte s’affiche progressivement et reprend les fiches. Essaie **Stop**, **Réessayer** et une demande de retouche.
4. Repars de l’accueil et utilise **Saisir les fiches à la main** pour tester la correction ou la saisie manuelle. Consulte **Limites connues**.
5. Pour vérifier le repli, arrête Ollama et relance une extraction. Vérifie le message affiché, puis redémarre le service et réessaie.

## Vérifications techniques

```powershell
npm run lint
npm run typecheck
npm run build
```

Les appels au modèle ont un plafond de sortie et les étapes de rédaction sont limitées à deux. Les documents et les instructions de retouche ont une longueur maximale. Les sorties textuelles sont affichées comme du texte par React.

## Ressources

- [Documentation AI SDK](https://ai-sdk.dev/)
- [Annonce AI SDK 7](https://vercel.com/changelog/ai-sdk-7)
