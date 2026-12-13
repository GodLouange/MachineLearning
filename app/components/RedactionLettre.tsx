"use client";

import { useState } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, lastAssistantMessageIsCompleteWithApprovalResponses } from "ai";
import { buildLettrePrompt, MESSAGES_UI, type TonLettre } from "@/lib/prompts";
import type { CreateApplicationInput } from "@/lib/schemas";
import { Carte } from "./ui";

const BOUTON =
  "rounded-lg bg-[#4f46e5] px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50";

const NOMS_OUTILS: Record<string, string> = {
  getCvProfile: "Lecture de ton profil",
  getOfferDetails: "Lecture de l'offre et du matching",
  createApplication: "Ajout au suivi des candidatures",
};

const ETATS: Record<string, string> = {
  "input-streaming": "préparation…",
  "input-available": "en cours…",
  "approval-requested": "en attente de ta validation",
  "approval-responded": "réponse envoyée",
  "output-available": "terminé",
  "output-error": "erreur",
  "output-denied": "refusé",
};

export function RedactionLettre({ poste, entreprise }: { poste: string; entreprise: string | null }) {
  const [ton, setTon] = useState<TonLettre>("formel");
  const [consigne, setConsigne] = useState("");
  const [interrompue, setInterrompue] = useState(false);
  const [transport] = useState(() => new DefaultChatTransport({ api: "/api/lettre" }));
  const { messages, sendMessage, status, stop, error, addToolApprovalResponse, setMessages } = useChat({
    transport,
    // Relance automatiquement la génération une fois la validation donnée.
    sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithApprovalResponses,
  });

  const occupe = status === "submitted" || status === "streaming";

  const rediger = () => {
    setInterrompue(false);
    setMessages([]); // une nouvelle lettre repart de zéro
    // Le ton voyage dans les métadonnées du message : il est renvoyé avec
    // l'historique à chaque requête, y compris la relance après validation.
    sendMessage({ text: buildLettrePrompt(ton, consigne), metadata: { ton } });
  };

  // Sans réflexion, qwen3 oublie souvent de proposer createApplication après la lettre.
  // L'étudiant peut alors le demander : le serveur oblige le modèle à appeler l'outil,
  // et la carte Valider / Refuser s'affiche comme d'habitude (rien n'est enregistré sans accord).
  const lettreFinie = !occupe && !interrompue && messages.some((m) => m.role === "assistant");
  const suiviPropose = messages.some((m) => m.parts.some((p) => p.type === "tool-createApplication"));
  const demanderSuivi = () =>
    sendMessage({
      text: "Ajoute cette candidature à mon suivi (statut : à envoyer).",
      metadata: { ton, action: "suivi" },
    });

  return (
    <div className="flex flex-col gap-6">
      <Carte titre={`Offre : ${poste}${entreprise ? ` — ${entreprise}` : ""}`}>
        <fieldset className="flex flex-col gap-2 text-sm">
          <legend className="mb-1 text-slate-500 dark:text-slate-400">Ton de la lettre</legend>
          <div className="flex gap-4">
            {(["formel", "dynamique"] as const).map((t) => (
              <label key={t} className="flex items-center gap-2">
                <input type="radio" name="ton" value={t} checked={ton === t} onChange={() => setTon(t)} disabled={occupe} />
                {t === "formel" ? "Formel" : "Dynamique"}
              </label>
            ))}
          </div>
        </fieldset>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-slate-500 dark:text-slate-400">Précision (facultatif, 300 caractères maximum)</span>
          <textarea
            rows={2}
            maxLength={300}
            value={consigne}
            onChange={(e) => setConsigne(e.target.value)}
            disabled={occupe}
            placeholder="Ex. : insiste sur mon projet d'analyse de données"
            className="rounded-lg border border-slate-300 bg-white p-2 dark:border-slate-700 dark:bg-slate-800"
          />
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <button onClick={rediger} disabled={occupe} className={BOUTON}>
            {occupe ? "Rédaction en cours…" : "Rédiger ma lettre"}
          </button>
          {occupe && (
            <button
              type="button"
              onClick={() => {
                setInterrompue(true);
                void stop();
              }}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium dark:border-slate-700"
            >
              Stop
            </button>
          )}
          {!occupe && interrompue && <p role="status" className="text-sm">Génération arrêtée.</p>}
          {occupe && (
            <p role="status" className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#4f46e5] border-t-transparent" />
              Cela peut prendre plusieurs minutes avec le modèle local.
            </p>
          )}
        </div>
      </Carte>

      {error && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/50 dark:text-red-300">
          {messageErreur(error)}
        </p>
      )}

      {messages
        .filter((m) => m.role === "assistant")
        .map((message) => (
          <Carte key={message.id} titre="Brouillon">
            {message.parts.map((part, i) => {
              if (part.type === "text") {
                return (
                  <p key={i} className="whitespace-pre-wrap text-sm leading-6">
                    {part.text}
                  </p>
                );
              }

              // Validation obligatoire avant l'ajout au suivi.
              if (part.type === "tool-createApplication" && part.state === "approval-requested") {
                const c = part.input as CreateApplicationInput;
                return (
                  <div
                    key={i}
                    className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm dark:border-amber-800 dark:bg-amber-950/50"
                  >
                    <p className="text-xs font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-400">
                      Action en attente · createApplication
                    </p>
                    <p className="mt-1">
                      Ajouter « {c.poste} »{c.entreprise ? ` chez ${c.entreprise}` : ""} à ton suivi (statut :{" "}
                      {c.statut === "envoyee" ? "envoyée" : "à envoyer"}) ?
                    </p>
                    {c.note && <p className="mt-1 text-slate-600 dark:text-slate-300">Note : {c.note}</p>}
                    <div className="mt-3 flex gap-2">
                      <button
                        className={BOUTON}
                        onClick={() => addToolApprovalResponse({ id: part.approval.id, approved: true })}
                      >
                        Valider
                      </button>
                      <button
                        className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium dark:border-slate-700"
                        onClick={() =>
                          addToolApprovalResponse({
                            id: part.approval.id,
                            approved: false,
                            reason: "Refusé par l'étudiant",
                          })
                        }
                      >
                        Refuser
                      </button>
                    </div>
                  </div>
                );
              }

              // Autres appels d'outils : affichage discret (nom + état).
              if (part.type.startsWith("tool-")) {
                const p = part as { type: string; state: string };
                const nom = p.type.replace("tool-", "");
                return (
                  <p key={i} className="text-xs text-slate-400">
                    {NOMS_OUTILS[nom] ?? nom} · {ETATS[p.state] ?? p.state}
                  </p>
                );
              }
              return null;
            })}
          </Carte>
        ))}

      {lettreFinie && !suiviPropose && !error && (
        <div>
          <button
            onClick={demanderSuivi}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium dark:border-slate-700"
          >
            Ajouter au suivi des candidatures
          </button>
        </div>
      )}

      <p className="text-xs text-slate-500 dark:text-slate-400">{MESSAGES_UI.mentionLettre}</p>
    </div>
  );
}

// La route renvoie { error } avec le statut 429 quand la limite est atteinte :
// on affiche alors ce message, sinon le message générique.
function messageErreur(error: Error): string {
  try {
    const corps = JSON.parse(error.message) as { error?: unknown };
    if (typeof corps.error === "string" && corps.error.startsWith(MESSAGES_UI.limiteAtteinte)) return corps.error;
  } catch {
    // corps non JSON : erreur du fournisseur ou du réseau
  }
  return MESSAGES_UI.fournisseurIndisponible;
}
