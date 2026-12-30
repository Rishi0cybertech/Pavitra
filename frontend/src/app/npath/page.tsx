'use client';

import { FormEvent, useEffect, useRef, useState } from 'react';
import Navbar from '@/components/Navbar';
import PermissionModal from '@/components/PermissionModal';
import Scroll3DReveal from '@/components/Scroll3DReveal';
import LabJournalNote, { JournalFieldNote } from '@/components/LabJournalNote';
import { getLabToken } from '@/lib/api';

interface StreamEvent {
  type: 'info' | 'line' | 'report' | 'error' | 'done';
  text: string;
  filename?: string;
  report_url?: string;
  exit_code?: number;
}

const NPATH_JOURNAL: JournalFieldNote = {
  volume: 'Lab Journal Entry 01 • NPath Reconnaissance',
  title: 'Network Audit Pipeline & Algorithmic Port Risk Scoring',
  abstract:
    'Documents how NPath wraps Nmap service detection with safe target parsing, contextualizes open ports against a 19-service database, and produces reproducible PDF reports.',
  objective:
    'Discover genuinely open TCP/UDP services across single hosts or bounded subnets without allowing CLI argument injection (`-iL`, `--script`).',
  mechanism:
    'validate_target() strips unsafe inputs and enforces CIDR limits (`>= /16` IPv4); scanner.py parses Nmap output and analyzer.py computes a 0–100 score graded A–F.',
  evidence:
    'Verified `--script=evil` rejection, dynamic `/tcp` & `/udp` banner escaping, and downloadable multi-host PDF audits saved under `NPATH/reports/`.',
  remediation:
    'Disable unauthenticated management ports (21, 23, 3389, 5900), restrict database sockets (3306, 5432, 6379) to loopback/private VPCs, and enforce TLS.',
  accent: 'sea',
};

export default function NPathPage() {
  const [target, setTarget] = useState('127.0.0.1');
  const [makeReport, setMakeReport] = useState(true);
  const [permOpen, setPermOpen] = useState(false);
  const [running, setRunning] = useState(false);
  const [logs, setLogs] = useState<string>(
    'Ready. Enter a target host or subnet and click Run NPath Scan.\n'
  );
  const [reportInfo, setReportInfo] = useState<{ filename: string; url: string } | null>(null);
  const esRef = useRef<EventSource | null>(null);

  useEffect(() => {
    return () => {
      esRef.current?.close();
    };
  }, []);

  const stopStream = () => {
    if (esRef.current) {
      esRef.current.close();
      esRef.current = null;
    }
    setRunning(false);
    setLogs((prev) => `${prev}[*] Stream closed by user.\n`);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!target.trim() || running) return;
    setPermOpen(true);
  };

  const executeScan = async () => {
    setPermOpen(false);
    setRunning(true);
    setReportInfo(null);
    setLogs('[*] Obtaining verified local lab session token...\n');
    try {
      const token = await getLabToken();
      const params = new URLSearchParams({
        target: target.trim(),
        report: makeReport ? '1' : '0',
        permission: 'allow',
        token,
      });
      const es = new EventSource(`/api/npath/stream?${params.toString()}`);
      esRef.current = es;

      es.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data) as StreamEvent;
          setLogs((prev) => `${prev}${msg.text}\n`);
          if (msg.type === 'report' && msg.report_url && msg.filename) {
            setReportInfo({ filename: msg.filename, url: msg.report_url });
          }
          if (msg.type === 'done') {
            es.close();
            esRef.current = null;
            setRunning(false);
          }
        } catch {
          setLogs((prev) => `${prev}${evt.data}\n`);
        }
      };

      es.onerror = () => {
        es.close();
        esRef.current = null;
        setRunning(false);
        setLogs((prev) => `${prev}[!] SSE connection ended or failed.\n`);
      };
    } catch (err) {
      setRunning(false);
      setLogs(
        (prev) => `${prev}[!] ${err instanceof Error ? err.message : 'Unable to start scan.'}\n`
      );
    }
  };

  const cmdPreview = `python3 NPATH/npath.py scan ${target.trim() || '127.0.0.1'} --yes${
    makeReport ? ' --report --out-dir NPATH/reports' : ''
  }`;

  return (
    <div className="wrap fade-in-up">
      <Navbar />

      <section className="card glass-prism">
        <h2>NPath // Network Audit &amp; Reconnaissance</h2>
        <p className="sub">
          Safely validates targets on the backend, streams Nmap service discovery over SSE, and
          generates PDF security audit reports.
        </p>

        <form onSubmit={handleSubmit}>
          <div className="row">
            <div className="field">
              <label htmlFor="npath-target">Target IP, CIDR, or Hostname</label>
              <input
                id="npath-target"
                type="text"
                className="dark-input"
                value={target}
                onChange={(e) => setTarget(e.target.value)}
                placeholder="127.0.0.1 or scanme.nmap.org"
                required
              />
            </div>

            <div className="field" style={{ flex: '0 0 auto' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={makeReport}
                  onChange={(e) => setMakeReport(e.target.checked)}
                />
                Generate PDF Report
              </label>
            </div>

            <div style={{ display: 'flex', gap: '8px' }}>
              <button type="submit" className="primary" disabled={running || !target.trim()}>
                {running ? 'Scanning...' : 'Run NPath Scan'}
              </button>
              {running && (
                <button type="button" className="danger" onClick={stopStream}>
                  Stop Stream
                </button>
              )}
            </div>
          </div>
        </form>

        <pre className="term">{logs}</pre>

        {reportInfo && (
          <div className="report-banner">
            <span>
              PDF Report Ready: <strong>{reportInfo.filename}</strong>
            </span>
            <a href={reportInfo.url} target="_blank" rel="noopener" className="link-btn">
              Download PDF
            </a>
          </div>
        )}
      </section>

      <Scroll3DReveal delayMs={80}>
        <LabJournalNote note={NPATH_JOURNAL} />
      </Scroll3DReveal>

      <PermissionModal
        open={permOpen}
        toolName="NPath Scanner"
        commandPreview={cmdPreview}
        description="NPath wants permission to invoke local Nmap reconnaissance against the validated target specified above."
        onCancel={() => setPermOpen(false)}
        onConfirm={() => void executeScan()}
      />

      <footer className="suite-footer">
        <span>Pavitra // NPath Scanner &bull; Founder &amp; Developer: <strong>Rishi Gauttam</strong> (B.Tech Cybersecurity, 2nd Year)</span>
        <span>Strictly validated localhost execution</span>
      </footer>
    </div>
  );
}
