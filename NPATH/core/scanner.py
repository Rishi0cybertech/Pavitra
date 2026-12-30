import ipaddress
import json
import re
from pathlib import Path
import nmap
from rich.console import Console
from rich.markup import escape
from rich.panel import Panel
from rich.progress import Progress, SpinnerColumn, TextColumn

console = Console()

INTEL_PATH = Path(__file__).resolve().parent.parent / "data" / "port_intel.json"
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

    # 1. Exact IP address
    try:
        ipaddress.ip_address(cleaned)
        return cleaned
    except ValueError:
        pass

    # 2. CIDR network (bounded to avoid accidental internet-wide scans)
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

    # 3. Valid hostname
    if HOSTNAME_RE.match(cleaned):
        return cleaned

    raise ValueError(
        f"Invalid target '{cleaned}'. Provide an IP address, CIDR subnet (e.g. 192.168.1.0/24), or valid hostname."
    )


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
    nm = nmap.PortScanner()
    intel = load_intel()

    console.print(Panel.fit(
        f"[bold cyan]NPath Scanner v1.0[/bold cyan]\n"
        f"[white]Target : [yellow]{escape(target)}[/yellow][/white]\n"
        f"[white]Mode   : Service Detection[/white]",
        border_style="cyan"
    ))

    try:
        with Progress(
            SpinnerColumn(),
            TextColumn("[progress.description]{task.description}"),
            console=console,
        ) as progress:
            task = progress.add_task("[cyan]Scanning target(s)...", total=None)
            nm.scan(hosts=target, arguments="-sV --open", timeout=timeout)
            progress.update(task, description="[green]Scan complete!")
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