"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { exampleCv, exampleOfferClose, exampleOfferFar } from "@/lib/examples";
import type { ReferentielResult } from "@/lib/referentiel";
import type { Cv, Match, Offer } from "@/lib/schemas";

type Phase = "extract-cv" | "extract-offer" | "referentiel" | "analyse" | "lettre";

const PHASES: { id: Phase; label: string }[] = [
  { id: "extract-cv", label: "Extraction du CV" },
  { id: "extract-offer", label: "Extraction de l'offre" },
  { id: "referentiel", label: "Outil référentiel" },
  { id: "analyse", label: "Indice validé" },
  { id: "lettre", label: "Brouillon de lettre" },
];

type Draft = {
  strengths?: string[];
  gaps?: string[];
  explanation?: string;
};

function parseSseBlock(block: string): { event: string; data: string } | null {
  let event = "message";
  const dataLines: string[] = [];
  for (const line of block.split(/\r?\n/)) {
    if (!line || line.startsWith(":")) continue;
    if (line.startsWith("event:")) event = line.slice(6).trim();
    else if (line.startsWith("data:")) dataLines.push(line.slice(5).trim());
  }
  if (!dataLines.length) return null;
  return { event, data: dataLines.join("\n") };
}

function band(score: number): string {
  if (score < 40) return "Beaucoup à préparer, ou offre éloignée de ce qui est écrit.";
  if (score <= 70) return "Candidature défendable si tu assumes et travailles les écarts.";
  return "Les deux textes se recouvrent déjà. Relis quand même avant d'envoyer.";
}

export function MatchWorkspace() {
  const [cvText, setCvText] = useState("");
  const [cvFileName, setCvFileName] = useState<string | null>(null);
  const [readingPdf, setReadingPdf] = useState(false);
  const [offerText, setOfferText] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [running, setRunning] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [formError, setFormError] = useState<string | null>(null);
  const [runError, setRunError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [activePhase, setActivePhase] = useState<Phase | null>(null);
  const [donePhases, setDonePhases] = useState<Phase[]>([]);
  const [privacy, setPrivacy] = useState<{ emails: number; phones: number } | null>(null);
  const [cv, setCv] = useState<Cv | null>(null);
  const [offer, setOffer] = useState<Offer | null>(null);
  const [tool, setTool] = useState<ReferentielResult | null>(null);
  const [draft, setDraft] = useState<Draft>({});
  const [match, setMatch] = useState<Match | null>(null);
  const [letter, setLetter] = useState("");
  const [letterDone, setLetterDone] = useState(false);
  const [copied, setCopied] = useState(false);
  const [usage, setUsage] = useState<{ inputTokens: number; outputTokens: number } | null>(null);
  const [usedModel, setUsedModel] = useState<string | null>(null);
  const [promptVersion, setPromptVersion] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const resultRef = useRef<HTMLElement | null>(null);

  const started = privacy !== null || running || runError !== null;

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => setElapsed((value) => value + 1), 1000);
    return () => window.clearInterval(id);
  }, [running]);
  const score = match ? Math.round(match.score) : null;
  const strengths = match?.strengths ?? draft.strengths ?? [];
  const gaps = match?.gaps ?? draft.gaps ?? [];
  const explanation = match?.explanation ?? draft.explanation ?? "";

  const phaseState = useMemo(() => {
    return PHASES.map((phase) => {
      if (donePhases.includes(phase.id)) return "done" as const;
      if (activePhase === phase.id) return "active" as const;
      return "pending" as const;
    });
  }, [activePhase, donePhases]);

  function resetResults() {
    setRunError(null);
    setWarning(null);
    setActivePhase(null);
    setDonePhases([]);
    setPrivacy(null);
    setCv(null);
    setOffer(null);
    setTool(null);
    setDraft({});
    setMatch(null);
    setLetter("");
    setLetterDone(false);
    setCopied(false);
    setUsage(null);
    setUsedModel(null);
    setPromptVersion(null);
  }

  async function onPdf(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setReadingPdf(true);
    setFormError(null);
    setCvFileName(null);
    try {
      const body = new FormData();
      body.set("cv", file);
      const response = await fetch("/api/cv", { method: "POST", body });
      const payload = (await response.json().catch(() => null)) as {
        error?: string;
        text?: string;
        truncated?: boolean;
      } | null;
      if (!response.ok || !payload?.text) {
        throw new Error(payload?.error || "Le PDF n'a pas pu être lu.");
      }
      setCvText(payload.text);
      setCvFileName(file.name);
      if (payload.truncated) {
        setFormError("Le PDF est long : seules les 12 000 premiers caractères ont été gardés.");
      }
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Le PDF n'a pas pu être lu.");
    } finally {
      setReadingPdf(false);
    }
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setFormError(null);
    if (!accepted) {
      setFormError("Coche la case : l'indice ne décide pas à la place d'un recruteur.");
      return;
    }
    if (cvText.trim().length < 40 || offerText.trim().length < 40) {
      setFormError("Colle le texte du CV et celui de l'offre, pas seulement un nom de fichier.");
      return;
    }
    resetResults();
    setElapsed(0);
    const controller = new AbortController();
    abortRef.current = controller;
    setRunning(true);
    if (window.innerWidth < 1024) {
      resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }

    try {
      const response = await fetch("/api/match", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cvText, offerText }),
        signal: controller.signal,
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(payload?.error || "L'analyse n'a pas pu démarrer.");
      }
      if (!response.body) throw new Error("Le navigateur n'a pas reçu de flux.");

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const blocks = buffer.split(/\r?\n\r?\n/);
        buffer = blocks.pop() ?? "";
        for (const block of blocks) {
          const parsed = parseSseBlock(block);
          if (!parsed) continue;
          const data = JSON.parse(parsed.data) as {
            type: string;
            fatal?: boolean;
            message?: string;
            phase?: Phase;
            emails?: number;
            phones?: number;
            cv?: Cv;
            offer?: Offer;
            output?: ReferentielResult;
            strengths?: string[];
            gaps?: string[];
            explanation?: string;
            match?: Match;
            delta?: string;
            modelId?: string;
            promptVersion?: string;
            usage?: { inputTokens: number; outputTokens: number };
          };
          if (data.type === "status" && data.phase) {
            const index = PHASES.findIndex((phase) => phase.id === data.phase);
            setActivePhase(data.phase);
            setDonePhases(PHASES.slice(0, Math.max(0, index)).map((phase) => phase.id));
          } else if (data.type === "privacy") {
            setPrivacy({ emails: data.emails ?? 0, phones: data.phones ?? 0 });
          } else if (data.type === "extraction" && data.cv && data.offer) {
            setCv(data.cv);
            setOffer(data.offer);
          } else if (data.type === "tool" && data.output) {
            setTool(data.output);
          } else if (data.type === "match-partial") {
            setDraft({
              strengths: data.strengths,
              gaps: data.gaps,
              explanation: data.explanation,
            });
          } else if (data.type === "match" && data.match) {
            setMatch(data.match);
            setDonePhases((current) => (current.includes("analyse") ? current : [...current, "analyse"]));
          } else if (data.type === "letter" && data.delta) {
            setLetter((current) => current + data.delta);
          } else if (data.type === "warning" && data.message) {
            setWarning(data.message);
          } else if (data.type === "error" && data.message) {
            setRunError(data.message);
            if (data.fatal) setDraft({});
          } else if (data.type === "done") {
            setDonePhases(PHASES.map((phase) => phase.id));
            setActivePhase(null);
            setLetterDone(true);
            setUsedModel(data.modelId ?? null);
            setPromptVersion(data.promptVersion ?? null);
            setUsage(data.usage ?? null);
          }
        }
      }
    } catch (error) {
      if (controller.signal.aborted) {
        setWarning("Analyse interrompue. Un indice déjà validé reste affiché. Le brouillon peut être incomplet.");
        setLetterDone(true);
      } else {
        setRunError(error instanceof Error ? error.message : "Erreur inattendue.");
      }
    } finally {
      setRunning(false);
      abortRef.current = null;
    }
  }

  function stop() {
    abortRef.current?.abort();
  }

  async function copyLetter() {
    if (!letter.trim()) return;
    await navigator.clipboard.writeText(letter);
    setCopied(true);
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <form onSubmit={onSubmit} className="rounded-3xl border border-line bg-card p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="rounded-full border border-line bg-sand px-3 py-1.5 text-sm text-ink hover:border-ink"
            onClick={() => {
              setCvText(exampleCv);
              setOfferText(exampleOfferClose);
              setFormError(null);
            }}
          >
            Exemple proche
          </button>
          <button
            type="button"
            className="rounded-full border border-line px-3 py-1.5 text-sm text-ink hover:border-ink"
            onClick={() => {
              setCvText(exampleCv);
              setOfferText(exampleOfferFar);
              setFormError(null);
            }}
          >
            Même CV, offre éloignée
          </button>
        </div>
        <p className="mt-3 text-sm leading-relaxed text-muted">
          Le même CV face à deux offres : l&apos;indice change. Il décrit un écart de préparation, pas
          une note de la personne. Tu peux retirer ton nom et ton adresse, ils ne servent pas.
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <label className="text-sm font-medium" htmlFor="cv">
            CV
          </label>
          <label className="cursor-pointer rounded-full border border-line bg-sand px-3 py-1.5 text-sm text-ink hover:border-ink">
            {readingPdf ? "Lecture du PDF…" : "Choisir un PDF"}
            <input
              type="file"
              accept="application/pdf,.pdf"
              className="sr-only"
              disabled={running || readingPdf}
              onChange={onPdf}
            />
          </label>
        </div>
        <textarea
          id="cv"
          lang="fr"
          value={cvText}
          onChange={(event) => {
            setCvText(event.target.value);
            setCvFileName(null);
          }}
          className="mt-2 min-h-52 w-full resize-y rounded-2xl border border-line bg-paper px-3 py-3 text-sm leading-relaxed outline-none focus-visible:border-ink"
          placeholder="Colle le texte, ou choisis un PDF. Un scan sans texte ne se lit pas."
          maxLength={12000}
        />
        {cvFileName ? (
          <p className="mt-2 text-sm text-pine">
            Texte repris de {cvFileName}. Tu peux le corriger avant l&apos;envoi.
          </p>
        ) : null}
        <p className="mt-1 text-right text-xs text-muted">{cvText.length} / 12 000</p>

        <label className="mt-4 block text-sm font-medium" htmlFor="offer">
          Offre d&apos;alternance
        </label>
        <textarea
          id="offer"
          lang="fr"
          value={offerText}
          onChange={(event) => setOfferText(event.target.value)}
          className="mt-2 min-h-44 w-full resize-y rounded-2xl border border-line bg-paper px-3 py-3 text-sm leading-relaxed outline-none focus-visible:border-ink"
          placeholder="Intitulé, rythme, missions, compétences demandées."
          maxLength={12000}
        />
        <p className="mt-1 text-right text-xs text-muted">{offerText.length} / 12 000</p>

        <label className="mt-4 flex items-start gap-3 text-sm leading-relaxed">
          <input
            type="checkbox"
            className="mt-1 size-4 accent-ember"
            checked={accepted}
            onChange={(event) => setAccepted(event.target.checked)}
          />
          <span>
            Je prépare ma candidature. Cet indice ne classe pas des candidats et ne décide pas à la
            place d&apos;un recruteur. Le texte est envoyé à Ollama sur cette machine, après
            masquage des e-mails et des téléphones.
          </span>
        </label>

        {formError ? <p className="mt-3 text-sm text-ember">{formError}</p> : null}

        <div className="mt-5 flex flex-wrap gap-3">
          <button
            type="submit"
            disabled={running || !accepted}
            className="rounded-full bg-ink px-5 py-2.5 text-sm text-paper disabled:cursor-not-allowed disabled:opacity-40"
          >
            {running ? "Analyse en cours" : "Préparer ma candidature"}
          </button>
          {running ? (
            <button type="button" onClick={stop} className="rounded-full border border-line px-5 py-2.5 text-sm">
              Interrompre
            </button>
          ) : null}
        </div>
      </form>

      <section ref={resultRef} aria-live="polite" className="rounded-3xl border border-line bg-card p-5 sm:p-6">
        {!started ? (
          <div>
            <h2 className="font-serif text-2xl">Ce qui va se passer</h2>
            <ol className="mt-4 space-y-3 text-sm leading-relaxed text-muted">
              <li>1. Le serveur extrait le CV et l&apos;offre dans deux schémas.</li>
              <li>2. Le modèle appelle l&apos;outil consulterReferentiel.</li>
              <li>3. Un indice de préparation est affiché seulement s&apos;il est valide.</li>
              <li>4. Un brouillon de lettre arrive mot à mot, à reprendre.</li>
            </ol>
            <p className="mt-4 text-sm text-muted">
              Analyse produite par un modèle. À relire. Les limites sont sur la page{" "}
              <a className="text-pine underline-offset-4 hover:underline" href="/limites">
                Limites connues
              </a>
              .
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            <ol className="grid gap-2 sm:grid-cols-5">
              {PHASES.map((phase, index) => {
                const state = phaseState[index];
                return (
                  <li
                    key={phase.id}
                    className={`rounded-xl px-2 py-2 text-center text-xs ${
                      state === "done"
                        ? "bg-moss text-pine"
                        : state === "active"
                          ? "bg-sand text-ember"
                          : "bg-paper text-muted"
                    }`}
                  >
                    {phase.label}
                  </li>
                );
              })}
            </ol>

            {running ? (
              <p className="text-sm text-ink">
                {PHASES.find((phase) => phase.id === activePhase)?.label ?? "Démarrage"} · {elapsed} s.
                Le compteur avance même quand Ollama réfléchit encore.
              </p>
            ) : null}
            {privacy ? (
              <p className="text-sm text-muted">
                {privacy.emails + privacy.phones === 0
                  ? "Aucun e-mail ni téléphone dans le texte. Le nom, l'école et la ville restent lisibles par Ollama, uniquement sur cet ordinateur."
                  : `${privacy.emails} e-mail(s) et ${privacy.phones} téléphone(s) retirés du texte. Le reste est lu par Ollama sur cet ordinateur.`}
                {running ? " Une étape peut prendre plusieurs minutes : le modèle tourne sur le processeur." : ""}
              </p>
            ) : null}

            {runError ? <p className="rounded-2xl bg-sand px-4 py-3 text-sm text-ember">{runError}</p> : null}

            {score !== null && match ? (
              <div>
                <p className="text-xs uppercase tracking-[0.16em] text-muted">Indice de préparation</p>
                <p className="mt-1 font-serif text-6xl leading-none">
                  <span className="sr-only">Indice validé : </span>
                  {score}
                  <span className="ml-1 text-2xl text-muted">/100</span>
                </p>
                <div className="mt-3 h-2 overflow-hidden rounded-full bg-paper">
                  <div className="h-full bg-ember" style={{ width: `${score}%` }} />
                </div>
                <p className="mt-3 text-sm leading-relaxed">{band(score)}</p>
                <p className="mt-2 text-sm text-muted">
                  Ce chiffre t&apos;aide à préparer cette candidature. Il ne dit pas si tu seras pris,
                  et il ne sert pas à te comparer à quelqu&apos;un d&apos;autre.
                </p>
              </div>
            ) : explanation || strengths.length || gaps.length ? (
              <p className="text-sm text-clay">Lecture en cours. Le chiffre n&apos;apparaît qu&apos;après validation.</p>
            ) : null}

            {strengths.length || gaps.length ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <h2 className="text-sm font-medium text-pine">Ce qui joue pour toi</h2>
                  <ul className="mt-2 space-y-2 text-sm leading-relaxed">
                    {strengths.map((item) => (
                      <li key={item} className="rounded-xl bg-moss px-3 py-2">
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h2 className="text-sm font-medium text-clay">À préparer avant d&apos;envoyer</h2>
                  <ul className="mt-2 space-y-2 text-sm leading-relaxed">
                    {gaps.map((item) => (
                      <li key={item} className="rounded-xl bg-sand px-3 py-2">
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            ) : null}

            {explanation ? (
              <div>
                <h2 className="text-sm font-medium">{match ? "Lecture de ton dossier" : "Lecture en cours"}</h2>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed">{explanation}</p>
              </div>
            ) : null}

            {letter || activePhase === "lettre" ? (
              <div>
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-sm font-medium">Brouillon de lettre, à reprendre</h2>
                  <button
                    type="button"
                    onClick={copyLetter}
                    disabled={!letter.trim()}
                    className="text-sm text-pine underline-offset-4 hover:underline disabled:opacity-40"
                  >
                    {copied ? "Copié" : "Copier"}
                  </button>
                </div>
                <textarea
                  lang="fr"
                  value={letter}
                  readOnly={!letterDone}
                  onChange={(event) => {
                    setLetter(event.target.value);
                    setCopied(false);
                  }}
                  className="mt-2 min-h-56 w-full resize-y rounded-2xl border border-line bg-paper px-3 py-3 text-sm leading-relaxed outline-none focus-visible:border-ink"
                  aria-label="Brouillon de lettre"
                />
                <p className="mt-2 text-sm text-muted">
                  Tu restes l&apos;auteur. Remplace chaque [à compléter], et n&apos;envoie pas une phrase
                  que tu ne pourrais pas défendre en entretien.
                  {letterDone ? "" : " Le texte arrive encore."}
                </p>
              </div>
            ) : null}

            {warning ? <p className="text-sm text-clay">{warning}</p> : null}

            {tool ? (
              <details className="rounded-2xl border border-line px-4 py-3 text-sm">
                <summary className="cursor-pointer font-medium">Outil appelé : consulterReferentiel</summary>
                <p className="mt-3 text-muted">{tool.avertissement}</p>
                <p className="mt-2">{tool.rythme.detail}</p>
                {tool.correspondances.length ? (
                  <ul className="mt-3 space-y-1">
                    {tool.correspondances.map((item) => (
                      <li key={`${item.demande}-${item.trouveDansCv}`}>
                        {item.demande} → {item.trouveDansCv} ({item.famille})
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-3">Aucune équivalence trouvée dans le référentiel.</p>
                )}
                {tool.demandesSansEquivalent.length ? (
                  <p className="mt-3">Sans équivalent : {tool.demandesSansEquivalent.join(", ")}.</p>
                ) : null}
                {tool.propositionsIgnorees.length ? (
                  <p className="mt-3 text-clay">
                    Libellés envoyés par le modèle puis écartés, car absents de l&apos;extraction :{" "}
                    {tool.propositionsIgnorees.join(", ")}.
                  </p>
                ) : null}
              </details>
            ) : null}

            {cv && offer ? (
              <details className="rounded-2xl border border-line px-4 py-3 text-sm">
                <summary className="cursor-pointer font-medium">Ce qui a été lu</summary>
                <div className="mt-3 space-y-3">
                  <p>
                    <span className="font-medium">Formation. </span>
                    {cv.formation.intitule}, {cv.formation.etablissement}, {cv.formation.niveau}.{" "}
                    {cv.disponibilite}
                  </p>
                  <p>
                    <span className="font-medium">Compétences du CV. </span>
                    {cv.competences.length ? cv.competences.join(", ") : "Aucune extraite."}
                  </p>
                  <p>
                    <span className="font-medium">Offre. </span>
                    {offer.intitule} — {offer.organisation}, {offer.localisation}. {offer.rythme}
                  </p>
                  <p>
                    <span className="font-medium">Demandé. </span>
                    {offer.competencesRequises.length
                      ? offer.competencesRequises.join(", ")
                      : "Aucune compétence requise extraite."}
                  </p>
                </div>
              </details>
            ) : null}

            {usedModel ? (
              <p className="text-xs leading-relaxed text-muted">
                Modèle {usedModel}, prompts {promptVersion}. Mention IA : ce texte est généré, il
                peut se tromper.
                {usage
                  ? ` Jetons de cette analyse : ${usage.inputTokens} en entrée, ${usage.outputTokens} en sortie.`
                  : ""}
              </p>
            ) : null}
          </div>
        )}
      </section>
    </div>
  );
}
