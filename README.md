# Repère

## Le problème

L'utilisateur est un étudiant qui prépare une alternance. Face à une offre, il voit mal ce qui, dans son CV, répond déjà aux missions, ce qui manque, et comment le dire dans une lettre sans inventer un stage.

Repère lit les deux textes, les structure, consulte un référentiel de compétences, puis rend un indice de préparation expliqué et un brouillon de lettre à reprendre. L'indice aide cet étudiant à décider s'il postule et quoi travailler. Il ne trie pas des candidats et il ne prédit pas une embauche : un usage de scoring pour recruter serait proche d'un système à haut risque au sens de l'AI Act.

## Installation

```bash
npm install
# Ollama doit tourner en local. .env.local est facultatif.
npm run dev
```

Ollama doit tourner en local (`ollama serve`, ou l'application Ollama). Le modèle par défaut est `qwen3:8b` : `ollama pull qwen3:8b` s'il n'est pas déjà là. Copier `.env.example` vers `.env.local` seulement pour changer `OLLAMA_BASE_URL` ou `OLLAMA_MODEL`. Aucune clé cloud. Ouvrir `http://localhost:3000`. Le bouton « Exemple proche » remplit un dossier fictif.

`npm test` vérifie le référentiel et le masquage des contacts, sans modèle. `npm run eval` rejoue deux dossiers auprès d'Ollama et vérifie que l'outil est appelé, que l'indice est valide, et que l'offre proche dépasse l'offre éloignée.

## Architecture

Navigateur → `POST /api/match` (flux SSE) → Ollama sur la machine et outil local.

1. Le CV peut être collé ou choisi en PDF : le serveur en extrait le texte, puis masque les e-mails et les téléphones. Un PDF scanné, sans texte, est refusé.
2. Le modèle extrait le CV avec `cvSchema` (Zod), puis l'offre avec `offerSchema`. Chaque objet est revérifié par `safeParse`.
3. Le modèle doit appeler l'outil `consulterReferentiel`. L'outil compare les compétences extraites (synonymes, rythme en jours). Un libellé proposé par le modèle et absent de l'extraction est ignoré et montré dans l'interface.
4. Le modèle produit `{ score, strengths, gaps, explanation }`. Le flux envoie d'abord le texte, puis le chiffre seulement si `matchSchema` valide. Un second essai a lieu si le premier objet est invalide. Sinon, aucun indice n'est affiché.
5. Le brouillon de lettre est streamé mot à mot dans une zone éditable.

Les prompts sont versionnés dans `lib/prompts.ts` (`PROMPT_VERSION`).

Choix du modèle : `qwen3:8b` via Ollama (`ollama-ai-provider-v2`, API native). Il tourne en local, gère l'appel d'outil et la sortie structurée, et répond en français. La réflexion interne de Qwen3 est coupée (`think: false`) et la réponse est plafonnée à 600 jetons, sinon le modèle 8B sur processeur reste bloqué plusieurs minutes sans rien afficher. Le contexte est de 8 192 jetons. Un autre modèle Ollama peut être posé dans `OLLAMA_MODEL`.

## Conformité

Texte envoyé au modèle : le CV et l'offre après masquage des e-mails et des téléphones, puis les JSON extraits et le résultat du référentiel. L'appel va à Ollama sur `127.0.0.1`. Rien n'est écrit en base, et rien n'est envoyé à un fournisseur cloud.

L'interface dit qu'un modèle produit l'analyse, nomme le modèle et la version de prompts, et rappelle que le texte peut se tromper. La case à cocher bloque l'envoi tant que l'étudiant n'a pas vu que l'indice ne classe personne.

Le système ne reçoit qu'un dossier à la fois, ne conserve pas d'historique de candidats et n'émet pas de décision d'embauche. La personne décide de postuler. Des recruteurs humains décideraient ensuite, hors de cet outil.

## Bonus réalisés

Sécurité. Plafond de 12 000 caractères, 12 analyses par heure et par adresse, en-têtes `nosniff` et `no-referrer`, CV traité comme une donnée entre balises (les ordres écrits dedans ne fixent pas l'indice), masquage e-mail et téléphone, aucun journal du texte collé. Les erreurs renvoyées au navigateur ne contiennent pas la réponse brute du fournisseur.

Coûts. Aucune facture d'API : `qwen3:8b` tourne en local. Hypothèse au 8 décembre 2026 pour l'électricité seulement : une analyse dure environ 2 minutes, la machine tire 60 W, le kWh est à 0,25 €. 60 W × 2/60 h = 0,002 kWh, soit 0,0005 € par analyse. Un étudiant à 60 analyses dans le mois : environ 0,03 €. Une promo de 25 étudiants au même rythme : environ 0,75 € / mois. Ce n'est pas une mesure sur un wattmètre, seulement un ordre de grandeur. Le montant facturé à un fournisseur de modèle est 0 €.

Évaluation. `npm test` couvre la confusion Java / JavaScript, le filtrage d'un libellé inventé, et le masquage des contacts. `npm run eval` exige que l'outil soit appelé et que l'indice du dossier proche dépasse celui du même CV face à une offre comptable.
