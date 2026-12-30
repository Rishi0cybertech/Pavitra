from datetime import datetime
from pathlib import Path
import sys
from rich import box
from rich.console import Console
from rich.markup import escape
from rich.panel import Panel
from rich.prompt import IntPrompt, Prompt
from core.analyzer import calculate_session_risk, enrich_protocols
from core.capture import MAX_PACKET_COUNT, capture_packets, display_interfaces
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


def main():
    show_banner()

    console.print("[bold cyan]STEP 1[/bold cyan] — Select a network interface:\n")
    interfaces = display_interfaces()
    if not interfaces:
        console.print("[red]No network interfaces found. Exiting.[/red]")
        sys.exit(1)

    try:
        choice = IntPrompt.ask("[bold yellow]Enter interface number[/bold yellow]", default=1)
        if choice < 1 or choice > len(interfaces):
            console.print("[red]Invalid choice. Exiting.[/red]")
            sys.exit(1)

        selected = interfaces[choice - 1]
        console.print(f"\n[green]✔ Selected:[/green] [bold white]{escape(selected)}[/bold white]\n")

        count = IntPrompt.ask(
            f"[bold yellow]How many packets to capture (1-{MAX_PACKET_COUNT})[/bold yellow]",
            default=50
        )
        if count < 1 or count > MAX_PACKET_COUNT:
            console.print(f"[red]Packet count must be between 1 and {MAX_PACKET_COUNT}. Exiting.[/red]")
            sys.exit(1)
    except KeyboardInterrupt:
        console.print("\n[yellow]Aborted by user.[/yellow]")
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