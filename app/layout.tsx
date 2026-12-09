import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'Matching alternance',
  description: 'Compare ton CV à une offre d’alternance et prépare ta candidature.',
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="fr"><body>{children}</body></html>
}
