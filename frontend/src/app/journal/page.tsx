'use client';

import Link from 'next/link';
import Navbar from '@/components/Navbar';
import Scroll3DReveal from '@/components/Scroll3DReveal';
import LabJournalNote, { JournalFieldNote } from '@/components/LabJournalNote';

const LAB_MONOGRAPHS: JournalFieldNote[] = [
  {
    volume: 'Journal Paper 01 • NPath Discovery',
    title: 'NPath: Structured Reconnaissance & Port Risk Grading (A–F)',
    abstract:
      'Translates raw Nmap service output into beginner-readable port intelligence across 19 standard TCP/UDP protocols, preventing command-flag injection via strict allowlist validation.',
    objective:
      'Identify exposed network daemons, map service banners to real CVE histories, and prioritize remediation cleanly.',
    mechanism:
      'scanner.py executes `nmap -sV --open <target>` inside strict bounds (IPv4 >= /16, IPv6 >= /112), pairing hits with port_intel.json.',
    evidence:
      'Live SSE console lines (`tcp/open`), prioritized Risk Grade (A–F), and downloadable ReportLab multi-host PDF audits.',
    remediation:
      'Close non-essential listening ports, enforce TLS over legacy plaintext protocols, and restrict management sockets to private VPNs.',
    accent: 'obsidian',
  },
  {
    volume: 'Journal Paper 02 • WaveTrace Forensics',
    title: 'WaveTrace: Live Packet Capture & Cleartext Protocol Detection',
    abstract:
      'Wraps TShark/PyShark across Windows and Linux interfaces to classify DNS, HTTP, TLS, FTP, Telnet, ICMPv6, mDNS, and ARP packets with red-flag scoring.',
    objective:
      'Connect offensive actions in NETRA/Zoloto directly to observable bytes moving across loopback or LAN interfaces.',
    mechanism:
      'capture.py parses IPv4, IPv6, and ARP frames cleanly in a try/finally capture lifecycle, auditing 12 documented protocol signatures.',
    evidence:
      'Protocol breakdown tables, flagged suspicious packets on cleartext ports (21, 23, 80, 6379), and session PDF export.',
    remediation:
      'Replace plaintext FTP/Telnet/HTTP with SFTP, SSH, and TLS 1.3; segment broadcast discovery protocols cleanly.',
    accent: 'sea',
  },
  {
    volume: 'Journal Paper 03 • NETRA Labs 1 & 2',
    title: 'OWASP Web Ranges: Juice Shop (:3000) & DVWA (:8081)',
    abstract:
      'Industry-standard vulnerable web applications isolated strictly on 127.0.0.1 Docker bridges for safe practice of SQL Injection, XSS, CSRF, and broken access control.',
    objective:
      'Give learners realistic web attack surfaces without ever exposing containers to external networks.',
    mechanism:
      'Containers bind strictly to 127.0.0.1 ports and start/stop locally from netra.py or /netra/.',
    evidence:
      'DOM XSS alerts, injected SQL payloads bypassing login queries, and HTTP parameter tampering traces.',
    remediation:
      'Use parameterized prepared statements, strict Content-Security-Policy (CSP), and context-aware output escaping.',
    accent: 'obsidian',
  },
  {
    volume: 'Journal Paper 04 • NETRA Lab 3 (Custom FTP)',
    title: 'Anonymous FTP (:5001 -> :2121): Unauthenticated Cleartext Exposure',
    abstract:
      'Demonstrates why `anonymous_enable=YES` in vsftpd alongside plaintext FTP credentials leaks sensitive internal documents on the wire.',
    objective:
      'Verify passive/active anonymous FTP login and trace leaked plaintext commands with WaveTrace.',
    mechanism:
      'ftp_lab.py connects over loopback to fauria/vsftpd (ports 2121 & passive 21100–21110) and reads exposed `/pub` files.',
    evidence:
      'Retrieved secret file (`PAVITRA{anon_ftp_exposed}`) and plaintext `USER anonymous` packets visible in WaveTrace.',
    remediation:
      'Set `anonymous_enable=NO` in vsftpd.conf and migrate file workflows to key-authenticated SFTP.',
    accent: 'sea',
  },
  {
    volume: 'Journal Paper 05 • NETRA Lab 4 (Custom Redis)',
    title: 'Open Redis (:5002 -> :6379): Unauthenticated Cache Enumeration',
    abstract:
      'Illustrates CWE-306 when an in-memory Redis data store listens with no ACL password (`requirepass` empty), allowing direct `SCAN` & value extraction.',
    objective:
      'Safely enumerate exposed session strings, lists, hashes, and sorted sets over raw TCP 6379.',
    mechanism:
      'redis_lab.py streams bounded `scan_iter` inspection results over SSE with 3-state vulnerability vs. auth detection.',
    evidence:
      'Extracted session secrets, API keys, and raw keyspace metadata without supplying any credentials.',
    remediation:
      'Bind Redis exclusively to `127.0.0.1`, set `requirepass` / Redis 7+ ACLs, and block port 6379 at the host firewall.',
    accent: 'obsidian',
  },
  {
    volume: 'Journal Paper 06 • NETRA Labs 5 & 6',
    title: 'SSH Brute Force (:5003) & Original Command Injection App (:5004)',
    abstract:
      'Contrasts weak-password SSH credential auditing (paramiko) against an original deliberately vulnerable Python `shell=True` ping endpoint (CWE-78).',
    objective:
      'Understand credential stuffing telemetry and how unsanitized shell interpolation yields instant RCE.',
    mechanism:
      'cmdinj_lab.py runs `ping -c 2 <host>` via `shell=True`; semicolon chaining (`127.0.0.1; id`) executes arbitrary commands.',
    evidence:
      'Live SSE command output and `X-Lab-Token` + `Host` header enforcement stopping external drive-by exploitation.',
    remediation:
      'Replace `shell=True` strings with list arguments (`subprocess.run([\'ping\', \'-c\', \'2\', ip], shell=False)`) and enforce SSH keys.',
    accent: 'sea',
  },
  {
    volume: 'Journal Paper 07 • Zoloto & DRISHTI AI',
    title: 'Zoloto 15-Domain Cyber Range & Moveable DRISHTI Mentor',
    abstract:
      'Simulates a full Google-style enterprise across 15 domains (`zoloto.com` to `status.zoloto.com`) with live node-to-node packet animation and hands-on Red/Blue terminals.',
    objective:
      'Allow Red attackers, Blue defenders, and Normal Students to observe how real enterprise attacks traverse WAF, Gateway, App Logic, and SIEM Vaults.',
    mechanism:
      'zoloto_engine.py maintains stateful domain health & monotonic `flow_trace` paths alongside bilingual EN/HI drishti_ai.py guidance.',
    evidence:
      'Animated 5-node topology graph, guided terminal commands (`npath`, `siem logs`, `patch apply`, `waf block`), and live security posture grade.',
    remediation:
      'Apply defense-in-depth: combine Edge WAF IP denylists with root-cause application patching across all 15 services.',
    accent: 'obsidian',
  },
];

export default function JournalPage() {
  return (
    <div className="wrap fade-in-up">
      <Navbar />

      <section className="hero-3d-card glass-prism" style={{ gridTemplateColumns: '1fr', padding: '28px 30px' }}>
        <div>
          <div className="hero-eyebrow">
            <span className="hero-dot-pulse" />
            Pavitra Research Monograph &bull; Volume I
          </div>
          <h2 className="hero-h1" style={{ fontSize: 'clamp(24px, 3vw, 34px)' }}>
            Pavitra Cyber Security{' '}
            <span className="hero-gradient-text">Lab Journal &amp; Field Documentation</span>
          </h2>
          <p className="sub" style={{ maxWidth: '820px', color: '#334155', marginBottom: '16px' }}>
            Every tool and lab in Pavitra is documented like a structured engineering field journal:
            starting from the security hypothesis, tracing the technical mechanism and observable wire
            evidence, and concluding with exact production remediation. Authored by{' '}
            <strong>Rishi Gauttam</strong> (Founder &amp; Developer, B.Tech Cybersecurity 2nd Year).
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
            <Link href="/zoloto/" className="link-btn">
              Practice Live in Zoloto
            </Link>
            <Link href="/netra/" className="secondary" style={{ padding: '9px 16px', textDecoration: 'none', borderRadius: '10px' }}>
              Launch NETRA Labs
            </Link>
            <Link href="/about/" className="secondary" style={{ padding: '9px 16px', textDecoration: 'none', borderRadius: '10px' }}>
              About Founder
            </Link>
          </div>
        </div>
      </section>

      {LAB_MONOGRAPHS.map((paper, idx) => (
        <Scroll3DReveal key={paper.volume} delayMs={Math.min(idx * 45, 180)}>
          <LabJournalNote note={paper} showJournalLink={false} />
        </Scroll3DReveal>
      ))}

      <footer className="suite-footer">
        <span>
          <strong>Pavitra Field Journal</strong> &bull; Founder &amp; Developer:{' '}
          <strong>Rishi Gauttam</strong> (B.Tech Cybersecurity, 2nd Year)
        </span>
        <Link href="/" style={{ color: '#0d9488', textDecoration: 'none', fontWeight: 700 }}>
          &larr; Return to Home
        </Link>
      </footer>
    </div>
  );
}
