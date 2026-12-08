import Link from "next/link";

export function SiteHeader() {
  return (
    <header className="border-b border-line/80 bg-paper/80 backdrop-blur-sm">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4">
        <Link href="/" className="group">
          <span className="font-serif text-2xl tracking-tight text-ink">Repère</span>
          <span className="mt-0.5 block text-xs uppercase tracking-[0.16em] text-muted">
            Alternance, côté étudiant
          </span>
        </Link>
        <nav className="flex items-center gap-5 text-sm">
          <Link href="/" className="text-ink underline-offset-4 hover:underline">
            Préparer
          </Link>
          <Link href="/limites" className="text-ink underline-offset-4 hover:underline">
            Limites connues
          </Link>
        </nav>
      </div>
    </header>
  );
}
