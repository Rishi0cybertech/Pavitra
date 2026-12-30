'use client';

import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { DrishtiGuidance, ZolotoDomainState, postJson } from '@/lib/api';

type SizePreset = 'S' | 'M' | 'L' | 'XL';

const PRESET_DIMS: Record<SizePreset, { w: number; h: number }> = {
  S: { w: 340, h: 390 },
  M: { w: 440, h: 520 },
  L: { w: 580, h: 610 },
  XL: { w: 740, h: 690 },
};

interface ChatMessage {
  sender: 'drishti' | 'user';
  text: string;
}

interface DrishtiAssistantProps {
  domainId: string;
  domainName: string;
  role: 'red' | 'blue' | 'normal';
  domainState?: ZolotoDomainState;
  guided: boolean;
  onToggleGuided?: (next: boolean) => void;
}

export default function DrishtiAssistant({
  domainId,
  domainName,
  role,
  domainState,
  guided,
  onToggleGuided,
}: DrishtiAssistantProps) {
  const [minimized, setMinimized] = useState(!guided);
  const [preset, setPreset] = useState<SizePreset>('M');
  const [size, setSize] = useState<{ w: number; h: number }>(PRESET_DIMS.M);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const [lang, setLang] = useState<'en' | 'hi'>('en');
  const [guidance, setGuidance] = useState<DrishtiGuidance | null>(null);
  const [loadingGuide, setLoadingGuide] = useState(false);
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);

  const moveRef = useRef<{
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    moved: boolean;
  } | null>(null);

  const resizeRef = useRef<{
    startX: number;
    startY: number;
    startW: number;
    startH: number;
  } | null>(null);

  const clampPosition = useCallback((x: number, y: number, w: number, h: number) => {
    if (typeof window === 'undefined') return { x, y };
    const maxX = Math.max(10, window.innerWidth - w - 10);
    const maxY = Math.max(10, window.innerHeight - h - 10);
    return {
      x: Math.max(10, Math.min(maxX, x)),
      y: Math.max(10, Math.min(maxY, y)),
    };
  }, []);

  const snapDefaultDock = useCallback(
    (w = size.w, h = size.h) => {
      if (typeof window === 'undefined') return;
      const boxW = minimized ? 290 : Math.min(w, window.innerWidth - 24);
      const boxH = minimized ? 46 : Math.min(h, window.innerHeight - 24);
      setPos(clampPosition(window.innerWidth - boxW - 20, window.innerHeight - boxH - 20, boxW, boxH));
    },
    [clampPosition, minimized, size.h, size.w]
  );

  // Initialize dock position cleanly on mount
  useEffect(() => {
    if (pos === null && typeof window !== 'undefined') {
      const initW = Math.min(size.w, window.innerWidth - 24);
      const initH = Math.min(size.h, window.innerHeight - 24);
      setPos({
        x: Math.max(12, window.innerWidth - initW - 20),
        y: Math.max(12, window.innerHeight - initH - 20),
      });
    }
  }, [pos, size.h, size.w]);

  useEffect(() => {
    setMinimized(!guided);
  }, [guided]);

  // Keep panel inside viewport when resizing window or expanding/collapsing
  useEffect(() => {
    const syncBounds = () => {
      setPos((prev) => {
        if (!prev) return prev;
        const w = minimized ? 270 : Math.min(size.w, window.innerWidth - 24);
        const h = minimized ? 48 : Math.min(size.h, window.innerHeight - 24);
        return clampPosition(prev.x, prev.y, w, h);
      });
    };
    syncBounds();
    window.addEventListener('resize', syncBounds);
    return () => window.removeEventListener('resize', syncBounds);
  }, [clampPosition, minimized, size.h, size.w]);

  const stateFingerprint = domainState
    ? `${domainState.recon_done}-${domainState.compromised}-${domainState.patched}-${domainState.inspected}-${domainState.under_attack}`
    : 'init';

  useEffect(() => {
    let active = true;
    setLoadingGuide(true);
    postJson<DrishtiGuidance>('/api/drishti/guide', {
      domain_id: domainId,
      role,
      lang,
    })
      .then((res) => {
        if (active) setGuidance(res);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingGuide(false);
      });
    return () => {
      active = false;
    };
  }, [domainId, role, lang, stateFingerprint]);

  const applyPreset = (p: SizePreset) => {
    setPreset(p);
    const target = PRESET_DIMS[p];
    const maxW = typeof window !== 'undefined' ? Math.max(310, window.innerWidth - 28) : target.w;
    const maxH = typeof window !== 'undefined' ? Math.max(320, window.innerHeight - 28) : target.h;
    const nextW = Math.min(target.w, maxW);
    const nextH = Math.min(target.h, maxH);
    setSize({ w: nextW, h: nextH });
    setPos((prev) => (prev ? clampPosition(prev.x, prev.y, nextW, nextH) : prev));
    setMinimized(false);
  };

  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      if (moveRef.current) {
        const dx = e.clientX - moveRef.current.startX;
        const dy = e.clientY - moveRef.current.startY;
        if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
          moveRef.current.moved = true;
        }
        const activeW = minimized ? 270 : Math.min(size.w, window.innerWidth - 24);
        const activeH = minimized ? 48 : Math.min(size.h, window.innerHeight - 24);
        setPos(clampPosition(moveRef.current.origX + dx, moveRef.current.origY + dy, activeW, activeH));
      } else if (resizeRef.current) {
        const dx = e.clientX - resizeRef.current.startX;
        const dy = e.clientY - resizeRef.current.startY;
        const currentX = pos?.x ?? 12;
        const currentY = pos?.y ?? 12;
        const maxW = Math.max(310, window.innerWidth - currentX - 12);
        const maxH = Math.max(300, window.innerHeight - currentY - 12);
        setSize({
          w: Math.max(310, Math.min(maxW, resizeRef.current.startW + dx)),
          h: Math.max(300, Math.min(maxH, resizeRef.current.startH + dy)),
        });
      }
    };

    const onPointerUp = () => {
      if (moveRef.current && minimized && !moveRef.current.moved) {
        setMinimized(false);
      }
      moveRef.current = null;
      resizeRef.current = null;
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, [clampPosition, minimized, pos?.x, pos?.y, size.h, size.w]);

  const askDrishti = async (promptText: string) => {
    const q = promptText.trim();
    if (!q || asking) return;
    setAsking(true);
    setMessages((prev) => [...prev, { sender: 'user', text: q }]);
    setQuestion('');
    try {
      const res = await postJson<{ reply: string; guidance: DrishtiGuidance }>('/api/drishti/ask', {
        question: q,
        domain_id: domainId,
        role,
        lang,
      });
      setMessages((prev) => [...prev, { sender: 'drishti', text: res.reply }]);
      if (res.guidance) setGuidance(res.guidance);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          sender: 'drishti',
          text: err instanceof Error ? err.message : 'Unable to reach DRISHTI mentor.',
        },
      ]);
    } finally {
      setAsking(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void askDrishti(question);
  };

  const leftPx = pos ? `${pos.x}px` : undefined;
  const topPx = pos ? `${pos.y}px` : undefined;

  if (minimized) {
    return (
      <div
        role="button"
        tabIndex={0}
        aria-label="DRISHTI AI Mentor Floating Dock (drag to move, click to open)"
        className="drishti-pill-fab"
        style={
          leftPx && topPx
            ? { left: leftPx, top: topPx }
            : { right: '18px', bottom: '18px' }
        }
        onPointerDown={(e) => {
          e.preventDefault();
          const rect = e.currentTarget.getBoundingClientRect();
          moveRef.current = {
            startX: e.clientX,
            startY: e.clientY,
            origX: rect.left,
            origY: rect.top,
            moved: false,
          };
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setMinimized(false);
          }
        }}
      >
        <span className="hero-dot-pulse" />
        <span>DRISHTI AI ({domainName})</span>
        <span style={{ color: '#94a3b8', fontSize: '11px' }}>&bull; Drag or Click</span>
      </div>
    );
  }

  return (
    <aside
      className="drishti-box"
      style={{
        left: leftPx,
        top: topPx,
        ...(leftPx ? {} : { right: '18px', bottom: '18px' }),
        width: `${size.w}px`,
        height: `${size.h}px`,
        maxWidth: 'calc(100vw - 20px)',
        maxHeight: 'calc(100vh - 20px)',
      }}
      aria-label="DRISHTI Local AI Security Mentor"
    >
      {/* Draggable Header Bar — user can grab anywhere here to move freely */}
      <div
        className="drishti-drag-header"
        title="Drag anywhere on this bar to move DRISHTI around your screen"
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest('button')) return;
          e.preventDefault();
          const rect = e.currentTarget.parentElement?.getBoundingClientRect();
          moveRef.current = {
            startX: e.clientX,
            startY: e.clientY,
            origX: rect ? rect.left : pos?.x ?? 20,
            origY: rect ? rect.top : pos?.y ?? 20,
            moved: false,
          };
        }}
        style={{
          padding: '10px 12px',
          background: 'linear-gradient(90deg, rgba(22, 34, 66, 0.96), rgba(30, 27, 75, 0.94))',
          borderBottom: '1px solid rgba(56, 189, 248, 0.3)',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '9px' }}>
          <svg width="26" height="26" viewBox="0 0 32 32" aria-hidden="true">
            <defs>
              <linearGradient id="drishtiOrbGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#38bdf8" />
                <stop offset="100%" stopColor="#a855f7" />
              </linearGradient>
            </defs>
            <circle cx="16" cy="16" r="14" fill="url(#drishtiOrbGrad)" opacity="0.22" />
            <circle cx="16" cy="16" r="11" stroke="url(#drishtiOrbGrad)" strokeWidth="2" fill="none" />
            <circle cx="16" cy="16" r="5" fill="#38bdf8" />
          </svg>
          <div>
            <div style={{ fontWeight: 800, fontSize: '13.5px', color: '#7dd3fc' }}>
              DRISHTI AI &bull; Moveable Mentor
            </div>
            <div style={{ fontSize: '10.5px', color: '#94a3b8' }}>
              &#8942;&#8942; Drag header to move &bull; Corner to resize &bull; {role.toUpperCase()}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}>
          {(['S', 'M', 'L', 'XL'] as SizePreset[]).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => applyPreset(p)}
              title={`Resize box to ${p}`}
              style={{
                background: preset === p ? '#38bdf8' : '#0f172a',
                color: preset === p ? '#041224' : '#cbd5e1',
                border: '1px solid #334155',
                borderRadius: '6px',
                padding: '2px 7px',
                fontSize: '11px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              {p}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setLang((prev) => (prev === 'en' ? 'hi' : 'en'))}
            style={{
              background: '#0f172a',
              color: '#fbbf24',
              border: '1px solid #334155',
              borderRadius: '6px',
              padding: '2px 8px',
              fontSize: '11px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
            title="Switch between English and Hindi"
          >
            {lang === 'en' ? 'EN / HI' : 'HI / EN'}
          </button>
          {onToggleGuided && (
            <button
              type="button"
              onClick={() => onToggleGuided(!guided)}
              style={{
                background: guided ? '#065f46' : '#0f172a',
                color: '#e2e8f0',
                border: '1px solid #334155',
                borderRadius: '6px',
                padding: '2px 7px',
                fontSize: '11px',
                cursor: 'pointer',
              }}
              title="Toggle Guided vs Solo mode"
            >
              {guided ? 'Guided' : 'Solo'}
            </button>
          )}
          <button
            type="button"
            onClick={() => snapDefaultDock()}
            title="Snap back to bottom-right corner"
            style={{
              background: '#0f172a',
              color: '#93c5fd',
              border: '1px solid #334155',
              borderRadius: '6px',
              padding: '2px 7px',
              fontSize: '11px',
              cursor: 'pointer',
            }}
          >
            Dock
          </button>
          <button
            type="button"
            onClick={() => setMinimized(true)}
            style={{
              background: '#0f172a',
              color: '#94a3b8',
              border: '1px solid #334155',
              borderRadius: '6px',
              padding: '2px 8px',
              fontSize: '11px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
            title="Minimize DRISHTI"
          >
            &minus;
          </button>
        </div>
      </div>

      {/* Scrollable Mentor Body */}
      <div
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: '12px',
          fontSize: '12.5px',
          userSelect: 'text',
        }}
      >
        {loadingGuide && !guidance ? (
          <div style={{ color: '#94a3b8' }}>Loading step-by-step security briefing&hellip;</div>
        ) : guidance ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div
              style={{
                background: 'rgba(22, 34, 61, 0.85)',
                border: '1px solid rgba(56, 189, 248, 0.25)',
                borderRadius: '10px',
                padding: '10px 12px',
              }}
            >
              <div style={{ fontWeight: 800, color: '#f8fafc', marginBottom: '4px' }}>
                {guidance.step_title}
              </div>
              <div style={{ color: '#34d399', fontWeight: 600 }}>{guidance.next_action}</div>
            </div>

            <div
              style={{
                background: 'rgba(11, 19, 37, 0.9)',
                borderLeft: '3px solid #38bdf8',
                padding: '8px 10px',
                borderRadius: '6px',
              }}
            >
              <div style={{ fontSize: '11px', fontWeight: 800, color: '#38bdf8', marginBottom: '2px' }}>
                WHY / REASON
              </div>
              <div>{guidance.why_reason}</div>
            </div>

            <div
              style={{
                background: 'rgba(11, 19, 37, 0.9)',
                borderLeft: '3px solid #fbbf24',
                padding: '8px 10px',
                borderRadius: '6px',
              }}
            >
              <div style={{ fontSize: '11px', fontWeight: 800, color: '#fbbf24', marginBottom: '2px' }}>
                TECHNIQUE
              </div>
              <div>{guidance.technique}</div>
              {role === 'red' && guidance.sample_payload && (
                <code
                  style={{
                    display: 'block',
                    marginTop: '6px',
                    padding: '6px 8px',
                    background: '#030712',
                    borderRadius: '6px',
                    color: '#a5f3fc',
                    fontSize: '11.5px',
                    wordBreak: 'break-all',
                  }}
                >
                  {guidance.sample_payload}
                </code>
              )}
            </div>

            <div
              style={{
                background: 'rgba(11, 19, 37, 0.9)',
                borderLeft: '3px solid #fb7185',
                padding: '8px 10px',
                borderRadius: '6px',
              }}
            >
              <div style={{ fontSize: '11px', fontWeight: 800, color: '#fb7185', marginBottom: '2px' }}>
                IMPACT &amp; MITIGATION
              </div>
              <div>{guidance.impact}</div>
              <div style={{ marginTop: '4px', color: '#86efac', fontSize: '12px' }}>
                Fix: {guidance.fix_summary}
              </div>
            </div>
          </div>
        ) : null}

        {/* Quick-ask chips */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '10px' }}>
          {['Why is this risky?', 'Explain technique', 'What is the impact?', 'How to fix?'].map(
            (chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => void askDrishti(chip)}
                disabled={asking}
                style={{
                  background: '#16223d',
                  color: '#93c5fd',
                  border: '1px solid #334155',
                  borderRadius: '999px',
                  padding: '4px 10px',
                  fontSize: '11px',
                  cursor: 'pointer',
                }}
              >
                {chip}
              </button>
            )
          )}
        </div>

        {/* Interactive Q&A history */}
        {messages.length > 0 && (
          <div style={{ marginTop: '10px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {messages.map((m, idx) => (
              <div
                key={idx}
                style={{
                  alignSelf: m.sender === 'user' ? 'flex-end' : 'flex-start',
                  maxWidth: '92%',
                  padding: '7px 10px',
                  borderRadius: '10px',
                  background: m.sender === 'user' ? '#1d4ed8' : '#16223d',
                  color: '#f1f5f9',
                  fontSize: '12px',
                  whiteSpace: 'pre-wrap',
                }}
              >
                <strong>{m.sender === 'user' ? 'You' : 'DRISHTI'}:</strong> {m.text}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Ask DRISHTI Footer */}
      <form
        onSubmit={handleSubmit}
        style={{
          padding: '8px 26px 8px 10px',
          borderTop: '1px solid #25355a',
          background: '#091124',
          display: 'flex',
          gap: '6px',
        }}
      >
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder={
            lang === 'hi'
              ? 'DRISHTI se poochhen (why, technique, impact, fix)...'
              : 'Ask DRISHTI why, technique, impact, or fix...'
          }
          style={{
            flex: 1,
            background: '#030712',
            color: '#e2e8f0',
            border: '1px solid #334155',
            borderRadius: '8px',
            padding: '7px 10px',
            fontSize: '12px',
            outline: 'none',
          }}
        />
        <button
          type="submit"
          disabled={asking || !question.trim()}
          style={{
            background: 'linear-gradient(180deg, #38bdf8, #0284c7)',
            color: '#041224',
            border: 'none',
            borderRadius: '8px',
            padding: '0 14px',
            fontWeight: 800,
            fontSize: '12px',
            cursor: 'pointer',
          }}
        >
          {asking ? '...' : 'Ask'}
        </button>
      </form>

      {/* Bottom-right resize grip */}
      <div
        className="drishti-resize-se"
        title="Drag corner to resize DRISHTI dialogue box"
        onPointerDown={(e) => {
          e.preventDefault();
          e.stopPropagation();
          resizeRef.current = {
            startX: e.clientX,
            startY: e.clientY,
            startW: size.w,
            startH: size.h,
          };
        }}
      />
    </aside>
  );
}
