import json
import subprocess
from flask import Flask, Response, abort, render_template_string, request

try:
    from .lab_security import (
        LOCAL_BIND_HOST,
        configure_lab_security,
        verify_lab_request,
    )
except ImportError:
    from lab_security import (
        LOCAL_BIND_HOST,
        configure_lab_security,
        verify_lab_request,
    )

LAB_PORT = 5004
MAX_INPUT_LEN = 256

app = Flask(__name__)
LAB_TOKEN = configure_lab_security(app, LAB_PORT)

PAGE = """
<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <title>NETRA — Command Injection Lab</title>
    <style>
        body { background: #0A0E1A; color: #E0E0E0; font-family: 'Courier New', monospace; padding: 40px; }
        h1 { color: #D946EF; }
        .card { background: #1A1040; border: 1px solid #2D1B69; border-radius: 8px; padding: 24px; margin-top: 20px; }
        .warn { background: #3B1219; border: 1px solid #991B1B; color: #FCA5A5; padding: 10px 14px; border-radius: 4px; margin-bottom: 16px; font-size: 13px; }
        input[type=text] { background: #0A0E1A; color: #4ADE80; border: 1px solid #2D1B69; padding: 10px; width: 400px; font-family: inherit; border-radius: 4px; }
        button { background: #D946EF; color: #0A0E1A; border: none; padding: 12px 24px; font-weight: bold; cursor: pointer; border-radius: 4px; font-family: inherit; margin-left: 8px; }
        button:hover { background: #E879F9; }
        #terminal { background: #000; color: #4ADE80; padding: 16px; border-radius: 4px; min-height: 150px; font-size: 14px; white-space: pre-wrap; border: 1px solid #2D1B69; margin-top: 16px; }
        .hint { color: #FBBF24; font-size: 13px; margin-top: 10px; }
        code { background: #0A0E1A; padding: 2px 6px; border-radius: 3px; }
    </style>
</head>
<body>
    <h1>🎯 NETRA — OS Command Injection Lab</h1>
    <div class="card">
        <div class="warn">⚠ Local-Only Sandbox Guard Active: Bound to <code>127.0.0.1:5004</code> with per-session CSRF &amp; Host-header checks. Only run this lab on your personal learning environment.</div>
        <p><strong>This is a custom-built vulnerable app</strong> — a "Network Diagnostic Tool" that lets a
        user ping a host. Behind the scenes, the input is concatenated directly into a shell command with
        no sanitization — a real, common vulnerability class (CWE-78).</p>

        <form onsubmit="runPing(event)">
            <input type="text" id="hostInput" placeholder="e.g. 127.0.0.1" value="127.0.0.1" maxlength="256">
            <button type="submit">Ping Host</button>
        </form>

        <p class="hint">💡 Try normal input first: <code>127.0.0.1</code><br>
        Then try injection: <code>127.0.0.1; whoami</code> or <code>127.0.0.1 && id</code></p>

        <div id="terminal">Output will stream here...\n</div>
    </div>

<script>
const LAB_TOKEN = {{ lab_token | tojson }};
let activeSource = null;

function runPing(e) {
    e.preventDefault();
    const host = document.getElementById('hostInput').value;
    const term = document.getElementById('terminal');
    term.textContent = '';

    if (activeSource) {
        activeSource.close();
    }

    const params = new URLSearchParams({
        host: host,
        token: LAB_TOKEN
    });
    const source = new EventSource('/ping/stream?' + params.toString());
    activeSource = source;

    source.onmessage = function(event) {
        const data = JSON.parse(event.data);
        term.textContent += data.text + '\\n';
        term.scrollTop = term.scrollHeight;
        if (data.done) {
            source.close();
            activeSource = null;
        }
    };
    source.onerror = function() {
        term.textContent += '\\n[!] Connection error or unauthorized stream.\\n';
        source.close();
        activeSource = null;
    };
}
</script>
</body>
</html>
"""


@app.route("/")
def index():
    return render_template_string(PAGE, lab_token=LAB_TOKEN)


def sse_event(text, done=False):
    return f"data: {json.dumps({'text': text, 'done': done})}\n\n"


@app.route("/ping/stream")
def ping_stream():
    ok, err = verify_lab_request(LAB_TOKEN, LAB_PORT)
    if not ok:
        abort(403, description=err)

    host_input = request.args.get("host", "127.0.0.1")

    def generate():
        if not host_input.strip():
            yield sse_event("[!] Host input cannot be empty.", done=True)
            return
        if len(host_input) > MAX_INPUT_LEN:
            yield sse_event(f"[!] Input exceeds {MAX_INPUT_LEN} characters.", done=True)
            return

        yield sse_event(f"$ ping -c 3 {host_input}")

        # VULNERABLE BY DESIGN: raw string concatenation into shell=True.
        # Protected at the HTTP boundary (127.0.0.1 + session CSRF token + Host check)
        # so external sites / LAN peers cannot trigger drive-by RCE.
        command = f"ping -c 3 {host_input}"

        try:
            result = subprocess.run(
                command, shell=True, capture_output=True,
                text=True, timeout=10
            )
            output = result.stdout + result.stderr
            for line in output.splitlines():
                yield sse_event(line)
        except subprocess.TimeoutExpired:
            yield sse_event("[!] Command timed out")
        except Exception as exc:
            yield sse_event(f"[!] Error: {exc}")

        yield sse_event("", done=True)

    return Response(generate(), mimetype="text/event-stream")


if __name__ == "__main__":
    print(f"[*] NETRA Command Injection Lab running strictly on http://{LOCAL_BIND_HOST}:{LAB_PORT}")
    app.run(host=LOCAL_BIND_HOST, port=LAB_PORT, debug=False, threaded=True)
