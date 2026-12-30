'use client';

import { useEffect, useState } from 'react';
import { ZolotoDomain, ZolotoFlowTrace } from '@/lib/api';

interface ZolotoFlowDiagramProps {
  domain: ZolotoDomain;
  flow?: ZolotoFlowTrace;
  blockedIps: string[];
  role: 'red' | 'blue' | 'normal';
  onQuickCommand?: (cmd: string) => void;
}

const NODES: Array<{
  id: string;
  x: number;
  y: number;
  title: string;
  sub: (d: ZolotoDomain, ips: string[], role: string) => string;
  icon: string;
}> = [
  {
    id: 'edge_src',
    x: 82,
    y: 78,
    title: 'External Source',
    sub: (d, _ips, role) =>
      d.state.last_attacker_ip || (role === 'red' ? 'Red Attacker' : role === 'normal' ? 'User / Probe' : 'Attacker IP'),
    icon: '🌐',
  },
  {
    id: 'waf',
    x: 248,
    y: 78,
    title: 'Edge WAF',
    sub: (_d, ips) => (ips.length ? `${ips.length} IP Blocked` : 'Perimeter Open'),
    icon: '🛡️',
  },
  {
    id: 'gateway',
    x: 414,
    y: 78,
    title: 'Service Gateway',
    sub: (d) => `${d.domain}:${d.port}`,
    icon: '🔀',
  },
  {
    id: 'app',
    x: 580,
    y: 78,
    title: 'App Handler',
    sub: (d) =>
      d.state.patched
        ? 'Sealed & Safe'
        : d.state.compromised
          ? 'Breached!'
          : d.vuln.endpoint.slice(0, 22),
    icon: '⚙️',
  },
  {
    id: 'vault',
    x: 746,
    y: 78,
    title: 'Data & SOC SIEM',
    sub: (d) => (d.state.captured_flag ? 'Flag Taken!' : d.state.alerts > 0 ? `${d.state.alerts} Alerts` : 'Telemetry Ready'),
    icon: '🗄️',
  },
];

const COLOR_MAP: Record<string, { stroke: string; glow: string; bg: string; badge: string }> = {
  RED: { stroke: '#ef4444', glow: 'rgba(239, 68, 68, 0.35)', bg: '#fef2f2', badge: '#dc2626' },
  BLUE: { stroke: '#1a73e8', glow: 'rgba(26, 115, 232, 0.35)', bg: '#eff6ff', badge: '#1558b0' },
  USER: { stroke: '#188038', glow: 'rgba(24, 128, 56, 0.3)', bg: '#ecfdf5', badge: '#137333' },
  SYSTEM: { stroke: '#6366f1', glow: 'rgba(99, 102, 241, 0.28)', bg: '#eef2ff', badge: '#4f46e5' },
};

export default function ZolotoFlowDiagram({
  domain,
  flow,
  blockedIps,
  role,
  onQuickCommand,
}: ZolotoFlowDiagramProps) {
  const [animStep, setAnimStep] = useState(0);

  const activePath = flow?.path?.length ? flow.path : ['edge_src', 'waf', 'gateway', 'app'];
  const actor = flow?.actor || 'SYSTEM';
  const palette = COLOR_MAP[actor] || COLOR_MAP.SYSTEM;

  // Replay node-to-node pulse animation whenever a new flow event arrives
  useEffect(() => {
    setAnimStep(0);
    if (activePath.length <= 1) return;
    const timers: number[] = [];
    for (let i = 1; i < activePath.length; i++) {
      timers.push(window.setTimeout(() => setAnimStep(i), i * 380));
    }
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [flow?.id, activePath.length]);

  const activeEdges = new Set<string>();
  for (let i = 0; i < activePath.length - 1; i++) {
    activeEdges.add(`${activePath[i]}->${activePath[i + 1]}`);
    activeEdges.add(`${activePath[i + 1]}->${activePath[i]}`);
  }

  const currentNodeId = activePath[Math.min(animStep, activePath.length - 1)];

  return (
    <section
      className="z-card"
      style={{
        borderColor: palette.glow,
        background: 'linear-gradient(180deg, #ffffff 0%, #f8fafc 100%)',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '10px',
          marginBottom: '10px',
        }}
      >
        <div>
          <div
            style={{
              fontSize: '11px',
              fontWeight: 800,
              letterSpacing: '0.6px',
              textTransform: 'uppercase',
              color: palette.badge,
            }}
          >
            Live Node-to-Node Network &amp; Execution Visual
          </div>
          <h3 style={{ margin: '2px 0 0', fontSize: '16.5px', color: '#202124' }}>
            {flow?.title || `Live Traffic Pipeline — ${domain.domain}`}
          </h3>
        </div>

        <span
          style={{
            padding: '4px 12px',
            borderRadius: '999px',
            fontSize: '11.5px',
            fontWeight: 700,
            background: palette.bg,
            color: palette.badge,
            border: `1px solid ${palette.glow}`,
          }}
        >
          {flow?.kind ? flow.kind.toUpperCase() : 'LIVE'} &bull; {actor}
        </span>
      </div>

      {/* Responsive SVG Node Graph */}
      <div
        style={{
          background: '#f8fafc',
          border: '1px solid #e2e8f0',
          borderRadius: '14px',
          padding: '10px 8px',
          overflowX: 'auto',
        }}
      >
        <svg viewBox="0 0 828 156" style={{ width: '100%', minWidth: '620px', height: 'auto', display: 'block' }}>
          {/* Connecting Edges */}
          {NODES.slice(0, -1).map((node, idx) => {
            const next = NODES[idx + 1];
            const isActive =
              activeEdges.has(`${node.id}->${next.id}`) ||
              activeEdges.has(`${next.id}->${node.id}`);
            const x1 = node.x + 42;
            const x2 = next.x - 42;
            return (
              <g key={`${node.id}-${next.id}`}>
                <line
                  x1={x1}
                  y1={node.y}
                  x2={x2}
                  y2={next.y}
                  stroke={isActive ? palette.stroke : '#cbd5e1'}
                  strokeWidth={isActive ? 4 : 2.5}
                  strokeDasharray={isActive ? '8 5' : undefined}
                  className={isActive ? 'flow-edge-active' : undefined}
                />
                {isActive && (
                  <circle r="5.5" cy={node.y} fill={palette.stroke}>
                    <animate
                      attributeName="cx"
                      from={activePath.indexOf(node.id) <= activePath.indexOf(next.id) ? x1 : x2}
                      to={activePath.indexOf(node.id) <= activePath.indexOf(next.id) ? x2 : x1}
                      dur="1.15s"
                      repeatCount="indefinite"
                    />
                  </circle>
                )}
              </g>
            );
          })}

          {/* Enterprise Nodes */}
          {NODES.map((n) => {
            const inPath = activePath.includes(n.id);
            const isPulse = n.id === currentNodeId && inPath;
            let fill = '#ffffff';
            let stroke = inPath ? palette.stroke : '#cbd5e1';

            if (n.id === 'waf' && blockedIps.length > 0) {
              fill = '#eff6ff';
              stroke = '#1a73e8';
            } else if (n.id === 'app') {
              if (domain.state.patched) {
                fill = '#ecfdf5';
                stroke = '#188038';
              } else if (domain.state.compromised) {
                fill = '#fef2f2';
                stroke = '#dc2626';
              } else if (domain.state.under_attack) {
                fill = '#fffbeb';
                stroke = '#d97706';
              }
            }

            return (
              <g key={n.id}>
                {isPulse && (
                  <rect
                    x={n.x - 56}
                    y={n.y - 42}
                    width="112"
                    height="84"
                    rx="18"
                    fill="none"
                    stroke={palette.stroke}
                    strokeWidth="2.5"
                    opacity="0.55"
                  />
                )}
                <rect
                  x={n.x - 50}
                  y={n.y - 36}
                  width="100"
                  height="72"
                  rx="14"
                  fill={fill}
                  stroke={stroke}
                  strokeWidth={inPath ? 2.5 : 1.5}
                />
                <text x={n.x} y={n.y - 10} textAnchor="middle" fontSize="18">
                  {n.icon}
                </text>
                <text
                  x={n.x}
                  y={n.y + 10}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="700"
                  fill="#0f172a"
                >
                  {n.title}
                </text>
                <text x={n.x} y={n.y + 25} textAnchor="middle" fontSize="9.5" fill="#475569">
                  {n.sub(domain, blockedIps, role)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Hop-by-hop explanation cards */}
      {flow?.hops && flow.hops.length > 0 && (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))',
            gap: '8px',
            marginTop: '12px',
          }}
        >
          {flow.hops.map((hop, idx) => (
            <div
              key={idx}
              style={{
                padding: '8px 10px',
                borderRadius: '10px',
                background: idx <= animStep ? palette.bg : '#f8fafc',
                border: `1px solid ${idx <= animStep ? palette.glow : '#e2e8f0'}`,
                fontSize: '12px',
                transition: 'all 0.25s ease',
              }}
            >
              <div style={{ fontWeight: 700, color: palette.badge, fontSize: '11px' }}>
                Step {idx + 1}: {hop.from.replace('_', ' ')} &rarr; {hop.to.replace('_', ' ')}
              </div>
              <div style={{ color: '#334155', marginTop: '2px' }}>{hop.label}</div>
            </div>
          ))}
        </div>
      )}

      {flow?.summary && (
        <div
          style={{
            marginTop: '10px',
            padding: '10px 12px',
            borderRadius: '10px',
            background: '#f1f5f9',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
            fontSize: '13px',
          }}
        >
          <span>
            <strong>What Happened:</strong> {flow.summary}
          </span>
          {flow.next_hint && onQuickCommand && (
            <button
              type="button"
              className="z-btn z-btn-blue"
              style={{ padding: '6px 12px', fontSize: '12px' }}
              onClick={() => onQuickCommand(flow.next_hint)}
            >
              Run Next: <code>{flow.next_hint}</code>
            </button>
          )}
        </div>
      )}
    </section>
  );
}
