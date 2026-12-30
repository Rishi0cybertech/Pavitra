import argparse
from datetime import datetime
from pathlib import Path
import sys
from rich.console import Console
from rich.markup import escape
from rich.panel import Panel
from rich.prompt import Confirm
from core.analyzer import calculate_risk_score, prioritize_fixes
from core.reporter import generate_report
from core.scanner import scan_target, validate_target

console = Console()


def show_help():
    console.print(Panel.fit(
        "[bold cyan]NPath — Network Scanner[/bold cyan]\n\n"
        "[white]Usage:[/white]\n"
        "  python3 npath.py scan [TARGET]\n"
        "  python3 npath.py scan [TARGET] --report\n"
        "  python3 npath.py scan [TARGET] --report --yes\n\n"
        "[white]Options:[/white]\n"
        "  -r, --report       Generate PDF report\n"
        "  -y, --yes          Skip interactive terminal permission prompt\n"
        "  --out-dir DIR      Directory to save PDF report\n\n"
        "[white]Examples:[/white]\n"
        "  python3 npath.py scan 127.0.0.1\n"
        "  python3 npath.py scan 127.0.0.1 --report\n"
        "  python3 npath.py scan 192.168.1.0/24 -r",
        border_style="cyan"
    ))


def main():
    args = sys.argv[1:]

    if len(args) == 0 or args[0] in ("--help", "-h"):
        show_help()
        return

    parser = argparse.ArgumentParser(prog="npath.py", add_help=False)
    subparsers = parser.add_subparsers(dest="command")
    scan_parser = subparsers.add_parser("scan", add_help=False)
    scan_parser.add_argument("target", nargs="?")
    scan_parser.add_argument("-r", "--report", action="store_true")
    scan_parser.add_argument("-y", "--yes", action="store_true")
    scan_parser.add_argument("--out-dir", default=".")
    scan_parser.add_argument("-h", "--help", action="store_true")

    try:
        parsed, unknown = parser.parse_known_args(args)
    except SystemExit:
        console.print("[red]Invalid arguments.[/red] Use: python3 npath.py --help")
        sys.exit(1)

    if unknown:
        console.print(f"[red]Unknown option(s):[/red] {escape(' '.join(unknown))}")
        console.print("Use: python3 npath.py --help")
        sys.exit(1)

    if parsed.command != "scan":
        console.print(f"[red]Unknown command:[/red] {escape(args[0])}")
        console.print("Use: python3 npath.py --help")
        sys.exit(1)

    if parsed.help:
        show_help()
        return

    if not parsed.target:
        console.print("[red]Error:[/red] Target IP or hostname required.")
        console.print("Usage: python3 npath.py scan 127.0.0.1")
        sys.exit(1)

    try:
        target = validate_target(parsed.target)
    except ValueError as exc:
        console.print(f"[red]Error:[/red] {escape(str(exc))}")
        sys.exit(1)

    if sys.stdin.isatty() and not parsed.yes:
        try:
            allowed = Confirm.ask(
                f"[bold yellow]Allow NPath to use local terminal and run nmap scan on {escape(target)}?[/bold yellow]",
                default=True,
            )
        except KeyboardInterrupt:
            console.print("\n[yellow]Scan cancelled by user.[/yellow]")
            return
        if not allowed:
            console.print("[yellow]Permission denied by user. Exiting.[/yellow]")
            return

    data = scan_target(target)
    if not data:
        return

    for host in data:
        ports = prioritize_fixes(host.get("ports", []))
        host["ports"] = ports
        risk = calculate_risk_score(ports)
        host["risk_analysis"] = risk
        console.print(
            f"[bold cyan]Risk ({escape(str(host.get('ip', 'N/A')))}):[/bold cyan] "
            f"{escape(risk['grade'])} — {escape(risk['risk_level'])} ({risk['score']}/100)"
        )
        console.print(f"[dim]{escape(risk['summary'])}[/dim]")

    if parsed.report:
        timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        out_dir = Path(parsed.out_dir).resolve()
        filename = out_dir / f"npath_report_{timestamp}.pdf"
        generate_report(data, str(filename), target=target)
    else:
        console.print("\n[bold green]Scan complete.[/bold green] Use --report to generate PDF.")


if __name__ == "__main__":
    main()
