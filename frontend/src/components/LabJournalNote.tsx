import Link from 'next/link';

export interface JournalFieldNote {
  volume: string;
  title: string;
  abstract: string;
  objective: string;
  mechanism: string;
  evidence: string;
  remediation: string;
  accent?: 'sea' | 'obsidian';
}

interface LabJournalNoteProps {
  note: JournalFieldNote;
  showJournalLink?: boolean;
}

export default function LabJournalNote({ note, showJournalLink = true }: LabJournalNoteProps) {
  return (
    <article className={`journal-paper${note.accent === 'sea' ? ' accent-sea' : ''}`}>
      <div className="journal-meta">
        <span>{note.volume}</span>
        {showJournalLink && (
          <Link
            href="/journal/"
            style={{
              marginLeft: 'auto',
              color: '#0f172a',
              textDecoration: 'none',
              borderBottom: '1px solid #0d9488',
              fontSize: '11.5px',
            }}
          >
            Open Full Lab Journal &rarr;
          </Link>
        )}
      </div>
      <h3 style={{ margin: '0 0 6px', fontSize: '18px', color: '#0c1114', fontWeight: 800 }}>
        {note.title}
      </h3>
      <p style={{ margin: '0 0 10px', fontSize: '13.5px', color: '#334155' }}>{note.abstract}</p>

      <div className="journal-grid">
        <div className="journal-cell">
          <div className="journal-cell-label">01. Research Objective</div>
          <div style={{ color: '#0f172a' }}>{note.objective}</div>
        </div>
        <div className="journal-cell">
          <div className="journal-cell-label">02. Technical Mechanism</div>
          <div style={{ color: '#0f172a' }}>{note.mechanism}</div>
        </div>
        <div className="journal-cell">
          <div className="journal-cell-label">03. Observable Evidence</div>
          <div style={{ color: '#0f172a' }}>{note.evidence}</div>
        </div>
        <div
          className="journal-cell"
          style={{ background: 'rgba(13, 148, 136, 0.08)', borderColor: 'rgba(13, 148, 136, 0.35)' }}
        >
          <div className="journal-cell-label" style={{ color: '#0f766e' }}>
            04. Engineering Fix
          </div>
          <div style={{ color: '#0c1114', fontWeight: 600 }}>{note.remediation}</div>
        </div>
      </div>
    </article>
  );
}
