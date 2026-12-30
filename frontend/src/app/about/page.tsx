'use client';

import Link from 'next/link';
import Navbar from '@/components/Navbar';
import Scroll3DReveal from '@/components/Scroll3DReveal';

export default function AboutPage() {
  return (
    <div className="wrap fade-in-up">
      <Navbar />

      {/* Founder & Developer Spotlight */}
      <section className="founder-card glass-prism">
        <div className="founder-grid">
          <div className="founder-avatar-3d" aria-hidden="true">
            RG
          </div>
          <div>
            <div className="hero-eyebrow" style={{ marginBottom: '8px' }}>
              <span className="hero-dot-pulse" />
              Founder &amp; Lead Architect
            </div>
            <h2 style={{ margin: '0 0 6px', fontSize: '28px', fontWeight: 900, color: '#ffffff' }}>
              Rishi Gauttam
            </h2>
            <p style={{ margin: '0 0 12px', fontSize: '15px', fontWeight: 700, color: '#38bdf8' }}>
              Founder &amp; Developer &bull; B.Tech Cybersecurity Student (2nd Year) &bull; SRHU
              Dehradun
            </p>
            <p className="sub" style={{ color: '#e2e8f0', fontSize: '14.5px', maxWidth: '780px' }}>
              Pavitra was conceived and engineered from the ground up with one clear educational
              mission: professional cybersecurity tools like Nmap and Wireshark/TShark expose raw
              technical noise that overwhelms learners. Pavitra closes that gap by combining
              real reconnaissance, live traffic inspection, localhost attack labs, and an entire
              simulated Google-scale enterprise (<strong>Zoloto</strong>) with live node-to-node
              visuals, guided Red &amp; Blue hands-on terminals, and bilingual mentorship from{' '}
              <strong>DRISHTI AI</strong>.
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginTop: '14px' }}>
              <span className="badge ok">Role: Founder &amp; Developer</span>
              <span className="badge ok">Program: B.Tech Cybersecurity (2nd Year)</span>
              <span className="badge">Repository: github.com/Rishi0cybertech/Pavitra</span>
            </div>
          </div>
        </div>
      </section>

      {/* Suite Pillars */}
      <Scroll3DReveal delayMs={80}>
        <section className="card glass-prism">
          <h2>Pavitra Architecture &amp; Learning Ecosystem</h2>
          <p className="sub">
            Five integrated layers designed to teach offensive techniques, defensive remediation, and
            protocol behavior simultaneously.
          </p>

          <div className="grid">
            <div className="lab-card">
              <div>
                <h3>
                  1. NPath <span className="pill up">Recon Engine</span>
                </h3>
                <p className="sub">
                  Strict input validation blocking Nmap argument injection, 19-port vulnerability
                  intelligence database, A&ndash;F risk grading, and ReportLab PDF generation.
                </p>
              </div>
              <Link href="/npath/" className="link-btn">
                Open NPath
              </Link>
            </div>

            <div className="lab-card">
              <div>
                <h3>
                  2. WaveTrace <span className="pill up">Packet Forensics</span>
                </h3>
                <p className="sub">
                  Live TShark/PyShark capture across Linux &amp; Windows interfaces, 12-protocol
                  knowledge base, cleartext detection, and forensic PDF exports.
                </p>
              </div>
              <Link href="/wavetrace/" className="link-btn">
                Open WaveTrace
              </Link>
            </div>

            <div className="lab-card">
              <div>
                <h3>
                  3. NETRA Labs <span className="pill up">7 Attack Ranges</span>
                </h3>
                <p className="sub">
                  Dockerized &amp; custom localhost-only labs: Juice Shop, DVWA, Anonymous FTP, Open
                  Redis, SSH Brute Force, Command Injection (CWE-78), and Zoloto.
                </p>
              </div>
              <Link href="/netra/" className="link-btn">
                Open NETRA
              </Link>
            </div>

            <div className="lab-card">
              <div>
                <h3>
                  4. Zoloto Sandbox <span className="pill up">15 Domains</span>
                </h3>
                <p className="sub">
                  A Google-style enterprise across 15 subdomains with hands-on Red &amp; Blue guided
                  terminals and real-time animated node-to-node visuals.
                </p>
              </div>
              <Link href="/zoloto/" className="link-btn">
                Launch Zoloto
              </Link>
            </div>

            <div className="lab-card">
              <div>
                <h3>
                  5. DRISHTI AI <span className="pill up">EN &amp; HI Mentor</span>
                </h3>
                <p className="sub">
                  Freely movable &amp; resizable local mentor dialogue explaining the Why/Reason,
                  MITRE ATT&amp;CK/CWE Technique, Impact, and defensive fixes interactively.
                </p>
              </div>
              <Link href="/zoloto/" className="link-btn">
                Try with DRISHTI
              </Link>
            </div>
          </div>
        </section>
      </Scroll3DReveal>

      {/* Security-First Engineering Standards */}
      <Scroll3DReveal delayMs={120}>
        <section className="card glass-prism">
          <h2>Security-By-Design Guarantees</h2>
          <p className="sub">
            Practicing cybersecurity shouldn&apos;t expose your workstation. Every Pavitra server obeys
            strict isolation guarantees enforced in <code>Netra/lab_security.py</code>:
          </p>
          <div className="grid">
            <div className="lab-card">
              <h3>Loopback Binding Only</h3>
              <p className="sub">
                Every Flask lab and the unified browser control center binds strictly to{' '}
                <code>127.0.0.1</code> &mdash; never exposed to LAN or public interfaces.
              </p>
            </div>
            <div className="lab-card">
              <h3>Anti-CSRF &amp; DNS Rebinding</h3>
              <p className="sub">
                Per-process cryptographic <code>X-Lab-Token</code>, <code>Origin</code>,{' '}
                <code>Sec-Fetch-Site</code>, and strict loopback <code>Host</code> header validation.
              </p>
            </div>
            <div className="lab-card">
              <h3>Explicit Terminal Consent</h3>
              <p className="sub">
                Browser &amp; CLI runners ask for explicit user permission before executing Nmap or
                TShark commands, displaying the exact previewed command first.
              </p>
            </div>
          </div>
        </section>
      </Scroll3DReveal>

      <footer className="suite-footer">
        <span>
          <strong>Founder &amp; Developer:</strong> Rishi Gauttam &bull; B.Tech Cybersecurity Student
          (2nd Year), SRHU Dehradun
        </span>
        <Link href="/" style={{ color: '#38bdf8', textDecoration: 'none', fontWeight: 700 }}>
          &larr; Back to Overview
        </Link>
      </footer>
    </div>
  );
}
