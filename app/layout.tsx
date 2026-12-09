import type { Metadata } from "next";
import Link from "next/link";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "AlterMatch",
  description: "Compare ton CV à une offre d'alternance et prépare ta candidature.",
};

// Applique le thème avant le premier affichage (évite le flash).
// Voir node_modules/next/dist/docs/app/guides/preventing-flash-before-hydration.md
const SCRIPT_THEME = `(function(){try{var t=localStorage.getItem("theme");var s=t==="sombre"||(t!=="clair"&&window.matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.classList.toggle("dark",s)}catch(e){}})()`;

const LIENS = [
  { href: "/", label: "Analyse" },
  { href: "/lettre", label: "Lettre" },
  { href: "/candidatures", label: "Candidatures" },
  { href: "/limites", label: "Limites connues" },
];

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="fr"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: SCRIPT_THEME }} />
      </head>
      <body className="min-h-full flex">
        <aside className="w-56 shrink-0 bg-[#0f172a] text-slate-200 flex dark:border-r dark:border-slate-800 flex-col p-5 gap-6">
          <div className="text-lg font-bold text-white">
            Alter<span className="text-indigo-400">Match</span>
          </div>
          <nav className="flex flex-col gap-1">
            {LIENS.map((lien) => (
              <Link
                key={lien.href}
                href={lien.href}
                className="rounded-lg px-3 py-2 text-sm hover:bg-white/10"
              >
                {lien.label}
              </Link>
            ))}
          </nav>
          <p className="mt-auto text-xs text-slate-400">
            Modèle local : qwen3:8b (Ollama)
          </p>
        </aside>
        <div className="flex-1 min-w-0">{children}</div>
      </body>
    </html>
  );
}
