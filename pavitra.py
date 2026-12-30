#!/usr/bin/env python3
"""
Pavitra Suite Unified Launcher — Easy Terminal & Browser Access (Windows & Linux).
Uses standard library only at entry so it can auto-dispatch to tool venvs.
"""

import argparse
import importlib.util
import json
from pathlib import Path
import os
import shutil
import socket
import subprocess
import sys
import time
import webbrowser

ROOT_DIR = Path(__file__).resolve().parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from pavitra_platform import (
    build_wavetrace_command,
    find_tool_python,
    is_windows,
    system_diagnostics,
)

WEB_URL = "http://127.0.0.1:5050"


def _find_web_python() -> str:
    """Find a Python interpreter with Flask installed."""
    candidates = [
        find_tool_python("Netra"),
        find_tool_python(None),
        sys.executable,
    ]
    seen = set()
    for py in candidates:
        if py in seen:
            continue
        seen.add(py)
        try:
            res = subprocess.run(
                [py, "-c", "import flask"],
                capture_output=True,
                timeout=4,
            )
            if res.returncode == 0:
                return py
        except Exception:
            pass
    if importlib.util.find_spec("flask") is not None:
        return sys.executable
    return find_tool_python("Netra")


def _ask_terminal_permission(tool_name: str, summary: str, skip: bool = False) -> bool:
    if skip or not sys.stdin.isatty():
        return True
    try:
        ans = input(f"\n[Permission] Allow Pavitra to use terminal for {tool_name} ({summary})? [Y/n]: ").strip().lower()
    except (KeyboardInterrupt, EOFError):
        print("\n[!] Cancelled.")
        return False
    return ans in ("", "y", "yes")


def _port_open(port: int) -> bool:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.settimeout(0.3)
        return sock.connect_ex(("127.0.0.1", port)) == 0


def _ensure_frontend_built() -> None:
    """Build frontend/out static export automatically if missing and npm is installed."""
    frontend_dir = ROOT_DIR / "frontend"
    out_index = frontend_dir / "out" / "index.html"
    if out_index.exists() or not (frontend_dir / "package.json").exists():
        return

    npm_bin = shutil.which("npm")
    if not npm_bin:
        print("[!] Note: npm not found; serving fallback portal until `cd frontend && npm install && npm run build`.")
        return

    env = os.environ.copy()
    env["NEXT_EXPORT"] = "1"
    if not (frontend_dir / "node_modules").exists():
        print("[*] Installing Next.js frontend dependencies in frontend/ ...")
        subprocess.run([npm_bin, "install"], cwd=str(frontend_dir), env=env, check=False)

    print("[*] Building Next.js frontend static export (frontend/out) ...")
    subprocess.run([npm_bin, "run", "build"], cwd=str(frontend_dir), env=env, check=False)


def launch_web(open_browser: bool = True):
    if _port_open(5050):
        print(f"[*] Pavitra Browser Suite is already running at {WEB_URL}")
        if open_browser:
            webbrowser.open(WEB_URL)
        return 0

    _ensure_frontend_built()
    web_py = _find_web_python()
    web_script = str(ROOT_DIR / "pavitra_web.py")
    print(f"[*] Starting Pavitra Browser Suite on {WEB_URL} ...")
    print("[*] Press Ctrl+C to stop the web server.\n")

    proc = subprocess.Popen([web_py, "-u", web_script], cwd=str(ROOT_DIR))
    try:
        for _ in range(25):
            if _port_open(5050):
                if open_browser:
                    try:
                        webbrowser.open(WEB_URL)
                    except Exception:
                        pass
                break
            time.sleep(0.2)
        return proc.wait()
    except KeyboardInterrupt:
        print("\n[*] Shutting down Pavitra Browser Suite...")
        proc.terminate()
        try:
            proc.wait(timeout=3)
        except Exception:
            proc.kill()
        return 0


def run_npath(target: str, report: bool = False, yes: bool = False) -> int:
    if not _ask_terminal_permission("NPath", f"nmap scan on {target}", skip=yes):
        return 1
    npath_py = find_tool_python("NPATH")
    cmd = [npath_py, str(ROOT_DIR / "NPATH" / "npath.py"), "scan", target, "--yes"]
    if report:
        cmd.append("--report")
    return subprocess.run(cmd, cwd=str(ROOT_DIR / "NPATH")).returncode


def run_wavetrace(interface: str | None = None, count: int | None = None, report: bool = False, yes: bool = False) -> int:
    summary = f"capture on {interface or 'interactive interface'}"
    if not _ask_terminal_permission("WaveTrace", summary, skip=yes):
        return 1

    wt_py = find_tool_python("WaveTrace")
    wt_script = str(ROOT_DIR / "WaveTrace" / "wavetrace.py")
    args = []
    if interface:
        args.extend(["--interface", interface])
    if count is not None:
        args.extend(["--count", str(count)])
    if report:
        args.append("--report")
    if yes or (sys.stdin.isatty() and (interface or count is not None)):
        args.append("--yes")

    cmd, elev = build_wavetrace_command(wt_py, wt_script, args, prefer_gui_elevation=True)
    if elev:
        print(f"[*] Packet capture requires OS permission — requesting elevation via {elev}...")
    return subprocess.run(cmd, cwd=str(ROOT_DIR / "WaveTrace")).returncode


def run_netra(health: bool = False) -> int:
    netra_py = find_tool_python("Netra")
    cmd = [netra_py, str(ROOT_DIR / "Netra" / "netra.py")]
    if health:
        cmd.append("--health")
    return subprocess.run(cmd, cwd=str(ROOT_DIR / "Netra")).returncode


def print_diagnostics():
    diag = system_diagnostics()
    print(json.dumps(diag, indent=2))


def interactive_menu() -> int:
    diag = system_diagnostics()
    print("=" * 60)
    print("  PAVITRA SECURITY SUITE — Cross-Platform Launcher")
    print(f"  OS: {diag['os']} | Python: {diag['python']}")
    print("=" * 60)
    print("  1. Launch Browser Portal  (http://127.0.0.1:5050)")
    print("  2. NPath                  (Network Scan + PDF)")
    print("  3. WaveTrace              (Live Packet Capture + PDF)")
    print("  4. NETRA                  (6 Virtual Attack Labs)")
    print("  5. NETRA Health Check     (Docker + Local Ports)")
    print("  6. System Diagnostics     (nmap / tshark / docker)")
    print("  0. Exit")
    print("=" * 60)

    try:
        choice = input("Select option [1]: ").strip() or "1"
    except (KeyboardInterrupt, EOFError):
        print()
        return 0

    if choice == "1":
        return launch_web(open_browser=True)
    if choice == "2":
        target = input("Target IP / hostname / CIDR [127.0.0.1]: ").strip() or "127.0.0.1"
        rep = input("Generate PDF report? [Y/n]: ").strip().lower() in ("", "y", "yes")
        return run_npath(target, report=rep, yes=False)
    if choice == "3":
        return run_wavetrace()
    if choice == "4":
        return run_netra(health=False)
    if choice == "5":
        return run_netra(health=True)
    if choice == "6":
        print_diagnostics()
        return 0
    return 0


def main():
    parser = argparse.ArgumentParser(description="Pavitra Security Suite — Terminal & Browser Launcher")
    parser.add_argument("--web", action="store_true", help="Start Browser Portal on http://127.0.0.1:5050")
    parser.add_argument("--no-browser", action="store_true", help="With --web, do not auto-open browser tab")
    parser.add_argument("--check", action="store_true", help="Print cross-platform diagnostics and exit")

    sub = parser.add_subparsers(dest="tool")

    p_np = sub.add_parser("npath", help="Run NPath scanner")
    p_np.add_argument("target", help="Target IP, CIDR, or hostname")
    p_np.add_argument("-r", "--report", action="store_true", help="Generate PDF report")
    p_np.add_argument("-y", "--yes", action="store_true", help="Skip permission prompt")

    p_wt = sub.add_parser("wavetrace", help="Run WaveTrace packet analyzer")
    p_wt.add_argument("-i", "--interface", help="Interface name")
    p_wt.add_argument("-c", "--count", type=int, help="Packet count")
    p_wt.add_argument("-r", "--report", action="store_true", help="Generate PDF report")
    p_wt.add_argument("-y", "--yes", action="store_true", help="Skip permission prompt")

    p_nt = sub.add_parser("netra", help="Run NETRA attack labs dashboard")
    p_nt.add_argument("--health", action="store_true", help="Check Docker/port status")

    args = parser.parse_args()

    if args.check:
        print_diagnostics()
        return
    if args.web:
        sys.exit(launch_web(open_browser=not args.no_browser))
    if args.tool == "npath":
        sys.exit(run_npath(args.target, report=args.report, yes=args.yes))
    if args.tool == "wavetrace":
        sys.exit(run_wavetrace(interface=args.interface, count=args.count, report=args.report, yes=args.yes))
    if args.tool == "netra":
        sys.exit(run_netra(health=args.health))

    sys.exit(interactive_menu())


if __name__ == "__main__":
    main()
