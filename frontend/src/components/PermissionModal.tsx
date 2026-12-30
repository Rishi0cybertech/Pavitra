'use client';

interface PermissionModalProps {
  open: boolean;
  toolName: string;
  commandPreview: string;
  description: string;
  onCancel: () => void;
  onConfirm: () => void;
}

export default function PermissionModal({
  open,
  toolName,
  commandPreview,
  description,
  onCancel,
  onConfirm,
}: PermissionModalProps) {
  if (!open) return null;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="perm-title">
      <div className="modal-card">
        <div
          style={{
            fontSize: '11px',
            fontWeight: 800,
            textTransform: 'uppercase',
            letterSpacing: '0.6px',
            color: '#0d9488',
            marginBottom: '4px',
          }}
        >
          Explicit Execution Consent
        </div>
        <h3 id="perm-title" style={{ margin: '0 0 8px', color: '#0c1114', fontSize: '19px', fontWeight: 800 }}>
          Terminal Permission &mdash; {toolName}
        </h3>
        <p className="sub" style={{ marginBottom: '10px', color: '#334155' }}>
          {description}
        </p>
        <div className="cmd-box">{commandPreview}</div>
        <p className="sub" style={{ marginBottom: '18px' }}>
          Output streams live over Server-Sent Events (SSE) using Pavitra&apos;s validated local
          backend runner. Allow execution for this run?
        </p>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
          <button type="button" className="secondary" onClick={onCancel}>
            Deny / Cancel
          </button>
          <button type="button" className="primary" onClick={onConfirm}>
            Allow &amp; Execute
          </button>
        </div>
      </div>
    </div>
  );
}
