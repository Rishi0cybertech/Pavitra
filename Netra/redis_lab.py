from flask import Flask, abort, render_template_string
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
MAX_DISPLAY_KEYS = 200

app = Flask(__name__)
LAB_TOKEN = configure_lab_security(app, LAB_PORT)

PAGE = """
<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <title>NETRA — Unauthenticated Redis Lab</title>
    <style>
        body { background: #0A0E1A; color: #E0E0E0; font-family: 'Courier New', monospace; padding: 40px; }
        h1 { color: #D946EF; }
        .card { background: #1A1040; border: 1px solid #2D1B69; border-radius: 8px; padding: 24px; margin-top: 20px; }
        button { background: #D946EF; color: #0A0E1A; border: none; padding: 12px 24px; font-weight: bold; cursor: pointer; border-radius: 4px; font-family: inherit; margin-right: 8px; margin-top: 8px; }
        button:hover { background: #E879F9; }
        pre { background: #0A0E1A; padding: 16px; border-radius: 4px; overflow-x: auto; border: 1px solid #2D1B69; }
        .critical { color: #F87171; font-weight: bold; }
        .safe { color: #4ADE80; }
    </style>
</head>
<body>
    <h1>🎯 NETRA — Unauthenticated Redis Access Lab</h1>
    <div class="card">
        <p>Target: <strong>127.0.0.1:6379</strong> (Redis, Docker container, no password set)</p>
        <p>Redis by default has no authentication. Anyone who can reach port 6379 can read,
        write, or delete every key in the database — no login required.</p>
        <form method="POST" action="/exploit/write">
            <input type="hidden" name="csrf_token" value="{{ lab_token }}">
            <button type="submit">Step 1: Write a Test Key (Proves Write Access)</button>
        </form>
        <form method="POST" action="/exploit/read">
            <input type="hidden" name="csrf_token" value="{{ lab_token }}">
            <button type="submit">Step 2: Read All Keys (Proves No Auth Required)</button>
        </form>
    </div>
    {% if result %}
    <div class="card">
        <h3 class="{{ 'critical' if success else 'safe' }}">
            {{ '⚠ VULNERABLE — Unauthenticated access confirmed' if success else '✔ Access denied — authentication required' }}
        </h3>
        <pre>{{ result }}</pre>
    </div>
    {% endif %}
</body>
</html>
"""


@app.route("/")
def index():
    return render_template_string(PAGE, result=None, success=False, lab_token=LAB_TOKEN)


@app.route("/exploit/write", methods=["POST"])
def exploit_write():
    ok, err = verify_lab_request(LAB_TOKEN, LAB_PORT)
    if not ok:
        abort(403, description=err)

    try:
        r = redis.Redis(host="127.0.0.1", port=6379, socket_timeout=5)
        r.set("netra_lab_proof", "written without any authentication")
        result = (
            "Connected to 127.0.0.1:6379 — no password prompt.\n"
            "Executed: SET netra_lab_proof \"written without any authentication\"\n"
            "Write succeeded. No credentials were requested at any point."
        )
        return render_template_string(PAGE, result=result, success=True, lab_token=LAB_TOKEN)
    except Exception as exc:
        return render_template_string(
            PAGE,
            result=f"Connection failed:\n{exc}\n\nHint: Ensure container is running with: docker start netra-nosql",
            success=False,
            lab_token=LAB_TOKEN,
        )


@app.route("/exploit/read", methods=["POST"])
def exploit_read():
    ok, err = verify_lab_request(LAB_TOKEN, LAB_PORT)
    if not ok:
        abort(403, description=err)

    try:
        r = redis.Redis(host="127.0.0.1", port=6379, socket_timeout=5)
        keys = []
        truncated = False
        for k in r.scan_iter(match="*", count=100):
            keys.append(k)
            if len(keys) >= MAX_DISPLAY_KEYS:
                truncated = True
                break

        result = "Connected to 127.0.0.1:6379 — no password prompt.\n"
        result += "Executed: SCAN 0 MATCH * COUNT 100\n\n"
        result += f"Found {len(keys)} key(s)" + (" (truncated at limit):\n" if truncated else ":\n")
        for k in keys:
            key_str = k.decode("utf-8", errors="replace") if isinstance(k, bytes) else str(k)
            try:
                val = r.get(k)
                val_str = val.decode("utf-8", errors="replace") if isinstance(val, bytes) else str(val)
            except Exception:
                val_str = "(non-string value)"
            result += f"  {key_str} = {val_str}\n"
        return render_template_string(PAGE, result=result, success=True, lab_token=LAB_TOKEN)
    except Exception as exc:
        return render_template_string(
            PAGE,
            result=f"Connection failed:\n{exc}\n\nHint: Ensure container is running with: docker start netra-nosql",
            success=False,
            lab_token=LAB_TOKEN,
        )


if __name__ == "__main__":
    app.run(host=LOCAL_BIND_HOST, port=LAB_PORT, debug=False)
