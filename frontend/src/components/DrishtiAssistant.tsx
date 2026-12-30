'use client';

import { FormEvent, useEffect, useRef, useState } from 'react';
import { DrishtiGuidance, ZolotoDomainState, postJson } from '@/lib/api';

type SizePreset = 'S' | 'M' | 'L' | 'XL';

const PRESET_DIMS: Record<SizePreset, { w: number; h: number }> = {
  S: { w: 340, h: 380 },
  M: { w: 430, h: 500 },
  L: { w: 560, h: 600 },
  XL: { w: 720, h: 680 },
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
  const [lang, setLang] = useState<'en' | 'hi'>('en');
  const [guidance, setGuidance] = useState<DrishtiGuidance | null>(null);
  const [loadingGuide, setLoadingGuide] = useState(false);
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const dragRef = useRef<{ startX: number; startY: number; startW: number; startH: number } | null>(
    null
  );

  // Open automatically when guided mode is enabled
  useEffect(() => {
    setMinimized(!guided);
  }, [guided]);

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
    const maxW = typeof window !== 'undefined' ? Math.max(300, window.innerWidth - 36) : target.w;
    const maxH = typeof window !== 'undefined' ? Math.max(320, window.innerHeight - 36) : target.h;
    setSize({ w: Math.min(target.w, maxW), h: Math.min(target.h, maxH) });
    setMinimized(false);
  };

  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      if (!dragRef.current) return;
      const dx = dragRef.current.startX - e.clientX;
      const dy = dragRef.current.startY - e.clientY;
      const maxW = Math.max(320, window.innerWidth - 36);
      const maxH = Math.max(320, window.innerHeight - 36);
      setSize({
        w: Math.max(300, Math.min(maxW, dragRef.current.startW + dx)),
        h: Math.max(280, Math.min(maxH, dragRef.current.startH + dy)),
      });
    };
    const onPointerUp = () => {
      dragRef.current = null;
    };
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, []);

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

  if (minimized) {
    return (
      <div
        style={{
          position: 'fixed',
          right: '18px',
          bottom: '18px',
          zIndex: 950,
          display: 'flex',
          gap: '8px',
          alignItems: 'center',
        }}
      >
        <button
          type="button"
          onClick={() => setMinimized(false)}
          style={{
            background: '#0f172a',
            color: '#38bdf8',
            border: '1.5px solid #38bdf8',
            borderRadius: '999px',
            padding: '10px 18px',
            fontWeight: 700,
            fontSize: '13.5px',
            cursor: 'pointer',
            boxShadow: '0 10px 30px rgba(2, 6, 23, 0.35)',
          }}
        >
          DRISHTI AI Mentor ({domainName}) &bull; Open
        </button>
      </div>
    );
  }

  return (
    <aside
      className="drishti-box"
      style={{
        width: `${size.w}px`,
        height: `${size.h}px`,
        maxWidth: 'calc(100vw - 24px)',
        maxHeight: 'calc(100vh - 24px)',
      }}
      aria-label="DRISHTI Local AI Security Mentor"
    >
      {/* Drag-to-resize corner handle (top-left since panel is anchored bottom-right) */}
      <div
        className="drishti-resize-handle"
        title="Drag corner to resize DRISHTI dialogue box"
        onPointerDown={(e) => {
          e.preventDefault();
          dragRef.current = {
            startX: e.clientX,
            startY: e.clientY,
            startW: size.w,
            startH: size.h,
          };
        }}
      />

      {/* Header with size presets, language switch, and minimize */}
      <div
        style={{
          padding: '10px 12px 10px 22px',
          background: '#16223d',
          borderBottom: '1px solid #25355a',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
        }}
      >
        <div>
          <div style={{ fontWeight: 800, fontSize: '13.5px', color: '#38bdf8' }}>
            DRISHTI AI &mdash; Local Step Mentor
          </div>
          <div style={{ fontSize: '11px', color: '#94a3b8' }}>
            {guidance?.domain || domainName} &bull; Mode: {role.toUpperCase()}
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
                color: preset === p ? '#061224' : '#cbd5e1',
                border: '1px solid #334155',
                borderRadius: '5px',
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
              borderRadius: '5px',
              padding: '2px 8px',
              fontSize: '11px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
            title="Switch between English and Hindi explanations"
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
                borderRadius: '5px',
                padding: '2px 7px',
                fontSize: '11px',
                cursor: 'pointer',
              }}
              title="Toggle solo vs DRISHTI guided mode"
            >
              {guided ? 'Guided' : 'Solo'}
            </button>
          )}
          <button
            type="button"
            onClick={() => setMinimized(true)}
            style={{
              background: '#0f172a',
              color: '#94a3b8',
              border: '1px solid #334155',
              borderRadius: '5px',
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
      <div style={{ flex: 1, overflowY: 'auto', padding: '12px', fontSize: '12.5px' }}>
        {loadingGuide && !guidance ? (
          <div style={{ color: '#94a3b8' }}>Loading step-by-step security briefing&hellip;</div>
        ) : guidance ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div
              style={{
                background: '#16223d',
                border: '1px solid #25355a',
                borderRadius: '8px',
                padding: '9px 11px',
              }}
            >
              <div style={{ fontWeight: 700, color: '#f8fafc', marginBottom: '4px' }}>
                {guidance.step_title}
              </div>
              <div style={{ color: '#34d399', fontWeight: 600 }}>{guidance.next_action}</div>
            </div>

            <div
              style={{
                background: '#0b1325',
                borderLeft: '3px solid #38bdf8',
                padding: '8px 10px',
                borderRadius: '4px',
              }}
            >
              <div style={{ fontSize: '11px', fontWeight: 800, color: '#38bdf8', marginBottom: '2px' }}>
                WHY / REASON
              </div>
              <div>{guidance.why_reason}</div>
            </div>

            <div
              style={{
                background: '#0b1325',
                borderLeft: '3px solid #fbbf24',
                padding: '8px 10px',
                borderRadius: '4px',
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
                    padding: '5px 7px',
                    background: '#040812',
                    borderRadius: '4px',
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
                background: '#0b1325',
                borderLeft: '3px solid #f87171',
                padding: '8px 10px',
                borderRadius: '4px',
              }}
            >
              <div style={{ fontSize: '11px', fontWeight: 800, color: '#f87171', marginBottom: '2px' }}>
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
                  border: '1px solid #25355a',
                  borderRadius: '999px',
                  padding: '3px 9px',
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
                  borderRadius: '8px',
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
          padding: '8px 10px',
          borderTop: '1px solid #25355a',
          background: '#0b1325',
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
            background: '#040812',
            color: '#e2e8f0',
            border: '1px solid #334155',
            borderRadius: '6px',
            padding: '7px 10px',
            fontSize: '12px',
            outline: 'none',
          }}
        />
        <button
          type="submit"
          disabled={asking || !question.trim()}
          style={{
            background: '#38bdf8',
            color: '#061224',
            border: 'none',
            borderRadius: '6px',
            padding: '0 12px',
            fontWeight: 700,
            fontSize: '12px',
            cursor: 'pointer',
          }}
        >
          {asking ? '...' : 'Ask'}
        </button>
      </form>
    </aside>
  );
}
