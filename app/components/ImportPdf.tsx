"use client";

import { useId, useState, useTransition } from "react";
import { importerPdfAction } from "@/app/actions";

// Bouton « Importer un PDF » : le serveur extrait le texte du PDF,
// qui remplit le champ au-dessus (l'étudiant peut le corriger).
export function ImportPdf({
  type,
  onTexte,
  disabled,
}: {
  type: "cv" | "offre";
  onTexte: (texte: string) => void;
  disabled?: boolean;
}) {
  const id = useId();
  const [message, setMessage] = useState<{ ok: boolean; texte: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const choisir = (e: React.ChangeEvent<HTMLInputElement>) => {
    const fichier = e.target.files?.[0];
    e.target.value = ""; // permet de réimporter le même fichier
    if (!fichier) return;
    if (fichier.size > 5 * 1024 * 1024) {
      setMessage({ ok: false, texte: "PDF trop lourd (5 Mo maximum)." });
      return;
    }
    setMessage(null);
    const formData = new FormData();
    formData.append("fichier", fichier);
    formData.append("type", type);
    startTransition(async () => {
      try {
        const resultat = await importerPdfAction(formData);
        if (resultat.ok) {
          onTexte(resultat.data);
          setMessage({ ok: true, texte: `« ${fichier.name} » importé : relis le texte avant d'extraire les fiches.` });
        } else {
          setMessage({ ok: false, texte: resultat.error });
        }
      } catch (err) {
        console.error(err);
        setMessage({ ok: false, texte: "Import impossible. Réessaie ou colle le texte." });
      }
    });
  };

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-2">
        <label
          htmlFor={id}
          className={`cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium hover:border-[#4f46e5] dark:border-slate-700 dark:bg-slate-900 ${
            pending || disabled ? "pointer-events-none opacity-50" : ""
          }`}
        >
          {pending ? "Lecture du PDF…" : "Importer un PDF"}
        </label>
        <input
          id={id}
          type="file"
          accept="application/pdf"
          className="sr-only"
          onChange={choisir}
          disabled={pending || disabled}
          aria-label={type === "cv" ? "Importer le CV en PDF" : "Importer l'offre en PDF"}
        />
        <span className="text-xs text-slate-500 dark:text-slate-400">PDF texte, 5 Mo maximum</span>
      </div>
      {message && (
        <p
          role="status"
          className={`text-sm ${message.ok ? "text-emerald-700 dark:text-emerald-400" : "text-red-700 dark:text-red-300"}`}
        >
          {message.texte}
        </p>
      )}
    </div>
  );
}
