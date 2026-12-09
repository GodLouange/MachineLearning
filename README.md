# AlterMatch

AlterMatch aide un étudiant à comparer son CV à une offre d'alternance : l'IA extrait une fiche structurée du CV et de l'offre, calcule un score expliqué (points forts, manques, pistes de progression) propose un brouillon de lettre de motivation et tient le suivi des candidatures.

> **AI Act** : l'usage est proche du recrutement, un domaine classé à haut risque. Le score aide l'étudiant à se situer ; il ne sert **jamais** à trier ou classer des candidats. Chaque résultat est affiché comme généré par une IA, indicatif et corrigeable.

## Membres de l'équipe

- God-Louange THOMBET-KENDE
- [Nom Prénom]
- [Nom Prénom]

## Prérequis

| Outil | Version | Remarque |
| --- | --- | --- |
| Node.js | **20.9.0 ou plus** | Minimum exigé par Next.js 16.5.1 (`engines` de `next`). Testé avec Node 26.14.0. |
| npm | fourni avec Node | Testé avec npm 11.21.3. |
| Git | — | Pour cloner le dépôt. |
| Ollama | — | Fait tourner le modèle en local. Testé avec Ollama 0.40.21. |
| Espace disque | ~5,2 Go | Taille du modèle `qwen3:8b`. |

Installer Ollama :

- **macOS** : télécharger l'application sur [ollama.com](https://ollama.com) et la lancer.
- **Linux** :

```bash
curl -fsSL https://ollama.com/install.sh | sh
```

## Installation pas à pas

1. Cloner le dépôt et entrer dans le dossier :

```bash
git clone https://github.com/GodLouange/MachineLearning.git
```

```bash
cd MachineLearning
```

2. Installer les dépendances :

```bash
npm install
```

npm peut afficher des avertissements de conflit de dépendances entre `eslint` et `eslint-config-next` : ils n'empêchent pas l'installation.

Dépendances principales (versions installées) :

| Paquet | Version | Rôle |
| --- | --- | --- |
| `next` | 16.5.1 | Framework (App Router, Server Actions) |
| `react` / `react-dom` | 19.3.1 | Interface |
| `ai` | 7.1.3 | AI SDK : `generateText`, `Output.object` (sorties structurées) |
| `@ai-sdk/openai-compatible` | 3.0.102 | Connexion à Ollama via son API compatible OpenAI |
| `@ai-sdk/react` | 4.0.198 | Hook `useChat` de la page Lettre (streaming, validation des outils) |
| `zod` | 4.6.7 | Schémas et validation des fiches |
| `unpdf` | 3.0.0 | Extraction du texte des PDF importés (CV, offre), côté serveur |
| `tailwindcss` | 4.3.3 | Styles (avec `@tailwindcss/turbopack` 4.3.3) |

Outils de développement : `typescript` 5.9.3, `eslint` 10.16.0, `eslint-config-next` 16.5.1, `@types/node`, `@types/react`, `@types/react-dom`.

3. Télécharger le modèle (environ 5,2 Go) :

```bash
ollama pull qwen3:8b
```

4. Vérifier qu'Ollama répond (la liste doit contenir `qwen3:8b`) :

```bash
curl http://localhost:11434/v1/models
```

Si rien ne répond, lancer l'application Ollama (macOS) ou :

```bash
ollama serve
```

5. Créer le fichier d'environnement :

```bash
cp .env.example .env.local
```

| Variable | Valeur par défaut | Rôle |
| --- | --- | --- |
| `OLLAMA_BASE_URL` | `http://localhost:11434/v1` | Adresse de l'API compatible OpenAI d'Ollama |
| `AI_MODEL` | `qwen3:8b` | Modèle utilisé |

Aucune clé d'API n'est nécessaire. `.env.local` est ignoré par Git ; `.env.example` est versionné.

6. Lancer le serveur de développement :

```bash
npm run dev
```

Puis ouvrir [http://localhost:3000](http://localhost:3000).

**Accès par l'adresse réseau** : `next dev` affiche aussi une adresse « Network » (par exemple `http://192.0.0.2:3000`). En développement, Next.js bloque par défaut les adresses autres que `localhost` : la page s'affiche mais les boutons ne réagissent pas. L'adresse `192.0.0.2` est autorisée dans `next.config.ts` (`allowedDevOrigins`) ; si votre adresse réseau est différente, ajoutez-la à cette liste ou utilisez `localhost`.

## Scripts disponibles

| Commande | Effet |
| --- | --- |
| `npm run dev` | Serveur de développement |
| `npm run build` | Build de production |
| `npm run start` | Lance le build de production |
| `npm run lint` | Vérifie le code avec ESLint |

Test manuel des fonctions d'analyse avec le vrai modèle (CV et offre fictifs, plus un CV contenant une tentative d'injection) :

```bash
npx tsx scripts/test-analyse.ts
```

`tsx` n'est pas une dépendance du projet : `npx` le télécharge à la première exécution. Le test prend environ 2 minutes.

Test du calcul du score, sans modèle (instantané) :

```bash
npx tsx scripts/test-score.ts
```

## Architecture

```
app/
  layout.tsx            Mise en page : barre latérale, script du thème (sans flash)
  page.tsx              Page Analyse (client) : saisie, fiches corrigeables, score
  actions.ts            Server Actions : import PDF, extraction des fiches, matching, statut des candidatures
  globals.css           Tailwind 4 + variante dark pilotée par la classe .dark
  api/hello/route.ts    Route de test du premier appel au modèle
  api/lettre/route.ts   Lettre en streaming (streamText + outils, validation de createApplication)
  lettre/page.tsx       Page Lettre
  candidatures/page.tsx Page Candidatures (suivi, sans score)
  limites/page.tsx      Page Limites connues
  components/
    FicheCv.tsx         Fiche du profil, éditable
    FicheOffre.tsx      Fiche de l'offre, éditable
    ResultatMatch.tsx   Score, détail de la grille, points forts, manques
    ThemeToggle.tsx     Sélecteur de thème Clair / Sombre / Auto
    ui.tsx              Éléments communs (carte, champs, alertes)
lib/
  ai.ts                 Fournisseur Ollama (@ai-sdk/openai-compatible) et modèle
  prompts.ts            Tous les prompts, versionnés
  schemas.ts            Schémas Zod : CV, offre, matching, outil createApplication
  analyse.ts            extractCv, extractOffer, computeMatch (testables hors Next)
  store.ts              Mémoire serveur simple pour la démo (un seul utilisateur)
  pdf.ts                Extraction du texte d'un PDF (unpdf), 5 Mo maximum
  score.ts              Calcul du score selon la grille (compétences comparées dans le code)
  tools.ts              Outils getCvProfile, getOfferDetails, createApplication
  candidatures.ts       Lecture / écriture de data/candidatures.json
scripts/
  test-analyse.ts       Test réel des fonctions d'analyse
  test-score.ts         Test du calcul du score, sans modèle
exemples/              PDF fictifs pour tester (CV, offre, PDF sans texte)
LIMITES.md              Limites connues (livrable)
```

Flux d'une analyse :

1. L'étudiant importe son CV et l'offre en PDF (le serveur en extrait le texte) ou colle leur texte.
2. **Extraction structurée** : `generateText` avec `Output.object` et les schémas Zod renvoie deux fiches typées et validées (les deux extractions tournent en parallèle côté serveur, dans une seule Server Action).
3. **L'IA pré-remplit, l'humain corrige** : les fiches s'affichent dans des champs modifiables, avec les champs incertains et les tentatives d'instruction signalés.
4. **Matching** : les fiches corrigées sont revalidées, puis comparées selon une grille fixe (compétences requises 50, appréciées 10, missions 20, niveau 10, rythme 10).
5. Le résultat est gardé dans la **mémoire serveur** (`lib/store.ts`) pour la suite (lettre de motivation).

## Choix du modèle

Le projet utilise **qwen3:8b**, exécuté en local par **Ollama**, via `@ai-sdk/openai-compatible` :

- **Gratuit** : pas de clé d'API, pas de facturation.
- **Confidentialité** : le CV et l'offre ne quittent pas la machine.
- **Sorties structurées et outils** : le modèle prend en charge les outils, et Ollama accepte le format `json_schema`. L'option `supportsStructuredOutputs: true` (dans `lib/ai.ts`) est nécessaire pour que le schéma Zod soit réellement envoyé au modèle.
- **Inconvénient** : la lenteur. Par défaut, qwen3 « réfléchit » avant chaque réponse (plusieurs minutes par appel). Ce mode est désactivé dans `lib/ai.ts` : le fournisseur envoie `"reasoning_effort": "none"` à Ollama (vérifié avec `curl` : plus de champ `reasoning`, JSON toujours valide, réponse environ 6 fois plus rapide sur un test court).

## Prompts versionnés

Tous les prompts sont dans `lib/prompts.ts`, avec `PROMPT_VERSION` et `PROMPT_CHANGELOG`. Un prompt publié n'est jamais modifié : on crée une nouvelle version (V1 → V2) et on note la raison dans le changelog.

## Limites connues

Le détail est dans [`LIMITES.md`](LIMITES.md) et sur la page « Limites connues » de l'application. Principales limites :

- **Temps mesurés** (machine de développement, réflexion désactivée) : extraction des deux fiches ~40 s, score ~20 s, lettre 25 à 45 s. Avec la réflexion, le parcours complet prenait environ 15 minutes.
- **Score calculé dans le code** (`lib/score.ts`, testé par `npx tsx scripts/test-score.ts`, sans modèle) : le modèle donnait 83 au lieu d'environ 72. Les compétences sont désormais comptées par l'application ; missions, niveau et rythme restent estimés par le modèle.
- **Valeurs parfois inventées** : par exemple une structure « Université » qui n'apparaissait pas dans le CV, ou une durée de stage approximative.

## État d'avancement

Fait :

- Base : connexion à Ollama, premier appel serveur (`/api/hello`)
- Schémas Zod et prompts versionnés
- Extraction structurée, matching et page Analyse (fiches corrigeables, score expliqué, mentions IA)
- Thème Clair / Sombre / Auto
- Import des CV et offres en PDF
- Lettre de motivation en streaming, avec les outils `getCvProfile`, `getOfferDetails` et `createApplication` (validation obligatoire de l'étudiant)
- Page Candidatures (statut modifiable) et page Limites connues, `LIMITES.md`

À venir :

- Évaluation
