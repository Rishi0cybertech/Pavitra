'use client';

import { FormEvent, useEffect, useRef, useState } from 'react';
import Navbar from '@/components/Navbar';
import PermissionModal from '@/components/PermissionModal';
import { getLabToken } from '@/lib/api';

interface StreamEvent {
  type: 'info' | 'line' | 'report' | 'error' | 'done';
  text: string;
  filename?: string;
  report_url?: string;
  exit_code?: number;
}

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
