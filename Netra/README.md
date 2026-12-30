<div align="center">

# 🎯 NETRA — Virtual Attack Labs

**Practice real exploits. Isolated environments. Zero risk to real systems.**

[![Python](https://img.shields.io/badge/Python-3.10%2B-3776AB?style=for-the-badge&logo=python&logoColor=white)](https://python.org)
[![Docker](https://img.shields.io/badge/Docker-Isolated-2496ED?style=for-the-badge&logo=docker&logoColor=white)]()
[![Labs](https://img.shields.io/badge/Labs-7-D946EF?style=for-the-badge)]()
[![Status](https://img.shields.io/badge/Status-Active-00E676?style=for-the-badge)]()

*Part of the Pavitra Security Suite*

</div>

---

## 🤔 What Is NETRA?

NETRA is a set of isolated, deliberately vulnerable environments for hands-on cybersecurity practice. Every lab runs on `localhost` or in its own Docker container — fully cut off from external networks — so mistakes cost nothing and experimentation is safe.

This isn't a slide deck about vulnerabilities. You perform the actual attack, defend against real-time simulated threats in the Zoloto Enterprise Cyber Range, and understand *why* every misconfiguration matters.

---

## 🧪 The Labs

<table>
<tr><th>#</th><th>Lab</th><th>Category</th><th>Access</th><th>Origin</th></tr>
<tr><td>1</td><td><b>Juice Shop</b></td><td>OWASP Top 10 — modern web app vulns</td><td><code>:3000</code></td><td>Industry-standard image</td></tr>
<tr><td>2</td><td><b>DVWA</b></td><td>Classic SQLi / XSS / Command Injection</td><td><code>:8081</code></td><td>Industry-standard image</td></tr>
<tr><td>3</td><td><b>Anonymous FTP</b></td><td>Unauthenticated file access</td><td><code>:5001</code></td><td>Custom-built NETRA GUI</td></tr>
<tr><td>4</td><td><b>Open Redis</b></td><td>Unauthenticated database access</td><td><code>:5002</code></td><td>Custom-built NETRA GUI</td></tr>
<tr><td>5</td><td><b>SSH Brute Force</b></td><td>Weak credential exploitation</td><td><code>:5003</code></td><td>Custom-built, live SSE streaming</td></tr>
<tr><td>6</td><td><b>Command Injection</b></td><td>Unsanitized shell input (CWE-78)</td><td><code>:5004</code></td><td>Fully original vulnerable app</td></tr>
<tr><td>7</td><td><b>Zoloto Sandbox</b></td><td>15-domain Google-style company (Red / Blue / Normal User + DRISHTI AI)</td><td><code>:5050/zoloto/</code></td><td>Full simulated enterprise cyber range built for Pavitra</td></tr>
</table>

**Honest attribution:** Labs 1–2 run proven, industry-standard vulnerable images used across the security training world — nothing about the vulnerabilities themselves was built here. Labs 3–5 wrap real protocol servers with custom NETRA interfaces, Lab 6 is an original vulnerable Flask app, and Lab 7 (**Zoloto Sandbox**) is an original 15-domain simulated Google-scale enterprise with Red Team, Blue Team, automated Red vs. Blue student mode, and the local resizable **DRISHTI AI** mentor.

---

## ⚡ Quick Start

```bash
git clone https://github.com/Rishi0cybertech/Pavitra.git
cd Pavitra/Netra

python3 -m venv venv
source venv/bin/activate
pip install flask redis paramiko rich

# Start every lab's container (bound strictly to localhost)
docker run -d --name netra-web    -p 127.0.0.1:3000:3000 bkimminich/juice-shop
docker run -d --name netra-sqli   -p 127.0.0.1:8081:80   vulnerables/web-dvwa
docker run -d --name netra-ftp    -p 127.0.0.1:2121:21 -p 127.0.0.1:21100-21110:21100-21110 -e PASV_ADDRESS=127.0.0.1 -e PASV_MIN_PORT=21100 -e PASV_MAX_PORT=21110 fauria/vsftpd bash -c "sed -i 's/anonymous_enable=NO/anonymous_enable=YES/' /etc/vsftpd/vsftpd.conf && (grep -q no_anon_password /etc/vsftpd/vsftpd.conf || printf '\nno_anon_password=YES\nanon_root=/var/ftp\n' >> /etc/vsftpd/vsftpd.conf) && mkdir -p /var/ftp/pub && printf 'NETRA Anonymous FTP Lab Flag: PAVITRA{anon_ftp_exposed}\n' > /var/ftp/pub/README_SECRET.txt && exec /usr/sbin/run-vsftpd.sh"
docker run -d --name netra-nosql  -p 127.0.0.1:6379:6379 redis:latest
docker run -d --name netra-ssh    -p 127.0.0.1:2222:22   rastasheep/ubuntu-sshd

# Check container/lab health or launch the CLI dashboard
python3 netra.py --health
python3 netra.py
```

The launcher shows every lab, its category, difficulty, and opens the right one in your browser — no memorizing ports.

---

## 🖥️ Custom Labs — Live, Streaming Output

Labs 3–6 don't just click a button and wait. They stream real command output to the browser in real time via **Server-Sent Events (SSE)** — you watch the exploit happen line by line, like a live terminal, not a static result dump.

```bash
# Each runs as its own server — separate terminals
python3 ftp_lab.py     # :5001
python3 redis_lab.py   # :5002
python3 ssh_lab.py     # :5003
python3 cmdinj_lab.py  # :5004
```

---

## 📁 Structure

```
Netra/
├── netra.py          # CLI dashboard — lists and launches every lab (incl. Zoloto role prompt)
├── zoloto_engine.py  # 15-domain Zoloto company sandbox (Red / Blue / Normal Student automation)
├── drishti_ai.py     # Local bilingual (EN/HI) AI step mentor for Zoloto learners
├── lab_security.py   # Shared localhost/CSRF/DNS-rebinding/SSRF guard
├── ftp_lab.py        # Anonymous FTP exploit, live streamed
├── redis_lab.py      # Unauthenticated Redis exploit, live streamed
├── ssh_lab.py        # SSH weak-credential brute force, live streamed
├── cmdinj_lab.py     # Original command injection app, live streamed
├── venv/
└── README.md
```

---

## ⚠️ Legal & Safety

Every service in every lab is bound to `localhost` only — none are reachable from any external network. Built strictly for personal, authorized, educational practice. The command injection lab in particular is deliberately unsafe code; never deploy it, or any lab here, on a network beyond your own machine.

---

## 🤝 Part of Pavitra

NETRA connects directly to the rest of the suite — a vulnerability practiced here can be independently confirmed by **NPath** (port scanning) and **WaveTrace** (live traffic capture), closing the loop between manual exploitation, automated detection, and network observation.

</div>
