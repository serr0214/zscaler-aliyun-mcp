export type ChecklistScope =
  | 'all'
  | 'zpa-sso'
  | 'bc-routing'
  | 'zia-security'
  | 'ha-failover'
  | 'ztunnel-diagnostics';

export interface ChecklistItem {
  id: string;
  category: string;
  title: string;
  precondition: string;
  commands: string[];
  expectedResult: string;
  verificationLocation: string;
}

export interface ChecklistOutput {
  scope: ChecklistScope;
  appDomain: string;
  idpDomain: string;
  totalItems: number;
  items: ChecklistItem[];
  troubleshootingNotes: string[];
}

export function generatePocChecklist(options: {
  scope?: ChecklistScope;
  appDomain?: string;
  idpDomain?: string;
  bcServiceIps?: string[];
}): ChecklistOutput {
  const scope: ChecklistScope = options.scope ?? 'all';
  const appDomain = options.appDomain?.trim() || 'app-poc.example.com';
  const idpDomain = options.idpDomain?.trim() || 'idp.example.com';
  const bcIps = options.bcServiceIps && options.bcServiceIps.length > 0
    ? options.bcServiceIps
    : ['10.10.0.196', '10.10.0.217', '10.10.0.197'];

  const allItems: Array<ChecklistItem & { group: ChecklistScope }> = [
    {
      id: 'ZPA-01',
      group: 'zpa-sso',
      category: 'ZPA & SSO',
      title: 'Synthetic IP interception and /healthz check',
      precondition: 'ZCC logged in; App Segment publishes FQDN excluding IdP domain.',
      commands: [
        `nslookup ${appDomain}`,
        `curl -i https://${appDomain}/healthz`,
      ],
      expectedResult: 'DNS resolves to 100.64.x.x synthetic IP; /healthz returns HTTP 200 without certificate warning.',
      verificationLocation: 'ZPA Diagnostics > Live Logs (filter by application FQDN)',
    },
    {
      id: 'ZPA-02',
      group: 'zpa-sso',
      category: 'ZPA & SSO',
      title: 'IdP SSL bypass and silent SSO redirect verification',
      precondition: `ZIA SSL Inspection bypass rule placed above decrypt rules for ${idpDomain}.`,
      commands: [
        `curl -sSI https://${idpDomain} | head -n 10`,
        'Open incognito browser > DevTools (Preserve log) > sign in via SSO',
      ],
      expectedResult: 'IdP certificate is NOT issued by Zscaler Root CA; SSL Decrypted = No; no redirect loop or double password prompt.',
      verificationLocation: 'ZIA Data Explorer > Web Insights (SSL/TLS Inspected column)',
    },
    {
      id: 'ZPA-03',
      group: 'zpa-sso',
      category: 'ZPA & SSO',
      title: 'Zero public exposure verification (ZCC disabled)',
      precondition: 'App ECS has no public IP and allows ingress only from App Connector subnet.',
      commands: [
        'Disable/exit ZCC client',
        'ipconfig /flushdns  # Windows',
        `curl -i --max-time 5 https://${appDomain}/healthz`,
      ],
      expectedResult: 'Request fails (DNS error or connection timeout).',
      verificationLocation: 'Client terminal and browser',
    },
    {
      id: 'BC-01',
      group: 'bc-routing',
      category: 'BC Routing',
      title: 'Workload egress inspection through Branch Connector',
      precondition: 'App VPC 0.0.0.0/0 -> CEN TR (Appliance Mode) -> rt-bc-tr-custom -> BC Service ENI.',
      commands: [
        'curl -s https://ip.zscaler.com',
        'curl -I --max-time 10 https://www.example.com',
      ],
      expectedResult: 'ip.zscaler.com confirms traffic traverses ZIA enforcement node with expected Location.',
      verificationLocation: 'ZIA Data Explorer > Web Insights / Firewall Insights',
    },
    {
      id: 'BC-02',
      group: 'bc-routing',
      category: 'BC Routing',
      title: 'Anti-loop and RFC1918 / CGNAT bypass check',
      precondition: 'ZIA ZEN VIP CIDRs point directly to NAT Gateway in rt-bc-tr-custom.',
      commands: [
        'traceroute -n 165.225.0.1',
        'curl -s --max-time 5 http://169.254.169.254/latest/meta-data/ || true',
      ],
      expectedResult: 'ZIA VIP traffic exits via NAT GW without hairpinning back into BC Service ENI; internal traffic stays local.',
      verificationLocation: 'Alibaba Cloud VPC Route Table diagnostics & BC logs',
    },
    {
      id: 'ZIA-01',
      group: 'zia-security',
      category: 'ZIA Security',
      title: 'Cloud Firewall high-risk outbound port block',
      precondition: 'Firewall Filtering rule blocks SMB/SSH/Telnet with Full Logging enabled.',
      commands: [
        'nc -zv -w 5 203.0.113.10 22',
        'nc -zv -w 5 203.0.113.10 23',
      ],
      expectedResult: 'Outbound TCP 22/23 connection is dropped; audit log records Block/Drop action.',
      verificationLocation: 'ZIA Data Explorer > Firewall Insights',
    },
    {
      id: 'ZIA-02',
      group: 'zia-security',
      category: 'ZIA Security',
      title: 'URL filtering, IPS/ATP, and DNS Control check',
      precondition: 'URL Filtering, Default Cloud IPS, and DNS Control policies enabled.',
      commands: [
        'curl -i --max-time 8 https://www.eicar.org/download/eicar.com.txt',
        'nslookup test-blocked-category.example.com',
      ],
      expectedResult: 'Malicious/test payloads are blocked and categorized; DNS and Web/IPS events appear in logs.',
      verificationLocation: 'ZIA Data Explorer > Web Insights / DNS Insights',
    },
    {
      id: 'HA-01',
      group: 'ha-failover',
      category: 'HA & Failover',
      title: 'Branch Connector :50035 health probe & N+1 route failover',
      precondition: 'rt-bc-tr-custom contains /1 active routes and 0.0.0.0/0 standby route.',
      commands: [
        ...bcIps.map((ip) => `curl -si --max-time 3 http://${ip}:50035/ | head -n 5`),
        '# Simulate failover: withdraw a /1 route in rt-bc-tr-custom and re-verify',
        'curl -s --max-time 5 https://ip.zscaler.com',
      ],
      expectedResult: 'Each healthy BC returns HTTP 400 Bad Request on :50035; withdrawing a /1 route shifts egress to standby BC.',
      verificationLocation: 'Alibaba Cloud VPC custom route table & continuous curl output',
    },
    {
      id: 'HA-02',
      group: 'ha-failover',
      category: 'HA & Failover',
      title: 'ZPA App Connector cross-AZ failover',
      precondition: '2+ App Connectors in the same Server Group across two AZs.',
      commands: [
        'sudo systemctl stop zpa-connector  # On active AC-01 only',
        `for i in $(seq 1 15); do curl -s -o /dev/null -w "%{http_code}\\n" https://${appDomain}/healthz; sleep 2; done`,
        'sudo systemctl start zpa-connector # Restore AC-01 after test',
      ],
      expectedResult: 'New connections fail over automatically to AC-02 within 30 seconds.',
      verificationLocation: 'ZPA Diagnostics > Live Logs (App Connector column)',
    },
    {
      id: 'ZT-01',
      group: 'ztunnel-diagnostics',
      category: 'Z-Tunnel 2.0',
      title: 'Verify non-browser desktop app visibility (Windows vs macOS)',
      precondition: 'Endpoint running ZCC with Z-Tunnel 2.0 enabled.',
      commands: [
        'Check ZCC Packet Filter vs Route-Based driver mode in Forwarding Profile',
        'Inspect whether app uses certificate pinning or direct IP connections bypassing Web Insights',
        'Filter ZIA Firewall Insights and Tunnel Insights alongside Web Insights',
      ],
      expectedResult: 'Non-HTTP / pinned traffic appears in Firewall Insights / Tunnel Insights even when absent from Web Insights; add App/SSL bypass only after confirming pinned domain.',
      verificationLocation: 'ZIA Data Explorer > Firewall Insights / Tunnel Insights & ZCC Client Logs',
    },
  ];

  const items = scope === 'all'
    ? allItems
    : allItems.filter((item) => item.group === scope);

  return {
    scope,
    appDomain,
    idpDomain,
    totalItems: items.length,
    items: items.map(({ group: _g, ...rest }) => rest),
    troubleshootingNotes: [
      'If a ZCC user reaches public ports despite a Firewall Block rule, verify the ZIA Forwarding Profile uses Z-Tunnel 2.0 rather than Proxy-only/PAC.',
      'Never stage SSH private keys or ad-hoc binaries inside /tmp on cloud hosts to avoid triggering host-based EDR/CSPM alerts.',
      'Always remove temporary permissive test rules (e.g., outbound port 8080 exceptions) once PoC acceptance concludes.',
    ],
  };
}
