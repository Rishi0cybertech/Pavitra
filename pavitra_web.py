#!/usr/bin/env python3
"""
Pavitra Web Portal — Cross-platform (Windows & Linux) localhost browser suite
providing real-time terminal execution with explicit permission prompts for
NPath, WaveTrace, and all 6 NETRA labs.
"""

import atexit
from pathlib import Path
import json
import os
import re
import socket
import subprocess
import sys
import threading
import time
from flask import Flask, Response, abort, jsonify, render_template_string, request, send_from_directory

ROOT_DIR = Path(__file__).resolve().parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from Netra.drishti_ai import answer_question, get_step_guidance
from Netra.lab_security import LOCAL_BIND_HOST, configure_lab_security, verify_lab_request
from Netra.netra import LABS as NETRA_LABS, collect_health
from Netra.zoloto_engine import DOMAIN_MAP, ZOLOTO_SANDBOX
from pavitra_platform import (
    build_wavetrace_command,
    find_binary,
    find_tool_python,
    is_windows,
    system_diagnostics,
    validate_target,
)

WEB_PORT = 5050
FRONTEND_OUT = ROOT_DIR / "frontend" / "out"
NPATH_REPORTS_DIR = ROOT_DIR / "NPATH" / "reports"
WAVETRACE_REPORTS_DIR = ROOT_DIR / "WaveTrace" / "reports"

ANSI_RE = re.compile(r"\x1b\[[0-9;?]*[A-Za-z]")
SAFE_REPORT_RE = re.compile(r"^(?:npath|wavetrace)_report_[0-9_]+\.pdf$")

LAB_SCRIPTS = {
    "ftp": {"script": "ftp_lab.py", "port": 5001, "name": "Anonymous FTP", "container": "netra-ftp"},
    "redis": {"script": "redis_lab.py", "port": 5002, "name": "Open Redis", "container": "netra-nosql"},
    "ssh": {"script": "ssh_lab.py", "port": 5003, "name": "SSH Brute Force", "container": "netra-ssh"},
    "cmdinj": {"script": "cmdinj_lab.py", "port": 5004, "name": "Command Injection", "container": None},
}

ALLOWED_CONTAINERS = {
    "netra-web",
    "netra-sqli",
    "netra-ftp",
    "netra-nosql",
    "netra-ssh",
}

MANAGED_PROCS: dict[str, subprocess.Popen] = {}
MANAGED_LOCK = threading.Lock()

app = Flask(__name__)
LAB_TOKEN = configure_lab_security(app, WEB_PORT)


def _cleanup_managed_procs():
    with MANAGED_LOCK:
        for proc in MANAGED_PROCS.values():
            if proc.poll() is None:
                try:
                    proc.terminate()
                    proc.wait(timeout=3)
                except Exception:
                    try:
                        proc.kill()
                    except Exception:
                        pass
        MANAGED_PROCS.clear()


atexit.register(_cleanup_managed_procs)


def _strip_ansi(line: str) -> str:
    return ANSI_RE.sub("", line).rstrip("\r\n")


def _list_wavetrace_interfaces() -> list[str]:
    wt_py = find_tool_python("WaveTrace")
    wt_script = str(ROOT_DIR / "WaveTrace" / "wavetrace.py")
    try:
        res = subprocess.run(
            [wt_py, wt_script, "--list-interfaces"],
            cwd=str(ROOT_DIR / "WaveTrace"),
            capture_output=True,
            text=True,
            timeout=8,
        )
        if res.returncode == 0 and res.stdout.strip():
            data = json.loads(res.stdout.strip())
            if isinstance(data, list):
                return [str(x) for x in data]
    except Exception:
        pass
    return []


def _is_port_open(port: int) -> bool:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.settimeout(0.35)
        return sock.connect_ex(("127.0.0.1", port)) == 0


def _list_reports() -> list[dict]:
    reports = []
    for tool, folder in (("npath", NPATH_REPORTS_DIR), ("wavetrace", WAVETRACE_REPORTS_DIR)):
        if not folder.exists():
            continue
        for p in folder.glob("*.pdf"):
            if SAFE_REPORT_RE.match(p.name):
                stat = p.stat()
                reports.append({
                    "tool": tool,
                    "filename": p.name,
                    "size_kb": round(stat.st_size / 1024, 1),
                    "mtime": int(stat.st_mtime),
                    "url": f"/api/reports/{tool}/{p.name}",
                })
    reports.sort(key=lambda r: r["mtime"], reverse=True)
    return reports[:30]


def _sse_event(payload: dict) -> str:
    return f"data: {json.dumps(payload)}\n\n"


def _stream_subprocess(cmd: list[str], cwd: Path, tool: str, report_dir: Path):
    """Run a validated subprocess with shell=False and stream lines over SSE."""
    env = os.environ.copy()
    env["PYTHONUNBUFFERED"] = "1"
    env["PYTHONIOENCODING"] = "utf-8"

    proc = None
    try:
        proc = subprocess.Popen(
            cmd,
            cwd=str(cwd),
            stdin=subprocess.DEVNULL,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            encoding="utf-8",
            errors="replace",
            bufsize=1,
            env=env,
        )

        yield _sse_event({"type": "info", "text": f"[permission-granted] Executing: {' '.join(cmd)}"})

        if proc.stdout is not None:
            for raw_line in proc.stdout:
                clean = _strip_ansi(raw_line)
                if clean:
                    yield _sse_event({"type": "line", "text": clean})
                    if "Report saved:" in clean:
                        saved_raw = clean.split("Report saved:", 1)[1].strip()
                        fname = Path(saved_raw).name
                        if SAFE_REPORT_RE.match(fname) and (report_dir / fname).exists():
                            yield _sse_event({
                                "type": "report",
                                "filename": fname,
                                "report_url": f"/api/reports/{tool}/{fname}",
                                "text": f"[+] Download ready: {fname}",
                            })

        rc = proc.wait(timeout=10)
        yield _sse_event({"type": "done", "exit_code": rc, "text": f"[*] Process exited with code {rc}."})
    except GeneratorExit:
        if proc is not None and proc.poll() is None:
            proc.terminate()
    except Exception as exc:
        yield _sse_event({"type": "error", "text": f"[!] Execution error: {exc}"})
        yield _sse_event({"type": "done", "exit_code": 1, "text": "[*] Stream ended with error."})
    finally:
        if proc is not None and proc.poll() is None:
            try:
                proc.terminate()
                proc.wait(timeout=2)
            except Exception:
                try:
                    proc.kill()
                except Exception:
                    pass


HTML_PORTAL = """<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Pavitra Control Center — Security Learning Suite</title>
<style>
  :root {
    --bg: #080d1a;
    --panel: #10192e;
    --panel-alt: #16223d;
    --border: #25355a;
    --accent: #38bdf8;
    --accent2: #a855f7;
    --green: #34d399;
    --amber: #fbbf24;
    --red: #f87171;
    --text: #e2e8f0;
    --muted: #94a3b8;
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    background: var(--bg);
    color: var(--text);
    font-family: ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
    line-height: 1.5;
  }
  .wrap { max-width: 1120px; margin: 0 auto; padding: 24px 18px 48px; }
  header {
    display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center;
    gap: 16px; border-bottom: 1px solid var(--border); padding-bottom: 18px; margin-bottom: 20px;
  }
  .brand h1 { margin: 0; font-size: 24px; color: var(--accent); letter-spacing: 0.4px; }
  .brand p { margin: 4px 0 0; font-size: 13px; color: var(--muted); }
  .badges { display: flex; flex-wrap: wrap; gap: 8px; }
  .badge {
    background: var(--panel); border: 1px solid var(--border); border-radius: 999px;
    padding: 5px 12px; font-size: 12px; color: var(--text);
  }
  .badge.ok { border-color: #065f46; color: var(--green); }
  .badge.warn { border-color: #92400e; color: var(--amber); }
  .tabs { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 20px; }
  .tab-btn {
    background: var(--panel); color: var(--muted); border: 1px solid var(--border);
    padding: 10px 18px; border-radius: 8px; cursor: pointer; font-weight: 600; font-size: 14px;
  }
  .tab-btn.active { background: var(--panel-alt); color: var(--accent); border-color: var(--accent); }
  .tab-panel { display: none; }
  .tab-panel.active { display: block; }
  .card {
    background: var(--panel); border: 1px solid var(--border); border-radius: 10px;
    padding: 20px; margin-bottom: 18px;
  }
  .card h2 { margin: 0 0 8px; font-size: 18px; color: #f8fafc; }
  .sub { color: var(--muted); font-size: 13px; margin: 0 0 16px; }
  .row { display: flex; flex-wrap: wrap; gap: 12px; align-items: flex-end; }
  .field { flex: 1 1 220px; }
  label { display: block; font-size: 12px; color: var(--muted); margin-bottom: 6px; font-weight: 600; }
  input[type="text"], input[type="number"], select {
    width: 100%; padding: 10px 12px; background: #070b15; color: var(--text);
    border: 1px solid var(--border); border-radius: 6px; font-family: monospace; font-size: 14px;
  }
  .chk { display: flex; align-items: center; gap: 8px; padding: 10px 0; font-size: 13px; }
  button.primary {
    background: var(--accent); color: #061224; border: none; padding: 10px 18px;
    border-radius: 6px; font-weight: 700; cursor: pointer; font-size: 14px;
  }
  button.primary:disabled { opacity: 0.5; cursor: not-allowed; }
  button.secondary {
    background: var(--panel-alt); color: var(--text); border: 1px solid var(--border);
    padding: 8px 14px; border-radius: 6px; font-weight: 600; cursor: pointer; font-size: 13px;
  }
  button.danger {
    background: #3f151b; color: var(--red); border: 1px solid #7f1d1d;
    padding: 8px 14px; border-radius: 6px; font-weight: 600; cursor: pointer; font-size: 13px;
  }
  pre.term {
    background: #03060d; border: 1px solid var(--border); border-radius: 8px;
    padding: 14px; height: 340px; overflow-y: auto; margin: 14px 0 0;
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 13px; color: var(--green); white-space: pre-wrap; word-break: break-word;
  }
  .report-banner {
    display: none; margin-top: 12px; padding: 12px 14px; border-radius: 8px;
    background: #062b22; border: 1px solid #059669; align-items: center; justify-content: space-between;
  }
  .report-banner.show { display: flex; flex-wrap: wrap; gap: 10px; }
  .report-banner a, .link-btn {
    background: var(--green); color: #042018; text-decoration: none; padding: 7px 14px;
    border-radius: 6px; font-weight: 700; font-size: 13px; display: inline-block;
  }
  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 14px; }
  .lab-card {
    background: var(--panel-alt); border: 1px solid var(--border); border-radius: 8px; padding: 16px;
  }
  .lab-card h3 { margin: 0 0 6px; font-size: 16px; display: flex; justify-content: space-between; align-items: center; }
  .pill { font-size: 11px; padding: 2px 8px; border-radius: 999px; border: 1px solid var(--border); }
  .pill.up { color: var(--green); border-color: #065f46; }
  .pill.down { color: var(--red); border-color: #7f1d1d; }
  .lab-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
  .modal-backdrop {
    display: none; position: fixed; inset: 0; background: rgba(2, 6, 17, 0.78);
    align-items: center; justify-content: center; z-index: 999; padding: 16px;
  }
  .modal-backdrop.open { display: flex; }
  .modal {
    background: var(--panel); border: 1px solid var(--accent); border-radius: 10px;
    max-width: 520px; width: 100%; padding: 22px; box-shadow: 0 16px 40px rgba(0,0,0,0.5);
  }
  .modal h3 { margin: 0 0 8px; color: var(--amber); }
  .cmd-box {
    background: #040812; border: 1px solid var(--border); border-radius: 6px;
    padding: 10px 12px; font-family: monospace; font-size: 13px; color: var(--accent);
    margin: 12px 0; word-break: break-all;
  }
  .modal-actions { display: flex; justify-content: flex-end; gap: 10px; margin-top: 16px; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th, td { text-align: left; padding: 10px; border-bottom: 1px solid var(--border); }
  th { color: var(--muted); font-size: 12px; text-transform: uppercase; }
</style>
</head>
<body>
<div class="wrap">
  <header>
    <div class="brand">
      <h1>🛡️ Pavitra Browser Suite</h1>
      <p>Cross-Platform Security Learning Portal (Windows &amp; Linux · Bound strictly to 127.0.0.1:5050)</p>
    </div>
    <div class="badges" id="sysBadges">
      <span class="badge">Loading system checks...</span>
    </div>
  </header>

  <nav class="tabs">
    <button class="tab-btn active" onclick="switchTab('npath', this)">🔍 NPath Scanner</button>
    <button class="tab-btn" onclick="switchTab('wavetrace', this)">🌊 WaveTrace Capture</button>
    <button class="tab-btn" onclick="switchTab('netra', this)">🎯 NETRA Attack Labs</button>
    <button class="tab-btn" onclick="switchTab('reports', this)">📄 Reports &amp; System</button>
  </nav>

  <!-- NPath Tab -->
  <section id="tab-npath" class="tab-panel active">
    <div class="card">
      <h2>NPath — Network Scan Intelligence</h2>
      <p class="sub">Runs <code>nmap -sV --open</code> locally with real-time streaming output, risk grading (A–F), and PDF report export.</p>
      <div class="row">
        <div class="field">
          <label for="npathTarget">Target IP, Hostname, or CIDR Subnet</label>
          <input type="text" id="npathTarget" value="127.0.0.1" placeholder="127.0.0.1 or 192.168.1.0/24">
        </div>
        <div class="chk">
          <input type="checkbox" id="npathReport" checked>
          <label for="npathReport" style="margin:0;">Generate PDF Report</label>
        </div>
        <button class="primary" id="npathRunBtn" onclick="requestNPath()">Run NPath Scan</button>
      </div>
      <div class="report-banner" id="npathReportBanner">
        <span id="npathReportLabel">PDF Report Ready</span>
        <a id="npathReportLink" href="#" target="_blank" rel="noopener">Download PDF</a>
      </div>
      <pre class="term" id="npathTerm">Ready. Enter a target and click 'Run NPath Scan'.</pre>
    </div>
  </section>

  <!-- WaveTrace Tab -->
  <section id="tab-wavetrace" class="tab-panel">
    <div class="card">
      <h2>WaveTrace — Live Packet Analyzer</h2>
      <p class="sub">Captures live packets via TShark, detects suspicious ports/cleartext protocols, and computes session risk.</p>
      <div class="row">
        <div class="field">
          <label for="wtInterface">Network Interface</label>
          <select id="wtInterface"></select>
        </div>
        <div class="field" style="flex: 0 1 160px;">
          <label for="wtCount">Packet Count (1–10000)</label>
          <input type="number" id="wtCount" value="25" min="1" max="10000">
        </div>
        <div class="chk">
          <input type="checkbox" id="wtReport" checked>
          <label for="wtReport" style="margin:0;">Generate PDF Report</label>
        </div>
        <button class="secondary" onclick="loadInterfaces()">Refresh Interfaces</button>
        <button class="primary" id="wtRunBtn" onclick="requestWaveTrace()">Start Capture</button>
      </div>
      <div class="report-banner" id="wtReportBanner">
        <span id="wtReportLabel">PDF Report Ready</span>
        <a id="wtReportLink" href="#" target="_blank" rel="noopener">Download PDF</a>
      </div>
      <pre class="term" id="wtTerm">Ready. Select an interface and click 'Start Capture'.</pre>
    </div>
  </section>

  <!-- NETRA Tab -->
  <section id="tab-netra" class="tab-panel">
    <div class="card">
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:14px;">
        <div>
          <h2 style="margin:0;">NETRA — Virtual Attack Labs (6 Environments)</h2>
          <p class="sub" style="margin:4px 0 0;">Start custom Flask lab servers or Docker containers directly on <code>127.0.0.1</code>.</p>
        </div>
        <button class="secondary" onclick="loadNetra()">↻ Refresh Status</button>
      </div>
      <div class="grid" id="netraGrid"></div>
    </div>
  </section>

  <!-- Reports & System Tab -->
  <section id="tab-reports" class="tab-panel">
    <div class="card">
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
        <h2>Generated PDF Reports</h2>
        <button class="secondary" onclick="loadReports()">↻ Refresh</button>
      </div>
      <table>
        <thead><tr><th>Tool</th><th>File</th><th>Size</th><th>Action</th></tr></thead>
        <tbody id="reportsBody"><tr><td colspan="4">Loading...</td></tr></tbody>
      </table>
    </div>
    <div class="card">
      <h2>Cross-Platform Environment Diagnostics</h2>
      <pre class="term" id="sysDiag" style="height:200px; color:#93c5fd;">Loading...</pre>
    </div>
  </section>
</div>

<!-- Terminal Execution Permission Modal -->
<div class="modal-backdrop" id="permModal">
  <div class="modal">
    <h3>⚠️ Terminal Execution Permission Request</h3>
    <p id="permDesc" style="margin:0; font-size:14px;"></p>
    <div class="cmd-box" id="permCmd"></div>
    <p id="permNote" style="margin:0; font-size:12px; color:var(--muted);"></p>
    <div class="modal-actions">
      <button class="secondary" onclick="closePerm(false)">Deny</button>
      <button class="primary" onclick="closePerm(true)">Allow &amp; Run in Terminal</button>
    </div>
  </div>
</div>

<script>
const LAB_TOKEN = {{ lab_token | tojson }};
let permCallback = null;
let npathSource = null;
let wtSource = null;

function switchTab(id, btn) {
  document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  document.getElementById('tab-' + id).classList.add('active');
  btn.classList.add('active');
  if (id === 'netra') loadNetra();
  if (id === 'reports') { loadReports(); loadSystem(); }
}

function askPermission(desc, cmdPreview, note, onAllow) {
  document.getElementById('permDesc').textContent = desc;
  document.getElementById('permCmd').textContent = cmdPreview;
  document.getElementById('permNote').textContent = note;
  permCallback = onAllow;
  document.getElementById('permModal').classList.add('open');
}

function closePerm(allowed) {
  document.getElementById('permModal').classList.remove('open');
  const cb = permCallback;
  permCallback = null;
  if (allowed && cb) cb();
}

async function loadSystem() {
  const res = await fetch('/api/system');
  const data = await res.json();
  const badges = document.getElementById('sysBadges');
  badges.innerHTML = '';
  const items = [
    { label: 'OS: ' + data.os, ok: true },
    { label: data.binaries.nmap ? 'nmap ✔' : 'nmap missing', ok: !!data.binaries.nmap },
    { label: data.binaries.tshark ? 'tshark ✔' : 'tshark missing', ok: !!data.binaries.tshark },
    { label: data.binaries.docker ? 'docker ✔' : 'docker missing', ok: !!data.binaries.docker },
    { label: data.capture_ready_unprivileged ? 'Capture Ready ✔' : 'Capture Elevation Prompt', ok: data.capture_ready_unprivileged }
  ];
  items.forEach(item => {
    const s = document.createElement('span');
    s.className = 'badge ' + (item.ok ? 'ok' : 'warn');
    s.textContent = item.label;
    badges.appendChild(s);
  });
  document.getElementById('sysDiag').textContent = JSON.stringify(data, null, 2);
}

async function loadInterfaces() {
  const sel = document.getElementById('wtInterface');
  sel.innerHTML = '<option>Loading...</option>';
  const res = await fetch('/api/wavetrace/interfaces');
  const data = await res.json();
  sel.innerHTML = '';
  (data.interfaces || []).forEach(iface => {
    const opt = document.createElement('option');
    opt.value = iface;
    opt.textContent = iface;
    sel.appendChild(opt);
  });
}

function requestNPath() {
  const target = document.getElementById('npathTarget').value.trim();
  const report = document.getElementById('npathReport').checked;
  if (!target) { alert('Enter a target IP, hostname, or CIDR subnet.'); return; }
  const cmd = `python npath.py scan ${target}${report ? ' --report' : ''}`;
  askPermission(
    'Allow Pavitra Browser Suite to access your local terminal and run an NPath scan?',
    cmd,
    'Real-time scan output will stream directly below.',
    () => runNPathStream(target, report)
  );
}

function runNPathStream(target, report) {
  const term = document.getElementById('npathTerm');
  const btn = document.getElementById('npathRunBtn');
  const banner = document.getElementById('npathReportBanner');
  banner.classList.remove('show');
  term.textContent = '';
  btn.disabled = true;
  if (npathSource) npathSource.close();

  const params = new URLSearchParams({
    target: target,
    report: report ? '1' : '0',
    permission: 'allow',
    token: LAB_TOKEN
  });
  npathSource = new EventSource('/api/npath/stream?' + params.toString());
  npathSource.onmessage = function(ev) {
    const msg = JSON.parse(ev.data);
    if (msg.text) {
      term.textContent += msg.text + '\\n';
      term.scrollTop = term.scrollHeight;
    }
    if (msg.type === 'report' && msg.report_url) {
      document.getElementById('npathReportLabel').textContent = 'Saved: ' + msg.filename;
      document.getElementById('npathReportLink').href = msg.report_url;
      banner.classList.add('show');
      loadReports();
    }
    if (msg.type === 'done') {
      npathSource.close();
      npathSource = null;
      btn.disabled = false;
    }
  };
  npathSource.onerror = function() {
    term.textContent += '\\n[!] Stream closed or permission rejected.\\n';
    if (npathSource) npathSource.close();
    npathSource = null;
    btn.disabled = false;
  };
}

function requestWaveTrace() {
  const iface = document.getElementById('wtInterface').value;
  const count = parseInt(document.getElementById('wtCount').value, 10);
  const report = document.getElementById('wtReport').checked;
  if (!iface) { alert('Select a network interface.'); return; }
  if (!count || count < 1 || count > 10000) { alert('Packet count must be between 1 and 10000.'); return; }
  const cmd = `python wavetrace.py --interface ${iface} --count ${count}${report ? ' --report' : ' --no-report'}`;
  askPermission(
    'Allow Pavitra Browser Suite to access your local terminal and capture live packets via TShark?',
    cmd,
    'On Linux without dumpcap capabilities, your OS may show a graphical permission prompt (pkexec).',
    () => runWaveTraceStream(iface, count, report)
  );
}

function runWaveTraceStream(iface, count, report) {
  const term = document.getElementById('wtTerm');
  const btn = document.getElementById('wtRunBtn');
  const banner = document.getElementById('wtReportBanner');
  banner.classList.remove('show');
  term.textContent = '';
  btn.disabled = true;
  if (wtSource) wtSource.close();

  const params = new URLSearchParams({
    interface: iface,
    count: String(count),
    report: report ? '1' : '0',
    permission: 'allow',
    token: LAB_TOKEN
  });
  wtSource = new EventSource('/api/wavetrace/stream?' + params.toString());
  wtSource.onmessage = function(ev) {
    const msg = JSON.parse(ev.data);
    if (msg.text) {
      term.textContent += msg.text + '\\n';
      term.scrollTop = term.scrollHeight;
    }
    if (msg.type === 'report' && msg.report_url) {
      document.getElementById('wtReportLabel').textContent = 'Saved: ' + msg.filename;
      document.getElementById('wtReportLink').href = msg.report_url;
      banner.classList.add('show');
      loadReports();
    }
    if (msg.type === 'done') {
      wtSource.close();
      wtSource = null;
      btn.disabled = false;
    }
  };
  wtSource.onerror = function() {
    term.textContent += '\\n[!] Stream closed or permission rejected.\\n';
    if (wtSource) wtSource.close();
    wtSource = null;
    btn.disabled = false;
  };
}

async function loadNetra() {
  const res = await fetch('/api/netra/status');
  const data = await res.json();
  const grid = document.getElementById('netraGrid');
  grid.innerHTML = '';
  (data.labs || []).forEach(item => {
    const card = document.createElement('div');
    card.className = 'lab-card';

    const title = document.createElement('h3');
    const nameSpan = document.createElement('span');
    nameSpan.textContent = item.name;
    const pill = document.createElement('span');
    const ready = item.web_up && (item.svc_up === null || item.svc_up);
    if (ready) {
      pill.className = 'pill up';
      pill.textContent = 'READY';
    } else if (item.web_up && item.svc_up === false) {
      pill.className = 'pill down';
      pill.textContent = 'GUI UP · SVC STOPPED';
    } else if (item.svc_up) {
      pill.className = 'pill down';
      pill.textContent = 'SVC UP · GUI STOPPED';
    } else {
      pill.className = 'pill down';
      pill.textContent = 'STOPPED';
    }
    title.appendChild(nameSpan);
    title.appendChild(pill);

    const meta = document.createElement('div');
    meta.style.fontSize = '12px';
    meta.style.color = '#94a3b8';
    const svcInfo = item.service_port ? ` · Target :${item.service_port} (${item.container})` : '';
    meta.textContent = item.category + ' · ' + item.url + svcInfo;

    const actions = document.createElement('div');
    actions.className = 'lab-actions';

    if (item.web_up) {
      const openLink = document.createElement('a');
      openLink.className = 'link-btn';
      openLink.href = item.url;
      openLink.target = '_blank';
      openLink.rel = 'noopener';
      openLink.textContent = 'Open Lab ↗';
      actions.appendChild(openLink);
    }

    if (item.script_key) {
      const btn = document.createElement('button');
      btn.className = item.web_up ? 'danger' : 'primary';
      btn.textContent = item.web_up ? 'Stop Server' : 'Start Server';
      btn.onclick = () => controlLab(item.script_key, item.web_up ? 'stop' : 'start');
      actions.appendChild(btn);
    }

    if (item.container && item.container_up === false) {
      const cbtn = document.createElement('button');
      cbtn.className = 'secondary';
      cbtn.textContent = 'Start Container (' + item.container + ')';
      cbtn.onclick = () => startContainer(item.container);
      actions.appendChild(cbtn);
    }

    card.appendChild(title);
    card.appendChild(meta);
    card.appendChild(actions);
    grid.appendChild(card);
  });
}

async function controlLab(key, action) {
  const res = await fetch(`/api/netra/lab/${action}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Lab-Token': LAB_TOKEN },
    body: JSON.stringify({ lab: key })
  });
  const data = await res.json();
  if (!res.ok) alert(data.error || 'Operation failed');
  setTimeout(loadNetra, 500);
}

async function startContainer(name) {
  const res = await fetch('/api/netra/container/start', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Lab-Token': LAB_TOKEN },
    body: JSON.stringify({ container: name })
  });
  const data = await res.json();
  if (!res.ok) alert(data.error || 'Failed to start container');
  setTimeout(loadNetra, 800);
}

async function loadReports() {
  const res = await fetch('/api/reports');
  const data = await res.json();
  const tbody = document.getElementById('reportsBody');
  tbody.innerHTML = '';
  if (!data.reports || !data.reports.length) {
    tbody.innerHTML = '<tr><td colspan="4" style="color:#94a3b8;">No PDF reports generated yet.</td></tr>';
    return;
  }
  data.reports.forEach(r => {
    const tr = document.createElement('tr');
    tr.innerHTML = `<td></td><td></td><td></td><td></td>`;
    tr.children[0].textContent = r.tool.toUpperCase();
    tr.children[1].textContent = r.filename;
    tr.children[2].textContent = r.size_kb + ' KB';
    const a = document.createElement('a');
    a.className = 'link-btn';
    a.href = r.url;
    a.target = '_blank';
    a.rel = 'noopener';
    a.textContent = 'Download';
    tr.children[3].appendChild(a);
    tbody.appendChild(tr);
  });
}

loadSystem();
loadInterfaces();
loadReports();
</script>
</body>
</html>
"""


@app.route("/")
def index():
    next_index = FRONTEND_OUT / "index.html"
    if next_index.exists():
        return send_from_directory(str(FRONTEND_OUT), "index.html")
    return render_template_string(HTML_PORTAL, lab_token=LAB_TOKEN)


@app.route("/api/session")
def api_session():
    sec_fetch = (request.headers.get("Sec-Fetch-Site") or "").lower()
    if sec_fetch and sec_fetch not in {"same-origin", "same-site", "none"}:
        abort(403, description="Cross-site session request blocked.")
    return jsonify({"lab_token": LAB_TOKEN})


@app.route("/api/system")
def api_system():
    return jsonify(system_diagnostics())


@app.route("/api/wavetrace/interfaces")
def api_interfaces():
    return jsonify({"interfaces": _list_wavetrace_interfaces()})


def _sse_error_response(message: str) -> Response:
    def gen():
        yield _sse_event({"type": "error", "text": f"[!] {message}"})
        yield _sse_event({"type": "done", "exit_code": 1, "text": "[*] Validation failed."})
    return Response(gen(), mimetype="text/event-stream")


@app.route("/api/npath/stream")
def api_npath_stream():
    ok, err = verify_lab_request(LAB_TOKEN, WEB_PORT)
    if not ok:
        abort(403, description=err)
    if request.args.get("permission") != "allow":
        abort(403, description="Terminal execution permission not granted.")

    raw_target = request.args.get("target", "")
    make_report = request.args.get("report") == "1"

    try:
        target = validate_target(raw_target)
    except ValueError as exc:
        return _sse_error_response(str(exc))

    NPATH_REPORTS_DIR.mkdir(parents=True, exist_ok=True)
    npath_py = find_tool_python("NPATH")
    npath_script = str(ROOT_DIR / "NPATH" / "npath.py")
    cmd = [npath_py, "-u", npath_script, "scan", target, "--yes"]
    if make_report:
        cmd.extend(["--report", "--out-dir", str(NPATH_REPORTS_DIR)])

    return Response(
        _stream_subprocess(cmd, ROOT_DIR / "NPATH", "npath", NPATH_REPORTS_DIR),
        mimetype="text/event-stream",
    )


@app.route("/api/wavetrace/stream")
def api_wavetrace_stream():
    ok, err = verify_lab_request(LAB_TOKEN, WEB_PORT)
    if not ok:
        abort(403, description=err)
    if request.args.get("permission") != "allow":
        abort(403, description="Terminal execution permission not granted.")

    iface = request.args.get("interface", "")
    raw_count = request.args.get("count", "25")
    make_report = request.args.get("report") == "1"

    available = _list_wavetrace_interfaces()
    if iface not in available:
        return _sse_error_response(f"Unknown interface: {iface}")

    try:
        count = int(raw_count)
    except (TypeError, ValueError):
        count = 0
    if count < 1 or count > 10000:
        return _sse_error_response("Packet count must be between 1 and 10000.")

    WAVETRACE_REPORTS_DIR.mkdir(parents=True, exist_ok=True)
    wt_py = find_tool_python("WaveTrace")
    wt_script = str(ROOT_DIR / "WaveTrace" / "wavetrace.py")
    wt_args = [
        "--interface", iface,
        "--count", str(count),
        "--report" if make_report else "--no-report",
        "--yes",
    ]
    cmd, _elev = build_wavetrace_command(wt_py, wt_script, wt_args, prefer_gui_elevation=True)

    return Response(
        _stream_subprocess(cmd, ROOT_DIR / "WaveTrace", "wavetrace", WAVETRACE_REPORTS_DIR),
        mimetype="text/event-stream",
    )


@app.route("/api/netra/status")
def api_netra_status():
    health_rows, docker_err = collect_health()
    script_map = {v["script"]: k for k, v in LAB_SCRIPTS.items()}
    labs_out = []
    for row in health_rows:
        lab = row["lab"]
        labs_out.append({
            "name": lab["name"],
            "category": lab["category"],
            "url": lab["url"],
            "port": lab["port"],
            "service_port": lab["service_port"],
            "container": lab["container"],
            "script_key": script_map.get(lab["script"]),
            "web_up": row["web_up"],
            "svc_up": row["svc_up"],
            "container_up": row["container_up"],
        })
    return jsonify({"labs": labs_out, "docker_err": docker_err})


@app.route("/api/netra/lab/start", methods=["POST"])
def api_netra_lab_start():
    ok, err = verify_lab_request(LAB_TOKEN, WEB_PORT)
    if not ok:
        abort(403, description=err)

    payload = request.get_json(silent=True) or {}
    key = payload.get("lab", "")
    if key not in LAB_SCRIPTS:
        return jsonify({"error": "Unknown lab key."}), 400

    info = LAB_SCRIPTS[key]
    container = info.get("container")
    if container:
        docker_bin = find_binary("docker")
        if docker_bin:
            try:
                subprocess.run([docker_bin, "start", container], capture_output=True, text=True, timeout=10)
            except Exception:
                pass

    if _is_port_open(info["port"]):
        return jsonify({"status": "already_running", "port": info["port"]})

    netra_py = find_tool_python("Netra")
    script_path = ROOT_DIR / "Netra" / info["script"]
    with MANAGED_LOCK:
        proc = subprocess.Popen(
            [netra_py, str(script_path)],
            cwd=str(ROOT_DIR / "Netra"),
            stdin=subprocess.DEVNULL,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        MANAGED_PROCS[key] = proc

    for _ in range(15):
        if _is_port_open(info["port"]):
            return jsonify({"status": "started", "port": info["port"]})
        time.sleep(0.15)

    return jsonify({"status": "starting", "port": info["port"]})


@app.route("/api/netra/lab/stop", methods=["POST"])
def api_netra_lab_stop():
    ok, err = verify_lab_request(LAB_TOKEN, WEB_PORT)
    if not ok:
        abort(403, description=err)

    payload = request.get_json(silent=True) or {}
    key = payload.get("lab", "")
    if key not in LAB_SCRIPTS:
        return jsonify({"error": "Unknown lab key."}), 400

    with MANAGED_LOCK:
        proc = MANAGED_PROCS.pop(key, None)
        if proc and proc.poll() is None:
            proc.terminate()
            try:
                proc.wait(timeout=3)
            except Exception:
                proc.kill()
            return jsonify({"status": "stopped"})
    return jsonify({"error": "Lab server was not started by this portal (or is already stopped)."}), 400


@app.route("/api/netra/container/start", methods=["POST"])
def api_netra_container_start():
    ok, err = verify_lab_request(LAB_TOKEN, WEB_PORT)
    if not ok:
        abort(403, description=err)

    payload = request.get_json(silent=True) or {}
    name = payload.get("container", "")
    if name not in ALLOWED_CONTAINERS:
        return jsonify({"error": "Container name not permitted."}), 400

    docker_bin = find_binary("docker")
    if not docker_bin:
        return jsonify({"error": "Docker CLI not found."}), 400

    res = subprocess.run([docker_bin, "start", name], capture_output=True, text=True, timeout=15)
    if res.returncode != 0:
        return jsonify({"error": (res.stderr or "Failed to start container").strip()}), 500
    return jsonify({"status": "started", "container": name})


@app.route("/api/reports")
def api_reports_list():
    return jsonify({"reports": _list_reports()})


@app.route("/api/reports/<tool>/<filename>")
def api_report_download(tool: str, filename: str):
    if tool == "npath":
        base_dir = NPATH_REPORTS_DIR.resolve()
    elif tool == "wavetrace":
        base_dir = WAVETRACE_REPORTS_DIR.resolve()
    else:
        abort(404)

    if not SAFE_REPORT_RE.match(filename):
        abort(404)

    target = (base_dir / filename).resolve()
    if target.parent != base_dir or not target.exists():
        abort(404)

    return send_from_directory(str(base_dir), filename, as_attachment=True, mimetype="application/pdf")


# ── Zoloto 15-Domain Sandbox & DRISHTI Local AI ──────────────────────────────

@app.route("/api/zoloto/state")
def api_zoloto_state():
    return jsonify(ZOLOTO_SANDBOX.snapshot())


@app.route("/api/zoloto/role", methods=["POST"])
def api_zoloto_role():
    ok, err = verify_lab_request(LAB_TOKEN, WEB_PORT)
    if not ok:
        abort(403, description=err)
    payload = request.get_json(silent=True) or {}
    role = payload.get("role", "normal")
    guided = bool(payload.get("guided", True))
    try:
        state = ZOLOTO_SANDBOX.set_role(role, guided=guided)
        return jsonify(state)
    except ValueError as exc:
        return jsonify({"error": str(exc)}), 400


@app.route("/api/zoloto/tick", methods=["POST"])
def api_zoloto_tick():
    ok, err = verify_lab_request(LAB_TOKEN, WEB_PORT)
    if not ok:
        abort(403, description=err)
    return jsonify(ZOLOTO_SANDBOX.tick())


@app.route("/api/zoloto/auto", methods=["POST"])
def api_zoloto_auto():
    ok, err = verify_lab_request(LAB_TOKEN, WEB_PORT)
    if not ok:
        abort(403, description=err)
    payload = request.get_json(silent=True) or {}
    return jsonify(ZOLOTO_SANDBOX.toggle_auto(bool(payload.get("enabled", True))))


@app.route("/api/zoloto/reset", methods=["POST"])
def api_zoloto_reset():
    ok, err = verify_lab_request(LAB_TOKEN, WEB_PORT)
    if not ok:
        abort(403, description=err)
    return jsonify(ZOLOTO_SANDBOX.reset())


@app.route("/api/zoloto/red/recon", methods=["POST"])
def api_zoloto_red_recon():
    ok, err = verify_lab_request(LAB_TOKEN, WEB_PORT)
    if not ok:
        abort(403, description=err)
    payload = request.get_json(silent=True) or {}
    try:
        state, msg = ZOLOTO_SANDBOX.red_recon(payload.get("domain_id", ""))
        return jsonify({"state": state, "message": msg})
    except ValueError as exc:
        return jsonify({"error": str(exc)}), 400


@app.route("/api/zoloto/red/exploit", methods=["POST"])
def api_zoloto_red_exploit():
    ok, err = verify_lab_request(LAB_TOKEN, WEB_PORT)
    if not ok:
        abort(403, description=err)
    payload = request.get_json(silent=True) or {}
    try:
        state, result = ZOLOTO_SANDBOX.red_exploit(
            payload.get("domain_id", ""),
            payload.get("payload", ""),
        )
        return jsonify({"state": state, "result": result})
    except ValueError as exc:
        return jsonify({"error": str(exc)}), 400


@app.route("/api/zoloto/blue/inspect", methods=["POST"])
def api_zoloto_blue_inspect():
    ok, err = verify_lab_request(LAB_TOKEN, WEB_PORT)
    if not ok:
        abort(403, description=err)
    payload = request.get_json(silent=True) or {}
    try:
        state, details = ZOLOTO_SANDBOX.blue_inspect(payload.get("domain_id", ""))
        return jsonify({"state": state, "details": details})
    except ValueError as exc:
        return jsonify({"error": str(exc)}), 400


@app.route("/api/zoloto/blue/patch", methods=["POST"])
def api_zoloto_blue_patch():
    ok, err = verify_lab_request(LAB_TOKEN, WEB_PORT)
    if not ok:
        abort(403, description=err)
    payload = request.get_json(silent=True) or {}
    try:
        state, msg = ZOLOTO_SANDBOX.blue_patch(payload.get("domain_id", ""))
        return jsonify({"state": state, "message": msg})
    except ValueError as exc:
        return jsonify({"error": str(exc)}), 400


@app.route("/api/zoloto/blue/block-ip", methods=["POST"])
def api_zoloto_blue_block_ip():
    ok, err = verify_lab_request(LAB_TOKEN, WEB_PORT)
    if not ok:
        abort(403, description=err)
    payload = request.get_json(silent=True) or {}
    try:
        state, msg = ZOLOTO_SANDBOX.blue_block_ip(payload.get("ip", ""))
        return jsonify({"state": state, "message": msg})
    except ValueError as exc:
        return jsonify({"error": str(exc)}), 400


@app.route("/api/zoloto/normal/interact", methods=["POST"])
def api_zoloto_normal_interact():
    ok, err = verify_lab_request(LAB_TOKEN, WEB_PORT)
    if not ok:
        abort(403, description=err)
    payload = request.get_json(silent=True) or {}
    try:
        state, details = ZOLOTO_SANDBOX.normal_interact(
            payload.get("domain_id", "search"),
            payload.get("query", ""),
        )
        return jsonify({"state": state, "details": details})
    except ValueError as exc:
        return jsonify({"error": str(exc)}), 400


@app.route("/api/zoloto/terminal", methods=["POST"])
def api_zoloto_terminal():
    ok, err = verify_lab_request(LAB_TOKEN, WEB_PORT)
    if not ok:
        abort(403, description=err)
    payload = request.get_json(silent=True) or {}
    try:
        result = ZOLOTO_SANDBOX.run_terminal(
            payload.get("domain_id", "search"),
            payload.get("command", ""),
        )
        return jsonify(result)
    except ValueError as exc:
        return jsonify({"error": str(exc)}), 400


@app.route("/api/drishti/guide", methods=["POST"])
def api_drishti_guide():
    ok, err = verify_lab_request(LAB_TOKEN, WEB_PORT)
    if not ok:
        abort(403, description=err)
    payload = request.get_json(silent=True) or {}
    domain_id = payload.get("domain_id", "search")
    lang = "hi" if payload.get("lang") == "hi" else "en"
    snap = ZOLOTO_SANDBOX.snapshot()
    role = payload.get("role") or snap.get("role") or "normal"
    domain_state = {}
    for d in snap["domains"]:
        if d["id"] == domain_id:
            domain_state = d["state"]
            break
    return jsonify(get_step_guidance(role, domain_id, domain_state, lang=lang))


@app.route("/api/drishti/ask", methods=["POST"])
def api_drishti_ask():
    ok, err = verify_lab_request(LAB_TOKEN, WEB_PORT)
    if not ok:
        abort(403, description=err)
    payload = request.get_json(silent=True) or {}
    question = str(payload.get("question", ""))[:400]
    domain_id = payload.get("domain_id", "search")
    lang = "hi" if payload.get("lang") == "hi" else "en"
    snap = ZOLOTO_SANDBOX.snapshot()
    role = payload.get("role") or snap.get("role") or "normal"
    domain_state = {}
    for d in snap["domains"]:
        if d["id"] == domain_id:
            domain_state = d["state"]
            break
    return jsonify(answer_question(question, role, domain_id, domain_state, lang=lang))


@app.route("/<path:subpath>")
def serve_nextjs_static(subpath: str):
    if subpath.startswith("api/"):
        abort(404)
    if not FRONTEND_OUT.exists():
        abort(404)

    base = FRONTEND_OUT.resolve()
    clean_sub = subpath.strip("/")
    candidates = [
        base / clean_sub,
        base / clean_sub / "index.html",
        base / f"{clean_sub}.html",
        base / "index.html",
    ]
    for cand in candidates:
        resolved = cand.resolve()
        if not resolved.is_relative_to(base):
            abort(404)
        if resolved.exists() and resolved.is_file():
            rel = resolved.relative_to(base)
            return send_from_directory(str(base), str(rel))
    abort(404)


def main():
    url = f"http://{LOCAL_BIND_HOST}:{WEB_PORT}"
    print(f"[*] Pavitra Browser Suite (Next.js + Flask) listening strictly on {url}")
    print(f"[*] Platform: {system_diagnostics()['os']} | Windows & Linux compatible")
    app.run(host=LOCAL_BIND_HOST, port=WEB_PORT, debug=False, threaded=True)


if __name__ == "__main__":
    main()
