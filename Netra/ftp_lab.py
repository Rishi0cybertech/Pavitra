#!/usr/bin/env python3
import ftplib
import json
import time
from flask import Flask, Response, abort, render_template_string, request

try:
    from .lab_security import (
        LOCAL_BIND_HOST,
        configure_lab_security,
        validate_local_target,
        verify_lab_request,
    )
except ImportError:
    from lab_security import (
        LOCAL_BIND_HOST,
        configure_lab_security,
        validate_local_target,
        verify_lab_request,
    )

LAB_PORT = 5001
ALLOWED_FTP_PORTS = {21, 2121}

app = Flask(__name__)
LAB_TOKEN = configure_lab_security(app, LAB_PORT)

# --- HTML / Frontend Template (NETRA Dark Navy/Purple Theme) ---
HTML_TEMPLATE = """
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <title>NETRA - FTP Vulnerability Lab</title>
    <style>
        body {
            background-color: #0b0f19;
            color: #e2e8f0;
            font-family: 'Courier New', Courier, monospace;
            margin: 0;
            padding: 20px;
        }
        .container {
            max-width: 900px;
            margin: 0 auto;
        }
        h1 {
            color: #a78bfa;
            text-shadow: 0 0 10px rgba(167, 139, 250, 0.3);
        }
        .card {
            background-color: #1e1b4b;
            border: 1px solid #312e81;
            border-radius: 8px;
            padding: 20px;
            margin-bottom: 20px;
            box-shadow: 0 4px 6px rgba(0, 0, 0, 0.3);
        }
        label {
            display: block;
            margin-bottom: 8px;
            color: #c084fc;
        }
        input[type="text"], select {
            width: 100%;
            padding: 10px;
            background-color: #0f172a;
            border: 1px solid #4338ca;
            color: #f8fafc;
            border-radius: 4px;
            margin-bottom: 15px;
            box-sizing: border-box;
            font-family: inherit;
        }
        button {
            background-color: #7c3aed;
            color: white;
            border: none;
            padding: 10px 20px;
            font-weight: bold;
            border-radius: 4px;
            cursor: pointer;
            transition: background-color 0.2s;
        }
        button:hover {
            background-color: #6d28d9;
        }
        button:disabled {
            background-color: #4b5563;
            cursor: not-allowed;
        }
        pre {
            background-color: #030712;
            border: 1px solid #374151;
            border-radius: 4px;
            padding: 15px;
            height: 350px;
            overflow-y: auto;
            color: #34d399;
            font-size: 14px;
            line-height: 1.4;
            margin-top: 15px;
        }
    </style>
</head>
<body>
    <div class="container">
        <h1>NETRA // FTP Exploit Lab</h1>
        <div class="card">
            <label for="target">Local Target Host (localhost / 127.0.0.1):</label>
            <input type="text" id="target" value="127.0.0.1" placeholder="127.0.0.1">
            <label for="port">FTP Port:</label>
            <select id="port">
                <option value="2121" selected>2121 (NETRA Docker Container)</option>
                <option value="21">21 (Standard Local FTP)</option>
            </select>
            <button id="exploitBtn" onclick="startExploit()">Execute Exploit Stream</button>

            <pre id="terminal">System ready. Click 'Execute Exploit Stream' to begin...</pre>
        </div>
    </div>

    <script>
        const LAB_TOKEN = {{ lab_token | tojson }};
        let eventSource = null;

        function startExploit() {
            const target = document.getElementById('target').value.trim();
            const port = document.getElementById('port').value;
            const terminal = document.getElementById('terminal');
            const btn = document.getElementById('exploitBtn');

            if (!target) {
                alert('Please specify a target host.');
                return;
            }

            terminal.textContent = '';
            btn.disabled = true;
            btn.textContent = 'Executing Attack...';

            if (eventSource) {
                eventSource.close();
            }

            const params = new URLSearchParams({
                target: target,
                port: port,
                token: LAB_TOKEN
            });
            eventSource = new EventSource(`/ftp/stream?${params.toString()}`);

            eventSource.onmessage = function(event) {
                const data = JSON.parse(event.data);
                if (data.text) {
                    terminal.textContent += data.text + '\\n';
                    terminal.scrollTop = terminal.scrollHeight;
                }
                if (data.done) {
                    cleanup();
                }
            };

            eventSource.onerror = function() {
                terminal.textContent += '\\n[!] Connection error or unauthorized stream.\\n';
                cleanup();
            };
        }

        function cleanup() {
            if (eventSource) {
                eventSource.close();
                eventSource = null;
            }
            const btn = document.getElementById('exploitBtn');
            btn.disabled = false;
            btn.textContent = 'Execute Exploit Stream';
        }
    </script>
</body>
</html>
"""


@app.route("/")
def index():
    return render_template_string(HTML_TEMPLATE, lab_token=LAB_TOKEN)


def sse_event(text: str, done: bool = False) -> str:
    payload = json.dumps({"text": text, "done": done})
    return f"data: {payload}\n\n"


@app.route("/ftp/stream")
def ftp_stream():
    ok, err = verify_lab_request(LAB_TOKEN, LAB_PORT)
    if not ok:
        abort(403, description=err)

    raw_target = request.args.get("target", "127.0.0.1")
    raw_port = request.args.get("port", "2121")

    def generate():
        try:
            target = validate_local_target(raw_target)
        except ValueError as exc:
            yield sse_event(f"[!] {exc}", done=True)
            return

        try:
            port = int(raw_port)
        except (TypeError, ValueError):
            yield sse_event("[!] Invalid port value.", done=True)
            return

        if port not in ALLOWED_FTP_PORTS:
            yield sse_event(f"[!] Port {port} not permitted in lab (allowed: 2121, 21).", done=True)
            return

        yield sse_event("[*] Initializing NETRA FTP module...")
        yield sse_event(f"[*] Target specified: {target}:{port}")
        time.sleep(0.3)

        ftp = None
        try:
            yield sse_event(f"[+] Connecting to {target}:{port}...")
            ftp = ftplib.FTP()
            ftp.connect(target, port, timeout=5)

            banner = ftp.getwelcome()
            yield sse_event("[+] Server Banner received:")
            for line in banner.splitlines():
                yield sse_event(f"    > {line}")

            yield sse_event("[*] Attempting anonymous authentication...")
            login_response = ftp.login("anonymous", "netra@lab.local")
            yield sse_event(f"[+] Login successful: {login_response}")

            yield sse_event("[*] Querying current working directory...")
            pwd = ftp.pwd()
            yield sse_event(f"[+] Current directory: {pwd}")

            yield sse_event("[*] Fetching directory listing (LIST)...")
            files = []
            ftp.dir(files.append)

            yield sse_event(f"[+] Directory contents retrieved successfully ({len(files)} items):")
            for f_item in files:
                yield sse_event(f"    {f_item}")
                time.sleep(0.05)

            yield sse_event("[*] Closing active FTP session.")
            ftp.quit()
            yield sse_event("[+] Exploit workflow completed successfully.")
        except Exception as exc:
            yield sse_event(f"[!] Error during FTP execution: {exc}")
        finally:
            if ftp is not None:
                try:
                    ftp.close()
                except Exception:
                    pass

        yield sse_event("[DONE]", done=True)

    return Response(generate(), mimetype="text/event-stream")


if __name__ == "__main__":
    app.run(host=LOCAL_BIND_HOST, port=LAB_PORT, debug=False, threaded=True)
