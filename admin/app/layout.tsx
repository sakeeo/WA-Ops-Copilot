import './globals.css';
import type { Metadata } from 'next';
import Nav from './nav';

export const metadata: Metadata = {
  title: 'WA Ops Copilot - Admin',
  description: 'Panel operasional: pesanan, percakapan, dan antrean handoff.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body>
        <header className="top">
          <div className="brand">
            <span className="mark" aria-hidden="true" /> WA Ops Copilot
          </div>
          <Nav />
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
