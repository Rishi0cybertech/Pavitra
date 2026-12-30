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

      {/* 3D Glass Hero Showcase */}
      <section className="hero-3d-card glass-prism">
        <div>
          <div className="hero-eyebrow">
            <span className="hero-dot-pulse" />
            Next.js Spatial Glass Suite &bull; Cross-Platform (Linux &amp; Windows)
          </div>
          <h2 className="hero-h1">
            Learn Real Security Through{' '}
            <span className="hero-gradient-text">Live 3D Cyber Labs</span>
          </h2>
          <p className="sub" style={{ fontSize: '14.5px', maxWidth: '640px', color: '#cbd5e1' }}>
            Scan hosts with <strong>NPath</strong>, dissect live wire traffic in{' '}
            <strong>WaveTrace</strong>, exploit localhost targets in <strong>NETRA</strong>, and
            defend or attack the 15-domain Google-style <strong>Zoloto Cyber Range</strong> with
            live node-to-node visuals, interactive terminals, and movable <strong>DRISHTI AI</strong>.
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', marginTop: '18px' }}>
            <Link href="/zoloto/" className="link-btn">
              Launch Zoloto 15-Domain Range
            </Link>
            <Link
              href="/netra/"
              className="secondary"
              style={{
                padding: '9px 18px',
                borderRadius: '10px',
                border: '1px solid rgba(56,189,248,0.45)',
                background: 'rgba(15, 23, 42, 0.85)',
                textDecoration: 'none',
                fontWeight: 700,
                fontSize: '13.5px',
              }}
            >
              Open NETRA Labs (7)
            </Link>
            <Link
              href="/about/"
              className="secondary"
              style={{
                padding: '9px 18px',
                borderRadius: '10px',
                border: '1px solid rgba(168,85,247,0.45)',
                background: 'rgba(22, 18, 48, 0.8)',
                textDecoration: 'none',
                fontWeight: 700,
                fontSize: '13.5px',
                color: '#e9d5ff',
              }}
            >
              Founder &amp; About
            </Link>
          </div>
        </div>

        {/* 3D Rotating Orbital Security Emblem */}
        <div className="hero-orbit-stage" aria-hidden="true">
          <div className="hero-ring r1" />
          <div className="hero-ring r2" />
          <div className="hero-ring r3" />
          <div className="hero-core-cube">
            <svg width="54" height="54" viewBox="0 0 64 64" fill="none">
              <defs>
                <linearGradient id="shield3d" x1="8" y1="6" x2="56" y2="58" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#38bdf8" />
                  <stop offset="55%" stopColor="#818cf8" />
                  <stop offset="100%" stopColor="#34d399" />
                </linearGradient>
              </defs>
              <path
                d="M32 6L54 15V31C54 45 44.2 54.6 32 59C19.8 54.6 10 45 10 31V15L32 6Z"
                fill="url(#shield3d)"
                fillOpacity="0.22"
                stroke="url(#shield3d)"
                strokeWidth="3"
              />
              <path
                d="M23 32L29.5 38.5L42 25"
                stroke="#6ee7b7"
                strokeWidth="4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
        </div>
      </section>

      {/* Scroll-Revealed 4-Stage Interactive Security Loop */}
      <Scroll3DReveal delayMs={60}>
        <section className="card glass-prism">
          <h2>How Pavitra Connects &mdash; End-to-End Student Workflow</h2>
          <p className="sub">
            Instead of isolated slides, practice the full red-to-blue cybersecurity lifecycle across
            4 connected stages:
          </p>
          <div className="grid">
            <div className="loop-step-card">
              <div style={{ color: '#38bdf8', fontSize: '11.5px', fontWeight: 800 }}>01 &bull; RECON</div>
              <h3 style={{ margin: '4px 0 6px', fontSize: '16px' }}>Discover Ports &amp; Surfaces</h3>
              <p className="sub" style={{ marginBottom: 0 }}>
                Use <strong>NPath</strong> to map exposed ports, inspect CVEs, and grade host risk from A to F.
              </p>
            </div>
            <div className="loop-step-card">
              <div style={{ color: '#818cf8', fontSize: '11.5px', fontWeight: 800 }}>02 &bull; CAPTURE</div>
              <h3 style={{ margin: '4px 0 6px', fontSize: '16px' }}>Watch Live Wire Packets</h3>
              <p className="sub" style={{ marginBottom: 0 }}>
                Use <strong>WaveTrace</strong> to sniff real packets, spot cleartext credentials, and log red flags.
              </p>
            </div>
            <div className="loop-step-card">
              <div style={{ color: '#fb7185', fontSize: '11.5px', fontWeight: 800 }}>03 &bull; EXPLOIT</div>
              <h3 style={{ margin: '4px 0 6px', fontSize: '16px' }}>Practice Safe Attacks</h3>
              <p className="sub" style={{ marginBottom: 0 }}>
                Exploit isolated <strong>NETRA</strong> targets or run hands-on Red Team terminal probes in <strong>Zoloto</strong>.
              </p>
            </div>
            <div className="loop-step-card">
              <div style={{ color: '#34d399', fontSize: '11.5px', fontWeight: 800 }}>04 &bull; DEFEND</div>
              <h3 style={{ margin: '4px 0 6px', fontSize: '16px' }}>Patch &amp; Block via Blue Team</h3>
              <p className="sub" style={{ marginBottom: 0 }}>
                Watch live node-to-node telemetry, patch vulnerabilities, and block attacker IPs guided by <strong>DRISHTI AI</strong>.
              </p>
            </div>
          </div>
        </section>
      </Scroll3DReveal>

      {/* Suite Modules Grid */}
      <Scroll3DReveal delayMs={100}>
        <section className="card glass-prism">
          <h2>Pavitra Core Modules</h2>
          <p className="sub">
            Every module runs locally with strict localhost isolation, permission prompts, and
            plain-English security explanations.
          </p>

          <div className="grid">
            <div className="lab-card" style={{ borderColor: 'rgba(56, 189, 248, 0.5)' }}>
              <div>
                <h3>
                  Zoloto Cyber Range <span className="pill up">15 Domains</span>
                </h3>
                <p className="sub">
                  Google-style simulated company with interactive Red/Blue hands-on terminals,
                  live node-to-node visuals, and movable DRISHTI AI mentor.
                </p>
              </div>
              <Link href="/zoloto/" className="link-btn">
                Enter Zoloto Sandbox
              </Link>
            </div>

            <div className="lab-card" style={{ borderColor: 'rgba(129, 140, 248, 0.45)' }}>
              <div>
                <h3>
                  NPath Network Scanner <span className="pill up">19 Ports Intel</span>
                </h3>
                <p className="sub">
                  Validated Nmap service discovery streamed live over SSE with risk scoring (A&ndash;F),
                  remediation steps, and downloadable PDF audit reports.
                </p>
              </div>
              <Link href="/npath/" className="link-btn">
                Open NPath Scanner
              </Link>
            </div>

            <div className="lab-card" style={{ borderColor: 'rgba(52, 211, 153, 0.45)' }}>
              <div>
                <h3>
                  WaveTrace Packet Analyzer <span className="pill up">12 Protocols</span>
                </h3>
                <p className="sub">
                  Live TShark capture across Linux &amp; Windows interfaces, HTTP/DNS/cleartext risk
                  detection, and forensic PDF report exports.
                </p>
              </div>
              <Link href="/wavetrace/" className="link-btn">
                Open WaveTrace
              </Link>
            </div>

            <div className="lab-card" style={{ borderColor: 'rgba(168, 85, 247, 0.45)' }}>
              <div>
                <h3>
                  NETRA Exploitation Labs <span className="pill up">7 Labs</span>
                </h3>
                <p className="sub">
                  Juice Shop, DVWA, Anonymous FTP, Open Redis, SSH Brute Force, Command Injection
                  (CWE-78), and the Zoloto Role Gate.
                </p>
              </div>
              <Link href="/netra/" className="link-btn">
                Open NETRA Labs
              </Link>
            </div>
          </div>
        </section>
      </Scroll3DReveal>

      {/* About & Founder Spotlight */}
      <Scroll3DReveal delayMs={120}>
        <section className="founder-card glass-prism">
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
                  color: '#d8b4fe',
                  marginBottom: '4px',
                }}
              >
                About Founder &amp; Lead Developer
              </div>
              <h2 style={{ margin: '0 0 6px', fontSize: '22px', color: '#ffffff' }}>
                Rishi Gauttam &mdash; Founder &amp; Developer
              </h2>
              <p style={{ margin: '0 0 10px', color: '#38bdf8', fontWeight: 700, fontSize: '14px' }}>
                B.Tech Cybersecurity Student (2nd Year) &bull; SRHU Dehradun &bull; Creator of
                Pavitra, NETRA &amp; Zoloto Cyber Range
              </p>
              <p className="sub" style={{ marginBottom: '14px', color: '#cbd5e1' }}>
                Built by a student, for students: Pavitra transforms complex security workflows into an
                accessible, interactive cyber range where learners don&apos;t just see raw flags&mdash;they
                understand the <em>Why</em>, the <em>Technique</em>, the <em>Impact</em>, and how to
                defend real enterprise networks.
              </p>
              <Link
                href="/about/"
                className="secondary"
                style={{
                  textDecoration: 'none',
                  borderRadius: '10px',
                  padding: '8px 16px',
                  background: 'rgba(15, 23, 42, 0.9)',
                  border: '1px solid rgba(168, 85, 247, 0.5)',
                  fontWeight: 700,
                  fontSize: '13px',
                  display: 'inline-block',
                }}
              >
                Read Full Founder Story &amp; Architecture &rarr;
              </Link>
            </div>
          </div>
        </section>
      </Scroll3DReveal>

      {/* PDF Reports Section */}
      <Scroll3DReveal delayMs={140}>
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
        <Scroll3DReveal delayMs={160}>
          <section className="card glass-prism">
            <h2>System Environment &amp; Capture Diagnostics</h2>
            <p className="sub">{diag.capture_note}</p>
            <div style={{ fontSize: '13px', color: '#cbd5e1', display: 'grid', gap: '6px' }}>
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
