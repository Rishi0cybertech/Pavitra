import json
import socket
import time
from flask import Flask, Response, abort, render_template_string, request
import redis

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

LAB_PORT = 5002
REDIS_HOST = "127.0.0.1"
REDIS_PORT = 6379
MAX_DISPLAY_KEYS = 200
ALLOWED_ACTIONS = {"audit", "write", "read", "cleanup"}

app = Flask(__name__)
LAB_TOKEN = configure_lab_security(app, LAB_PORT)

PAGE = """
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <title>NETRA — Unauthenticated Redis Lab</title>
    <style>
        body { background: #0A0E1A; color: #E0E0E0; font-family: 'Courier New', monospace; padding: 36px; margin: 0; }
        .container { max-width: 920px; margin: 0 auto; }
        h1 { color: #D946EF; margin-top: 0; }
        .card { background: #1A1040; border: 1px solid #2D1B69; border-radius: 8px; padding: 22px; margin-top: 18px; }
        .status-box { padding: 10px 14px; border-radius: 6px; margin-bottom: 14px; font-size: 13px; }
        .status-up { background: #062b22; border: 1px solid #059669; color: #34d399; }
        .status-down { background: #3b1219; border: 1px solid #991b1b; color: #fca5a5; }
        .btn-row { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 12px; }
        button { background: #D946EF; color: #0A0E1A; border: none; padding: 11px 18px; font-weight: bold; cursor: pointer; border-radius: 4px; font-family: inherit; }
        button:hover { background: #E879F9; }
        button:disabled { background: #4B5563; color: #9CA3AF; cursor: not-allowed; }
        button.sec { background: #2D1B69; color: #E0E0E0; border: 1px solid #4C1D95; }
        button.sec:hover { background: #3B2385; }
        #terminal, pre { background: #030712; padding: 16px; border-radius: 4px; overflow-x: auto; border: 1px solid #2D1B69; min-height: 220px; max-height: 380px; overflow-y: auto; font-size: 13.5px; line-height: 1.45; white-space: pre-wrap; }
        .line-info { color: #93C5FD; }
        .line-ok { color: #4ADE80; }
        .line-warn { color: #FBBF24; font-weight: bold; }
        .line-err { color: #F87171; font-weight: bold; }
        .critical { color: #F87171; font-weight: bold; }
        .safe { color: #4ADE80; font-weight: bold; }
        .error { color: #FBBF24; font-weight: bold; }
    </style>
</head>
<body>
<div class="container">
    <h1>🎯 NETRA — Unauthenticated Redis Access Lab</h1>
    <div class="card">
        <div class="status-box {{ 'status-up' if redis_up else 'status-down' }}">
            {% if redis_up %}
                ✔ NETRA Redis container (<code>127.0.0.1:6379</code>) is <strong>UP</strong> and accepting connections.
            {% else %}
                ⚠ NETRA Redis container (<code>127.0.0.1:6379</code>) is currently <strong>STOPPED</strong>.
                Start it with <code>docker start netra-nosql</code> or via the NETRA tab in Pavitra Control Center.
            {% endif %}
        </div>
        <p>Target: <strong>127.0.0.1:6379</strong> (Redis, Docker container, no password set)</p>
        <p>Redis by default has no authentication. Anyone who can reach port 6379 can inspect server metadata,
        read secrets, or write/delete keys — no login required.</p>

        <div class="btn-row">
            <button id="btn-audit" onclick="runStream('audit')">Step 1: Unauthenticated Audit</button>
            <button id="btn-write" onclick="runStream('write')">Step 2: Write Proof Key</button>
            <button id="btn-read" onclick="runStream('read')">Step 3: Read All Keys</button>
            <button id="btn-cleanup" class="sec" onclick="runStream('cleanup')">Cleanup Proof Key</button>
        </div>
    </div>

    <div class="card">
        <div id="terminal">Ready. Click any step above to stream live Redis exploit output...\n</div>
    </div>

    {% if result %}
    <div class="card">
        {% if status == 'vulnerable' %}
            <h3 class="critical">⚠ VULNERABLE — Unauthenticated access confirmed</h3>
        {% elif status == 'auth_required' %}
            <h3 class="safe">✔ Access denied — authentication required</h3>
        {% else %}
            <h3 class="error">⚠ Connection Error — Could not reach Redis</h3>
        {% endif %}
        <pre>{{ result }}</pre>
    </div>
    {% endif %}
</div>

<script>
const LAB_TOKEN = {{ lab_token | tojson }};
let activeSource = null;

function setButtonsDisabled(disabled) {
    document.querySelectorAll('.btn-row button').forEach(b => { b.disabled = disabled; });
}

function appendLine(term, text, type) {
    const div = document.createElement('div');
    div.className = 'line-' + (type || 'info');
    div.textContent = text;
    term.appendChild(div);
    term.scrollTop = term.scrollHeight;
}

function runStream(action) {
    const term = document.getElementById('terminal');
    term.textContent = '';
    setButtonsDisabled(true);

    if (activeSource) {
        activeSource.close();
        activeSource = null;
    }

    const params = new URLSearchParams({ action: action, token: LAB_TOKEN });
    const source = new EventSource('/exploit/stream?' + params.toString());
    activeSource = source;

    source.onmessage = function(event) {
        const data = JSON.parse(event.data);
        if (data.text) {
            appendLine(term, data.text, data.type);
        }
        if (data.done) {
            source.close();
            activeSource = null;
            setButtonsDisabled(false);
        }
    };

    source.onerror = function() {
        appendLine(term, '[!] Stream error or session token expired — reload the page and retry.', 'err');
        source.close();
        activeSource = null;
        setButtonsDisabled(false);
    };
}
</script>
</body>
</html>
"""


def _is_redis_up() -> bool:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.settimeout(0.4)
        return sock.connect_ex((REDIS_HOST, REDIS_PORT)) == 0


def _connect_redis() -> redis.Redis:
    return redis.Redis(
        host=REDIS_HOST,
        port=REDIS_PORT,
        socket_connect_timeout=5,
        socket_timeout=5,
    )


def _decode(val) -> str:
    if isinstance(val, bytes):
        return val.decode("utf-8", errors="replace")
    return str(val)


def _read_key_value(client: redis.Redis, key) -> tuple[str, str]:
    """Read key type and formatted value safely across common Redis types."""
    key_type = _decode(client.type(key)).lower()
    if key_type == "string":
        return key_type, _decode(client.get(key))
    if key_type == "list":
        items = [_decode(x) for x in client.lrange(key, 0, 20)]
        return key_type, json.dumps(items)
    if key_type == "set":
        items = sorted(_decode(x) for x in client.smembers(key))
        return key_type, json.dumps(items[:20])
    if key_type == "hash":
        mapping = {_decode(k): _decode(v) for k, v in client.hgetall(key).items()}
        return key_type, json.dumps(mapping)
    if key_type == "zset":
        items = [(_decode(m), s) for m, s in client.zrange(key, 0, 20, withscores=True)]
        return key_type, json.dumps(items)
    return key_type, f"({key_type} value)"


def _classify_redis_error(exc: Exception) -> tuple[str, str]:
    msg = str(exc)
    if isinstance(exc, redis.exceptions.AuthenticationError) or "NOAUTH" in msg or "WRONGPASS" in msg:
        return "auth_required", f"Authentication enforced by Redis:\n{msg}"
    if isinstance(exc, (redis.exceptions.ConnectionError, redis.exceptions.TimeoutError, OSError)):
        return (
            "error",
            f"Connection failed ({REDIS_HOST}:{REDIS_PORT}):\n{msg}\n\n"
            "Hint: Ensure `netra-nosql` is running via `docker start netra-nosql` or Pavitra Control Center.",
        )
    return "error", f"Redis error:\n{msg}"


def _sse(text: str, msg_type: str = "info", done: bool = False) -> str:
    return f"data: {json.dumps({'text': text, 'type': msg_type, 'done': done})}\n\n"


@app.route("/")
def index():
    return render_template_string(
        PAGE,
        result=None,
        status=None,
        lab_token=LAB_TOKEN,
        redis_up=_is_redis_up(),
    )


@app.route("/exploit/stream")
def exploit_stream():
    ok, err = verify_lab_request(LAB_TOKEN, LAB_PORT)
    if not ok:
        abort(403, description=err)

    action = request.args.get("action", "audit")

    def generate():
        if action not in ALLOWED_ACTIONS:
            yield _sse(f"[!] Unknown action: {action}", "err", done=True)
            return

        yield _sse(f"[*] Connecting to {REDIS_HOST}:{REDIS_PORT} without credentials...")
        time.sleep(0.15)
        client = None
        try:
            client = _connect_redis()
            pong = client.ping()
            yield _sse(f"[+] PING -> {pong} (no authentication required!)", "ok")

            if action == "audit":
                info = client.info("server")
                yield _sse(f"[+] Redis version : {info.get('redis_version', 'unknown')}", "ok")
                yield _sse(f"[+] OS            : {info.get('os', 'unknown')}", "ok")
                try:
                    reqpass = client.config_get("requirepass")
                    yield _sse(f"[+] CONFIG requirepass -> {reqpass}", "warn")
                except redis.exceptions.ResponseError as cfg_err:
                    yield _sse(f"[*] CONFIG GET requirepass -> {cfg_err}", "info")
                dbsize = client.dbsize()
                yield _sse(f"[+] DBSIZE -> {dbsize} key(s) accessible unauthenticated", "warn")
                yield _sse("[!] VULNERABLE: Anyone able to reach port 6379 has full Redis access.", "warn", done=True)
                return

            if action == "write":
                client.set("netra_lab_proof", "written without any authentication")
                yield _sse('[+] Executed: SET netra_lab_proof "written without any authentication"', "ok")
                yield _sse("[!] VULNERABLE: Unauthenticated write succeeded.", "warn", done=True)
                return

            if action == "read":
                yield _sse("[*] Executed: SCAN 0 MATCH * COUNT 100")
                keys = []
                truncated = False
                for k in client.scan_iter(match="*", count=100):
                    keys.append(k)
                    if len(keys) >= MAX_DISPLAY_KEYS:
                        truncated = True
                        break
                suffix = " (truncated at limit)" if truncated else ""
                yield _sse(f"[+] Found {len(keys)} key(s){suffix}:", "ok")
                if not keys:
                    yield _sse("[*] Database is currently empty — run Step 2 (Write Proof Key) first.", "info")
                for k in keys:
                    key_str = _decode(k)
                    try:
                        ktype, val_str = _read_key_value(client, k)
                        yield _sse(f"    [{ktype}] {key_str} = {val_str}", "ok")
                    except Exception as key_err:
                        yield _sse(f"    [?] {key_str} = <unreadable: {key_err}>", "info")
                yield _sse("[+] Read scan complete.", "warn", done=True)
                return

            if action == "cleanup":
                deleted = client.delete("netra_lab_proof")
                yield _sse(f"[+] Executed: DEL netra_lab_proof -> {deleted} removed.", "ok", done=True)
                return

        except Exception as exc:
            status, formatted = _classify_redis_error(exc)
            msg_type = "ok" if status == "auth_required" else "err"
            for line in formatted.splitlines():
                yield _sse(f"[!] {line}" if status != "auth_required" else f"[+] {line}", msg_type)
            yield _sse("[DONE]", msg_type, done=True)
        finally:
            if client is not None:
                try:
                    client.close()
                except Exception:
                    pass

    return Response(generate(), mimetype="text/event-stream")


@app.route("/exploit/write", methods=["POST"])
def exploit_write():
    ok, err = verify_lab_request(LAB_TOKEN, LAB_PORT)
    if not ok:
        abort(403, description=err)

    client = None
    try:
        client = _connect_redis()
        client.set("netra_lab_proof", "written without any authentication")
        result = (
            "Connected to 127.0.0.1:6379 — no password prompt.\n"
            "Executed: SET netra_lab_proof \"written without any authentication\"\n"
            "Write succeeded. No credentials were requested at any point."
        )
        return render_template_string(
            PAGE, result=result, status="vulnerable", lab_token=LAB_TOKEN, redis_up=True
        )
    except Exception as exc:
        status, result = _classify_redis_error(exc)
        return render_template_string(
            PAGE, result=result, status=status, lab_token=LAB_TOKEN, redis_up=_is_redis_up()
        )
    finally:
        if client is not None:
            try:
                client.close()
            except Exception:
                pass


@app.route("/exploit/read", methods=["POST"])
def exploit_read():
    ok, err = verify_lab_request(LAB_TOKEN, LAB_PORT)
    if not ok:
        abort(403, description=err)

    client = None
    try:
        client = _connect_redis()
        keys = []
        truncated = False
        for k in client.scan_iter(match="*", count=100):
            keys.append(k)
            if len(keys) >= MAX_DISPLAY_KEYS:
                truncated = True
                break

        result = "Connected to 127.0.0.1:6379 — no password prompt.\n"
        result += "Executed: SCAN 0 MATCH * COUNT 100\n\n"
        result += f"Found {len(keys)} key(s)" + (" (truncated at limit):\n" if truncated else ":\n")
        for k in keys:
            key_str = _decode(k)
            try:
                ktype, val_str = _read_key_value(client, k)
                result += f"  [{ktype}] {key_str} = {val_str}\n"
            except Exception:
                result += f"  {key_str} = (unreadable value)\n"
        return render_template_string(
            PAGE, result=result, status="vulnerable", lab_token=LAB_TOKEN, redis_up=True
        )
    except Exception as exc:
        status, result = _classify_redis_error(exc)
        return render_template_string(
            PAGE, result=result, status=status, lab_token=LAB_TOKEN, redis_up=_is_redis_up()
        )
    finally:
        if client is not None:
            try:
                client.close()
            except Exception:
                pass


if __name__ == "__main__":
    app.run(host=LOCAL_BIND_HOST, port=LAB_PORT, debug=False, threaded=True)
