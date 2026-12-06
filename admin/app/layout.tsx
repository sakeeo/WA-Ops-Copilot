import './globals.css';
import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'WA Ops Copilot — Admin',
  description: 'Panel operasional: pesanan, percakapan, dan antrean handoff.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body>
        <header className="top">
          <div className="brand">
            <span className="dot" /> WA Ops Copilot
          </div>
          <nav>
            <Link href="/">Dashboard</Link>
            <Link href="/orders">Pesanan</Link>
            <Link href="/conversations">Percakapan</Link>
            <Link href="/handoffs">Handoff</Link>
          </nav>
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
