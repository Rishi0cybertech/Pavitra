"""Cross-platform OS, binary, virtual-env, validation, and privilege helpers for Pavitra (Windows & Linux)."""

import ipaddress
import os
import platform
import re
import shutil
import subprocess
import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent

HOSTNAME_RE = re.compile(
    r"^(?=.{1,253}$)(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)*"
    r"[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$"
)


def validate_target(target: str) -> str:
    """
    Validate scan target to prevent Nmap argument injection and unsafe inputs.
    Accepts a single IPv4/IPv6 address, bounded CIDR subnet, or RFC hostname.
    """
    if not isinstance(target, str):
        raise ValueError("Target must be a string.")

    cleaned = target.strip()
    if not cleaned or len(cleaned) > 253:
        raise ValueError("Invalid target: empty or exceeds 253 characters.")
    if cleaned.startswith("-"):
        raise ValueError("Invalid target: cannot start with '-' (argument injection blocked).")
    if any(ch.isspace() or ord(ch) < 32 for ch in cleaned):
        raise ValueError("Invalid target: whitespace and control characters are not allowed.")

    try:
        ipaddress.ip_address(cleaned)
        return cleaned
    except ValueError:
        pass

    if "/" in cleaned:
        try:
            net = ipaddress.ip_network(cleaned, strict=False)
        except ValueError as exc:
            raise ValueError(f"Invalid CIDR target '{cleaned}': {exc}") from exc
        if net.version == 4 and net.prefixlen < 16:
            raise ValueError("IPv4 subnet too broad (minimum /16 allowed for safety).")
        if net.version == 6 and net.prefixlen < 112:
            raise ValueError("IPv6 subnet too broad (minimum /112 allowed for safety).")
        return cleaned

    if HOSTNAME_RE.match(cleaned):
        return cleaned

    raise ValueError(
        f"Invalid target '{cleaned}'. Provide an IP address, CIDR subnet (e.g. 192.168.1.0/24), or valid hostname."
    )


def get_os_name() -> str:
    return platform.system()


def is_windows() -> bool:
    return platform.system().lower() == "windows"


def is_linux() -> bool:
    return platform.system().lower() == "linux"


def find_tool_python(tool_dir: str | None = None) -> str:
    """
    Find the best Python interpreter for a Pavitra tool across Linux & Windows.
    Checks <repo>/<tool_dir>/venv, then <repo>/venv, then sys.executable.
    """
    candidates: list[Path] = []
    search_dirs: list[Path] = []
    if tool_dir:
        search_dirs.append(ROOT_DIR / tool_dir)
    search_dirs.append(ROOT_DIR)

    for base in search_dirs:
        if is_windows():
            candidates.append(base / "venv" / "Scripts" / "python.exe")
        else:
            candidates.append(base / "venv" / "bin" / "python3")
            candidates.append(base / "venv" / "bin" / "python")

    for cand in candidates:
        if cand.exists() and cand.is_file():
            return str(cand)

    return sys.executable


def find_binary(name: str) -> str | None:
    """Locate an external binary (nmap, tshark, dumpcap, docker, pkexec) on Linux or Windows."""
    found = shutil.which(name)
    if found:
        return found

    if is_windows():
        exe = f"{name}.exe" if not name.lower().endswith(".exe") else name
        program_files = [
            os.environ.get("ProgramFiles", r"C:\Program Files"),
            os.environ.get("ProgramFiles(x86)", r"C:\Program Files (x86)"),
        ]
        known_subdirs = {
            "nmap.exe": ["Nmap"],
            "tshark.exe": ["Wireshark"],
            "dumpcap.exe": ["Wireshark"],
            "docker.exe": [os.path.join("Docker", "Docker", "resources", "bin")],
        }
        for root in program_files:
            if not root:
                continue
            for sub in known_subdirs.get(exe.lower(), [""]):
                cand = Path(root) / sub / exe
                if cand.exists():
                    return str(cand)
    else:
        for prefix in ("/usr/bin", "/usr/local/bin", "/sbin", "/usr/sbin"):
            cand = Path(prefix) / name
            if cand.exists():
                return str(cand)

    return None


def is_admin() -> bool:
    """Check whether the current process already has elevated OS privileges."""
    if is_windows():
        try:
            import ctypes
            return bool(ctypes.windll.shell32.IsUserAnAdmin())
        except Exception:
            return False
    return hasattr(os, "geteuid") and os.geteuid() == 0


def can_capture_without_elevation() -> tuple[bool, str]:
    """
    Determine whether WaveTrace can capture live packets without spawning
    an additional elevation prompt (root/dumpcap caps on Linux; Npcap on Windows).
    """
    tshark = find_binary("tshark")
    if not tshark:
        return False, "tshark binary not found"

    if is_admin():
        return True, "Running with elevated privileges"

    if is_windows():
        # Npcap default install permits non-admin capture; if restricted, user sees capture error
        return True, "Windows Npcap/tshark detected"

    dumpcap = find_binary("dumpcap")
    if dumpcap:
        getcap = find_binary("getcap")
        if getcap:
            try:
                res = subprocess.run([getcap, dumpcap], capture_output=True, text=True, timeout=2)
                if "cap_net_raw" in res.stdout:
                    return True, "dumpcap has cap_net_raw capabilities"
            except Exception:
                pass
        # Check wireshark group membership if dumpcap is executable by group
        try:
            import grp
            ws_gid = grp.getgrnam("wireshark").gr_gid
            if (ws_gid in os.getgroups() or os.getgid() == ws_gid) and os.access(dumpcap, os.X_OK):
                return True, "User is in wireshark group"
        except Exception:
            pass

    return False, "Linux raw capture needs permission elevation (pkexec/sudo) or dumpcap capabilities"


def build_wavetrace_command(
    python_exe: str,
    script_path: str,
    args: list[str],
    prefer_gui_elevation: bool = True,
) -> tuple[list[str], str | None]:
    """
    Build the cross-platform command to invoke WaveTrace, automatically using
    OS elevation prompt (pkexec/sudo) on Linux only when unprivileged capture is unavailable.
    Returns (cmd_list, elevation_method_or_None).
    """
    base_cmd = [python_exe, "-u", script_path, *args]
    can_cap, _ = can_capture_without_elevation()
    if can_cap or is_windows():
        return base_cmd, None

    if is_linux():
        has_display = bool(os.environ.get("DISPLAY") or os.environ.get("WAYLAND_DISPLAY"))
        pkexec = find_binary("pkexec")
        if prefer_gui_elevation and has_display and pkexec:
            return [pkexec, *base_cmd], "pkexec"
        sudo = find_binary("sudo")
        if sudo:
            return [sudo, *base_cmd], "sudo"

    return base_cmd, None


def system_diagnostics() -> dict:
    """Return cross-platform environment diagnostics for CLI and Browser Portal."""
    nmap_bin = find_binary("nmap")
    tshark_bin = find_binary("tshark")
    docker_bin = find_binary("docker")
    pkexec_bin = find_binary("pkexec") if is_linux() else None
    can_cap, cap_reason = can_capture_without_elevation()

    return {
        "os": get_os_name(),
        "platform": platform.platform(),
        "python": platform.python_version(),
        "is_admin": is_admin(),
        "binaries": {
            "nmap": nmap_bin,
            "tshark": tshark_bin,
            "docker": docker_bin,
            "pkexec": pkexec_bin,
        },
        "venvs": {
            "npath": find_tool_python("NPATH"),
            "wavetrace": find_tool_python("WaveTrace"),
            "netra": find_tool_python("Netra"),
        },
        "capture_ready_unprivileged": can_cap,
        "capture_note": cap_reason,
    }
