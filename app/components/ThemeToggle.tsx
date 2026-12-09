"use client";

import { useEffect, useSyncExternalStore } from "react";

// Choix du thème : clair, sombre ou auto (suit le système).
// Le choix est gardé dans localStorage ; le script inline du layout
// applique la classe "dark" sur <html> avant le premier affichage.
export type Theme = "clair" | "sombre" | "auto";

const CLE = "theme";
const EVENEMENT = "theme-change";
const CHOIX: { valeur: Theme; label: string }[] = [
  { valeur: "clair", label: "Clair" },
  { valeur: "sombre", label: "Sombre" },
  { valeur: "auto", label: "Auto" },
];

function lireTheme(): Theme {
  try {
    const t = localStorage.getItem(CLE);
    return t === "clair" || t === "sombre" ? t : "auto";
  } catch {
    return "auto";
  }
}

function appliquerTheme(theme: Theme) {
  const sombre =
    theme === "sombre" ||
    (theme === "auto" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", sombre);
}

function sAbonner(rappel: () => void) {
  window.addEventListener(EVENEMENT, rappel);
  window.addEventListener("storage", rappel); // autre onglet
  return () => {
    window.removeEventListener(EVENEMENT, rappel);
    window.removeEventListener("storage", rappel);
  };
}

export function ThemeToggle() {
  // Côté serveur, on ne connaît pas le choix : "auto" par défaut.
  const theme = useSyncExternalStore(sAbonner, lireTheme, () => "auto" as Theme);

  // Applique le thème, et en mode auto, suit le système en direct.
  useEffect(() => {
    appliquerTheme(theme);
    if (theme !== "auto") return;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const surChangement = () => appliquerTheme("auto");
    media.addEventListener("change", surChangement);
    return () => media.removeEventListener("change", surChangement);
  }, [theme]);

  const choisir = (valeur: Theme) => {
    try {
      localStorage.setItem(CLE, valeur);
    } catch {
      // localStorage indisponible : le choix ne sera pas mémorisé.
    }
    window.dispatchEvent(new Event(EVENEMENT));
  };

  return (
    <div
      role="group"
      aria-label="Thème d'affichage"
      className="inline-flex rounded-lg bg-slate-100 p-1 text-sm dark:bg-slate-800"
    >
      {CHOIX.map(({ valeur, label }) => (
        <button
          key={valeur}
          type="button"
          aria-pressed={theme === valeur}
          onClick={() => choisir(valeur)}
          className={
            theme === valeur
              ? "rounded-md bg-white px-3 py-1 font-medium text-[#4f46e5] shadow-sm dark:bg-slate-900 dark:text-indigo-300"
              : "rounded-md px-3 py-1 text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
          }
        >
          {label}
        </button>
      ))}
    </div>
  );
}
