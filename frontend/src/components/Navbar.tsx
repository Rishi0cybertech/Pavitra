'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { SystemDiagnostics } from '@/lib/api';

const NAV_ITEMS = [
  { href: '/', label: 'Home' },
  { href: '/npath/', label: 'NPath' },
  { href: '/wavetrace/', label: 'WaveTrace' },
  { href: '/netra/', label: 'NETRA' },
  { href: '/zoloto/', label: 'Zoloto' },
  { href: '/journal/', label: 'Lab Journal' },
  { href: '/about/', label: 'About' },
];

export default function Navbar() {
  const pathname = usePathname() || '/';
  const [diag, setDiag] = useState<SystemDiagnostics | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/system', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: SystemDiagnostics | null) => {
        if (active && data) {
          setDiag(data);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const isActive = (href: string) => {
    if (href === '/') return pathname === '/' || pathname === '';
    return pathname.startsWith(href.replace(/\/$/, ''));
  };

  return (
    <header className="nav-bar fade-in-up">
      <Link href="/" className="brand-wrap">
        <div className="brand-orb" aria-hidden="true">
          P
        </div>
        <div>
          <h1 className="brand-title">PAVITRA // Security Suite</h1>
          <p className="brand-sub">
            Founder: Rishi Gauttam &bull; Research Journal &amp; Interactive Cyber Range
          </p>
        </div>
      </Link>

      <nav className="nav-links" aria-label="Primary navigation">
        {NAV_ITEMS.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={`nav-link${isActive(item.href) ? ' active' : ''}`}
          >
            {item.label}
          </Link>
        ))}
      </nav>

      <div className="badges">
        {diag ? (
          <>
            <span className="badge ok">OS: {diag.os}</span>
            <span className={`badge ${diag.binaries.nmap ? 'ok' : 'warn'}`}>
              Nmap: {diag.binaries.nmap ? 'Ready' : 'Missing'}
            </span>
            <span className={`badge ${diag.binaries.tshark ? 'ok' : 'warn'}`}>
              TShark: {diag.binaries.tshark ? 'Ready' : 'Missing'}
            </span>
            <span className={`badge ${diag.binaries.docker ? 'ok' : 'warn'}`}>
              Docker: {diag.binaries.docker ? 'Ready' : 'Missing'}
            </span>
          </>
        ) : (
          <span className="badge">Syncing sensors&hellip;</span>
        )}
      </div>
    </header>
  );
}
