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

const WAVETRACE_JOURNAL: JournalFieldNote = {
  volume: 'Lab Journal Entry 02 • WaveTrace Forensics',
  title: 'Live Packet Classification, Cleartext Exposure & Session Risk Calibration',
  abstract:
    'Documents how WaveTrace captures real interface traffic via TShark, handles IPv4/IPv6/ARP dissection cleanly, and flags plaintext credentials passing across the wire.',
  objective:
    'Correlate live exploits (e.g., Anonymous FTP or Open Redis) with the exact wire frames observed on `lo` or Ethernet interfaces.',
  mechanism:
    'capture.py strictly validates interface & packet bounds (1–10000), closes LiveCapture inside finally blocks, and maps 12 protocols via protocol_intel.json.',
  evidence:
    'Suspicious-packet counters triggered by cleartext protocols (FTP/Telnet/HTTP) and non-root capture elevation via pkexec/UAC.',
  remediation:
    'Enforce TLS 1.3 for web/API gateways, SSH/SFTP for file & shell sessions, and monitor anomalous internal broadcasts (ARP/mDNS).',
  accent: 'obsidian',
};

export default function WaveTracePage() {
  const [interfaces, setInterfaces] = useState<string[]>([]);
  const [iface, setIface] = useState('');
  const [count, setCount] = useState('25');
  const [makeReport, setMakeReport] = useState(true);
  const [permOpen, setPermOpen] = useState(false);
  const [running, setRunning] = useState(false);
  const [logs, setLogs] = useState<string>(
    'Ready. Select a network interface and packet count, then click Start Capture.\n'
  );
  const [reportInfo, setReportInfo] = useState<{ filename: string; url: string } | null>(null);
  const esRef = useRef<EventSource | null>(null);

  useEffect(() => {
    fetch('/api/wavetrace/interfaces', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { interfaces?: string[] } | null) => {
        if (d?.interfaces?.length) {
          setInterfaces(d.interfaces);
          setIface(d.interfaces[0]);
        }
      })
      .catch(() => {});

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
    setLogs((prev) => `${prev}[*] Packet capture stream stopped.\n`);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!iface || running) return;
    setPermOpen(true);
  };

  const executeCapture = async () => {
    setPermOpen(false);
    setRunning(true);
    setReportInfo(null);
    setLogs('[*] Requesting session authorization & initializing WaveTrace...\n');
    try {
      const token = await getLabToken();
      const params = new URLSearchParams({
        interface: iface,
        count: String(Number(count) || 25),
        report: makeReport ? '1' : '0',
        permission: 'allow',
        token,
      });
      const es = new EventSource(`/api/wavetrace/stream?${params.toString()}`);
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
        setLogs((prev) => `${prev}[!] WaveTrace stream closed.\n`);
      };
    } catch (err) {
      setRunning(false);
      setLogs(
        (prev) => `${prev}[!] ${err instanceof Error ? err.message : 'Unable to start capture.'}\n`
      );
    }
  };

  const cmdPreview = `python3 WaveTrace/wavetrace.py --interface ${iface || '<iface>'} --count ${
    Number(count) || 25
  } ${makeReport ? '--report' : '--no-report'} --yes`;

  return (
    <div className="wrap fade-in-up">
      <Navbar />

      <section className="card glass-prism">
        <h2>WaveTrace // Live Packet Capture &amp; TShark Analyzer</h2>
        <p className="sub">
          Inspect live HTTP, DNS, TCP/UDP traffic on Windows &amp; Linux interfaces. Uses GUI/pkexec
          elevation automatically if non-root capture needs privilege.
        </p>

        <form onSubmit={handleSubmit}>
          <div className="row">
            <div className="field">
              <label htmlFor="wt-iface">Capture Interface</label>
              <select
                id="wt-iface"
                className="dark-input"
                value={iface}
                onChange={(e) => setIface(e.target.value)}
                required
              >
                {interfaces.length === 0 ? (
                  <option value="">No interfaces found (check tshark)</option>
                ) : (
                  interfaces.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div className="field" style={{ maxWidth: '170px' }}>
              <label htmlFor="wt-count">Packet Count (1-10000)</label>
              <input
                id="wt-count"
                type="number"
                min={1}
                max={10000}
                className="dark-input"
                value={count}
                onChange={(e) => setCount(e.target.value)}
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
              <button type="submit" className="primary" disabled={running || !iface}>
                {running ? 'Capturing...' : 'Start Capture'}
              </button>
              {running && (
                <button type="button" className="danger" onClick={stopStream}>
                  Stop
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
        <LabJournalNote note={WAVETRACE_JOURNAL} />
      </Scroll3DReveal>

      <PermissionModal
        open={permOpen}
        toolName="WaveTrace Packet Capture"
        commandPreview={cmdPreview}
        description="WaveTrace requests permission to execute local TShark packet capture on the selected interface."
        onCancel={() => setPermOpen(false)}
        onConfirm={() => void executeCapture()}
      />

      <footer className="suite-footer">
        <span>Pavitra // WaveTrace Analyzer &bull; Founder &amp; Developer: <strong>Rishi Gauttam</strong> (B.Tech Cybersecurity, 2nd Year)</span>
        <span>Live TShark protocol forensics</span>
      </footer>
    </div>
  );
}
