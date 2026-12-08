import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'Builder OS App',
  description: 'Built with Builder OS',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="es" suppressHydrationWarning>
      <body>{children}</body>
    </html>
  )
}
