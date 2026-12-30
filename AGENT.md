# AGENT.md — Pavitra Project Reference

**Purpose of this file:** This is a complete technical and contextual reference for the Pavitra cybersecurity suite, intended for any future session — human or AI agent — picking up maintenance or development work. It documents what exists, what works, what's broken, what decisions were made and why, and what comes next. Treat this as ground truth over any stale summary elsewhere.

**Last updated:** Reflects project state as of the most recent working session.

**Repository:** `github.com/Rishi0cybertech/Pavitra`
**Author:** Rishi Gauttam (Ani) — B.Tech Cybersecurity, SRHU Dehradun

---

## 1. Project Overview

Pavitra is an open-source cybersecurity suite built around a single idea: professional security tools (NMAP, Wireshark) are powerful but assume prior knowledge that beginners don't have. Pavitra closes that gap across three connected tools:

```
Scan it    → NPath      (network port scanning + intelligence reports)
Understand it → WaveTrace  (live packet capture + protocol intelligence)
Practice it → NETRA      (isolated vulnerable labs for hands-on exploitation)
```

The defining design philosophy across all three tools: **raw technical output is never enough.** Every finding — an open port, a captured protocol, a successful exploit — is paired with an explanation of what it is, who exploits it, why it matters, and what to do about it. This is what differentiates Pavitra from simply wrapping NMAP or Wireshark.

A secondary, equally important design principle discovered partway through development: **tools should prove their claims, not just report them.** Every feature in this project has, at some point, been caught making an unverified claim ("it works," "I added it," "subnet scanning is done") that turned out to be false on inspection. The project's actual engineering discipline is built around *never trusting a claim without terminal output or a generated artifact (PDF, JSON dump) as evidence.* This matters enough to repeat: when extending this project, verify before declaring something done.

---

## 2. Repository Structure

```
Pavitra/
├── NPATH/
│   ├── core/
│   │   ├── scanner.py       # NMAP wrapper, returns list of host dicts
│   │   ├── analyzer.py      # Risk scoring (grade A-F) + port prioritization
│   │   └── reporter.py      # PDF generation (ReportLab)
│   ├── data/
│   │   └── port_intel.json  # 19-port intelligence database
│   ├── screenshots/
│   ├── npath.py              # CLI entry point
│   ├── test_report.py        # Direct scan + PDF test script
│   ├── requirements.txt
│   └── README.md
│
├── WaveTrace/
│   ├── core/
│   │   ├── capture.py        # TShark/pyshark wrapper, Rich terminal UI
│   │   ├── analyzer.py       # Protocol enrichment + session risk scoring
│   │   └── reporter.py       # PDF generation (ReportLab)
│   ├── data/
│   │   └── protocol_intel.json  # 12-protocol intelligence database
│   ├── screenshots/
│   ├── reports/               # Generated PDFs land here (gitignored)
│   ├── wavetrace.py            # CLI entry point (interactive + flags)
│   ├── requirements.txt
│   └── README.md
│
├── Netra/
│   ├── lab_security.py        # Shared localhost/CSRF/DNS-rebinding/SSRF guard
│   ├── netra.py               # CLI dashboard — lists all 7 labs + Zoloto role gate + --health
│   ├── zoloto_engine.py       # 15-domain Google-style Zoloto cyber range (Red/Blue/Normal)
│   ├── drishti_ai.py          # Local bilingual (EN/HI) AI step mentor + Q&A engine
│   ├── ftp_lab.py             # Custom Flask GUI (:5001) — anonymous FTP (:2121)
│   ├── redis_lab.py           # Custom Flask GUI (:5002) — unauthenticated Redis (:6379)
│   ├── ssh_lab.py             # Custom Flask GUI (:5003) — SSH brute force (:2222), SSE
│   ├── cmdinj_lab.py          # Original vulnerable app (:5004) — CWE-78, SSE
│   ├── requirements.txt
│   └── README.md
│
├── frontend/                  # Entire suite frontend in Next.js (App Router + TypeScript)
│   ├── package.json           # Node.js 18+ build (`npm install && npm run build` -> out/)
│   ├── next.config.mjs        # Static export (`out/`) + dev API rewrites to :5050
│   └── src/
│       ├── lib/api.ts         # Typed API client + auto X-Lab-Token fetching
│       ├── components/        # Navbar, Scroll3DReveal, LabJournalNote, PermissionModal, DrishtiAssistant, ZolotoWorkspace, ZolotoFlowDiagram, ZolotoTerminal
│       └── app/               # /, /npath/, /wavetrace/, /netra/, /zoloto/, /journal/, /about/
│
├── pavitra.py                 # Unified Windows/Linux terminal & browser launcher
├── pavitra_web.py             # Localhost Flask API + Next.js static server (127.0.0.1:5050)
├── pavitra_platform.py        # Cross-platform binary/venv/privilege helpers
├── requirements.txt           # Unified cross-platform Python dependencies
├── README.md                  # Root suite-level README
└── AGENT.md                   # This file
```

**Branching convention used throughout development:**
- `dev` branch — earlier NPath and WaveTrace feature work (currently behind `main`)
- `wave` branch — earlier WaveTrace-specific work
- `main` branch — active unified suite branch (`NPATH`, `WaveTrace`, `Netra`, `README.md`)
- Note: PRs were previously used for `dev → main` merges on NPath/WaveTrace; standardize on `main` or feature branches off `main` going forward.

---

## 3. NPath — Detailed State

### What it does
Wraps NMAP (`nmap -sV --open <target>`), validates targets strictly before calling NMAP, matches every discovered open port against a local intelligence database, calculates a risk score, prioritizes findings, and generates a professional multi-page PDF report.

### Architecture
```
npath.py (CLI, argparse + validate_target)
    → scanner.py: scan_target(target, timeout=300) -> list[dict]
        - ALWAYS returns a list, even for single-host scans (one-item list)
        - Handles UP hosts with 0 open ports via nm.scanstats()["uphosts"]
        - Resolves port_intel.json relative to __file__ (works from any CWD)
    → analyzer.py: calculate_risk_score(), prioritize_fixes()
    → reporter.py: generate_report(scan_data: list, output_file, target=None)
        - XML-escapes all dynamic/banner text before ReportLab Paragraph rendering
        - Displays per-host risk score & grade; PageBreak() between hosts
        - Subnet overview table renders when total_hosts > 1
```

### Port Intelligence Database (`data/port_intel.json`)
19 ports, each entry containing: `service`, `why_open`, `who_uses`, `who_exploits`, `risk`, `severity`, `how_to_fix` (list), `real_world_example` (real CVE reference).

**Current ports documented:** 21, 22, 23, 25, 53, 80, 110, 139, 143, 161, 443, 445, 631, 3306, 3389, 5432, 5900, 8080, 8443.

**Important history:** Port 53 (DNS) and port 161 (SNMP) were both initially missing and had to be added after real scans exposed the gap. A branch merge once lost the SNMP entry entirely before being caught and restored. **Lesson: always verify JSON key count and specific key presence after any merge touching this file:**
```bash
python3 -c "import json; d=json.load(open('NPATH/data/port_intel.json')); print(len(d), sorted(d.keys(), key=int))"
```

**Resolved data-integrity incident:** Ports `2121` and `2222` were temporarily added to this database labeled "Alternative FTP" and "Alternative SSH" — these were Docker container artifacts and have been removed. If you see them again, that's a regression — delete them.

### Verified Working & Hardened
- CLI: `python3 npath.py scan <target> [--report|-r]` with proper `argparse` flag handling, risk scoring, and port prioritization in terminal and PDF.
- **Target validation (`validate_target`):** Blocks Nmap argument injection (leading `-`, whitespace/control chars, `--script=...`, `-iL`), rejects invalid syntax, and bounds CIDR sizes (`>= /16` IPv4, `>= /112` IPv6).
- **Rich & ReportLab escaping:** Untrusted banners/hostnames are escaped (`rich.markup.escape` and `xml.sax.saxutils.escape`).
- **Path & protocol fixes:** `port_intel.json` loads relative to `__file__`; `/tcp` vs `/udp` displays dynamically; multi-host learning section shows actual target/host summary rather than only Host 1's IP; `test_report.py` passes `target=target`.

### Remaining Decisions / Open Items
- Port database intentionally omits NETRA-specific lab ports (`3000`, `5001–5004`, `8081`) to keep `port_intel.json` focused on standard real-world services (decision still open if lab-specific tagging is wanted later).

---

## 4. WaveTrace — Detailed State

### What it does
Captures live network packets via TShark (through the `pyshark` Python wrapper), classifies each by protocol, enriches that protocol against a local intelligence database, flags suspicious traffic on known-risky TCP/UDP ports and cleartext protocols (`FTP`/`TELNET`), computes a session-level risk score, and generates a PDF report.

### Architecture
```
wavetrace.py (CLI)
    → capture.py: capture_packets(interface, packet_count) -> dict
        - Validates interface against get_interfaces() and 1 <= packet_count <= 10000
        - Extracts IPv4 (packet.ip) and IPv6 (packet.ipv6) addresses
        - Checks TCP and UDP ports against SUSPICIOUS_PORTS + cleartext FTP/TELNET
        - Closes LiveCapture in finally block to avoid zombie tshark processes
    → analyzer.py: enrich_protocols(), calculate_session_risk()
        - Resolves protocol_intel.json relative to __file__, warns loudly if empty/missing
        - calculate_session_risk() combines protocol severity weighting + suspicious-packet penalty
          into a 0-100 score, graded A-F same scale as NPath
    → reporter.py: generate_report(stats, output_file)
        - Auto-creates output parent directory (reports/) if missing
        - XML-escapes dynamic fields and renders Session Risk Score/Grade in PDF
```

### Protocol Intelligence Database (`data/protocol_intel.json`)
12 protocols documented: `ARP`, `DNS`, `FTP`, `HTTP`, `ICMP`, `ICMPV6`, `MDNS`, `NTP`, `TCP`, `TELNET`, `TLS`, `UDP`. Each entry: `protocol_name`, `why_seen`, `who_uses`, `who_exploits`, `risk`, `severity`, `red_flags` (list), `real_world_example`.

**Critical incident — read before touching this file again:** This file was at one point committed completely empty (0 bytes). Always verify parsed key count directly:
```bash
python3 -c "import json; d=json.load(open('WaveTrace/data/protocol_intel.json')); print(len(d), sorted(d.keys()))"
```
Expect `12 ['ARP', 'DNS', 'FTP', 'HTTP', 'ICMP', 'ICMPV6', 'MDNS', 'NTP', 'TCP', 'TELNET', 'TLS', 'UDP']`.

### Verified Working & Fixed
- IPv6 extraction (`packet.ipv6`) fixed for ICMPv6 and mDNS-over-IPv6 packets.
- `MDNS` and `ICMPV6` intelligence entries added to `protocol_intel.json`.
- `reports/` auto-created on report generation (`Path(output_file).parent.mkdir(parents=True, exist_ok=True)`).
- Return type hint (`-> dict`) fixed and dead imports cleaned up (`capture.py` `Layout`/`Text`; `reporter.py` `getSampleStyleSheet`/`TA_RIGHT`).
- Rich markup and ReportLab XML escaping applied; empty capture PDF rendering handled gracefully.

---

## 5. NETRA — Detailed State

### What it does
Seven isolated, deliberately vulnerable environments for hands-on exploitation and cyber defense practice, plus a CLI dashboard (`netra.py`) with live health checks (`--health`) for Docker containers and local lab ports.

### The Seven Labs

| # | Lab | Port | Category | Build Origin |
|---|-----|------|----------|---------------|
| 1 | Juice Shop | 3000 | OWASP Top 10 web vulnerabilities | Pre-built public image (`bkimminich/juice-shop`) — unmodified |
| 2 | DVWA | 8081 | Classic SQLi / XSS / Command Injection | Pre-built public image (`vulnerables/web-dvwa`) — unmodified |
| 3 | Anonymous FTP | 5001 (GUI) / 2121 (service) | Unauthenticated file access | Underlying service pre-built (`fauria/vsftpd`); **web GUI custom-built** |
| 4 | Open Redis | 5002 (GUI) / 6379 (service) | Unauthenticated database access | Underlying service pre-built (official `redis` image); **web GUI custom-built** |
| 5 | SSH Brute Force | 5003 (GUI) / 2222 (service) | Weak credential exploitation | Underlying service pre-built (`rastasheep/ubuntu-sshd`); **GUI + brute-force logic custom (`paramiko`, SSE)** |
| 6 | Command Injection | 5004 | Unsanitized shell input (CWE-78) | **Fully original** — deliberately vulnerable Flask ping app (`shell=True`) |
| 7 | Zoloto Sandbox | 5050 (`/zoloto/`) | 15-domain Google-style company (`red` / `blue` / `normal` + DRISHTI AI) | **Fully original** — 15 simulated domains (`zoloto_engine.py`) + local mentor (`drishti_ai.py`) served via Next.js (`frontend/`) |

### Security Hardening (`lab_security.py`) & Bug Fixes
All 4 custom Flask labs (`ftp_lab.py`, `redis_lab.py`, `ssh_lab.py`, `cmdinj_lab.py`) plus `pavitra_web.py` share `Netra/lab_security.py`:
- **Strict localhost binding:** All Flask apps bind to `127.0.0.1` (`debug=False`), never `0.0.0.0`.
- **Per-session CSRF + Origin / `Sec-Fetch-Site` validation:** Prevents drive-by browser exploitation (especially critical for `cmdinj_lab.py` CWE-78 and `pavitra_web.py` action APIs). Next.js fetches `/api/session` dynamically for `X-Lab-Token`.
- **DNS Rebinding protection:** `@app.before_request` rejects non-`127.0.0.1`/`localhost` `Host` headers (`403`).
- **Security headers:** Sets `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Cache-Control: no-store`, `Cross-Origin-Resource-Policy: same-origin`, and strict `Content-Security-Policy`.
- **Next.js Suite Frontend (`frontend/`):** Static export (`npm install && npm run build` -> `frontend/out/`) served on the same origin by `pavitra_web.py` across `/`, `/npath/`, `/wavetrace/`, `/netra/`, and `/zoloto/`.
- **Lab-specific bug fixes:**
  - `ftp_lab.py`: Fixed GUI port `5000 → 5001`, disabled `debug=True`, defaulted target FTP port to `2121` (container port, selectable `2121`/`21`), restricted target host to loopback (prevents SSRF), switched SSE to JSON payloads with clean `done` closure, and closed FTP sockets in `finally`.
  - `redis_lab.py`: Added live `127.0.0.1:6379` status banner, SSE streaming (`/exploit/stream`), 3-state error classification (`vulnerable`/`auth_required`/`error`), bounded `scan_iter` (`MAX_DISPLAY_KEYS=200`), type-aware key inspection (`string`/`list`/`set`/`hash`/`zset`), binary-safe UTF-8 decoding, and `client.close()` cleanup.
  - `ssh_lab.py`: Closed `paramiko.SSHClient()` in `finally` (fixes transport leak) and set `allow_agent=False, look_for_keys=False` so personal SSH keys are never leaked.
  - `netra.py`: Lists all 7 labs accurately, includes `--health`, and prompts for Zoloto role selection (`red`/`blue`/`normal`) + guided/solo choice before opening `http://127.0.0.1:5050/zoloto/`.

### Setup Commands (localhost-bound reference)
```bash
docker run -d --name netra-web    -p 127.0.0.1:3000:3000 bkimminich/juice-shop
docker run -d --name netra-sqli   -p 127.0.0.1:8081:80   vulnerables/web-dvwa
docker run -d --name netra-ftp    -p 127.0.0.1:2121:21 -p 127.0.0.1:21100-21110:21100-21110 -e PASV_ADDRESS=127.0.0.1 -e PASV_MIN_PORT=21100 -e PASV_MAX_PORT=21110 fauria/vsftpd bash -c "sed -i 's/anonymous_enable=NO/anonymous_enable=YES/' /etc/vsftpd/vsftpd.conf && (grep -q no_anon_password /etc/vsftpd/vsftpd.conf || printf '\nno_anon_password=YES\nanon_root=/var/ftp\n' >> /etc/vsftpd/vsftpd.conf) && mkdir -p /var/ftp/pub && printf 'NETRA Anonymous FTP Lab Flag: PAVITRA{anon_ftp_exposed}\n' > /var/ftp/pub/README_SECRET.txt && exec /usr/sbin/run-vsftpd.sh"
docker run -d --name netra-nosql  -p 127.0.0.1:6379:6379 redis:latest
docker run -d --name netra-ssh    -p 127.0.0.1:2222:22   rastasheep/ubuntu-sshd
```
Default SSH lab credentials for the target container: `root` / `root`. Always use `docker ps` (not `-a`) or `python3 netra.py --health` to confirm containers are genuinely `Up`.

### Remaining Gaps
- Existing containers created earlier without `127.0.0.1:` port bindings will keep their original Docker port bindings unless recreated with `-p 127.0.0.1:...`.
- No lab currently integrates with NPath or WaveTrace programmatically (see Section 7).

---

## 6. Critical Lessons From This Project's History

These aren't abstract good practices — each one caused real, time-costly confusion during development and is worth internalizing before extending this project.

1. **"I did it" is not evidence. A terminal output or generated file is.** Repeatedly in this project's history, a claimed fix (file edited, feature added, bug resolved) turned out — on actual inspection — to not have happened, or to have happened on the wrong branch, or to have been silently reverted by a later action. The fix: always ask for literal copy-pasted terminal output, not a summary of what happened.

2. **A single-host test does not verify multi-host functionality, no matter how many times you run it.** NPath's subnet-scanning feature was repeatedly "confirmed working" against `127.0.0.1` alone for an extended period before anyone actually scanned more than one host. Multi-host code paths (subnet overview tables, page breaks between hosts, aggregate counts) can only be verified by actually running against 2+ live hosts.

3. **Branch discipline matters even under time pressure.** NPath/WaveTrace feature work meant for `dev` was at least once committed directly to `wave` (WaveTrace's branch) by mistake, creating merge conflicts that risked losing real work (the SNMP port-161 entry was briefly lost this way before being recovered). Confirm your current branch (`git branch --show-current` or check the prompt) before any commit, every time.

4. **Empty files pass `git status` silently if nothing else changed around them.** The WaveTrace `protocol_intel.json` empty-file incident went unnoticed for a real stretch of working time because nothing *looked* wrong from a `git log` or `git status` perspective — the bug only surfaced when a specific capture (pure ARP traffic) produced unexpected output. When a JSON intelligence file is central to a feature's correctness, verify its actual parsed content periodically, not just its presence.

5. **Docker containers used for testing are not permanent infrastructure.** They get destroyed, rebuilt, lost to system restarts, and recreated with fresh IPs multiple times across a project's life. Any verification that depends on specific container IPs or state needs to be re-confirmed, not assumed to still hold from a previous session.

6. **Scope creep during live demos is a real risk.** During at least one live-demo-adjacent session, an unrelated topic (a different project's API key, pasted in full) was introduced mid-flow. **Any API key, token, or credential pasted into a chat or committed to a repo should be treated as compromised immediately** — revoke and regenerate, don't just "be careful" with it going forward.

---

## 7. Review Feedback and Next Steps

### Feedback Received (from project review/mentorship)
The suite was well-received overall, but the specific, actionable critique given was: **"Build more unique and novel labs."** The implicit critique here is that 2 of NETRA's 6 labs (Juice Shop, DVWA) are industry-standard training tools found on virtually every CTF/training platform — they demonstrate good taste in tool selection, but zero differentiation. The genuinely novel work in NETRA (the custom FTP/Redis/SSH/Command-Injection labs) needs to become the *larger* share of the suite's identity, not a minority alongside well-known imports.

### Strongest Direction Identified For "Novel" Labs
A concept discussed but not yet built: **labs that require using NPath or WaveTrace to progress, rather than standalone exploitation.** For example — a lab where the vulnerable port isn't disclosed up front, and the learner must run an NPath scan to discover it and read the CVE-backed explanation before the exploitation interface unlocks. Or a lab paired with a WaveTrace capture requirement — "capture this exploit's traffic and identify the plaintext credential before proceeding." This is the one class of "novel lab" that **no other platform (TryHackMe, HackTheBox, etc.) can replicate**, because it depends on Pavitra's own tools existing as prerequisites.

### Concrete Next-Steps Checklist (Priority Order)

1. **Design and build at least one "NPath/WaveTrace-gated" NETRA lab** — directly addresses the review feedback and is the single highest-leverage next step for demonstrating genuine novelty.
2. **Decide on NPath lab-port entries** — confirm whether `port_intel.json` should remain strictly standard real-world services (current choice) or add optional NETRA-aware notes for ports `3000`, `5001–5004`, `8081`.
3. **Standardize branch workflow across all three sub-projects** — `main` currently holds all three sub-projects while `dev` is behind; align or retire stale branches cleanly.

### Longer-Term Roadmap — Additional Planned Tools

- **SQLSense** — a planned suite tool wrapping `sqlmap` (not yet started), following the same pattern established by NPath.
- **WebProbe** — a planned tool wrapping `nikto` (not yet started), same wrap-and-explain pattern as NPath.
- **DRISHTI (v1 Local Implemented in `Netra/drishti_ai.py`)** — first local bilingual (**English & Hindi**) step-by-step mentor now active inside the Zoloto 15-domain cyber range (resizable dialogue box covering Why/Reason, Technique, Impact, and Q&A); future expansion aims to integrate optional LLM backends across NPath, WaveTrace, and all NETRA labs.

---

## 8. Quick Reference — Running Everything

```bash
# Build Next.js UI once (auto-built on launch if npm is available)
cd Pavitra/frontend && npm install && npm run build && cd ..

# Unified Browser Portal (Windows & Linux — http://127.0.0.1:5050)
python3 pavitra.py --web

# Unified Terminal Launcher (Windows & Linux)
python3 pavitra.py                                   # interactive menu
python3 pavitra.py --check                           # OS / binary / venv diagnostics
python3 pavitra.py npath 127.0.0.1 --report          # permission prompt + real-time NPath
python3 pavitra.py wavetrace -i lo -c 25 --report    # permission prompt + auto pkexec/sudo if needed
python3 pavitra.py netra --health                    # Docker + local port status

# Standalone NPath
cd Pavitra/NPATH
python3 npath.py scan 127.0.0.1 --report

# Standalone WaveTrace (interactive or CLI)
cd Pavitra/WaveTrace
python3 wavetrace.py

# NETRA — ensure containers are running first
docker start netra-web netra-sqli netra-ftp netra-nosql netra-ssh
cd Pavitra/Netra
python3 netra.py --health # verify containers + ports
python3 netra.py          # CLI dashboard
python3 ftp_lab.py        # 127.0.0.1:5001
python3 redis_lab.py      # 127.0.0.1:5002
python3 ssh_lab.py        # 127.0.0.1:5003
python3 cmdinj_lab.py     # 127.0.0.1:5004
```

---

*End of AGENT.md. Keep this file updated as the single source of truth for project state — update it at the end of any substantial working session, not just when convenient.*
