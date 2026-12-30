import argparse
import socket
import subprocess
import sys
import webbrowser
from rich import box
from rich.console import Console
from rich.markup import escape
from rich.panel import Panel
from rich.prompt import Confirm, IntPrompt
from rich.table import Table

console = Console()

LABS = [
    {
        "name": "Juice Shop",
        "category": "Modern Web Vulnerabilities (OWASP Top 10)",
        "url": "http://127.0.0.1:3000",
        "port": 3000,
        "service_port": None,
        "container": "netra-web",
        "docker_cmd": "docker run -d --name netra-web -p 127.0.0.1:3000:3000 bkimminich/juice-shop",
        "script": None,
        "difficulty": "Beginner → Advanced",
        "hint": "Score Board is hidden — find it to track your progress",
    },
    {
        "name": "DVWA",
        "category": "Classic SQLi / XSS / Command Injection",
        "url": "http://127.0.0.1:8081",
        "port": 8081,
        "service_port": None,
        "container": "netra-sqli",
        "docker_cmd": "docker run -d --name netra-sqli -p 127.0.0.1:8081:80 vulnerables/web-dvwa",
        "script": None,
        "difficulty": "Beginner → Advanced",
        "hint": "Login: admin / password — then click Setup to initialize",
    },
    {
        "name": "Anonymous FTP",
        "category": "Unauthenticated File Transfer",
        "url": "http://127.0.0.1:5001",
        "port": 5001,
        "service_port": 2121,
        "container": "netra-ftp",
        "docker_cmd": (
            "docker run -d --name netra-ftp -p 127.0.0.1:2121:21 -p 127.0.0.1:21100-21110:21100-21110 "
            "-e PASV_ADDRESS=127.0.0.1 -e PASV_MIN_PORT=21100 -e PASV_MAX_PORT=21110 "
            "fauria/vsftpd bash -c \"sed -i 's/anonymous_enable=NO/anonymous_enable=YES/' /etc/vsftpd/vsftpd.conf && "
            "(grep -q no_anon_password /etc/vsftpd/vsftpd.conf || printf '\\nno_anon_password=YES\\nanon_root=/var/ftp\\n' >> /etc/vsftpd/vsftpd.conf) && "
            "mkdir -p /var/ftp/pub && printf 'NETRA Anonymous FTP Lab Flag: PAVITRA{anon_ftp_exposed}\\n' > /var/ftp/pub/README_SECRET.txt && "
            "exec /usr/sbin/run-vsftpd.sh\""
        ),
        "script": "ftp_lab.py",
        "difficulty": "Beginner",
        "hint": "Run: python3 ftp_lab.py (or CLI: ftp 127.0.0.1 2121)",
    },
    {
        "name": "Open Redis",
        "category": "Unauthenticated Database Access",
        "url": "http://127.0.0.1:5002",
        "port": 5002,
        "service_port": 6379,
        "container": "netra-nosql",
        "docker_cmd": "docker run -d --name netra-nosql -p 127.0.0.1:6379:6379 redis:latest",
        "script": "redis_lab.py",
        "difficulty": "Beginner",
        "hint": "Run: python3 redis_lab.py (or CLI: redis-cli -h 127.0.0.1 -p 6379)",
    },
    {
        "name": "SSH Brute Force",
        "category": "Weak Credential Exploitation",
        "url": "http://127.0.0.1:5003",
        "port": 5003,
        "service_port": 2222,
        "container": "netra-ssh",
        "docker_cmd": "docker run -d --name netra-ssh -p 127.0.0.1:2222:22 rastasheep/ubuntu-sshd",
        "script": "ssh_lab.py",
        "difficulty": "Beginner → Intermediate",
        "hint": "Run: python3 ssh_lab.py (targets container 127.0.0.1:2222)",
    },
    {
        "name": "Command Injection",
        "category": "Unsanitized Shell Input (CWE-78)",
        "url": "http://127.0.0.1:5004",
        "port": 5004,
        "service_port": None,
        "container": None,
        "docker_cmd": None,
        "script": "cmdinj_lab.py",
        "difficulty": "Beginner → Intermediate",
        "hint": "Run: python3 cmdinj_lab.py — try: 127.0.0.1; whoami",
    },
    {
        "name": "Zoloto Sandbox",
        "category": "15-Domain Company (Red / Blue / Normal + DRISHTI)",
        "url": "http://127.0.0.1:5050/zoloto/",
        "port": 5050,
        "service_port": None,
        "container": None,
        "docker_cmd": None,
        "script": None,
        "difficulty": "Beginner → Advanced",
        "hint": "Run: python3 pavitra.py --web (from repo root), then choose your role!",
    },
]


def is_port_open(port: int, host: str = "127.0.0.1", timeout: float = 0.4) -> bool:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.settimeout(timeout)
        return sock.connect_ex((host, port)) == 0


def get_running_containers() -> tuple[set[str], str | None]:
    """Return currently UP Docker container names via `docker ps` (not `-a`)."""
    try:
        res = subprocess.run(
            ["docker", "ps", "--format", "{{.Names}}"],
            capture_output=True,
            text=True,
            timeout=3,
        )
        if res.returncode != 0:
            err = (res.stderr or "Docker unavailable").strip()
            return set(), err
        names = {line.strip() for line in res.stdout.splitlines() if line.strip()}
        return names, None
    except FileNotFoundError:
        return set(), "docker CLI not installed"
    except Exception as exc:
        return set(), str(exc)


def collect_health() -> tuple[list[dict], str | None]:
    running_containers, docker_err = get_running_containers()
    results = []
    for lab in LABS:
        web_up = is_port_open(lab["port"])
        svc_up = is_port_open(lab["service_port"]) if lab["service_port"] else None
        container_up = (
            lab["container"] in running_containers
            if lab["container"] and docker_err is None
            else None
        )
        results.append({
            "lab": lab,
            "web_up": web_up,
            "svc_up": svc_up,
            "container_up": container_up,
        })
    return results, docker_err


def show_banner():
    console.print(Panel.fit(
        "[bold magenta]███╗   ██╗███████╗████████╗██████╗  █████╗ \n"
        "████╗  ██║██╔════╝╚══██╔══╝██╔══██╗██╔══██╗\n"
        "██╔██╗ ██║█████╗     ██║   ██████╔╝███████║\n"
        "██║╚██╗██║██╔══╝     ██║   ██╔══██╗██╔══██║\n"
        "██║ ╚████║███████╗   ██║   ██║  ██║██║  ██║\n"
        "╚═╝  ╚═══╝╚══════╝   ╚═╝   ╚═╝  ╚═╝╚═╝  ╚═╝[/bold magenta]\n\n"
        "[white]        Virtual Attack Labs — Pavitra Security Suite[/white]\n"
        "[dim]        Built by Rishi Gauttam | github.com/Rishi0cybertech[/dim]",
        border_style="magenta",
        box=box.DOUBLE_EDGE
    ))
    console.print()


def show_lab_table(health_rows: list[dict], docker_err: str | None):
    table = Table(
        title=f"Available Labs ({len(LABS)} Total — Localhost Only)",
        box=box.DOUBLE_EDGE,
        title_style="bold magenta",
        header_style="bold white on dark_magenta",
        border_style="magenta",
        show_lines=True
    )
    table.add_column("No.", style="bold yellow", justify="right", no_wrap=True)
    table.add_column("Lab", style="bold white", no_wrap=True)
    table.add_column("Category", style="cyan")
    table.add_column("Endpoint", style="blue", no_wrap=True)
    table.add_column("Status", no_wrap=True)

    for i, entry in enumerate(health_rows, 1):
        lab = entry["lab"]
        web_up = entry["web_up"]
        svc_up = entry["svc_up"]

        if web_up and (svc_up is None or svc_up):
            status = "[green]● READY[/green]"
        elif web_up and svc_up is False:
            status = "[yellow]◐ GUI UP / SVC DOWN[/yellow]"
        elif svc_up:
            status = "[yellow]◐ SVC UP / GUI DOWN[/yellow]"
        else:
            status = "[red]○ STOPPED[/red]"

        table.add_row(str(i), lab["name"], lab["category"], lab["url"], status)

    console.print(table)
    if docker_err:
        console.print(f"[dim]Docker check note: {escape(docker_err)}[/dim]")
    console.print()


def print_health_report():
    health_rows, docker_err = collect_health()
    show_lab_table(health_rows, docker_err)

    stopped_containers = [
        r["lab"]["container"]
        for r in health_rows
        if r["lab"]["container"] and r["container_up"] is False
    ]
    missing_scripts = [
        r["lab"]["script"]
        for r in health_rows
        if r["lab"]["script"] and not r["web_up"]
    ]

    if stopped_containers:
        console.print("[bold yellow]Stopped Docker containers:[/bold yellow]")
        console.print(f"  docker start {' '.join(stopped_containers)}")
        console.print()
    if missing_scripts:
        console.print("[bold yellow]Local Flask lab servers not running:[/bold yellow]")
        for script in missing_scripts:
            console.print(f"  python3 {script}")
        console.print()
    if not stopped_containers and not missing_scripts and not docker_err:
        console.print(f"[bold green]✔ All {len(LABS)} NETRA labs and containers are UP.[/bold green]\n")


def _ask_zoloto_role() -> tuple[str, bool]:
    console.print(Panel(
        "[bold cyan]Choose your Zoloto Sandbox Role before entering:[/bold cyan]\n\n"
        "  [bold red]1. Red Team[/bold red]    — Attack 15 Zoloto domains manually (Blue telemetry reacts)\n"
        "  [bold blue]2. Blue Team[/bold blue]   — Defend Zoloto manually (Red attacks run automatically)\n"
        "  [bold green]3. Normal User[/bold green] — Browse Zoloto like Google while Red & Blue teams automate live!",
        border_style="cyan",
        title="[bold]ZOLOTO ROLE GATE[/bold]"
    ))
    role_choice = IntPrompt.ask("[bold yellow]Select role (1-3)[/bold yellow]", default=3)
    role_map = {1: "red", 2: "blue", 3: "normal"}
    role = role_map.get(role_choice, "normal")
    guided = Confirm.ask("[bold yellow]Enable DRISHTI AI step-by-step mentor?[/bold yellow]", default=True)
    return role, guided


def show_lab_detail(entry: dict):
    lab = entry["lab"]
    console.print(Panel(
        f"[bold white]{lab['name']}[/bold white]\n\n"
        f"[cyan]Category:[/cyan]   {lab['category']}\n"
        f"[cyan]Difficulty:[/cyan] {lab['difficulty']}\n"
        f"[cyan]Access:[/cyan]     {lab['url']}\n\n"
        f"[yellow]💡 Hint:[/yellow] {lab['hint']}",
        border_style="green",
        title="[bold]LAB SELECTED[/bold]"
    ))

    if not entry["web_up"]:
        console.print("\n[bold yellow]⚠ Lab web interface is not listening yet.[/bold yellow]")
        if lab["name"] == "Zoloto Sandbox":
            console.print("  Start Control Center: [white]python3 ../pavitra.py --web[/white]")
        if lab["container"] and entry["container_up"] is False:
            console.print(f"  Start container : [white]docker start {lab['container']}[/white]")
            console.print(f"  Or create once  : [dim]{lab['docker_cmd']}[/dim]")
        if lab["script"]:
            console.print(f"  Start Flask lab : [white]python3 {lab['script']}[/white]")
        console.print()
        return

    if entry["svc_up"] is False:
        console.print(
            f"\n[bold yellow]⚠ Web GUI is up, but target service port {lab['service_port']} is down.[/bold yellow]\n"
            f"  Start container: [white]docker start {lab['container']}[/white]\n"
        )

    url = lab["url"]
    if lab["name"] == "Zoloto Sandbox":
        role, guided = _ask_zoloto_role()
        url = f"{url}?role={role}&guided={'1' if guided else '0'}"

    if not url.startswith("http://127.0.0.1:"):
        console.print("[red]Blocked non-localhost lab URL.[/red]")
        return

    console.print(f"\n[bold green]→ Opening in browser:[/bold green] [underline blue]{url}[/underline blue]")
    try:
        webbrowser.open(url)
    except Exception:
        console.print("[dim]Could not auto-open — copy the link above manually.[/dim]")
    console.print()


def main():
    parser = argparse.ArgumentParser(description="NETRA Virtual Attack Labs Dashboard")
    parser.add_argument("--health", action="store_true", help="Check Docker container and lab port health and exit")
    args = parser.parse_args()

    show_banner()

    if args.health:
        print_health_report()
        return

    health_rows, docker_err = collect_health()
    show_lab_table(health_rows, docker_err)

    try:
        choice = IntPrompt.ask(
            f"[bold magenta]Select a lab number to begin (1-{len(LABS)})[/bold magenta]",
            default=1
        )
    except KeyboardInterrupt:
        console.print("\n[yellow]Exited.[/yellow]")
        return

    if choice < 1 or choice > len(LABS):
        console.print("[red]Invalid selection.[/red]")
        sys.exit(1)

    show_lab_detail(health_rows[choice - 1])


if __name__ == "__main__":
    main()
