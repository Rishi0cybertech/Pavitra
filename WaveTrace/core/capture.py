from collections import defaultdict
from contextlib import nullcontext
from datetime import datetime
import os
from pathlib import Path
import platform
import shutil
import sys
import psutil
import pyshark
from rich import box
from rich.console import Console
from rich.live import Live
from rich.markup import escape
from rich.panel import Panel
from rich.table import Table

console = Console()


def _find_tshark_path() -> str | None:
    """Locate tshark executable across Linux, macOS, and Windows."""
    found = shutil.which("tshark")
    if found:
        return found

    if platform.system().lower() == "windows":
        for root in (
            os.environ.get("ProgramFiles", r"C:\Program Files"),
            os.environ.get("ProgramFiles(x86)", r"C:\Program Files (x86)"),
        ):
            if root:
                cand = Path(root) / "Wireshark" / "tshark.exe"
                if cand.exists():
                    return str(cand)
    else:
        for cand in ("/usr/bin/tshark", "/usr/local/bin/tshark"):
            if Path(cand).exists():
                return cand
    return None

MAX_PACKET_COUNT = 10000

SUSPICIOUS_PORTS = {
    21: "FTP — Cleartext",
    23: "Telnet — Unencrypted",
    1337: "Hacker Port",
    4444: "Metasploit Default",
    6667: "IRC — Botnet C2",
    9001: "Tor Default",
    31337: "Elite Hacker Port",
}

CLEARTEXT_PROTOCOLS = {
    "FTP": "FTP — Cleartext protocol detected",
    "TELNET": "Telnet — Unencrypted remote access detected",
}


def get_interfaces() -> list[str]:
    """Get all available network interfaces."""
    return list(psutil.net_if_addrs().keys())


def display_interfaces() -> list[str]:
    """Show available interfaces in a styled table."""
    interfaces = get_interfaces()

    table = Table(
        title="Available Network Interfaces",
        box=box.DOUBLE_EDGE,
        title_style="bold cyan",
        header_style="bold white on dark_blue",
        border_style="cyan",
        show_lines=True
    )
    table.add_column("No.", style="bold yellow", width=5)
    table.add_column("Interface", style="bold white", width=20)
    table.add_column("Status", style="bold green", width=10)

    if_stats = psutil.net_if_stats()
    for i, iface in enumerate(interfaces, 1):
        stats = if_stats.get(iface)
        status = "[green]UP[/green]" if stats and stats.isup else "[red]DOWN[/red]"
        table.add_row(str(i), escape(iface), status)

    console.print()
    console.print(table)
    console.print()
    return interfaces


def _extract_ips(packet) -> tuple[str, str]:
    """Extract IPv4 or IPv6 source/destination addresses safely."""
    ip_layer = getattr(packet, "ip", None)
    if ip_layer is not None:
        return getattr(ip_layer, "src", "N/A"), getattr(ip_layer, "dst", "N/A")

    ipv6_layer = getattr(packet, "ipv6", None)
    if ipv6_layer is not None:
        return getattr(ipv6_layer, "src", "N/A"), getattr(ipv6_layer, "dst", "N/A")

    return "N/A", "N/A"


def _extract_ports(packet) -> list[int]:
    """Extract transport source/destination ports from TCP or UDP layers."""
    ports: list[int] = []
    for layer_name in ("tcp", "udp"):
        layer = getattr(packet, layer_name, None)
        if layer is None:
            continue
        for attr in ("dport", "sport"):
            val = getattr(layer, attr, None)
            if val is not None:
                try:
                    port_num = int(val)
                    if port_num not in ports:
                        ports.append(port_num)
                except (TypeError, ValueError):
                    pass
    return ports


def capture_packets(interface: str, packet_count: int = 50) -> dict:
    """Capture packets on a validated interface and return analyzed stats dict."""
    available = get_interfaces()
    if interface not in available:
        raise ValueError(f"Unknown network interface: {interface}")
    if not isinstance(packet_count, int) or packet_count < 1 or packet_count > MAX_PACKET_COUNT:
        raise ValueError(f"packet_count must be between 1 and {MAX_PACKET_COUNT}.")

    stats = {
        "total":      0,
        "protocols":  defaultdict(int),
        "src_ips":    defaultdict(int),
        "dst_ips":    defaultdict(int),
        "suspicious": [],
        "packets":    [],
        "start_time": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
    }

    console.print(Panel.fit(
        f"[bold cyan]WaveTrace — Network Packet Analyzer[/bold cyan]\n"
        f"[white]Interface : [yellow]{escape(interface)}[/yellow][/white]\n"
        f"[white]Capturing : [yellow]{packet_count} packets[/yellow][/white]\n"
        f"[white]Started   : [yellow]{stats['start_time']}[/yellow][/white]",
        border_style="cyan",
        title="[bold white]WAVETRACE v1.0[/bold white]",
        title_align="center"
    ))

    console.print()

    tshark_bin = _find_tshark_path()
    if tshark_bin is None:
        hint = (
            "Install Wireshark/TShark + Npcap (`winget install WiresharkFoundation.Wireshark`)."
            if platform.system().lower() == "windows"
            else "Install TShark with: sudo apt install tshark"
        )
        console.print("[red]TShark executable not found.[/red]")
        console.print(f"[yellow]Hint:[/yellow] {hint}")
        stats["end_time"] = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        return stats

    is_tty = sys.stdout.isatty()
    table = Table(
        box=box.SIMPLE_HEAVY,
        header_style="bold white on dark_blue",
        border_style="dim white",
        show_lines=False,
        expand=True
    )
    table.add_column("#",        style="dim white",    width=4)
    table.add_column("TIME",     style="cyan",         width=12)
    table.add_column("PROTOCOL", style="bold yellow",  width=10)
    table.add_column("SOURCE",   style="green",        width=20)
    table.add_column("DEST",     style="blue",         width=20)
    table.add_column("LENGTH",   style="white",        width=8)
    table.add_column("STATUS",   style="bold",         width=12)

    if not is_tty:
        print(f"[*] Live capture started on {interface} (target {packet_count} packets)...", flush=True)

    capture = None
    ctx = Live(table, refresh_per_second=4, console=console) if is_tty else nullcontext()
    with ctx:
        try:
            capture = pyshark.LiveCapture(interface=interface, tshark_path=tshark_bin)
            count = 0

            for packet in capture.sniff_continuously():
                if count >= packet_count:
                    break

                count += 1
                stats["total"] += 1

                proto = str(getattr(packet, "highest_layer", "UNKNOWN"))
                src_ip, dst_ip = _extract_ips(packet)
                length = getattr(packet, "length", "0")
                pkt_time = datetime.now().strftime("%H:%M:%S")

                stats["protocols"][proto] += 1
                if src_ip != "N/A":
                    stats["src_ips"][src_ip] += 1
                    stats["dst_ips"][dst_ip] += 1

                status = "[green]NORMAL[/green]"
                is_suspicious = False

                ports = _extract_ports(packet)
                for port in ports:
                    if port in SUSPICIOUS_PORTS:
                        reason = SUSPICIOUS_PORTS[port]
                        stats["suspicious"].append({
                            "packet": count,
                            "src":    src_ip,
                            "dst":    dst_ip,
                            "port":   port,
                            "reason": reason
                        })
                        status = "[red]⚠ SUSPICIOUS[/red]"
                        is_suspicious = True

                # Catch cleartext FTP/Telnet even on non-standard ports (e.g. 2121)
                proto_upper = proto.upper()
                if not is_suspicious and proto_upper in CLEARTEXT_PROTOCOLS:
                    stats["suspicious"].append({
                        "packet": count,
                        "src":    src_ip,
                        "dst":    dst_ip,
                        "port":   ports[0] if ports else "N/A",
                        "reason": CLEARTEXT_PROTOCOLS[proto_upper]
                    })
                    status = "[red]⚠ SUSPICIOUS[/red]"
                    is_suspicious = True

                stats["packets"].append({
                    "num":        count,
                    "time":       pkt_time,
                    "protocol":   proto,
                    "src":        src_ip,
                    "dst":        dst_ip,
                    "length":     length,
                    "suspicious": is_suspicious
                })

                if is_tty:
                    table.add_row(
                        str(count),
                        pkt_time,
                        f"[yellow]{escape(proto)}[/yellow]",
                        escape(str(src_ip)),
                        escape(str(dst_ip)),
                        escape(str(length)),
                        status
                    )
                else:
                    flag = "SUSPICIOUS" if is_suspicious else "NORMAL"
                    print(
                        f"[{count:>3}/{packet_count}] {pkt_time}  {proto:<8}  "
                        f"{src_ip} -> {dst_ip}  len={length}  [{flag}]",
                        flush=True,
                    )

        except KeyboardInterrupt:
            console.print("\n[yellow]Capture interrupted by user.[/yellow]")
        except PermissionError:
            hint = (
                "Ensure Npcap is installed (or run terminal as Administrator)."
                if platform.system().lower() == "windows"
                else "Run with pkexec/sudo or enable dumpcap non-root capture."
            )
            console.print(f"[red]Permission denied for packet capture.[/red] {hint}")
        except Exception as exc:
            console.print(f"[red]Capture error: {escape(str(exc))}[/red]")
        finally:
            if capture is not None:
                try:
                    capture.close()
                except Exception:
                    pass

    console.print()
    console.print(Panel(
        f"[bold green]✔ Capture Complete[/bold green]\n\n"
        f"[white]Total Packets    : [cyan]{stats['total']}[/cyan]\n"
        f"Unique Protocols : [cyan]{len(stats['protocols'])}[/cyan]\n"
        f"Unique Sources   : [cyan]{len(stats['src_ips'])}[/cyan]\n"
        f"Suspicious       : [red]{len(stats['suspicious'])}[/red][/white]",
        border_style="green",
        title="[bold white]CAPTURE SUMMARY[/bold white]"
    ))

    stats["end_time"] = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    return stats
