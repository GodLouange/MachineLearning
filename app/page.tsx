'use client'

import { useChat } from '@ai-sdk/react'
import { DefaultChatTransport } from 'ai'
import Link from 'next/link'
import { useState } from 'react'
import { matchSchema, maxDocumentLength, profilesSchema, type Match, type Profiles } from '@/lib/schemas'

const demo = {
  cv: 'BUT Informatique, 2e année. Projet universitaire de tableau de bord avec React et TypeScript. Stage de 6 semaines : correction de bugs et création de composants React, travail avec Git.',
  offer: 'Nova Studio recherche un développeur web en alternance. Missions : concevoir des interfaces React et collaborer aux revues de code. Exigences : React, TypeScript, Git et pratique des tests automatisés.',
}

const button = 'rounded-full bg-emerald-950 px-5 py-2.5 text-sm font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2'
const secondary = 'rounded-full border border-emerald-900/20 px-5 py-2.5 text-sm font-semibold focus-visible:outline-2'
const card = 'space-y-5 rounded-3xl border border-emerald-950/10 bg-white p-5 sm:p-8'
const inputStyle = 'mt-2 block w-full rounded-xl border border-emerald-950/20 bg-stone-50 p-3 text-sm font-normal focus:border-emerald-700 focus:outline-none'

async function analyse(payload: unknown) {
  const response = await fetch('/api/analyse', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  const data = await response.json()
  if (!response.ok) throw new Error(data.error)
  return data
}

function Field({ label, hint, value, onChange, rows = 3, maxLength }: {
  label: string
  hint?: string
  value: string
  onChange: (value: string) => void
  rows?: number
  maxLength?: number
}) {
  return (
    <label className="block text-sm font-semibold">
      {label} {hint && <span className="font-normal text-emerald-950/65">· {hint}</span>}
      <textarea className={inputStyle} value={value} onChange={(event) => onChange(event.target.value)}
        rows={rows} maxLength={maxLength} />
    </label>
  )
}

const emptyDraft = {
  formation: '', competences: '', experiences: '', poste: '', entreprise: '', missions: '', exigences: '',
}

function splitLines(value: string) {
  return value.split('\n').map((line) => line.trim()).filter(Boolean)
}

const transport = new DefaultChatTransport({
  api: '/api/lettre',
  prepareSendMessagesRequest: ({ body, messages }) => ({
    body: { ...body, messages: messages.slice(-7) },
  }),
})
const starterRequest = 'Rédige un premier brouillon de lettre de motivation.'

function Letter({ profiles }: { profiles: Profiles }) {
  const { messages, sendMessage, status, stop, regenerate, error, clearError } = useChat({ transport })
  const [instruction, setInstruction] = useState('')
  const busy = status === 'submitted' || status === 'streaming'
  const lastRole = messages.at(-1)?.role

  function send(text: string) {
    clearError()
    void sendMessage({ text }, { body: { profiles } })
  }

  return (
    <section className={card} aria-labelledby="letter">
      <h2 className="text-2xl font-semibold" id="letter">Préparer la lettre</h2>
      <p className="text-sm text-emerald-950/75">Brouillon généré par IA. Relis et personnalise la lettre avant de l’utiliser.</p>
      <div aria-live="polite" aria-relevant="additions text" className="space-y-3">
        {messages.map((message) => {
          const content = message.parts.flatMap((part) => part.type === 'text' ? [part.text] : []).join('')
          return content && <div key={message.id} className="rounded-2xl bg-stone-50 p-4">
            <p className="mb-2 text-sm font-semibold">{message.role === 'user' ? 'Ta demande' : 'Brouillon IA'}</p>
            <p className="whitespace-pre-wrap break-words leading-relaxed">{content}</p>
          </div>
        })}
      </div>
      {status === 'submitted' && <p role="status">Ollama prépare la réponse…</p>}
      {error && <p role="alert" className="text-red-800">La rédaction a échoué. Vérifie qu’Ollama fonctionne, puis réessaie.</p>}
      <div className="flex flex-wrap gap-3">
        {!messages.length && <button className={button} disabled={busy} onClick={() => send(starterRequest)}>Générer un brouillon</button>}
        {busy && <button className={secondary} onClick={() => void stop()}>Stop</button>}
        {!busy && lastRole && <button className={secondary} onClick={() => {
          clearError()
          void regenerate({ body: { profiles } })
        }}>Réessayer</button>}
      </div>
      {!!messages.length && <form className="space-y-3" onSubmit={(event) => {
        event.preventDefault()
        if (!instruction.trim() || busy) return
        send(instruction.trim())
        setInstruction('')
      }}>
        <Field label="Demander une retouche" value={instruction} onChange={setInstruction} maxLength={1000} rows={2} />
        <button className={button} disabled={busy || !instruction.trim()}>Réviser la lettre</button>
      </form>}
    </section>
  )
}

export default function Home() {
  const [documents, setDocuments] = useState({ cv: '', offer: '' })
  const [draft, setDraft] = useState<typeof emptyDraft | null>(null)
  const [result, setResult] = useState<{ match: Match; profiles: Profiles } | null>(null)
  const [pending, setPending] = useState<'extract' | 'match' | null>(null)
  const [error, setError] = useState('')

  function updateDocuments(next: typeof documents) {
    setDocuments(next)
    setDraft(null)
    setResult(null)
    setError('')
  }

  async function extract() {
    setPending('extract')
    setError('')
    try {
      const { cv, offer } = profilesSchema.parse(await analyse({ action: 'extract', ...documents }))
      setDraft({
        formation: cv.formation, competences: cv.competences.join('\n'), experiences: cv.experiences.join('\n'),
        poste: offer.poste, entreprise: offer.entreprise, missions: offer.missions.join('\n'), exigences: offer.exigences.join('\n'),
      })
      setResult(null)
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Extraction indisponible.')
    } finally {
      setPending(null)
    }
  }

  async function compare() {
    if (!draft) return
    const profiles = profilesSchema.safeParse({
      cv: { formation: draft.formation.trim(), competences: splitLines(draft.competences), experiences: splitLines(draft.experiences) },
      offer: { poste: draft.poste.trim(), entreprise: draft.entreprise.trim(), missions: splitLines(draft.missions), exigences: splitLines(draft.exigences) },
    })
    if (!profiles.success) {
      setError('Limite chaque liste à 15 lignes de 600 caractères et chaque champ simple à 600 caractères.')
      return
    }

    setPending('match')
    setError('')
    try {
      const match = matchSchema.parse(await analyse({ action: 'match', profiles: profiles.data }))
      setResult({ match, profiles: profiles.data })
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Comparaison indisponible.')
    } finally {
      setPending(null)
    }
  }

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-4 pb-14 sm:px-8">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-emerald-950/15 py-5 text-sm">
        <span className="font-semibold">Matching alternance</span>
        <Link className="underline underline-offset-4" href="/limites">Limites connues</Link>
      </header>
      <div className="space-y-4 rounded-3xl bg-emerald-950 px-6 py-10 text-white sm:px-10 sm:py-14">
        <h1 className="max-w-2xl text-4xl font-semibold tracking-tight sm:text-6xl">Ton CV face à une offre d’alternance</h1>
        <p className="max-w-xl text-lg text-emerald-100/85">Repère les points forts de ta candidature, puis transforme-les en arguments pour ta lettre.</p>
      </div>

      <section className={card} aria-labelledby="documents">
        <h2 className="text-2xl font-semibold" id="documents">Ajouter tes documents</h2>
        <p className="text-sm text-emerald-950/75">Colle le texte du CV et de l’offre, sans coordonnées personnelles. Les textes sont traités par le modèle Ollama configuré sur le serveur.</p>
        <fieldset disabled={!!pending} className="grid gap-4 sm:grid-cols-2">
          <Field label="Texte du CV" value={documents.cv} onChange={(cv) => updateDocuments({ ...documents, cv })} maxLength={maxDocumentLength} rows={8} />
          <Field label="Texte de l’offre" value={documents.offer} onChange={(offer) => updateDocuments({ ...documents, offer })} maxLength={maxDocumentLength} rows={8} />
        </fieldset>
        <div className="flex flex-wrap gap-3">
          <button className={button} disabled={!!pending || documents.cv.trim().length < 20 || documents.offer.trim().length < 20}
            onClick={() => void extract()}>Extraire avec l’IA</button>
          <button className={secondary} disabled={!!pending} onClick={() => updateDocuments(demo)}>Charger un exemple fictif</button>
          {!draft && <button className={secondary} disabled={!!pending} onClick={() => { setDraft(emptyDraft); setError('') }}>Saisir les fiches à la main</button>}
        </div>
      </section>

      {draft && <section className={card} aria-labelledby="review">
        <h2 className="text-2xl font-semibold" id="review">Relire les fiches</h2>
        <p className="text-sm text-emerald-950/75">Corrige les éléments extraits et laisse vides les informations absentes.</p>
        <fieldset disabled={!!pending} className="grid gap-6 sm:grid-cols-2">
          {([
            ['CV', [['formation', 'Formation'], ['competences', 'Compétences', true], ['experiences', 'Expériences', true]]],
            ['Offre', [['poste', 'Poste'], ['entreprise', 'Entreprise'], ['missions', 'Missions', true], ['exigences', 'Exigences', true]]],
          ] as const).map(([title, fields]) => <div key={title} className="space-y-4">
            <h3 className="font-semibold">{title}</h3>
            {fields.map(([key, label, list]) => <Field key={key} label={label} hint={list ? 'un élément par ligne' : undefined}
              value={draft[key]} maxLength={list ? 9014 : 600}
              onChange={(value) => { setDraft({ ...draft, [key]: value }); setResult(null); setError('') }} />)}
          </div>)}
        </fieldset>
        <button className={button} disabled={!!pending} onClick={() => void compare()}>Valider les fiches et comparer</button>
      </section>}

      {pending && <p role="status" className="rounded-xl bg-white p-4">{pending === 'extract' ? 'Extraction en cours…' : 'Comparaison en cours…'}</p>}
      {error && <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-800">{error}</p>}

      {result && <>
        <section className={card} aria-labelledby="result">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 className="text-2xl font-semibold" id="result">Bilan de correspondance</h2>
            <p className="rounded-2xl bg-lime-100 px-4 py-2 text-lg font-semibold">{result.match.score} / 100</p>
          </div>
          <p className="text-sm text-emerald-950/75">Estimation générée par IA à partir des fiches relues, pour t’aider à préparer ta candidature.</p>
          <p>{result.match.explanation}</p>
          <div className="grid gap-5 sm:grid-cols-2">
            {([
              ['Points forts', result.match.strengths],
              ['Écarts et informations à vérifier', result.match.gaps],
            ] as const).map(([title, items]) => <div key={title} className="rounded-2xl bg-stone-50 p-4">
              <h3 className="font-semibold">{title}</h3>
              {items.length ? <ul className="mt-2 list-disc space-y-2 pl-5 text-sm">
                {items.map((item, index) => <li key={index}>{item}</li>)}
              </ul> : <p className="mt-2 text-sm">Aucun élément signalé.</p>}
            </div>)}
          </div>
        </section>
        <Letter profiles={result.profiles} />
      </>}
    </main>
  )
}
