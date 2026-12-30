'use client';

import { FormEvent, KeyboardEvent, useEffect, useRef, useState } from 'react';
import {
  ZolotoDomain,
  ZolotoFlowTrace,
  ZolotoSnapshot,
  ZolotoTerminalResult,
  postJson,
} from '@/lib/api';

interface TerminalEntry {
  id: number;
  command: string;
  lines: string[];
  exitCode: number;
}

interface ZolotoTerminalProps {
  domain: ZolotoDomain;
  role: 'red' | 'blue' | 'normal';
  externalCommand?: { seq: number; cmd: string } | null;
  onUpdate: (snapshot: ZolotoSnapshot, flow?: ZolotoFlowTrace) => void;
}

export default function ZolotoTerminal({
  domain,
  role,
  externalCommand,
  onUpdate,
}: ZolotoTerminalProps) {
  const [input, setInput] = useState('');
  const [running, setRunning] = useState(false);
  const [cmdHistory, setCmdHistory] = useState<string[]>([]);
  const [histIdx, setHistIdx] = useState(-1);
  const [entries, setEntries] = useState<TerminalEntry[]>([
    {
      id: 0,
      command: 'welcome',
      exitCode: 0,
      lines: [
        '[*] Isolated Zoloto Cyber Range Terminal Ready (No host shell execution).',
        '[*] Click any Guided Step pill below OR type commands directly (`help`, `status`, etc.).',
      ],
    },
  ]);

  const termEndRef = useRef<HTMLDivElement | null>(null);
  const lastExternalSeq = useRef<number>(0);

  const attackerIpHint = domain.state.last_attacker_ip || '198.51.100.77';

  const guidedSteps =
    role === 'red'
      ? [
          {
            step: 1,
            label: 'Scan Ports (NPath)',
            cmd: `npath --scan ${domain.id}`,
            done: domain.state.recon_done,
          },
          {
            step: 2,
            label: 'Sniff Endpoint (WaveTrace)',
            cmd: `wavetrace --sniff ${domain.id}`,
            done: domain.state.recon_done && domain.state.compromised,
          },
          {
            step: 3,
            label: 'Exploit Vulnerability',
            cmd: `exploit ${domain.id}`,
            done: domain.state.compromised,
          },
          {
            step: 4,
            label: 'Verify Flag',
            cmd: `capture --flag`,
            done: Boolean(domain.state.captured_flag),
          },
        ]
      : role === 'blue'
        ? [
            {
              step: 1,
              label: 'Inspect SIEM Alerts',
              cmd: `siem logs ${domain.id}`,
              done: domain.state.inspected,
            },
            {
              step: 2,
              label: 'Analyze Wire Packets',
              cmd: `wavetrace --inspect ${domain.id}`,
              done: domain.state.inspected,
            },
            {
              step: 3,
              label: 'Patch Vulnerability',
              cmd: `patch apply ${domain.id}`,
              done: domain.state.patched,
            },
            {
              step: 4,
              label: 'Block Attacker IP (WAF)',
              cmd: `waf block ${attackerIpHint}`,
              done: Boolean(domain.state.patched && domain.state.alerts >= 0 && !domain.state.under_attack),
            },
          ]
        : [
            {
              step: 1,
              label: 'Browse Domain Normally',
              cmd: `ping ${domain.id}`,
              done: false,
            },
            {
              step: 2,
              label: 'Check Domain Status',
              cmd: `status`,
              done: false,
            },
            {
              step: 3,
              label: 'Peek SOC SIEM Alert',
              cmd: `siem logs ${domain.id}`,
              done: false,
            },
            {
              step: 4,
              label: 'Step Auto Red/Blue Tick',
              cmd: `tick`,
              done: false,
            },
          ];

  const runCmd = async (cmdText: string) => {
    const clean = cmdText.trim();
    if (!clean || running) return;
    if (clean === 'clear') {
      setEntries([]);
      setInput('');
      return;
    }

    setRunning(true);
    setCmdHistory((prev) => [clean, ...prev.slice(0, 29)]);
    setHistIdx(-1);
    setInput('');

    try {
      const res = await postJson<ZolotoTerminalResult>('/api/zoloto/terminal', {
        domain_id: domain.id,
        command: clean,
      });
      setEntries((prev) => [
        ...prev,
        {
          id: Date.now(),
          command: res.command,
          lines: res.lines,
          exitCode: res.exit_code,
        },
      ]);
      onUpdate(res.state, res.flow_trace);
    } catch (err) {
      setEntries((prev) => [
        ...prev,
        {
          id: Date.now(),
          command: clean,
          lines: [`[!] ${err instanceof Error ? err.message : 'Terminal execution error'}`],
          exitCode: 1,
        },
      ]);
    } finally {
      setRunning(false);
    }
  };

  useEffect(() => {
    if (externalCommand && externalCommand.seq !== lastExternalSeq.current) {
      lastExternalSeq.current = externalCommand.seq;
      void runCmd(externalCommand.cmd);
    }
  }, [externalCommand]);

  useEffect(() => {
    termEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [entries.length]);

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!cmdHistory.length) return;
      const nextIdx = Math.min(histIdx + 1, cmdHistory.length - 1);
      setHistIdx(nextIdx);
      setInput(cmdHistory[nextIdx]);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (histIdx <= 0) {
        setHistIdx(-1);
        setInput('');
      } else {
        const nextIdx = histIdx - 1;
        setHistIdx(nextIdx);
        setInput(cmdHistory[nextIdx]);
      }
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void runCmd(input);
  };

  const promptPrefix =
    role === 'red'
      ? `red@zoloto:~/${domain.id}$`
      : role === 'blue'
        ? `blue-soc@zoloto:~/${domain.id}$`
        : `student@zoloto:~/${domain.id}$`;

  return (
    <section
      className="z-card"
      style={{
        background: 'linear-gradient(155deg, #0b1224 0%, #050914 100%)',
        color: '#e2e8f0',
        border: '1px solid rgba(56, 189, 248, 0.35)',
        boxShadow: '0 20px 48px rgba(2, 6, 23, 0.25)',
      }}
    >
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
          <div style={{ fontSize: '11px', fontWeight: 800, color: '#38bdf8', letterSpacing: '0.6px' }}>
            TRY WITH YOUR HANDS &bull; ISOLATED {role.toUpperCase()} TERMINAL
          </div>
          <h3 style={{ margin: '2px 0 0', fontSize: '16.5px', color: '#ffffff' }}>
            Guided Command Practice &mdash; {domain.domain}
          </h3>
        </div>
        <div style={{ display: 'flex', gap: '8px' }}>
          <button
            type="button"
            className="secondary"
            style={{ padding: '5px 11px', fontSize: '12px' }}
            onClick={() => void runCmd('help')}
          >
            help
          </button>
          <button
            type="button"
            className="secondary"
            style={{ padding: '5px 11px', fontSize: '12px' }}
            onClick={() => setEntries([])}
          >
            clear
          </button>
        </div>
      </div>

      {/* Step-by-Step Guided Workflow Chips */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: '8px',
          marginBottom: '14px',
        }}
      >
        {guidedSteps.map((s) => (
          <button
            key={s.step}
            type="button"
            disabled={running}
            onClick={() => void runCmd(s.cmd)}
            style={{
              textAlign: 'left',
              padding: '9px 12px',
              borderRadius: '10px',
              background: s.done ? 'rgba(6, 95, 70, 0.35)' : 'rgba(20, 32, 62, 0.78)',
              border: `1px solid ${
                s.done
                  ? 'rgba(52, 211, 153, 0.5)'
                  : role === 'red'
                    ? 'rgba(248, 113, 113, 0.4)'
                    : 'rgba(56, 189, 248, 0.4)'
              }`,
              color: '#f1f5f9',
              cursor: 'pointer',
              transition: 'transform 0.14s ease',
            }}
          >
            <div style={{ fontSize: '11px', fontWeight: 800, color: s.done ? '#6ee7b7' : '#93c5fd' }}>
              {s.done ? `✓ Step ${s.step} Done` : `Step ${s.step}: ${s.label}`}
            </div>
            <div style={{ fontFamily: 'monospace', fontSize: '12px', color: '#e2e8f0', marginTop: '3px' }}>
              $ {s.cmd}
            </div>
          </button>
        ))}
      </div>

      {/* Terminal Output Viewport */}
      <div
        style={{
          background: '#02050d',
          border: '1px solid rgba(56, 189, 248, 0.25)',
          borderRadius: '12px',
          padding: '14px',
          height: '250px',
          overflowY: 'auto',
          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
          fontSize: '12.5px',
          lineHeight: 1.55,
        }}
      >
        {entries.map((entry) => (
          <div key={entry.id} style={{ marginBottom: '12px' }}>
            <div style={{ color: role === 'red' ? '#fda4af' : '#7dd3fc', fontWeight: 700 }}>
              {promptPrefix} <span style={{ color: '#ffffff' }}>{entry.command}</span>
            </div>
            {entry.lines.map((line, i) => {
              let color = '#cbd5e1';
              if (line.includes('[FLAG') || line.includes('[OK]')) color = '#6ee7b7';
              else if (line.includes('[ALERT]') || line.includes('[!]') || line.includes('[BLOCKED]'))
                color = '#fca5a5';
              else if (line.includes('[NEXT]') || line.includes('[TIP]')) color = '#fbbf24';
              else if (line.includes('[WHY]') || line.includes('[WIRE]')) color = '#93c5fd';
              return (
                <div key={i} style={{ color, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                  {line}
                </div>
              );
            })}
          </div>
        ))}
        <div ref={termEndRef} />
      </div>

      {/* Terminal Command Input */}
      <form
        onSubmit={handleSubmit}
        style={{
          marginTop: '10px',
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          background: '#02050d',
          border: '1px solid rgba(96, 132, 204, 0.45)',
          borderRadius: '10px',
          padding: '8px 12px',
        }}
      >
        <span
          style={{
            fontFamily: 'monospace',
            fontSize: '12.5px',
            fontWeight: 700,
            color: role === 'red' ? '#fb7185' : role === 'blue' ? '#38bdf8' : '#34d399',
            whiteSpace: 'nowrap',
          }}
        >
          {promptPrefix}
        </span>
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={`Type command (e.g. ${guidedSteps[0].cmd}) or click a step above...`}
          style={{
            flex: 1,
            background: 'transparent',
            border: 'none',
            outline: 'none',
            color: '#f8fafc',
            fontFamily: 'monospace',
            fontSize: '13px',
          }}
        />
        <button
          type="submit"
          className="primary"
          disabled={running || !input.trim()}
          style={{ padding: '7px 14px', fontSize: '12.5px' }}
        >
          {running ? 'Running...' : 'Run'}
        </button>
      </form>
    </section>
  );
}
