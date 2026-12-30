'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import Navbar from '@/components/Navbar';
import { NetraLabItem, postJson } from '@/lib/api';

export default function NetraPage() {
  const router = useRouter();
  const [labs, setLabs] = useState<NetraLabItem[]>([]);
  const [dockerErr, setDockerErr] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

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
          <p className="sub" style={{ color: 'var(--amber)', marginTop: '10px' }}>
            Docker note: {dockerErr}
          </p>
        )}
        {actionMsg && (
          <p className="sub" style={{ color: 'var(--green)', marginTop: '10px' }}>
            {actionMsg}
          </p>
        )}
        {errMsg && (
          <p className="sub" style={{ color: 'var(--red)', marginTop: '10px' }}>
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
                style={isZoloto ? { borderColor: '#38bdf8' } : undefined}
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
                    <div style={{ marginBottom: '10px', fontSize: '12px', color: 'var(--muted)' }}>
                      Container: <code>{lab.container}</code> &bull;{' '}
                      <span style={{ color: lab.container_up ? 'var(--green)' : 'var(--red)' }}>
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
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {zolotoGateOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="netra-role-title">
          <div className="modal-card" style={{ maxWidth: '720px' }}>
            <h2 id="netra-role-title" style={{ margin: '0 0 6px', color: 'var(--accent)' }}>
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
                fontSize: '13.5px',
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={guided}
                onChange={(e) => setGuided(e.target.checked)}
              />
              <span>Practice with DRISHTI AI step-by-step mentor dialogue</span>
            </label>

            <div className="grid">
              <div className="lab-card" style={{ borderColor: '#7f1d1d' }}>
                <div>
                  <h3 style={{ color: 'var(--red)' }}>Red Team</h3>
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

              <div className="lab-card" style={{ borderColor: '#0284c7' }}>
                <div>
                  <h3 style={{ color: 'var(--accent)' }}>Blue Team</h3>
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

              <div className="lab-card" style={{ borderColor: '#059669' }}>
                <div>
                  <h3 style={{ color: 'var(--green)' }}>Normal User</h3>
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
