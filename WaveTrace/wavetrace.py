import argparse
from datetime import datetime
import json
from pathlib import Path
import sys
from rich import box
from rich.console import Console
from rich.markup import escape
from rich.panel import Panel
from rich.prompt import Confirm, IntPrompt, Prompt
from core.analyzer import calculate_session_risk, enrich_protocols
from core.capture import MAX_PACKET_COUNT, capture_packets, display_interfaces, get_interfaces
from core.reporter import generate_report

console = Console()
REPORTS_DIR = Path(__file__).resolve().parent / "reports"


def show_banner():
    console.print(Panel.fit(
        "[bold cyan]██╗    ██╗ █████╗ ██╗   ██╗███████╗\n"
        "[bold cyan]██║    ██║██╔══██╗██║   ██║██╔════╝\n"
        "[bold cyan]██║ █╗ ██║███████║██║   ██║█████╗  \n"
        "[bold cyan]██║███╗██║██╔══██║╚██╗ ██╔╝██╔══╝  \n"
        "[bold cyan]╚███╔███╔╝██║  ██║ ╚████╔╝ ███████╗\n"
        "[bold cyan] ╚══╝╚══╝ ╚═╝  ╚═╝  ╚═══╝  ╚══════╝[/bold cyan]\n"
        "[bold cyan]        ████████╗██████╗  █████╗  ██████╗███████╗\n"
        "[bold cyan]        ╚══██╔══╝██╔══██╗██╔══██╗██╔════╝██╔════╝\n"
        "[bold cyan]           ██║   ██████╔╝███████║██║     █████╗  \n"
        "[bold cyan]           ██║   ██╔══██╗██╔══██║██║     ██╔══╝  \n"
        "[bold cyan]           ██║   ██║  ██║██║  ██║╚██████╗███████╗\n"
        "[bold cyan]           ╚═╝   ╚═╝  ╚═╝╚═╝  ╚═╝ ╚═════╝╚══════╝[/bold cyan]\n\n"
        "[white]        Network Packet Analyzer — Part of Pavitra Security Suite[/white]\n"
        "[dim]        Built by Rishi Gauttam | github.com/Rishi0cybertech[/dim]",
        border_style="cyan",
        box=box.DOUBLE_EDGE
    ))
    console.print()


def parse_args():
    parser = argparse.ArgumentParser(description="WaveTrace — Network Packet Analyzer")
    parser.add_argument("-i", "--interface", help="Network interface name to capture on")
    parser.add_argument("-c", "--count", type=int, help=f"Packet count (1-{MAX_PACKET_COUNT})")
    parser.add_argument("-r", "--report", action="store_true", help="Generate PDF report")
    parser.add_argument("--no-report", action="store_true", help="Skip PDF report generation")
    parser.add_argument("-y", "--yes", action="store_true", help="Skip interactive terminal permission prompt")
    parser.add_argument("--list-interfaces", action="store_true", help="Print JSON list of network interfaces and exit")
    return parser.parse_args()


def main():
    args = parse_args()

    if args.list_interfaces:
        print(json.dumps(get_interfaces()))
        return

    show_banner()

    interfaces = get_interfaces()
    if not interfaces:
        console.print("[red]No network interfaces found. Exiting.[/red]")
        sys.exit(1)

    if args.interface:
        if args.interface not in interfaces:
            console.print(f"[red]Unknown interface:[/red] {escape(args.interface)}")
            sys.exit(1)
        selected = args.interface
    else:
        console.print("[bold cyan]STEP 1[/bold cyan] — Select a network interface:\n")
        display_interfaces()
        try:
            choice = IntPrompt.ask("[bold yellow]Enter interface number[/bold yellow]", default=1)
        except KeyboardInterrupt:
            console.print("\n[yellow]Aborted by user.[/yellow]")
            return
        if choice < 1 or choice > len(interfaces):
            console.print("[red]Invalid choice. Exiting.[/red]")
            sys.exit(1)
        selected = interfaces[choice - 1]

    console.print(f"\n[green]✔ Selected:[/green] [bold white]{escape(selected)}[/bold white]\n")

    if args.count is not None:
        count = args.count
    else:
        try:
            count = IntPrompt.ask(
                f"[bold yellow]How many packets to capture (1-{MAX_PACKET_COUNT})[/bold yellow]",
                default=50
            )
        except KeyboardInterrupt:
            console.print("\n[yellow]Aborted by user.[/yellow]")
            return

    if count < 1 or count > MAX_PACKET_COUNT:
        console.print(f"[red]Packet count must be between 1 and {MAX_PACKET_COUNT}. Exiting.[/red]")
        sys.exit(1)

    if sys.stdin.isatty() and not args.yes:
        try:
            allowed = Confirm.ask(
                f"[bold yellow]Allow WaveTrace to use local terminal and capture {count} packet(s) on {escape(selected)}?[/bold yellow]",
                default=True,
            )
        except KeyboardInterrupt:
            console.print("\n[yellow]Capture cancelled by user.[/yellow]")
            return
        if not allowed:
            console.print("[yellow]Permission denied by user. Exiting.[/yellow]")
            return

    console.print()
    stats = capture_packets(interface=selected, packet_count=count)
    stats["interface"] = selected

    stats["enriched_protocols"] = enrich_protocols(stats["protocols"])
    stats["risk_analysis"] = calculate_session_risk(
        stats["enriched_protocols"],
        suspicious_count=len(stats.get("suspicious", []))
    )

    console.print()
    console.print(
        f"[bold cyan]Session Risk:[/bold cyan] "
        f"{escape(stats['risk_analysis']['grade'])} — "
        f"{escape(stats['risk_analysis']['risk_level'])} "
        f"({stats['risk_analysis']['score']}/100)"
    )
    console.print(f"[dim]{escape(stats['risk_analysis']['summary'])}[/dim]\n")

    if args.no_report:
        make_report = "n"
    elif args.report:
        make_report = "y"
    else:
        try:
            make_report = Prompt.ask(
                "[bold yellow]Generate PDF report?[/bold yellow]",
                choices=["y", "n"],
                default="y"
            )
        except KeyboardInterrupt:
            console.print("\n[yellow]Report skipped.[/yellow]")
            return

    if make_report == "y":
        REPORTS_DIR.mkdir(parents=True, exist_ok=True)
        timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        filename = REPORTS_DIR / f"wavetrace_report_{timestamp}.pdf"
        generate_report(stats, str(filename))
        console.print(f"\n[bold green]✔ Report saved:[/bold green] [cyan]{escape(str(filename))}[/cyan]")
    else:
        console.print("\n[dim]Report skipped.[/dim]")


if __name__ == "__main__":
    main()