"""Shared localhost-isolation, CSRF, and DNS-rebinding protections for NETRA labs."""

import hmac
import ipaddress
import secrets
from urllib.parse import urlparse
from flask import Flask, abort, request

LOCAL_BIND_HOST = "127.0.0.1"


def allowed_hosts_for_port(port: int) -> set[str]:
    return {
        f"127.0.0.1:{port}",
        f"localhost:{port}",
        "127.0.0.1",
        "localhost",
    }


def configure_lab_security(app: Flask, port: int) -> str:
    """
    Configure Host-header validation (blocks DNS rebinding) and strict
    security response headers for a local NETRA Flask lab.
    Returns a per-process cryptographic session token.
    """
    lab_token = secrets.token_urlsafe(32)
    allowed_hosts = allowed_hosts_for_port(port)

    @app.before_request
    def _enforce_local_host():
        host = (request.host or "").lower()
        if host not in allowed_hosts:
            abort(403, description="Forbidden: non-local Host header rejected.")

    @app.after_request
    def _set_security_headers(response):
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["Referrer-Policy"] = "no-referrer"
        response.headers["Cache-Control"] = "no-store"
        response.headers["Cross-Origin-Resource-Policy"] = "same-origin"
        response.headers["Content-Security-Policy"] = (
            "default-src 'self'; "
            "script-src 'self' 'unsafe-inline'; "
            "style-src 'self' 'unsafe-inline'; "
            "connect-src 'self'; "
            "frame-ancestors 'none'; "
            "base-uri 'self'; "
            "form-action 'self'"
        )
        return response

    return lab_token


def verify_lab_request(expected_token: str, port: int) -> tuple[bool, str]:
    """Verify per-session CSRF token and same-origin request metadata."""
    sec_fetch_site = (request.headers.get("Sec-Fetch-Site") or "").lower()
    if sec_fetch_site and sec_fetch_site not in {"same-origin", "same-site", "none"}:
        return False, "Blocked cross-site request."

    origin = request.headers.get("Origin")
    if origin:
        netloc = urlparse(origin).netloc.lower()
        if netloc not in allowed_hosts_for_port(port):
            return False, "Blocked untrusted Origin header."

    provided = (
        request.form.get("csrf_token")
        or request.args.get("token")
        or request.headers.get("X-Lab-Token")
        or ""
    )
    if not provided or not hmac.compare_digest(provided, expected_token):
        return False, "Missing or invalid lab session token. Reload the page."

    return True, ""


def validate_local_target(target: str) -> str:
    """Restrict lab target hosts to loopback addresses to prevent SSRF."""
    if not isinstance(target, str):
        raise ValueError("Target must be a string.")
    cleaned = target.strip()
    if not cleaned or any(ch.isspace() or ord(ch) < 32 for ch in cleaned):
        raise ValueError("Invalid target host.")
    if cleaned.lower() == "localhost":
        return "127.0.0.1"
    try:
        ip = ipaddress.ip_address(cleaned)
    except ValueError as exc:
        raise ValueError("Only loopback targets (127.0.0.1 / localhost) are permitted in this lab.") from exc
    if not ip.is_loopback:
        raise ValueError("Only loopback targets (127.0.0.1 / localhost) are permitted in this lab.")
    return str(ip)
