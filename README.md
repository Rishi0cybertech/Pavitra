<div align="center">

# 🛡️ Pavitra

**A cybersecurity suite that scans, captures, and lets you practice — built to make security learning make sense.**

[![Python](https://img.shields.io/badge/Python-3.10%2B-3776AB?style=for-the-badge&logo=python&logoColor=white)](https://python.org)
[![License](https://img.shields.io/badge/License-MIT-00C853?style=for-the-badge)](LICENSE)
[![Tools](https://img.shields.io/badge/Tools-3-8E24AA?style=for-the-badge)]()
[![Status](https://img.shields.io/badge/Status-Active%20Development-FFD600?style=for-the-badge)]()

</div>

---

## 🎯 The Idea

Professional security tools — NMAP, Wireshark — are powerful and genuinely difficult to learn from. Their output assumes you already know what you're looking at. Pavitra exists to close that gap: scan your network, understand your traffic, and practice real attacks — all explained in plain language, with the mechanism behind every finding, not just the finding itself.

```
Scan it  →  NPath
Understand it  →  WaveTrace
Practice it  →  NETRA
```

Each tool works standalone. Together, they close a loop most security learning never closes: find a vulnerability class in NETRA, then independently confirm the same finding by scanning with NPath or capturing its traffic with WaveTrace.

---

## 🔍 NPath — Network Scan Intelligence

Wraps NMAP and turns raw port-scan output into a professional report — what's open, why it matters, who exploits it, and exactly how to fix it. 19-port intelligence database, real CVE references, risk scoring from A to F, verified multi-host subnet scanning.

```bash
python3 npath.py scan 192.168.1.0/24 --report
```

**[→ Full NPath documentation](NPATH/README.md)**

---

## 🌊 WaveTrace — Network Packet Analyzer

Captures live traffic via TShark and explains what it means, not just what it is. Protocol-level intelligence for DNS, TLS, TCP, HTTP, Telnet, FTP, UDP, ICMP, NTP, and ARP — each with real-world abuse examples and red flags to watch for. Session-level risk scoring on every capture.

```bash
sudo venv/bin/python3 wavetrace.py
```

**[→ Full WaveTrace documentation](WaveTrace/README.md)**

---

## 🎯 NETRA & Zoloto Enterprise Cyber Range

Seven isolated, localhost-only environments for hands-on cybersecurity learning — from OWASP Top 10 containers and custom live-streamed labs to **Zoloto Sandbox**, a Google-style simulated company spanning **15 enterprise domains** (`zoloto.com`, `mail.zoloto.com`, `drive.zoloto.com`, `cloud.zoloto.com`, `accounts.zoloto.com`, `pay.zoloto.com`, `admin.zoloto.com`, `vault.zoloto.com`, etc.).

- **Role Gate:** Choose **Red Team** (manual attacks), **Blue Team** (defend against automated Red Team attacks), or **Normal User** (both Red and Blue automated live for student observation).
- **DRISHTI AI Mentor:** Resizable step-by-step local dialogue panel (English & Hindi) explaining **Why/Reason**, **Technique**, and **Impact**.

```bash
python3 netra.py
```

**[→ Full NETRA documentation](Netra/README.md)**

---

## 🌐 Browser Suite (Next.js) & Cross-Platform Quick Start (Windows & Linux)

Run every tool from the Next.js Browser Control Center at **`http://127.0.0.1:5050`** or directly from your terminal with built-in permission prompts and real-time output:

```bash
git clone https://github.com/Rishi0cybertech/Pavitra.git
cd Pavitra

# Option 1: Single unified Python environment (Linux / macOS)
python3 -m venv venv && source venv/bin/activate
pip install -r requirements.txt

# Option 1: Single unified Python environment (Windows PowerShell)
python -m venv venv; .\venv\Scripts\Activate.ps1
pip install -r requirements.txt

# Build the Next.js frontend (Node.js 18+ & npm; also auto-built by pavitra.py --web if missing)
cd frontend && npm install && npm run build && cd ..

# Launch the Browser Control Center (http://127.0.0.1:5050)
python pavitra.py --web

# Or use the unified terminal launcher / one-liners directly:
python pavitra.py                                      # Interactive menu
python pavitra.py npath 127.0.0.1 --report             # NPath from terminal
python pavitra.py wavetrace -i lo -c 25 --report       # WaveTrace (auto-requests OS permission if needed)
python pavitra.py netra --health                       # NETRA 7-lab health check
```

<details>
<summary><b>Or set up each tool in its own isolated virtual environment</b></summary>

```bash
# Linux / macOS
cd NPATH && python3 -m venv venv && source venv/bin/activate && pip install -r requirements.txt
cd ../WaveTrace && python3 -m venv venv && source venv/bin/activate && pip install -r requirements.txt
cd ../Netra && python3 -m venv venv && source venv/bin/activate && pip install -r requirements.txt

# Windows PowerShell
cd NPATH; python -m venv venv; .\venv\Scripts\Activate.ps1; pip install -r requirements.txt
cd ..\WaveTrace; python -m venv venv; .\venv\Scripts\Activate.ps1; pip install -r requirements.txt
cd ..\Netra; python -m venv venv; .\venv\Scripts\Activate.ps1; pip install -r requirements.txt
```

- **System tools:** Install `node` (18+) + `npm` for the Next.js frontend, plus `nmap`, `tshark` (Wireshark CLI + Npcap on Windows), and `docker` for NETRA containers.

</details>

---

## 🧩 How They Connect

A single walkthrough across all tools:

1. **NETRA & Zoloto** — practice exploiting an exposed service or step inside the 15-domain Zoloto company as Red, Blue, or Normal User guided by **DRISHTI AI**
2. **NPath** — scan the host, watch risky open ports get flagged CRITICAL with the exact CVE and remediation steps
3. **WaveTrace** — capture live network traffic, see cleartext credentials or probes cross the wire in real time

Same vulnerability, three angles: exploit it, detect it, watch it happen on the wire.

---

## 📁 Repository Structure

```
Pavitra/
├── frontend/            # Next.js (App Router + TypeScript) suite UI + Zoloto & DRISHTI AI
├── pavitra.py           # Unified cross-platform CLI & Browser launcher
├── pavitra_web.py       # Localhost Flask API + static Next.js host (http://127.0.0.1:5050)
├── pavitra_platform.py  # Windows & Linux binary/venv/privilege discovery
├── requirements.txt     # Unified Python dependencies for cross-platform install
├── NPATH/               # Network scanner + PDF intelligence reports
├── WaveTrace/           # Live packet capture + protocol intelligence
├── Netra/               # Virtual attack labs (7 environments), Zoloto engine, DRISHTI mentor
└── README.md            # This file
```

---

## ⚠️ Legal Disclaimer

Every tool in Pavitra is built for authorized use only — your own systems, your own networks, or explicit written permission. NETRA's labs run isolated on `localhost` and are never reachable externally. Unauthorized scanning, capture, or exploitation is illegal under the IT Act 2000 (India) and equivalent legislation elsewhere. These tools teach; they don't grant permission.

---

## 🤝 Contributing

Each sub-project accepts contributions independently — see the individual READMEs for how to add ports, protocols, or labs.

---

<div align="center">

**Founder & Developer: Rishi Gauttam — B.Tech Cybersecurity Student (2nd Year)**  
**Built by a student, for students.**

⭐ Star this repo if any part of Pavitra helped you understand something you were stuck on.

</div>
