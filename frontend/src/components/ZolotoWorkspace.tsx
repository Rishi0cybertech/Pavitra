'use client';

import Link from 'next/link';
import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import DrishtiAssistant from '@/components/DrishtiAssistant';
import LabJournalNote from '@/components/LabJournalNote';
import ZolotoFlowDiagram from '@/components/ZolotoFlowDiagram';
import ZolotoTerminal from '@/components/ZolotoTerminal';
import { ZolotoDomain, ZolotoFlowTrace, ZolotoSnapshot, postJson } from '@/lib/api';

type RoleOption = 'red' | 'blue' | 'normal';

function ZolotoWordmark({ large = false, onClick }: { large?: boolean; onClick?: () => void }) {
  return (
    <span className={large ? 'z-wordmark-lg' : 'z-wordmark'} onClick={onClick}>
      <span className="zc-b">Z</span>
      <span className="zc-r">o</span>
      <span className="zc-y">l</span>
      <span className="zc-b">o</span>
      <span className="zc-g">t</span>
      <span className="zc-r">o</span>
    </span>
  );
}

function renderDomainStatusDot(d: ZolotoDomain) {
  if (d.state.patched) return <span className="z-dot patched" title="Patched & Hardened" />;
  if (d.state.compromised) return <span className="z-dot compromised" title="Compromised" />;
  if (d.state.under_attack) return <span className="z-dot attack" title="Under Attack" />;
  return <span className="z-dot clean" title="Monitoring" />;
}

export default function ZolotoWorkspace() {
  const [snapshot, setSnapshot] = useState<ZolotoSnapshot | null>(null);
  const [liveFlow, setLiveFlow] = useState<ZolotoFlowTrace | undefined>(undefined);
  const [externalCmd, setExternalCmd] = useState<{ seq: number; cmd: string } | null>(null);
  const [selectedId, setSelectedId] = useState<string>('search');
  const [launcherOpen, setLauncherOpen] = useState(false);
  const [roleModalOpen, setRoleModalOpen] = useState(false);
  const [guidedChoice, setGuidedChoice] = useState(true);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Interactive domain & operation inputs
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<
    Array<{ title: string; url: string; snippet: string }>
  >([]);
  const [redPayload, setRedPayload] = useState('');
  const [blockIpInput, setBlockIpInput] = useState('');
  const [inspectDetails, setInspectDetails] = useState<{
    siem: string;
    network: string;
    why_reason: string;
  } | null>(null);

  const loadState = useCallback(async () => {
    try {
      const res = await fetch('/api/zoloto/state', { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as ZolotoSnapshot;
      setSnapshot(data);
      return data;
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load Zoloto sandbox');
      return null;
    }
  }, []);

  // Initial load + URL param support (?role=red|blue|normal&guided=1|0) from /netra/
  useEffect(() => {
    let cancelled = false;
    const init = async () => {
      const params = new URLSearchParams(window.location.search);
      const urlRole = params.get('role');
      const urlGuided = params.get('guided');
      if (urlRole === 'red' || urlRole === 'blue' || urlRole === 'normal') {
        const guidedFlag = urlGuided !== '0';
        try {
          const updated = await postJson<ZolotoSnapshot>('/api/zoloto/role', {
            role: urlRole,
            guided: guidedFlag,
          });
          if (!cancelled) {
            setSnapshot(updated);
            setGuidedChoice(updated.guided);
            setRoleModalOpen(false);
            window.history.replaceState({}, '', '/zoloto/');
          }
          return;
        } catch {
          // fallback to loadState below
        }
      }
      const data = await loadState();
      if (!cancelled && data && !data.role) {
        setRoleModalOpen(true);
      } else if (!cancelled && data) {
        setGuidedChoice(data.guided);
      }
    };
    void init();
    return () => {
      cancelled = true;
    };
  }, [loadState]);

  // Automated ticker for Blue (auto Red) and Normal (auto Red + Blue) modes
  useEffect(() => {
    if (!snapshot?.role || !snapshot.auto_running) return;
    const id = window.setInterval(() => {
      postJson<ZolotoSnapshot>('/api/zoloto/tick')
        .then((next) => setSnapshot(next))
        .catch(() => {});
    }, 3500);
    return () => window.clearInterval(id);
  }, [snapshot?.role, snapshot?.auto_running]);

  const activeDomain = useMemo(() => {
    if (!snapshot?.domains.length) return null;
    return snapshot.domains.find((d) => d.id === selectedId) || snapshot.domains[0];
  }, [snapshot, selectedId]);

  useEffect(() => {
    if (!activeDomain) return;
    setRedPayload(activeDomain.vuln.sample_payload);
    setBlockIpInput(activeDomain.state.last_attacker_ip || '');
    setInspectDetails(null);
    if (activeDomain.id === 'search') {
      const sr = (activeDomain.normal_data.sample_results || []) as Array<{
        title: string;
        url: string;
        snippet: string;
      }>;
      setSearchResults(sr);
    }
  }, [activeDomain?.id]);

  const selectRole = async (role: RoleOption, guided: boolean) => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const next = await postJson<ZolotoSnapshot>('/api/zoloto/role', { role, guided });
      setSnapshot(next);
      setGuidedChoice(next.guided);
      setRoleModalOpen(false);
      setStatusMsg(
        `Joined Zoloto Enterprise Sandbox as ${role.toUpperCase()} (${
          guided ? 'Guided by DRISHTI AI' : 'Solo Practice'
        }).`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Role selection failed');
    } finally {
      setBusy(false);
    }
  };

  const toggleGuided = async (nextGuided: boolean) => {
    if (!snapshot?.role) return;
    setGuidedChoice(nextGuided);
    try {
      const next = await postJson<ZolotoSnapshot>('/api/zoloto/role', {
        role: snapshot.role,
        guided: nextGuided,
      });
      setSnapshot(next);
    } catch {
      // keep local choice
    }
  };

  const toggleAuto = async () => {
    if (!snapshot) return;
    const next = await postJson<ZolotoSnapshot>('/api/zoloto/auto', {
      enabled: !snapshot.auto_running,
    });
    setSnapshot(next);
  };

  const manualTick = async () => {
    const next = await postJson<ZolotoSnapshot>('/api/zoloto/tick');
    setSnapshot(next);
  };

  const resetSandbox = async () => {
    setBusy(true);
    try {
      const next = await postJson<ZolotoSnapshot>('/api/zoloto/reset');
      setSnapshot(next);
      setInspectDetails(null);
      setRoleModalOpen(true);
      setStatusMsg('Sandbox reset to initial clean enterprise state.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Reset failed');
    } finally {
      setBusy(false);
    }
  };

  const handleRedRecon = async () => {
    if (!activeDomain) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await postJson<{ state: ZolotoSnapshot; message: string }>(
        '/api/zoloto/red/recon',
        { domain_id: activeDomain.id }
      );
      setSnapshot(res.state);
      setStatusMsg(res.message);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Recon failed');
    } finally {
      setBusy(false);
    }
  };

  const handleRedExploit = async () => {
    if (!activeDomain) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await postJson<{
        state: ZolotoSnapshot;
        result: { success: boolean; message: string; flag: string | null };
      }>('/api/zoloto/red/exploit', {
        domain_id: activeDomain.id,
        payload: redPayload,
      });
      setSnapshot(res.state);
      setStatusMsg(res.result.message);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Exploit failed');
    } finally {
      setBusy(false);
    }
  };

  const handleBlueInspect = async () => {
    if (!activeDomain) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await postJson<{
        state: ZolotoSnapshot;
        details: { siem: string; network: string; why_reason: string };
      }>('/api/zoloto/blue/inspect', { domain_id: activeDomain.id });
      setSnapshot(res.state);
      setInspectDetails(res.details);
      setStatusMsg(`Telemetry inspection completed for ${activeDomain.domain}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Inspection failed');
    } finally {
      setBusy(false);
    }
  };

  const handleBluePatch = async () => {
    if (!activeDomain) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await postJson<{ state: ZolotoSnapshot; message: string }>(
        '/api/zoloto/blue/patch',
        { domain_id: activeDomain.id }
      );
      setSnapshot(res.state);
      setStatusMsg(res.message);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Patch failed');
    } finally {
      setBusy(false);
    }
  };

  const handleBlueBlockIp = async (e: FormEvent) => {
    e.preventDefault();
    if (!blockIpInput.trim()) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await postJson<{ state: ZolotoSnapshot; message: string }>(
        '/api/zoloto/blue/block-ip',
        { ip: blockIpInput.trim() }
      );
      setSnapshot(res.state);
      setStatusMsg(res.message);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'IP block failed');
    } finally {
      setBusy(false);
    }
  };

  const handleNormalInteract = async (queryOverride?: string) => {
    if (!activeDomain) return;
    setBusy(true);
    try {
      const q = queryOverride !== undefined ? queryOverride : searchQuery;
      const res = await postJson<{
        state: ZolotoSnapshot;
        details: { query: string; results: Array<{ title: string; url: string; snippet: string }> };
      }>('/api/zoloto/normal/interact', {
        domain_id: activeDomain.id,
        query: q,
      });
      setSnapshot(res.state);
      if (res.details.results?.length) {
        setSearchResults(res.details.results);
      }
      setStatusMsg(
        q
          ? `Executed user request "${q}" on ${activeDomain.domain}.`
          : `Interacted with ${activeDomain.name} as an employee user.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Interaction failed');
    } finally {
      setBusy(false);
    }
  };

  const renderDomainContent = (domain: ZolotoDomain) => {
    const nd = domain.normal_data;

    if (domain.id === 'search') {
      const quickLinks = (nd.quick_links as string[]) || [];
      return (
        <div className="z-card" style={{ textAlign: 'center', padding: '30px 24px' }}>
          <ZolotoWordmark large />
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleNormalInteract(searchQuery);
            }}
          >
            <div className="z-search-pill">
              <span style={{ color: '#9aa0a6', fontSize: '16px' }}>&#128269;</span>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={(nd.placeholder as string) || 'Search Zoloto...'}
              />
            </div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'center',
                gap: '10px',
                marginTop: '16px',
                flexWrap: 'wrap',
              }}
            >
              <button type="submit" className="z-btn">
                Zoloto Search
              </button>
              <button
                type="button"
                className="z-btn"
                onClick={() => void handleNormalInteract('Security Policy')}
              >
                I&apos;m Feeling Secure
              </button>
            </div>
          </form>

          <div
            style={{
              display: 'flex',
              justifyContent: 'center',
              gap: '8px',
              marginTop: '16px',
              flexWrap: 'wrap',
            }}
          >
            {quickLinks.map((ql) => (
              <button
                key={ql}
                type="button"
                onClick={() => {
                  setSearchQuery(ql);
                  void handleNormalInteract(ql);
                }}
                style={{
                  background: '#f1f3f4',
                  border: '1px solid #e2e8f0',
                  borderRadius: '999px',
                  padding: '6px 14px',
                  fontSize: '12px',
                  fontWeight: 500,
                  color: '#3c4043',
                  cursor: 'pointer',
                }}
              >
                {ql}
              </button>
            ))}
          </div>

          {/* 3D Google Workspace Quick-Access Shortcut Grid */}
          {snapshot && (
            <div
              style={{
                display: 'flex',
                justifyContent: 'center',
                flexWrap: 'wrap',
                gap: '12px',
                maxWidth: '680px',
                margin: '24px auto 8px',
              }}
            >
              {snapshot.domains.slice(1, 9).map((svc) => (
                <button
                  key={svc.id}
                  type="button"
                  className="z-app-tile"
                  style={{
                    width: '86px',
                    border: '1px solid #e8eaed',
                    background: '#ffffff',
                    boxShadow: '0 6px 16px rgba(15, 23, 42, 0.06)',
                  }}
                  onClick={() => setSelectedId(svc.id)}
                >
                  <span
                    style={{
                      width: '38px',
                      height: '38px',
                      borderRadius: '12px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '18px',
                      marginBottom: '6px',
                      background: `${svc.color}18`,
                      border: `1px solid ${svc.color}44`,
                      boxShadow: `0 4px 10px ${svc.color}22`,
                    }}
                  >
                    {svc.icon}
                  </span>
                  <span style={{ fontWeight: 700, fontSize: '12px' }}>{svc.short}</span>
                </button>
              ))}
            </div>
          )}

          <div style={{ textAlign: 'left', maxWidth: '640px', margin: '22px auto 0' }}>
            {searchResults.map((r, i) => (
              <div
                key={i}
                style={{
                  padding: '12px 14px',
                  marginBottom: '8px',
                  borderRadius: '12px',
                  border: '1px solid #f1f3f4',
                  background: '#fafbfc',
                }}
              >
                <div style={{ fontSize: '12px', color: '#202124' }}>{r.url}</div>
                <div style={{ fontSize: '16px', color: '#1a0dab', fontWeight: 600 }}>{r.title}</div>
                <div style={{ fontSize: '13px', color: '#4d5156', marginTop: '2px' }}>{r.snippet}</div>
              </div>
            ))}
          </div>
        </div>
      );
    }

    if (domain.id === 'mail') {
      const inbox = (nd.inbox as Array<Record<string, unknown>>) || [];
      return (
        <div className="z-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '12px' }}>
            <h3 style={{ margin: 0 }}>Zoloto Mail &mdash; Inbox</h3>
            <button
              type="button"
              className="z-btn"
              onClick={() => void handleNormalInteract('Check Inbox')}
            >
              Refresh Inbox
            </button>
          </div>
          {inbox.map((m, idx) => (
            <div
              key={idx}
              style={{
                padding: '10px 12px',
                borderBottom: '1px solid #e8eaed',
                background: m.suspicious && !domain.state.patched ? '#fef7e0' : '#fff',
                borderRadius: '6px',
                marginBottom: '6px',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 600 }}>
                <span>{String(m.from)}</span>
                <span style={{ fontSize: '12px', color: '#5f6368' }}>{String(m.time)}</span>
              </div>
              <div style={{ fontSize: '14px', fontWeight: 600, color: '#1a73e8' }}>
                {String(m.subject)}
                {Boolean(m.suspicious) && (
                  <span
                    style={{
                      marginLeft: '8px',
                      fontSize: '11px',
                      padding: '1px 6px',
                      borderRadius: '999px',
                      background: domain.state.patched ? '#e6f4ea' : '#fce8e6',
                      color: domain.state.patched ? '#137333' : '#c5221f',
                    }}
                  >
                    {domain.state.patched ? 'Quarantined by DMARC' : 'Lookalike Domain Risk'}
                  </span>
                )}
              </div>
              <div style={{ fontSize: '13px', color: '#5f6368' }}>{String(m.preview)}</div>
            </div>
          ))}
        </div>
      );
    }

    // Structured Google-Workspace service view for the remaining 13 domains
    const entries = Object.entries(nd);
    return (
      <div className="z-card">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '12px',
            marginBottom: '14px',
            flexWrap: 'wrap',
          }}
        >
          <div>
            <h3 style={{ margin: 0, fontSize: '20px' }}>
              {domain.icon} {domain.name}{' '}
              <span style={{ fontSize: '13px', color: '#5f6368', fontWeight: 400 }}>
                ({domain.domain} &bull; TCP/{domain.port})
              </span>
            </h3>
            <p style={{ margin: '4px 0 0', fontSize: '13.5px', color: '#5f6368' }}>
              {domain.tagline} &mdash; Service: {domain.service}
            </p>
          </div>
          <button
            type="button"
            className="z-btn z-btn-blue"
            onClick={() => void handleNormalInteract(`Open ${domain.short}`)}
          >
            Simulate Employee Traffic
          </button>
        </div>

        <div style={{ display: 'grid', gap: '12px' }}>
          {entries.map(([key, val]) => (
            <div
              key={key}
              style={{
                background: '#f8f9fa',
                border: '1px solid #e8eaed',
                borderRadius: '8px',
                padding: '12px',
              }}
            >
              <div
                style={{
                  fontSize: '11.5px',
                  textTransform: 'uppercase',
                  fontWeight: 700,
                  color: '#5f6368',
                  marginBottom: '8px',
                }}
              >
                {key.replaceAll('_', ' ')}
              </div>
              {Array.isArray(val) ? (
                <div style={{ display: 'grid', gap: '6px' }}>
                  {val.map((item, idx) =>
                    typeof item === 'object' && item !== null ? (
                      <div
                        key={idx}
                        style={{
                          background: '#fff',
                          border: '1px solid #e8eaed',
                          borderRadius: '6px',
                          padding: '8px 10px',
                          fontSize: '13px',
                          display: 'flex',
                          flexWrap: 'wrap',
                          gap: '12px',
                        }}
                      >
                        {Object.entries(item as Record<string, unknown>).map(([k, v]) => (
                          <span key={k}>
                            <strong style={{ color: '#5f6368' }}>{k}:</strong> {String(v)}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <div
                        key={idx}
                        style={{
                          background: '#fff',
                          border: '1px solid #e8eaed',
                          borderRadius: '6px',
                          padding: '7px 10px',
                          fontSize: '13px',
                          fontFamily: 'monospace',
                        }}
                      >
                        {String(item)}
                      </div>
                    )
                  )}
                </div>
              ) : (
                <div style={{ fontSize: '13.5px', fontWeight: 500 }}>{String(val)}</div>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  };

  const currentRole = snapshot?.role || 'normal';

  return (
    <div className="zoloto-page">
      {/* Top Cyber Range Telemetry Bar */}
      <div className="z-hud">
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <Link
            href="/netra/"
            style={{
              color: '#38bdf8',
              textDecoration: 'none',
              fontWeight: 700,
              border: '1px solid #334155',
              padding: '3px 9px',
              borderRadius: '6px',
            }}
          >
            &larr; NETRA Labs
          </Link>
          <span>
            Role:{' '}
            <strong
              style={{
                color:
                  currentRole === 'red'
                    ? '#f87171'
                    : currentRole === 'blue'
                      ? '#38bdf8'
                      : '#34d399',
              }}
            >
              {snapshot?.role ? snapshot.role.toUpperCase() : 'UNSELECTED'}
            </strong>
          </span>
          {snapshot && (
            <>
              <span>
                Security Posture: <strong>{snapshot.stats.posture_score}%</strong> (Grade{' '}
                <strong>{snapshot.stats.grade}</strong>)
              </span>
              <span style={{ color: '#f87171' }}>
                Compromised: {snapshot.stats.compromised}/15
              </span>
              <span style={{ color: '#34d399' }}>Patched: {snapshot.stats.patched}/15</span>
              <span style={{ color: '#fbbf24' }}>
                Under Attack: {snapshot.stats.under_attack}
              </span>
            </>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          {snapshot?.role && (
            <>
              <button
                type="button"
                onClick={() => void toggleAuto()}
                style={{
                  background: snapshot.auto_running ? '#065f46' : '#1e293b',
                  color: '#fff',
                  border: '1px solid #334155',
                  borderRadius: '6px',
                  padding: '4px 10px',
                  fontSize: '12px',
                  cursor: 'pointer',
                }}
              >
                {snapshot.auto_running ? 'Auto-Sim: ON' : 'Auto-Sim: PAUSED'}
              </button>
              <button
                type="button"
                onClick={() => void manualTick()}
                style={{
                  background: '#1e293b',
                  color: '#e2e8f0',
                  border: '1px solid #334155',
                  borderRadius: '6px',
                  padding: '4px 10px',
                  fontSize: '12px',
                  cursor: 'pointer',
                }}
              >
                Step Tick ({snapshot.tick_count})
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setRoleModalOpen(true)}
            style={{
              background: '#1d4ed8',
              color: '#fff',
              border: 'none',
              borderRadius: '6px',
              padding: '4px 10px',
              fontSize: '12px',
              cursor: 'pointer',
            }}
          >
            Switch Role
          </button>
          <button
            type="button"
            onClick={() => void resetSandbox()}
            disabled={busy}
            style={{
              background: '#3f151b',
              color: '#fca5a5',
              border: '1px solid #7f1d1d',
              borderRadius: '6px',
              padding: '4px 10px',
              fontSize: '12px',
              cursor: 'pointer',
            }}
          >
            Reset Range
          </button>
        </div>
      </div>

      {/* Google-Style Workspace Header + 15-Domain 9-Dot Launcher */}
      <header className="z-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
          <ZolotoWordmark onClick={() => setSelectedId('search')} />
          {activeDomain && (
            <span
              style={{
                background: '#f1f3f4',
                color: '#3c4043',
                padding: '4px 12px',
                borderRadius: '999px',
                fontSize: '13px',
                fontWeight: 500,
              }}
            >
              https://{activeDomain.domain}
            </span>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <button
            type="button"
            className="z-btn"
            onClick={() => setLauncherOpen((prev) => !prev)}
            aria-label="Zoloto 15-Domain App Launcher"
            style={{ fontSize: '16px', padding: '7px 12px' }}
          >
            &#9783; 15 Apps
          </button>
          <div
            style={{
              width: '34px',
              height: '34px',
              borderRadius: '50%',
              background: '#1a73e8',
              color: '#fff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 700,
              fontSize: '14px',
            }}
            title="Zoloto Workspace User"
          >
            Z
          </div>
        </div>

        {launcherOpen && snapshot && (
          <div className="z-launcher-pop" role="menu">
            {snapshot.domains.map((d) => (
              <button
                key={d.id}
                type="button"
                className={`z-app-tile${d.id === activeDomain?.id ? ' active' : ''}`}
                onClick={() => {
                  setSelectedId(d.id);
                  setLauncherOpen(false);
                }}
              >
                <span
                  style={{
                    width: '36px',
                    height: '36px',
                    borderRadius: '11px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '18px',
                    marginBottom: '5px',
                    background: `${d.color}18`,
                    border: `1px solid ${d.color}44`,
                    boxShadow: `0 4px 10px ${d.color}24`,
                  }}
                >
                  {d.icon}
                </span>
                <span style={{ fontWeight: 700 }}>{d.short}</span>
                <span style={{ fontSize: '10.5px', color: '#5f6368' }}>{d.domain}</span>
              </button>
            ))}
          </div>
        )}
      </header>

      {/* Main 15-Domain Sidebar + Active Service + Security Lab Controls */}
      <div className="z-main-grid">
        <aside className="z-sidebar" aria-label="Zoloto 15 enterprise domains">
          <div
            style={{
              fontSize: '11.5px',
              fontWeight: 700,
              textTransform: 'uppercase',
              color: '#5f6368',
              marginBottom: '8px',
              padding: '0 6px',
            }}
          >
            Zoloto Ecosystem (15 Domains)
          </div>
          {snapshot?.domains.map((d) => (
            <button
              key={d.id}
              type="button"
              className={`z-domain-row${d.id === activeDomain?.id ? ' active' : ''}`}
              onClick={() => setSelectedId(d.id)}
            >
              <span style={{ display: 'flex', alignItems: 'center', gap: '8px', overflow: 'hidden' }}>
                <span>{d.icon}</span>
                <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {d.domain}
                </span>
              </span>
              {renderDomainStatusDot(d)}
            </button>
          ))}
        </aside>

        <main>
          {/* Beginner Mission Strip & Active Threat Quick-Jumps */}
          {activeDomain && snapshot && (
            <section
              className="z-card"
              style={{
                background: 'linear-gradient(135deg, #ffffff 0%, #eff6ff 100%)',
                borderColor: 'rgba(66, 133, 244, 0.35)',
                padding: '16px 20px',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '10px',
                }}
              >
                <div>
                  <span
                    style={{
                      fontSize: '11px',
                      fontWeight: 800,
                      textTransform: 'uppercase',
                      letterSpacing: '0.6px',
                      color: '#1a73e8',
                    }}
                  >
                    Beginner Briefing &bull; {activeDomain.domain}
                  </span>
                  <div style={{ fontSize: '14.5px', fontWeight: 700, color: '#202124', marginTop: '2px' }}>
                    {activeDomain.name}: {activeDomain.tagline}
                  </div>
                  <div style={{ fontSize: '12.5px', color: '#475569', marginTop: '3px' }}>
                    {currentRole === 'red'
                      ? `Goal: Scan ${activeDomain.domain}, inspect traffic, and exploit ${activeDomain.vuln.endpoint} safely using the terminal below.`
                      : currentRole === 'blue'
                        ? `Goal: Spot automated Red Team breaches, inspect SIEM/packets, patch ${activeDomain.vuln.cwe}, and block attacker IP at the Edge WAF.`
                        : `Student Watch Mode: Use ${activeDomain.name} normally or run 'ping ${activeDomain.id}' while watching Red & Blue nodes below!`}
                  </div>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                  {snapshot.domains
                    .filter((d) => d.state.compromised || d.state.under_attack)
                    .slice(0, 3)
                    .map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        className="z-btn"
                        style={{
                          padding: '5px 10px',
                          fontSize: '11.5px',
                          borderColor: '#fca5a5',
                          background: '#fef2f2',
                          color: '#b91c1c',
                        }}
                        onClick={() => setSelectedId(d.id)}
                      >
                        &#9888; {d.short} Alert
                      </button>
                    ))}
                </div>
              </div>
            </section>
          )}

          {statusMsg && (
            <div
              style={{
                background: '#e8f0fe',
                border: '1px solid #aecbfa',
                color: '#174ea6',
                padding: '10px 14px',
                borderRadius: '10px',
                marginBottom: '12px',
                fontSize: '13.5px',
              }}
            >
              {statusMsg}
            </div>
          )}
          {errorMsg && (
            <div
              style={{
                background: '#fce8e6',
                border: '1px solid #f6aea9',
                color: '#a50e0e',
                padding: '10px 14px',
                borderRadius: '10px',
                marginBottom: '12px',
                fontSize: '13.5px',
              }}
            >
              {errorMsg}
            </div>
          )}

          {activeDomain && renderDomainContent(activeDomain)}

          {/* Live Animated Node-to-Node Traffic & Execution Pipeline */}
          {activeDomain && snapshot && (
            <ZolotoFlowDiagram
              domain={activeDomain}
              flow={
                liveFlow && snapshot.last_flow && liveFlow.id >= snapshot.last_flow.id
                  ? liveFlow
                  : snapshot.last_flow || liveFlow
              }
              blockedIps={snapshot.blocked_ips}
              role={currentRole}
              onQuickCommand={(cmd) =>
                setExternalCmd((prev) => ({ seq: (prev?.seq || 0) + 1, cmd }))
              }
            />
          )}

          {/* Try With Your Hands — Isolated Red / Blue / Student Guided Terminal */}
          {activeDomain && snapshot?.role && (
            <ZolotoTerminal
              domain={activeDomain}
              role={currentRole}
              externalCommand={externalCmd}
              onUpdate={(nextSnap, flow) => {
                setSnapshot(nextSnap);
                if (flow) setLiveFlow(flow);
              }}
            />
          )}

          {/* Security Lab Workbench tailored to active role */}
          {activeDomain && snapshot?.role && (
            <section className="z-card">
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '10px',
                  marginBottom: '12px',
                }}
              >
                <div>
                  <h3 style={{ margin: 0, fontSize: '17px' }}>
                    Security Workbench &mdash; {activeDomain.domain}
                  </h3>
                  <div style={{ fontSize: '12.5px', color: '#5f6368', marginTop: '2px' }}>
                    {activeDomain.vuln.cwe} &bull; {activeDomain.vuln.owasp} &bull;{' '}
                    {activeDomain.vuln.mitre} &bull; Severity: {activeDomain.vuln.severity}
                  </div>
                </div>
                <span
                  style={{
                    padding: '4px 10px',
                    borderRadius: '999px',
                    fontSize: '12px',
                    fontWeight: 700,
                    background: activeDomain.state.patched
                      ? '#e6f4ea'
                      : activeDomain.state.compromised
                        ? '#fce8e6'
                        : '#f1f3f4',
                    color: activeDomain.state.patched
                      ? '#137333'
                      : activeDomain.state.compromised
                        ? '#c5221f'
                        : '#3c4043',
                  }}
                >
                  {activeDomain.state.patched
                    ? 'PATCHED'
                    : activeDomain.state.compromised
                      ? 'COMPROMISED'
                      : activeDomain.state.under_attack
                        ? 'UNDER ATTACK'
                        : 'UNPATCHED / MONITORING'}
                </span>
              </div>

              {snapshot.role === 'red' && (
                <div style={{ display: 'grid', gap: '10px' }}>
                  <div style={{ fontSize: '13.5px' }}>
                    <strong>Attack Surface:</strong> <code>{activeDomain.vuln.endpoint}</code> &mdash;{' '}
                    {activeDomain.vuln.title}
                  </div>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="z-btn z-btn-blue"
                      disabled={busy}
                      onClick={() => void handleRedRecon()}
                    >
                      1. Run Recon Scan
                    </button>
                    <button
                      type="button"
                      className="z-btn"
                      onClick={() => setRedPayload(activeDomain.vuln.sample_payload)}
                    >
                      Load Lab Payload
                    </button>
                  </div>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <input
                      type="text"
                      value={redPayload}
                      onChange={(e) => setRedPayload(e.target.value)}
                      placeholder="Enter exploit payload..."
                      style={{
                        flex: 1,
                        minWidth: '240px',
                        padding: '8px 10px',
                        borderRadius: '6px',
                        border: '1px solid #dadce0',
                        fontFamily: 'monospace',
                        fontSize: '13px',
                      }}
                    />
                    <button
                      type="button"
                      className="z-btn z-btn-red"
                      disabled={busy}
                      onClick={() => void handleRedExploit()}
                    >
                      2. Launch Exploit
                    </button>
                  </div>
                  {activeDomain.state.captured_flag && (
                    <div
                      style={{
                        background: '#e6f4ea',
                        border: '1px solid #81c995',
                        padding: '8px 12px',
                        borderRadius: '6px',
                        fontFamily: 'monospace',
                        fontSize: '13px',
                        color: '#0d652d',
                      }}
                    >
                      Captured Flag: <strong>{activeDomain.state.captured_flag}</strong>
                    </div>
                  )}
                </div>
              )}

              {snapshot.role === 'blue' && (
                <div style={{ display: 'grid', gap: '12px' }}>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="z-btn z-btn-blue"
                      disabled={busy}
                      onClick={() => void handleBlueInspect()}
                    >
                      1. Inspect SIEM &amp; Wire Telemetry
                    </button>
                    <button
                      type="button"
                      className="z-btn z-btn-green"
                      disabled={busy || activeDomain.state.patched}
                      onClick={() => void handleBluePatch()}
                    >
                      2. {activeDomain.blue_action.label}
                    </button>
                  </div>

                  {inspectDetails && (
                    <div
                      style={{
                        background: '#f8f9fa',
                        border: '1px solid #dadce0',
                        borderRadius: '8px',
                        padding: '12px',
                        fontSize: '13px',
                        display: 'grid',
                        gap: '6px',
                      }}
                    >
                      <div>
                        <strong>SIEM Indicator:</strong> {inspectDetails.siem}
                      </div>
                      <div>
                        <strong>NPath / WaveTrace Telemetry:</strong> {inspectDetails.network}
                      </div>
                      <div>
                        <strong>Root Cause (Why):</strong> {inspectDetails.why_reason}
                      </div>
                    </div>
                  )}

                  <form
                    onSubmit={handleBlueBlockIp}
                    style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}
                  >
                    <input
                      type="text"
                      value={blockIpInput}
                      onChange={(e) => setBlockIpInput(e.target.value)}
                      placeholder="Attacker IP (e.g. 198.51.100.42)"
                      style={{
                        flex: 1,
                        minWidth: '210px',
                        padding: '8px 10px',
                        borderRadius: '6px',
                        border: '1px solid #dadce0',
                        fontFamily: 'monospace',
                        fontSize: '13px',
                      }}
                    />
                    <button type="submit" className="z-btn" disabled={busy || !blockIpInput.trim()}>
                      3. Block IP at Edge WAF
                    </button>
                  </form>

                  {snapshot.blocked_ips.length > 0 && (
                    <div style={{ fontSize: '12.5px', color: '#5f6368' }}>
                      Blocked IPs: {snapshot.blocked_ips.join(', ')}
                    </div>
                  )}
                </div>
              )}

              {snapshot.role === 'normal' && (
                <div
                  style={{
                    background: '#f8f9fa',
                    border: '1px solid #e8eaed',
                    borderRadius: '8px',
                    padding: '12px',
                    fontSize: '13.5px',
                    display: 'grid',
                    gap: '6px',
                  }}
                >
                  <div>
                    <strong>Student Observer Mode:</strong> Automated Red Team probes{' '}
                    <code>{activeDomain.vuln.endpoint}</code> while Automated Blue Team monitors SIEM
                    telemetry and rolls out defenses in real time.
                  </div>
                  <div style={{ color: '#5f6368' }}>
                    <strong>Why it matters:</strong> {activeDomain.vuln.why_reason}
                  </div>
                  <div style={{ color: '#137333' }}>
                    <strong>Blue Team Fix:</strong> {activeDomain.blue_action.patch_summary}
                  </div>
                </div>
              )}
            </section>
          )}

          {/* Live Automated Red vs Blue Event Feed */}
          {snapshot && (
            <section className="z-card">
              <h3 style={{ margin: '0 0 10px', fontSize: '16px' }}>
                Live SOC &amp; Battle Telemetry Feed
              </h3>
              <div
                style={{
                  maxHeight: '260px',
                  overflowY: 'auto',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                }}
              >
                {snapshot.events.map((ev) => (
                  <div
                    key={ev.id}
                    style={{
                      padding: '8px 10px',
                      borderRadius: '6px',
                      border: '1px solid #e8eaed',
                      background:
                        ev.actor === 'RED'
                          ? '#fff5f5'
                          : ev.actor === 'BLUE'
                            ? '#f0f7ff'
                            : '#f8f9fa',
                      fontSize: '12.5px',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                      <span>
                        <strong
                          style={{
                            color:
                              ev.actor === 'RED'
                                ? '#c5221f'
                                : ev.actor === 'BLUE'
                                  ? '#1967d2'
                                  : '#3c4043',
                          }}
                        >
                          [{ev.actor}]
                        </strong>{' '}
                        <strong>{ev.domain}</strong> &mdash; {ev.action}
                      </span>
                      <span style={{ color: '#5f6368', fontFamily: 'monospace' }}>
                        {ev.time} {ev.source_ip ? `(${ev.source_ip})` : ''}
                      </span>
                    </div>
                    <div style={{ color: '#3c4043', marginTop: '2px' }}>{ev.message}</div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Per-Domain Journal Monograph */}
          {activeDomain && (
            <LabJournalNote
              note={{
                volume: `Zoloto Domain Monograph • ${activeDomain.domain} (TCP/${activeDomain.port})`,
                title: `${activeDomain.name}: ${activeDomain.vuln.title}`,
                abstract: `${activeDomain.tagline}. Documented here for beginner analysis under ${activeDomain.vuln.cwe} and ${activeDomain.vuln.owasp}.`,
                objective: `Examine ${activeDomain.service} behavior on ${activeDomain.vuln.endpoint} and compare offensive vs. defensive workflows.`,
                mechanism: activeDomain.vuln.why_reason,
                evidence: `${activeDomain.blue_action.siem_indicator} | Wire: ${activeDomain.blue_action.network_indicator}`,
                remediation: activeDomain.blue_action.patch_summary,
                accent: 'sea',
              }}
            />
          )}
        </main>
      </div>

      <footer
        style={{
          borderTop: '1px solid #e2e8f0',
          background: 'rgba(255, 255, 255, 0.9)',
          padding: '14px 26px',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          gap: '10px',
          fontSize: '12.5px',
          color: '#526071',
        }}
      >
        <span>
          <strong>Zoloto Enterprise Cyber Range</strong> &bull; Part of Pavitra Suite &bull;
          Founder &amp; Developer: <strong>Rishi Gauttam</strong> (B.Tech Cybersecurity, 2nd Year)
        </span>
        <span style={{ display: 'flex', gap: '16px' }}>
          <Link href="/journal/" style={{ color: '#0d9488', textDecoration: 'none', fontWeight: 700 }}>
            Lab Journal
          </Link>
          <Link href="/about/" style={{ color: '#0c1114', textDecoration: 'none', fontWeight: 700 }}>
            About Pavitra &amp; Founder
          </Link>
        </span>
      </footer>

      {/* Role Selection Modal before entering Zoloto or when clicking Switch Role */}
      {roleModalOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="zoloto-role-title">
          <div className="modal-card" style={{ maxWidth: '760px' }}>
            <h2 id="zoloto-role-title" style={{ margin: '0 0 6px', color: '#0c1114' }}>
              Enter Zoloto Enterprise Sandbox (15 Google-Scale Domains)
            </h2>
            <p className="sub" style={{ marginBottom: '14px' }}>
              Choose your security role before entering the company network. Practice solo or enable{' '}
              <strong>DRISHTI AI</strong> for concise step-by-step guidance (Why, Technique, Impact).
            </p>

            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                marginBottom: '16px',
                padding: '10px 12px',
                background: '#f1f5f9',
                border: '1px solid #cbd5e1',
                borderRadius: '10px',
                cursor: 'pointer',
                fontSize: '13.5px',
                color: '#0f172a',
              }}
            >
              <input
                type="checkbox"
                checked={guidedChoice}
                onChange={(e) => setGuidedChoice(e.target.checked)}
              />
              <span>
                <strong>Enable DRISHTI AI Mentor</strong> (recommended for students &mdash;
                step-by-step movable &amp; resizable assistant panel)
              </span>
            </label>

            <div className="grid">
              <div className="lab-card" style={{ borderColor: '#dc2626' }}>
                <div>
                  <h3 style={{ color: '#b91c1c' }}>Red Team (Attacker)</h3>
                  <p className="sub">
                    You manually run recon and craft payloads against all 15 Zoloto domains (SQLi,
                    XSS, SSRF, CWE-78 RCE, Redis, IAM, Supply Chain) to capture flags while Blue
                    Team logs alerts.
                  </p>
                </div>
                <button
                  type="button"
                  className="danger"
                  disabled={busy}
                  onClick={() => void selectRole('red', guidedChoice)}
                >
                  Enter as Red Team
                </button>
              </div>

              <div className="lab-card" style={{ borderColor: '#0c1114' }}>
                <div>
                  <h3 style={{ color: '#0c1114' }}>Blue Team (Defender)</h3>
                  <p className="sub">
                    Automated Red Team attacks Zoloto domains in real time. You inspect SIEM/packet
                    telemetry, patch root causes across services, and block attacker IPs at the WAF.
                  </p>
                </div>
                <button
                  type="button"
                  className="primary"
                  disabled={busy}
                  onClick={() => void selectRole('blue', guidedChoice)}
                >
                  Enter as Blue Team
                </button>
              </div>

              <div className="lab-card" style={{ borderColor: '#0d9488' }}>
                <div>
                  <h3 style={{ color: '#0f766e' }}>Normal User (Watch Both Teams)</h3>
                  <p className="sub">
                    Browse Zoloto Search, Mail, Drive, Cloud, and Pay as an employee while BOTH
                    Red and Blue teams operate automatically so students learn how defense works.
                  </p>
                </div>
                <button
                  type="button"
                  className="link-btn"
                  disabled={busy}
                  onClick={() => void selectRole('normal', guidedChoice)}
                >
                  Enter as Normal User
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Resizable Local DRISHTI AI Mentor */}
      {activeDomain && (
        <DrishtiAssistant
          domainId={activeDomain.id}
          domainName={activeDomain.name}
          role={currentRole}
          domainState={activeDomain.state}
          guided={guidedChoice}
          onToggleGuided={(next) => void toggleGuided(next)}
        />
      )}
    </div>
  );
}
