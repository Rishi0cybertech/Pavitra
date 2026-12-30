'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import Navbar from '@/components/Navbar';
import Scroll3DReveal from '@/components/Scroll3DReveal';
import LabJournalNote, { JournalFieldNote } from '@/components/LabJournalNote';
import { NetraLabItem, postJson } from '@/lib/api';

const NETRA_NOTES: Record<string, JournalFieldNote> = {
  'Juice Shop': {
    volume: 'NETRA Lab 01 • OWASP Top 10 (:3000)',
    title: 'OWASP Juice Shop — Modern Web Vulnerabilities',
    abstract: 'Containerized Node.js application covering SQLi, Broken Auth, XSS, and improper API access.',
    objective: 'Practice real-world client/server exploitation inside an isolated localhost container.',
    mechanism: 'Docker binds strictly to `127.0.0.1:3000` (no LAN exposure) and renders modern client-side challenges.',
    evidence: 'HTTP JWT manipulation, SQL login bypasses, and DOM XSS popups observed cleanly in browser DevTools.',
    remediation: 'Enforce strict schema validation, HTTPOnly CSRF-protected sessions, and parameterized ORMs.',
    accent: 'obsidian',
  },
  DVWA: {
    volume: 'NETRA Lab 02 • Classic Web Vulns (:8081)',
    title: 'Damn Vulnerable Web Application (DVWA)',
    abstract: 'Classic PHP/MySQL training ground for toggling security difficulty levels (Low -> Impossible).',
    objective: 'Compare unsafe PHP string handling directly against properly patched code patterns.',
    mechanism: 'Compare source diffs across difficulty levels to see SQLi, reflected XSS, and OS command flaws.',
    evidence: '`UNION SELECT` credential dumps and PHP session hijacking payloads in Low security mode.',
    remediation: 'Bind PDO parameters, enforce `htmlspecialchars()`, and validate CSRF anti-forgery tokens.',
    accent: 'sea',
  },
  'Anonymous FTP': {
    volume: 'NETRA Lab 03 • Cleartext Protocol (:5001 / :2121)',
    title: 'Anonymous FTP Exposure & Wire Interception',
    abstract: 'vsftpd container configured with `anonymous_enable=YES` paired with a live SSE exploitation UI.',
    objective: 'Demonstrate unauthenticated file exfiltration and observe cleartext FTP traffic with WaveTrace.',
    mechanism: 'ftp_lab.py connects over loopback to `127.0.0.1:2121` (passive 21100–21110) and reads `/pub` artifacts.',
    evidence: 'Captures `PAVITRA{anon_ftp_exposed}` flag and plaintext `USER anonymous` frames on `lo`.',
    remediation: 'Disable anonymous FTP logins (`anonymous_enable=NO`) and migrate file transport to SSH/SFTP.',
    accent: 'obsidian',
  },
  'Open Redis': {
    volume: 'NETRA Lab 04 • Unauthenticated Cache (:5002 / :6379)',
    title: 'Exposed In-Memory Redis Keyspace Audit',
    abstract: 'Demonstrates CWE-306 when Redis listens on TCP 6379 with zero authentication configured.',
    objective: 'Safely enumerate session tokens and secret keys using bounded `scan_iter` inspection.',
    mechanism: 'redis_lab.py detects unauthenticated access, classifies types (`string`/`list`/`hash`/`zset`), and streams results.',
    evidence: 'Extracted keys and plaintext Redis RESP commands visible on local interface captures.',
    remediation: 'Enable Redis 7+ ACLs / `requirepass`, bind to `127.0.0.1`, and firewall port 6379.',
    accent: 'sea',
  },
  'SSH Brute Force': {
    volume: 'NETRA Lab 05 • Credential Security (:5003 / :2222)',
    title: 'Weak SSH Password Auditing & Connection Lifecycle',
    abstract: 'Custom Paramiko SSE auditing console testing weak credential risk against isolated `netra-ssh`.',
    objective: 'Understand automated password spraying telemetry and SSH daemon brute-force detection.',
    mechanism: 'Attempts bounded credential pairs with `allow_agent=False` so personal host SSH keys never leak.',
    evidence: 'Successful auth event (`root`) and rapid repeated SSH handshake failures in container logs.',
    remediation: 'Disable password login (`PasswordAuthentication no`), use Ed25519 SSH keys, and deploy Fail2ban.',
    accent: 'obsidian',
  },
  'Command Injection': {
    volume: 'NETRA Lab 06 • Original App CWE-78 (:5004)',
    title: 'OS Command Injection via Unsafe `shell=True` Ping Tool',
    abstract: 'Original NETRA application deliberately illustrating why shell string concatenation is catastrophic.',
    objective: 'Observe command chaining (`127.0.0.1; id`) while localhost security headers prevent external CSRF abuse.',
    mechanism: 'User input flows into `subprocess.Popen(f"ping -c 2 {host}", shell=True)` inside loopback-locked Flask.',
    evidence: 'Live SSE output displaying appended OS command stdout cleanly restricted to `127.0.0.1` + `X-Lab-Token`.',
    remediation: 'Avoid `shell=True` completely; pass explicit argument arrays (`["ping", "-c", "2", validated_ip]`).',
    accent: 'sea',
  },
  'Zoloto Sandbox': {
    volume: 'NETRA Lab 07 • 15-Domain Cyber Range (:5050/zoloto/)',
    title: 'Zoloto Enterprise Cyber Range & DRISHTI AI Mentor',
    abstract: 'Google-scale 15-domain enterprise simulation with Red Team, Blue Team, Normal Student modes, and guided terminals.',
    objective: 'Connect reconnaissance, wire traffic, exploitation, WAF blocking, and root-cause patching end-to-end.',
    mechanism: 'zoloto_engine.py animates packet flow across 5 enterprise nodes while drishti_ai.py explains Why/Technique/Impact.',
    evidence: 'Interactive Red/Blue terminal commands, animated node traversal, and posture scoring (A–F).',
    remediation: 'Combine perimeter IP filtering (WAF) with permanent application code patches across all 15 services.',
    accent: 'obsidian',
  },
};

export default function NetraPage() {
  const router = useRouter();
  const [labs, setLabs] = useState<NetraLabItem[]>([]);
  const [dockerErr, setDockerErr] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [activeNoteKey, setActiveNoteKey] = useState<string>('Anonymous FTP');

  // Role gate dialog shown before opening Zoloto Sandbox from NETRA
  const [zolotoGateOpen, setZolotoGateOpen] = useState(false);
  const [guided, setGuided] = useState(true);

  const loadNetra = useCallback(async () => {
    try {
      const res = await fetch('/api/netra/status', { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as { labs: NetraLabItem[]; docker_err: string | null };
      setLabs(data.labs || []);
      setDockerErr(data.docker_err || null);
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Unable to load NETRA lab statuses');
    }
  }, []);

  useEffect(() => {
    void loadNetra();
  }, [loadNetra]);

  const startLab = async (scriptKey: string) => {
    setBusyKey(`start-${scriptKey}`);
    setErrMsg(null);
    setActionMsg(null);
    try {
      const res = await postJson<{ status: string; port: number }>('/api/netra/lab/start', {
        lab: scriptKey,
      });
      setActionMsg(`Lab ${scriptKey.toUpperCase()} status: ${res.status} (port ${res.port}).`);
      await loadNetra();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Failed to start lab');
    } finally {
      setBusyKey(null);
    }
  };

  const stopLab = async (scriptKey: string) => {
    setBusyKey(`stop-${scriptKey}`);
    setErrMsg(null);
    try {
      const res = await postJson<{ status: string }>('/api/netra/lab/stop', { lab: scriptKey });
      setActionMsg(`Lab ${scriptKey.toUpperCase()}: ${res.status}.`);
      await loadNetra();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Failed to stop lab');
    } finally {
      setBusyKey(null);
    }
  };

  const startContainer = async (containerName: string) => {
    setBusyKey(`c-${containerName}`);
    setErrMsg(null);
    try {
      await postJson('/api/netra/container/start', { container: containerName });
      setActionMsg(`Container ${containerName} started.`);
      window.setTimeout(() => void loadNetra(), 700);
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Failed to start container');
    } finally {
      setBusyKey(null);
    }
  };

  const enterZolotoWithRole = (role: 'red' | 'blue' | 'normal') => {
    setZolotoGateOpen(false);
    router.push(`/zoloto/?role=${role}&guided=${guided ? '1' : '0'}`);
  };

  const selectedNote = NETRA_NOTES[activeNoteKey] || NETRA_NOTES['Anonymous FTP'];

  return (
    <div className="wrap fade-in-up">
      <Navbar />

      <section className="card glass-prism">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
          <div>
            <h2>NETRA // Exploitation Labs &amp; Zoloto Enterprise Cyber Range</h2>
            <p className="sub" style={{ marginBottom: 0 }}>
              Localhost-locked attack &amp; defense training labs. Docker targets are bound
              strictly to 127.0.0.1.
            </p>
          </div>
          <button type="button" className="secondary" onClick={() => void loadNetra()}>
            Refresh Health
          </button>
        </div>

        {dockerErr && (
          <p className="sub" style={{ color: '#b45309', marginTop: '10px' }}>
            Docker note: {dockerErr}
          </p>
        )}
        {actionMsg && (
          <p className="sub" style={{ color: '#0d9488', fontWeight: 700, marginTop: '10px' }}>
            {actionMsg}
          </p>
        )}
        {errMsg && (
          <p className="sub" style={{ color: '#dc2626', fontWeight: 700, marginTop: '10px' }}>
            Error: {errMsg}
          </p>
        )}

        <div className="grid" style={{ marginTop: '16px' }}>
          {labs.map((lab) => {
            const isZoloto = lab.name === 'Zoloto Sandbox';
            return (
              <div
                key={lab.name}
                className="lab-card"
                style={isZoloto ? { borderColor: '#0d9488', borderWidth: '1.5px' } : undefined}
              >
                <div>
                  <h3>
                    <span>{lab.name}</span>
                    <span className={`pill ${lab.web_up ? 'up' : 'down'}`}>
                      {lab.web_up ? `PORT ${lab.port} UP` : `PORT ${lab.port} DOWN`}
                    </span>
                  </h3>
                  <p className="sub" style={{ marginBottom: '10px' }}>
                    {lab.category}
                  </p>
                  {lab.container && (
                    <div style={{ marginBottom: '10px', fontSize: '12px', color: '#475569' }}>
                      Container: <code>{lab.container}</code> &bull;{' '}
                      <span style={{ fontWeight: 700, color: lab.container_up ? '#0d9488' : '#dc2626' }}>
                        {lab.container_up ? 'RUNNING' : 'STOPPED'}
                      </span>
                      {lab.service_port ? ` • Svc Port ${lab.service_port}: ${lab.svc_up ? 'UP' : 'DOWN'}` : ''}
                    </div>
                  )}
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
                  {isZoloto ? (
                    <button
                      type="button"
                      className="link-btn"
                      onClick={() => setZolotoGateOpen(true)}
                    >
                      Choose Role &amp; Open Zoloto
                    </button>
                  ) : (
                    <>
                      {lab.web_up && (
                        <a href={lab.url} target="_blank" rel="noopener" className="link-btn">
                          Open Lab UI
                        </a>
                      )}
                      {lab.script_key && !lab.web_up && (
                        <button
                          type="button"
                          className="primary"
                          disabled={busyKey === `start-${lab.script_key}`}
                          onClick={() => void startLab(lab.script_key!)}
                        >
                          Start Lab UI
                        </button>
                      )}
                      {lab.script_key && lab.web_up && (
                        <button
                          type="button"
                          className="danger"
                          disabled={busyKey === `stop-${lab.script_key}`}
                          onClick={() => void stopLab(lab.script_key!)}
                        >
                          Stop Lab UI
                        </button>
                      )}
                      {lab.container && !lab.container_up && (
                        <button
                          type="button"
                          className="secondary"
                          disabled={busyKey === `c-${lab.container}`}
                          onClick={() => void startContainer(lab.container!)}
                        >
                          Start Container
                        </button>
                      )}
                    </>
                  )}
                  <button
                    type="button"
                    className="secondary"
                    style={{ padding: '7px 11px', fontSize: '12px' }}
                    onClick={() => setActiveNoteKey(lab.name)}
                  >
                    Read Journal
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Per-Lab Journal Documentation Section */}
      <Scroll3DReveal delayMs={80}>
        <section className="card glass-prism">
          <h2>NETRA Lab Field Notes &mdash; Documentation Journal</h2>
          <p className="sub">
            Select any lab below to study its vulnerability hypothesis, attack mechanism, wire
            evidence, and production remediation:
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '16px' }}>
            {Object.keys(NETRA_NOTES).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setActiveNoteKey(key)}
                className={activeNoteKey === key ? 'primary' : 'secondary'}
                style={{ padding: '7px 13px', fontSize: '12.5px' }}
              >
                {key}
              </button>
            ))}
          </div>
          <LabJournalNote note={selectedNote} />
        </section>
      </Scroll3DReveal>

      {zolotoGateOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="netra-role-title">
          <div className="modal-card" style={{ maxWidth: '740px' }}>
            <h2 id="netra-role-title" style={{ margin: '0 0 6px', color: '#0c1114' }}>
              Before Opening Zoloto Sandbox &mdash; Choose Your Role
            </h2>
            <p className="sub">
              Zoloto simulates a 15-domain Google-like company. Select whether you want to attack
              (Red), defend (Blue), or browse normally while both security teams operate live.
            </p>

            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                marginBottom: '14px',
                padding: '10px 12px',
                background: '#f1f5f9',
                border: '1px solid #cbd5e1',
                borderRadius: '10px',
                fontSize: '13.5px',
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={guided}
                onChange={(e) => setGuided(e.target.checked)}
              />
              <span>Practice with movable DRISHTI AI step-by-step mentor dialogue</span>
            </label>

            <div className="grid">
              <div className="lab-card" style={{ borderColor: '#dc2626' }}>
                <div>
                  <h3 style={{ color: '#b91c1c' }}>Red Team</h3>
                  <p className="sub">Manual recon &amp; payload exploitation across 15 domains.</p>
                </div>
                <button
                  type="button"
                  className="danger"
                  onClick={() => enterZolotoWithRole('red')}
                >
                  Open as Red Team
                </button>
              </div>

              <div className="lab-card" style={{ borderColor: '#0c1114' }}>
                <div>
                  <h3 style={{ color: '#0c1114' }}>Blue Team</h3>
                  <p className="sub">Auto Red Team attacks; you inspect SIEM, patch &amp; block IPs.</p>
                </div>
                <button
                  type="button"
                  className="primary"
                  onClick={() => enterZolotoWithRole('blue')}
                >
                  Open as Blue Team
                </button>
              </div>

              <div className="lab-card" style={{ borderColor: '#0d9488' }}>
                <div>
                  <h3 style={{ color: '#0f766e' }}>Normal User</h3>
                  <p className="sub">Use Zoloto normally while Red &amp; Blue automate in real time.</p>
                </div>
                <button
                  type="button"
                  className="link-btn"
                  onClick={() => enterZolotoWithRole('normal')}
                >
                  Open as Normal User
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '14px' }}>
              <button type="button" className="secondary" onClick={() => setZolotoGateOpen(false)}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      <footer className="suite-footer">
        <span>Pavitra // NETRA Cyber Range &bull; Founder &amp; Developer: <strong>Rishi Gauttam</strong> (B.Tech Cybersecurity, 2nd Year)</span>
        <span>7 localhost-isolated attack &amp; defense environments</span>
      </footer>
    </div>
  );
}
