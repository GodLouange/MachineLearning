# Repère

## Le problème

L'utilisateur est un étudiant qui prépare une alternance. Face à une offre, il voit mal ce qui, dans son CV, répond déjà aux missions, ce qui manque, et comment le dire dans une lettre sans inventer un stage.

Repère lit les deux textes, les structure, consulte un référentiel de compétences, puis rend un indice de préparation expliqué et un brouillon de lettre à reprendre. L'indice aide cet étudiant à décider s'il postule et quoi travailler. Il ne trie pas des candidats et il ne prédit pas une embauche : un usage de scoring pour recruter serait proche d'un système à haut risque au sens de l'AI Act.

## Installation

```bash
npm install
# renseigner les clés d'API dans .env.local
npm run dev
```

Copier `.env.example` vers `.env.local`, puis renseigner `GOOGLE_GENERATIVE_AI_API_KEY` (clé créée dans Google AI Studio). `GEMINI_MODEL` est facultatif. Ouvrir `http://localhost:3000`. Le bouton « Exemple proche » remplit un dossier fictif.

`npm test` vérifie le référentiel et le masquage des contacts, sans clé. `npm run eval` rejoue deux dossiers réels auprès du modèle et vérifie que l'outil est appelé, que l'indice est valide, et que l'offre proche dépasse l'offre éloignée.

## Architecture

Navigateur → `POST /api/match` (flux SSE) → modèle Gemini et outil local.

1. Le serveur masque les e-mails et les téléphones.
2. Gemini extrait le CV avec `cvSchema` (Zod), puis l'offre avec `offerSchema`. Chaque objet est revérifié par `safeParse`.
3. Gemini doit appeler l'outil `consulterReferentiel`. L'outil compare les compétences extraites (synonymes, rythme en jours). Un libellé proposé par le modèle et absent de l'extraction est ignoré et montré dans l'interface.
4. Gemini produit `{ score, strengths, gaps, explanation }`. Le flux envoie d'abord le texte, puis le chiffre seulement si `matchSchema` valide. Un second essai a lieu si le premier objet est invalide. Sinon, aucun indice n'est affiché.
5. Le brouillon de lettre est streamé mot à mot dans une zone éditable.

Les prompts sont versionnés dans `lib/prompts.ts` (`PROMPT_VERSION`).

Choix du modèle : `gemini-3.6-flash` via `@ai-sdk/google` et le AI SDK. Il gère l'appel d'outil et la sortie structurée, en français, avec un palier gratuit pour une démo étudiante. Le niveau de réflexion est `minimal` pour l'extraction, l'outil et la lettre, et `low` pour l'indice. Un autre identifiant Gemini peut être posé dans `GEMINI_MODEL`.

## Conformité

Texte envoyé au fournisseur (Google, API Gemini) : le CV et l'offre après masquage des e-mails et des téléphones, puis les JSON extraits et le résultat du référentiel. Rien n'est écrit en base. Le palier gratuit de Google peut utiliser les requêtes pour améliorer ses produits ; le palier payant, non, d'après la page de tarifs consultée le 8 décembre 2026.

L'interface dit qu'un modèle produit l'analyse, nomme le modèle et la version de prompts, et rappelle que le texte peut se tromper. La case à cocher bloque l'envoi tant que l'étudiant n'a pas vu que l'indice ne classe personne.

Le système ne reçoit qu'un dossier à la fois, ne conserve pas d'historique de candidats et n'émet pas de décision d'embauche. La personne décide de postuler. Des recruteurs humains décideraient ensuite, hors de cet outil.

## Bonus réalisés

Sécurité. Plafond de 12 000 caractères, 12 analyses par heure et par adresse, en-têtes `nosniff` et `no-referrer`, CV traité comme une donnée entre balises (les ordres écrits dedans ne fixent pas l'indice), masquage e-mail et téléphone, aucun journal du texte collé. Les erreurs renvoyées au navigateur ne contiennent pas la réponse brute du fournisseur.

Coûts. Hypothèses au 8 décembre 2026 : modèle `gemini-3.6-flash`, palier payant Standard, 0,75 USD le million de jetons en entrée et 3,75 USD en sortie jusqu'au 31 décembre 2026 (les jetons de réflexion comptent en sortie, source : tarifs Gemini API). Change retenu pour le calcul : 1 USD = 0,92 EUR. Une analyse type, réflexion comprise : 8 000 jetons en entrée et 2 500 en sortie. Les plafonds de sortie sont plus hauts (4 096) ; le chiffre ci-dessous est une consommation typique, pas le plafond.

- Entrée : 8 000 / 1 000 000 × 0,75 = 0,006 USD
- Sortie : 2 500 / 1 000 000 × 3,75 = 0,009375 USD
- Total : 0,015375 USD × 0,92 ≈ 0,014 EUR par analyse

Un étudiant à 60 analyses dans le mois : environ 0,85 €. Une promo de 25 étudiants au même rythme : environ 21 € / mois. Si la réflexion double la sortie (5 000 jetons), l'analyse passe à environ 0,024 €, soit environ 1,40 € / mois pour le même étudiant. Sur le palier gratuit, le montant est 0 € tant que le quota tient, avec la contrepartie citée plus haut.

Évaluation. `npm test` couvre la confusion Java / JavaScript, le filtrage d'un libellé inventé, et le masquage des contacts. `npm run eval` exige que l'outil soit appelé et que l'indice du dossier proche dépasse celui du même CV face à une offre comptable.
