import json
import os
import platform
import shutil
import sys
from pathlib import Path
import nmap
from rich.console import Console
from rich.markup import escape
from rich.panel import Panel
from rich.progress import Progress, SpinnerColumn, TextColumn

_REPO_ROOT = Path(__file__).resolve().parent.parent.parent
if str(_REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(_REPO_ROOT))

from pavitra_platform import validate_target  # noqa: E402,F401

console = Console()

INTEL_PATH = Path(__file__).resolve().parent.parent / "data" / "port_intel.json"


def _find_nmap_paths() -> tuple[str, ...]:
    """Locate nmap executable across Linux, macOS, and Windows."""
    paths: list[str] = []
    which_nmap = shutil.which("nmap")
    if which_nmap:
        paths.append(which_nmap)

    if platform.system().lower() == "windows":
        for root in (os.environ.get("ProgramFiles", r"C:\Program Files"),
                     os.environ.get("ProgramFiles(x86)", r"C:\Program Files (x86)")):
            if root:
                cand = Path(root) / "Nmap" / "nmap.exe"
                if cand.exists():
                    paths.append(str(cand))
        paths.append("nmap.exe")
    else:
        paths.extend(["nmap", "/usr/bin/nmap", "/usr/local/bin/nmap", "/opt/local/bin/nmap"])

    # Deduplicate preserving order
    return tuple(dict.fromkeys(paths))


def load_intel() -> dict:
    if not INTEL_PATH.exists():
        console.print(f"[yellow]Warning: Intelligence database not found at {escape(str(INTEL_PATH))}[/yellow]")
        return {}
    try:
        raw = INTEL_PATH.read_text(encoding="utf-8").strip()
        if not raw:
            console.print(f"[yellow]Warning: Intelligence database is empty at {escape(str(INTEL_PATH))}[/yellow]")
            return {}
        data = json.loads(raw)
        if not isinstance(data, dict):
            console.print("[yellow]Warning: Intelligence database format is invalid (expected JSON object).[/yellow]")
            return {}
        return data
    except (OSError, json.JSONDecodeError) as exc:
        console.print(f"[yellow]Warning: Failed to load intelligence database: {escape(str(exc))}[/yellow]")
        return {}


def scan_target(target: str, timeout: int = 300) -> list:
    """
    Always returns a LIST of host dicts — even a single IP scan
    returns a one-item list. Callers must not treat this as a dict.
    """
    target = validate_target(target)
    try:
        nm = nmap.PortScanner(nmap_search_path=_find_nmap_paths())
    except nmap.PortScannerError as exc:
        hint = (
            "Install Nmap from https://nmap.org/download.html (or `winget install Insecure.Nmap`)."
            if platform.system().lower() == "windows"
            else "Install Nmap with: sudo apt install nmap"
        )
        console.print(f"[red]Nmap executable not found:[/red] {escape(str(exc))}")
        console.print(f"[yellow]Hint:[/yellow] {hint}")
        return []

    intel = load_intel()

    console.print(Panel.fit(
        f"[bold cyan]NPath Scanner v1.0[/bold cyan]\n"
        f"[white]Target : [yellow]{escape(target)}[/yellow][/white]\n"
        f"[white]Mode   : Service Detection[/white]",
        border_style="cyan"
    ))

    try:
        if sys.stdout.isatty():
            with Progress(
                SpinnerColumn(),
                TextColumn("[progress.description]{task.description}"),
                console=console,
            ) as progress:
                task = progress.add_task("[cyan]Scanning target(s)...", total=None)
                nm.scan(hosts=target, arguments="-sV --open", timeout=timeout)
                progress.update(task, description="[green]Scan complete!")
        else:
            print(f"[*] Running nmap -sV --open {target} ...", flush=True)
            nm.scan(hosts=target, arguments="-sV --open", timeout=timeout)
            print("[+] Scan complete!", flush=True)
    except nmap.PortScannerTimeout:
        console.print(f"[red]Scan timed out after {timeout} seconds.[/red]")
        return []
    except nmap.PortScannerError as exc:
        console.print(f"[red]Nmap scan error:[/red] {escape(str(exc))}")
        return []
    except Exception as exc:
        console.print(f"[red]Unexpected scan error:[/red] {escape(str(exc))}")
        return []

    all_hosts = []

    if not nm.all_hosts():
        try:
            uphosts = int(nm.scanstats().get("uphosts", 0))
        except (TypeError, ValueError, KeyError):
            uphosts = 0

        if uphosts > 0:
            console.print(
                f"[green]{uphosts} host(s) responded UP with 0 open ports detected.[/green]"
            )
            return [{
                "ip": target,
                "hostname": "",
                "state": "up",
                "ports": [],
            }]

        console.print("[red]No hosts responded. Check target/permissions.[/red]")
        return all_hosts

    for host in nm.all_hosts():
        hostname = nm[host].hostname()
        state = nm[host].state()
        host_data = {
            "ip": host,
            "hostname": hostname,
            "state": state,
            "ports": []
        }

        console.print(f"\n[bold green]Host    :[/bold green] {escape(str(host))} ({escape(str(hostname))})")
        console.print(f"[bold green]State   :[/bold green] {escape(str(state))}\n")

        for proto in nm[host].all_protocols():
            for port in sorted(nm[host][proto].keys()):
                service = nm[host][proto][port]

                intel_data = intel.get(str(port), {
                    "service":            service.get("name", "unknown"),
                    "why_open":           "No data available",
                    "who_uses":           "N/A",
                    "who_exploits":       "Research manually",
                    "risk":               "Unknown — investigate",
                    "severity":           "MEDIUM",
                    "how_to_fix":         ["Research this port manually"],
                    "real_world_example": "N/A"
                })

                severity = intel_data.get("severity", "MEDIUM")
                severity_colors = {
                    "CRITICAL": "red", "HIGH": "orange1",
                    "MEDIUM": "yellow", "LOW": "green"
                }
                color = severity_colors.get(severity, "yellow")
                svc_name = service.get("name", "unknown")
                svc_version = service.get("version", "")

                console.print(
                    f"  [bold white]PORT {port}/{escape(proto.lower())}[/bold white] "
                    f"[{color}][{escape(severity)}][/{color}] "
                    f"[cyan]{escape(str(svc_name))}[/cyan] "
                    f"[dim]{escape(str(svc_version))}[/dim]"
                )

                host_data["ports"].append({
                    "port":     port,
                    "protocol": proto,
                    "state":    service.get("state", "open"),
                    "service":  svc_name,
                    "version":  svc_version or "Unknown",
                    "intel":    intel_data
                })

        all_hosts.append(host_data)

    console.print(f"\n[bold cyan]Total hosts scanned: {len(all_hosts)}[/bold cyan]\n")
    return all_hosts