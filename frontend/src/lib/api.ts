export interface SystemDiagnostics {
  os: string;
  platform: string;
  python: string;
  is_admin: boolean;
  binaries: {
    nmap: string | null;
    tshark: string | null;
    docker: string | null;
    pkexec: string | null;
  };
  venvs: Record<string, string>;
  capture_ready_unprivileged: boolean;
  capture_note: string;
}

export interface NetraLabItem {
  name: string;
  category: string;
  url: string;
  port: number;
  service_port: number | null;
  container: string | null;
  script_key: string | null;
  web_up: boolean;
  svc_up: boolean | null;
  container_up: boolean | null;
}

export interface ReportItem {
  tool: string;
  filename: string;
  size_kb: number;
  mtime: number;
  url: string;
}

export interface ZolotoDomainState {
  recon_done: boolean;
  compromised: boolean;
  patched: boolean;
  under_attack: boolean;
  inspected: boolean;
  alerts: number;
  last_attacker_ip: string | null;
  captured_flag: string | null;
}

export interface ZolotoDomain {
  id: string;
  domain: string;
  name: string;
  short: string;
  icon: string;
  color: string;
  category: string;
  tagline: string;
  port: number;
  service: string;
  normal_data: Record<string, unknown>;
  vuln: {
    title: string;
    cwe: string;
    owasp: string;
    mitre: string;
    severity: string;
    endpoint: string;
    sample_payload: string;
    why_reason: string;
    technique: string;
    impact: string;
    flag: string;
  };
  blue_action: {
    label: string;
    patch_summary: string;
    siem_indicator: string;
    network_indicator: string;
  };
  state: ZolotoDomainState;
}

export interface ZolotoEvent {
  id: number;
  time: string;
  actor: 'RED' | 'BLUE' | 'USER' | 'SYSTEM';
  domain_id: string;
  domain: string;
  action: string;
  severity: string;
  message: string;
  technique: string;
  source_ip: string;
}

export interface ZolotoFlowHop {
  from: string;
  to: string;
  label: string;
}

export interface ZolotoFlowTrace {
  id: number;
  domain_id: string;
  domain: string;
  kind: 'recon' | 'sniff' | 'exploit' | 'blocked' | 'inspect' | 'patch' | 'block' | 'user' | 'idle';
  actor: 'RED' | 'BLUE' | 'USER' | 'SYSTEM';
  title: string;
  path: string[];
  hops: ZolotoFlowHop[];
  summary: string;
  next_hint: string;
}

export interface ZolotoSnapshot {
  role: 'red' | 'blue' | 'normal' | null;
  guided: boolean;
  auto_running: boolean;
  tick_count: number;
  blocked_ips: string[];
  last_flow?: ZolotoFlowTrace;
  stats: {
    total_domains: number;
    compromised: number;
    patched: number;
    under_attack: number;
    posture_score: number;
    grade: string;
  };
  domains: ZolotoDomain[];
  events: ZolotoEvent[];
}

export interface ZolotoTerminalResult {
  command: string;
  exit_code: number;
  lines: string[];
  flow_trace: ZolotoFlowTrace;
  state: ZolotoSnapshot;
}

export interface DrishtiGuidance {
  domain_id: string;
  domain: string;
  role: string;
  lang: 'en' | 'hi';
  step_title: string;
  why_reason: string;
  technique: string;
  impact: string;
  next_action: string;
  fix_summary: string;
  sample_payload: string;
}

let cachedToken: string | null = null;

export async function getLabToken(forceRefresh = false): Promise<string> {
  if (cachedToken && !forceRefresh) {
    return cachedToken;
  }
  const res = await fetch('/api/session', { cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`Failed to fetch session token (${res.status})`);
  }
  const data = (await res.json()) as { lab_token: string };
  cachedToken = data.lab_token;
  return cachedToken;
}

export async function postJson<T>(url: string, body: Record<string, unknown> = {}): Promise<T> {
  const token = await getLabToken();
  let res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Lab-Token': token,
    },
    body: JSON.stringify(body),
  });
  if (res.status === 403) {
    const freshToken = await getLabToken(true);
    res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Lab-Token': freshToken,
      },
      body: JSON.stringify(body),
    });
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}
