'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import Navbar from '@/components/Navbar';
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
    <div className="wrap">
      <Navbar />

      <section className="card">
        <h2>Unified Cross-Platform Cybersecurity Suite (Next.js + Python)</h2>
        <p className="sub">
          Launch reconnaissance, live packet analysis, isolated exploit labs, and the 15-domain
          Zoloto enterprise cyber range with step-by-step guidance from local DRISHTI AI.
        </p>

        <div className="grid">
          <div className="lab-card" style={{ borderColor: '#0284c7' }}>
            <div>
              <h3>
                Zoloto Cyber Range <span className="pill up">15 Domains</span>
              </h3>
              <p className="sub">
                Simulated Google-scale company (Search, Mail, Drive, Cloud, Pay, Admin, Vault, and
                more). Play as Red Team, Blue Team, or Normal User with resizable DRISHTI AI.
              </p>
            </div>
            <Link href="/zoloto/" className="link-btn">
              Enter Zoloto Sandbox
            </Link>
          </div>

          <div className="lab-card">
            <div>
              <h3>
                NPath Network Scanner <span className="pill up">Browser + CLI</span>
              </h3>
              <p className="sub">
                Real-time Nmap service detection, firewall heuristic auditing, risky port mapping,
                and automated PDF assessment reports.
              </p>
            </div>
            <Link href="/npath/" className="link-btn">
              Open NPath Scanner
            </Link>
          </div>

          <div className="lab-card">
            <div>
              <h3>
                WaveTrace Packet Analyzer <span className="pill up">Live SSE</span>
              </h3>
              <p className="sub">
                TShark live traffic capture across Windows &amp; Linux interfaces with HTTP/DNS/TCP
                classification and forensic PDF summaries.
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
                Localhost offensive security range: Juice Shop, DVWA, FTP, Open Redis, SSH Brute,
                Command Injection, and Zoloto Role Gate.
              </p>
            </div>
            <Link href="/netra/" className="link-btn">
              Open NETRA Labs
            </Link>
          </div>
        </div>
      </section>

      <section className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2>Generated PDF Security Reports</h2>
          <button type="button" className="secondary" onClick={refreshData}>
            Refresh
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

      {diag && (
        <section className="card">
          <h2>System Environment &amp; Capture Diagnostics</h2>
          <p className="sub">{diag.capture_note}</p>
          <div style={{ fontSize: '13px', color: 'var(--muted)', display: 'grid', gap: '6px' }}>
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
      )}
    </div>
  );
}
