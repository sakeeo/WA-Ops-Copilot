'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const links = [
  { href: '/', label: 'Dashboard' },
  { href: '/orders', label: 'Pesanan' },
  { href: '/conversations', label: 'Percakapan' },
  { href: '/handoffs', label: 'Handoff' },
];

export default function Nav() {
  const pathname = usePathname();
  return (
    <nav className="nav" aria-label="Navigasi utama">
      {links.map((l) => {
        const active = l.href === '/' ? pathname === '/' : pathname.startsWith(l.href);
        return (
          <Link key={l.href} href={l.href} className={active ? 'nav-link active' : 'nav-link'}>
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}
