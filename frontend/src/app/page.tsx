'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import Navbar from '@/components/Navbar';
import Scroll3DReveal from '@/components/Scroll3DReveal';
import { ReportItem, SystemDiagnostics } from '@/lib/api';

export default function HomePage() {
  const [diag, setDiag] = useState<SystemDiagnostics | null>(null);
  const [reports, setReports] = useState<ReportItem[]>([]);

  const refreshData = () => {
    fetch('/api/system', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: SystemDiagnostics | null) => {
        if (d) setDiag(d);
      })
      .catch(() => {});

    fetch('/api/reports', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { reports?: ReportItem[] } | null) => {
        if (d?.reports) setReports(d.reports);
      })
      .catch(() => {});
  };

  useEffect(() => {
    refreshData();
  }, []);

  return (
    <div className="wrap fade-in-up">
      <Navbar />

      {/* Editorial White + Silver + Sea-Green 3D Hero Showcase */}
      <section className="hero-3d-card glass-prism">
        <div>
          <div className="hero-eyebrow">
            <span className="hero-dot-pulse" />
            Research Journal &amp; Interactive Cyber Suite &bull; Windows &amp; Linux
          </div>
          <h2 className="hero-h1">
            Security Research That{' '}
            <span className="hero-gradient-text">Explains Every Mechanism</span>
          </h2>
          <p className="sub" style={{ fontSize: '14.5px', maxWidth: '640px', color: '#334155' }}>
            Scan ports with <strong>NPath</strong>, dissect live traffic with{' '}
            <strong>WaveTrace</strong>, exploit isolated targets in <strong>NETRA</strong>, and
            practice live Red vs. Blue operations inside the 15-domain{' '}
            <strong>Zoloto Cyber Range</strong> &mdash; each backed by structured{' '}
            <strong>Lab Journal</strong> documentation and movable <strong>DRISHTI AI</strong>.
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginTop: '18px' }}>
            <Link href="/zoloto/" className="link-btn">
              Enter Zoloto Range
            </Link>
            <Link
              href="/journal/"
              className="secondary"
              style={{
                padding: '9px 18px',
                borderRadius: '10px',
                border: '1px solid #0c1114',
                background: '#0c1114',
                color: '#ffffff',
                textDecoration: 'none',
                fontWeight: 700,
                fontSize: '13.5px',
              }}
            >
              Read Lab Journal
            </Link>
            <Link
              href="/about/"
              className="secondary"
              style={{
                padding: '9px 18px',
                borderRadius: '10px',
                textDecoration: 'none',
                fontWeight: 700,
                fontSize: '13.5px',
              }}
            >
              About Founder
            </Link>
          </div>
        </div>

        {/* 3D Orbital Core Emblem (Obsidian + Sea Green + Silver) */}
        <div className="hero-orbit-stage" aria-hidden="true">
          <div className="hero-ring r1" />
          <div className="hero-ring r2" />
          <div className="hero-ring r3" />
          <div className="hero-core-cube">
            <svg width="52" height="52" viewBox="0 0 64 64" fill="none">
              <defs>
                <linearGradient id="shieldSea" x1="8" y1="6" x2="56" y2="58" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#f8fafc" />
                  <stop offset="50%" stopColor="#2dd4bf" />
                  <stop offset="100%" stopColor="#0d9488" />
                </linearGradient>
              </defs>
              <path
                d="M32 6L54 15V31C54 45 44.2 54.6 32 59C19.8 54.6 10 45 10 31V15L32 6Z"
                fill="url(#shieldSea)"
                fillOpacity="0.18"
                stroke="url(#shieldSea)"
                strokeWidth="3"
              />
              <path
                d="M23 32L29.5 38.5L42 25"
                stroke="#2dd4bf"
                strokeWidth="4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
        </div>
      </section>

      {/* Scroll-Revealed 4-Stage Learning Methodology */}
      <Scroll3DReveal delayMs={60}>
        <section className="card glass-prism">
          <h2>How Pavitra Connects &mdash; End-to-End Methodology</h2>
          <p className="sub">
            Structured like a practical cybersecurity field journal connecting discovery, packet
            forensics, safe exploitation, and perimeter defense:
          </p>
          <div className="grid">
            <div className="loop-step-card">
              <div style={{ color: '#0d9488', fontSize: '11px', fontWeight: 800 }}>01 &bull; RECONNAISSANCE</div>
              <h3 style={{ margin: '4px 0 6px', fontSize: '16px', color: '#0c1114' }}>
                Audit Services (NPath)
              </h3>
              <p className="sub" style={{ marginBottom: 0 }}>
                Map exposed ports across IPv4/CIDR hosts with CVE intelligence and an A&ndash;F risk grade.
              </p>
            </div>
            <div className="loop-step-card">
              <div style={{ color: '#0c1114', fontSize: '11px', fontWeight: 800 }}>02 &bull; FORENSICS</div>
              <h3 style={{ margin: '4px 0 6px', fontSize: '16px', color: '#0c1114' }}>
                Capture Traffic (WaveTrace)
              </h3>
              <p className="sub" style={{ marginBottom: 0 }}>
                Inspect live DNS, HTTP, FTP, and Redis frames on Windows &amp; Linux interfaces via TShark.
              </p>
            </div>
            <div className="loop-step-card">
              <div style={{ color: '#b91c1c', fontSize: '11px', fontWeight: 800 }}>03 &bull; EXPLOITATION</div>
              <h3 style={{ margin: '4px 0 6px', fontSize: '16px', color: '#0c1114' }}>
                Practice Safely (NETRA)
              </h3>
              <p className="sub" style={{ marginBottom: 0 }}>
                Exploit 7 isolated localhost environments and verify weaknesses firsthand with zero host risk.
              </p>
            </div>
            <div className="loop-step-card">
              <div style={{ color: '#0d9488', fontSize: '11px', fontWeight: 800 }}>04 &bull; DEFENSE</div>
              <h3 style={{ margin: '4px 0 6px', fontSize: '16px', color: '#0c1114' }}>
                Zoloto Range + DRISHTI AI
              </h3>
              <p className="sub" style={{ marginBottom: 0 }}>
                Run hands-on Red/Blue commands across 15 domains with live node-to-node telemetry visuals.
              </p>
            </div>
          </div>
        </section>
      </Scroll3DReveal>

      {/* Suite Modules Grid */}
      <Scroll3DReveal delayMs={90}>
        <section className="card glass-prism">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '6px' }}>
            <h2 style={{ margin: 0 }}>Pavitra Suite Modules &amp; Lab Manuals</h2>
            <Link
              href="/journal/"
              style={{
                color: '#0d9488',
                fontWeight: 700,
                fontSize: '13px',
                textDecoration: 'none',
                borderBottom: '1px solid #0d9488',
              }}
            >
              Browse All 7 Lab Journal Monographs &rarr;
            </Link>
          </div>
          <p className="sub">
            Launch any tool directly or review its corresponding Lab Journal entry inside the section.
          </p>

          <div className="grid">
            <div className="lab-card">
              <div>
                <h3>
                  Zoloto Cyber Range <span className="pill up">15 Domains</span>
                </h3>
                <p className="sub">
                  Google-style simulated company with interactive Red &amp; Blue hands-on terminals,
                  live node-to-node visuals, and movable DRISHTI AI mentor.
                </p>
              </div>
              <Link href="/zoloto/" className="link-btn">
                Enter Zoloto Sandbox
              </Link>
            </div>

            <div className="lab-card">
              <div>
                <h3>
                  NPath Network Scanner <span className="pill up">19 Ports Intel</span>
                </h3>
                <p className="sub">
                  Validated Nmap service discovery streamed live over SSE with risk scoring (A&ndash;F),
                  inline journal documentation, and PDF audit reports.
                </p>
              </div>
              <Link href="/npath/" className="link-btn">
                Open NPath Scanner
              </Link>
            </div>

            <div className="lab-card">
              <div>
                <h3>
                  WaveTrace Packet Analyzer <span className="pill up">12 Protocols</span>
                </h3>
                <p className="sub">
                  Live TShark capture across Linux &amp; Windows interfaces, HTTP/DNS/cleartext risk
                  detection, journal notes, and PDF exports.
                </p>
              </div>
              <Link href="/wavetrace/" className="link-btn">
                Open WaveTrace
              </Link>
            </div>

            <div className="lab-card">
              <div>
                <h3>
                  NETRA Exploitation Labs <span className="pill up">7 Labs</span>
                </h3>
                <p className="sub">
                  Juice Shop, DVWA, Anonymous FTP, Open Redis, SSH Brute Force, Command Injection
                  (CWE-78), and Zoloto &mdash; each with journal field documentation.
                </p>
              </div>
              <Link href="/netra/" className="link-btn">
                Open NETRA Labs
              </Link>
            </div>
          </div>
        </section>
      </Scroll3DReveal>

      {/* Obsidian & Sea-Green Founder Spotlight */}
      <Scroll3DReveal delayMs={110}>
        <section className="founder-card">
          <div className="founder-grid">
            <div className="founder-avatar-3d" aria-hidden="true">
              RG
            </div>
            <div>
              <div
                style={{
                  display: 'inline-block',
                  fontSize: '11px',
                  fontWeight: 800,
                  letterSpacing: '0.7px',
                  textTransform: 'uppercase',
                  color: '#2dd4bf',
                  marginBottom: '4px',
                }}
              >
                Founder &amp; Developer Profile
              </div>
              <h2 style={{ margin: '0 0 6px', fontSize: '23px', color: '#ffffff' }}>
                Rishi Gauttam &mdash; Founder &amp; Developer
              </h2>
              <p style={{ margin: '0 0 10px', color: '#99f6e4', fontWeight: 700, fontSize: '14px' }}>
                B.Tech Cybersecurity Student (2nd Year) &bull; SRHU Dehradun &bull; Creator of
                Pavitra, NETRA &amp; Zoloto Cyber Range
              </p>
              <p style={{ margin: '0 0 14px', color: '#cbd5e1', fontSize: '13.5px' }}>
                Built as a living cybersecurity engineering journal and training platform so students
                move beyond blind tool execution &mdash; understanding the <em>Why</em>, the{' '}
                <em>Technique</em>, the <em>Impact</em>, and clean defensive remediation.
              </p>
              <Link
                href="/about/"
                className="link-btn"
                style={{ textDecoration: 'none' }}
              >
                Read About Page &amp; Architecture &rarr;
              </Link>
            </div>
          </div>
        </section>
      </Scroll3DReveal>

      {/* PDF Reports Section */}
      <Scroll3DReveal delayMs={130}>
        <section className="card glass-prism">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
            <h2>Generated PDF Security Reports</h2>
            <button type="button" className="secondary" onClick={refreshData}>
              Refresh Reports
            </button>
          </div>
          <p className="sub">
            PDFs exported by NPath or WaveTrace in browser or CLI modes appear here automatically.
          </p>
          <table className="data-table">
            <thead>
              <tr>
                <th>Tool</th>
                <th>Filename</th>
                <th>Size</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {reports.length === 0 ? (
                <tr>
                  <td colSpan={4} style={{ color: 'var(--muted)' }}>
                    No PDF reports generated yet. Run NPath or WaveTrace with PDF reporting enabled.
                  </td>
                </tr>
              ) : (
                reports.map((r) => (
                  <tr key={`${r.tool}-${r.filename}`}>
                    <td>{r.tool.toUpperCase()}</td>
                    <td style={{ fontFamily: 'monospace' }}>{r.filename}</td>
                    <td>{r.size_kb} KB</td>
                    <td>
                      <a href={r.url} target="_blank" rel="noopener" className="link-btn">
                        Download
                      </a>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </section>
      </Scroll3DReveal>

      {diag && (
        <Scroll3DReveal delayMs={150}>
          <section className="card glass-prism">
            <h2>System Environment &amp; Capture Diagnostics</h2>
            <p className="sub">{diag.capture_note}</p>
            <div style={{ fontSize: '13px', color: '#334155', display: 'grid', gap: '6px' }}>
              <div>
                <strong>Platform:</strong> {diag.platform} &bull; <strong>Python:</strong>{' '}
                {diag.python} &bull; <strong>Privileged Shell:</strong>{' '}
                {diag.is_admin ? 'Yes' : 'No'}
              </div>
              <div>
                <strong>Venvs Detected:</strong>{' '}
                {Object.keys(diag.venvs || {}).join(', ') || 'Default interpreter'}
              </div>
            </div>
          </section>
        </Scroll3DReveal>
      )}

      <footer className="suite-footer">
        <span>
          <strong>Pavitra Security Suite</strong> &bull; Founder &amp; Developer:{' '}
          <strong>Rishi Gauttam</strong> (B.Tech Cybersecurity, 2nd Year)
        </span>
        <span>Strictly bound to localhost (127.0.0.1) for authorized educational training</span>
      </footer>
    </div>
  );
}
