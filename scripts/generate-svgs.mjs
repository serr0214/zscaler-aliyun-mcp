import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(__dirname, '..', 'docs', 'assets');
fs.mkdirSync(outDir, { recursive: true });

const architectureSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1120 560" font-family="ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif">
  <defs>
    <marker id="arrBlue" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="#2563eb"/>
    </marker>
    <marker id="arrTeal" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="#0d9488"/>
    </marker>
    <marker id="arrAmber" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="#d97706"/>
    </marker>
  </defs>

  <rect width="1120" height="560" rx="14" fill="#0f172a"/>
  <text x="36" y="42" fill="#f8fafc" font-size="20" font-weight="700">Zscaler (ZIA / ZPA / Branch Connector) on Alibaba Cloud</text>
  <text x="36" y="64" fill="#94a3b8" font-size="12.5">Multi-AZ reference topology · CEN Transit Router (Appliance Mode) · Dual Route-Table Anti-Loop Isolation · No GWLB</text>

  <!-- Cloud Zone -->
  <rect x="36" y="92" width="220" height="430" rx="10" fill="#1e293b" stroke="#334155" stroke-width="1.5"/>
  <text x="54" y="118" fill="#cbd5e1" font-size="12" font-weight="700" letter-spacing="0.06em">USERS &amp; ZSCALER CLOUD</text>

  <rect x="56" y="140" width="180" height="68" rx="8" fill="#0f172a" stroke="#38bdf8" stroke-width="1.5"/>
  <text x="146" y="168" text-anchor="middle" fill="#f8fafc" font-size="13" font-weight="600">Client + ZCC</text>
  <text x="146" y="188" text-anchor="middle" fill="#94a3b8" font-size="11">Z-Tunnel 2.0 · 100.64.x.x</text>

  <rect x="56" y="236" width="180" height="68" rx="8" fill="#0f172a" stroke="#0d9488" stroke-width="1.5"/>
  <text x="146" y="264" text-anchor="middle" fill="#f8fafc" font-size="13" font-weight="600">ZPA Service Edge</text>
  <text x="146" y="284" text-anchor="middle" fill="#94a3b8" font-size="11">Zero-Trust Broker</text>

  <rect x="56" y="332" width="180" height="68" rx="8" fill="#0f172a" stroke="#2563eb" stroke-width="1.5"/>
  <text x="146" y="360" text-anchor="middle" fill="#f8fafc" font-size="13" font-weight="600">ZIA Cloud (ZEN)</text>
  <text x="146" y="380" text-anchor="middle" fill="#94a3b8" font-size="11">FW · URL · IPS · DNS · SSL</text>

  <rect x="56" y="428" width="180" height="68" rx="8" fill="#0f172a" stroke="#64748b" stroke-dasharray="4 3" stroke-width="1.2"/>
  <text x="146" y="456" text-anchor="middle" fill="#e2e8f0" font-size="13" font-weight="600">Enterprise IdP</text>
  <text x="146" y="476" text-anchor="middle" fill="#94a3b8" font-size="11">SAML 2.0 + SCIM (Bypass)</text>

  <!-- Alibaba Cloud Box -->
  <rect x="292" y="92" width="792" height="430" rx="10" fill="#111827" stroke="#334155" stroke-width="1.5"/>
  <text x="312" y="118" fill="#cbd5e1" font-size="12" font-weight="700" letter-spacing="0.06em">ALIBABA CLOUD REGION (MULTI-AZ)</text>

  <!-- NAT GW -->
  <rect x="316" y="328" width="150" height="76" rx="8" fill="#1e293b" stroke="#d97706" stroke-width="1.6"/>
  <text x="391" y="356" text-anchor="middle" fill="#fbbf24" font-size="13" font-weight="700">NAT Gateway</text>
  <text x="391" y="375" text-anchor="middle" fill="#e2e8f0" font-size="11">Fixed SNAT EIP</text>
  <text x="391" y="391" text-anchor="middle" fill="#94a3b8" font-size="10">203.0.113.10 (example)</text>

  <!-- Connector VPC -->
  <rect x="498" y="136" width="328" height="364" rx="8" fill="#0f172a" stroke="#475569" stroke-width="1.4"/>
  <text x="514" y="158" fill="#e2e8f0" font-size="12" font-weight="700">Connector VPC (10.10.0.0/24)</text>

  <!-- rt-conn-system -->
  <rect x="516" y="172" width="292" height="196" rx="6" fill="#172033" stroke="#334155" stroke-width="1"/>
  <text x="528" y="191" fill="#94a3b8" font-size="10.5" font-weight="600">rt-conn-system (0.0.0.0/0 → NAT GW)</text>

  <rect x="530" y="204" width="126" height="62" rx="6" fill="#0f172a" stroke="#0d9488" stroke-width="1.3"/>
  <text x="593" y="229" text-anchor="middle" fill="#f8fafc" font-size="11.5" font-weight="600">ZPA AC-01 (AZ-e)</text>
  <text x="593" y="247" text-anchor="middle" fill="#94a3b8" font-size="10">RHEL 9 · 10.10.0.10</text>

  <rect x="668" y="204" width="126" height="62" rx="6" fill="#0f172a" stroke="#0d9488" stroke-width="1.3"/>
  <text x="731" y="229" text-anchor="middle" fill="#f8fafc" font-size="11.5" font-weight="600">ZPA AC-02 (AZ-f)</text>
  <text x="731" y="247" text-anchor="middle" fill="#94a3b8" font-size="10">RHEL 9 · 10.10.0.74</text>

  <rect x="530" y="280" width="82" height="74" rx="6" fill="#0f172a" stroke="#2563eb" stroke-width="1.3"/>
  <text x="571" y="303" text-anchor="middle" fill="#f8fafc" font-size="11" font-weight="600">BC-01</text>
  <text x="571" y="320" text-anchor="middle" fill="#60a5fa" font-size="9.5">0.0.0.0/1</text>
  <text x="571" y="336" text-anchor="middle" fill="#94a3b8" font-size="9">Svc .196</text>

  <rect x="621" y="280" width="82" height="74" rx="6" fill="#0f172a" stroke="#2563eb" stroke-width="1.3"/>
  <text x="662" y="303" text-anchor="middle" fill="#f8fafc" font-size="11" font-weight="600">BC-02</text>
  <text x="662" y="320" text-anchor="middle" fill="#60a5fa" font-size="9.5">128.0.0.0/1</text>
  <text x="662" y="336" text-anchor="middle" fill="#94a3b8" font-size="9">Svc .212</text>

  <rect x="712" y="280" width="82" height="74" rx="6" fill="#0f172a" stroke="#64748b" stroke-dasharray="4 3" stroke-width="1.3"/>
  <text x="753" y="303" text-anchor="middle" fill="#e2e8f0" font-size="11" font-weight="600">BC-03</text>
  <text x="753" y="320" text-anchor="middle" fill="#94a3b8" font-size="9.5">0/0 Fallback</text>
  <text x="753" y="336" text-anchor="middle" fill="#94a3b8" font-size="9">Svc .197</text>

  <!-- rt-bc-tr-custom -->
  <rect x="516" y="384" width="292" height="100" rx="6" fill="#172033" stroke="#d97706" stroke-width="1.2"/>
  <text x="528" y="405" fill="#fbbf24" font-size="11" font-weight="700">rt-bc-tr-custom (TR Dedicated VSwitches)</text>
  <text x="528" y="425" fill="#cbd5e1" font-size="10.2">• ZIA VIP CIDRs  →  NAT GW (Anti-Loop)</text>
  <text x="528" y="443" fill="#cbd5e1" font-size="10.2">• 0.0.0.0/1  →  BC-01 Svc ENI</text>
  <text x="528" y="461" fill="#cbd5e1" font-size="10.2">• 128.0.0.0/1  →  BC-02 Svc ENI   |   0/0  →  BC-03</text>

  <!-- CEN TR + App VPC -->
  <rect x="858" y="136" width="204" height="128" rx="8" fill="#1e293b" stroke="#6366f1" stroke-width="1.6"/>
  <text x="960" y="170" text-anchor="middle" fill="#c7d2fe" font-size="13.5" font-weight="700">CEN Transit Router</text>
  <text x="960" y="192" text-anchor="middle" fill="#94a3b8" font-size="11">Appliance Mode: Enabled</text>
  <text x="960" y="212" text-anchor="middle" fill="#94a3b8" font-size="10.5">0.0.0.0/0 → Connector VPC</text>
  <text x="960" y="229" text-anchor="middle" fill="#94a3b8" font-size="10.5">10.20.0.0/24 → App VPC</text>

  <rect x="858" y="308" width="204" height="192" rx="8" fill="#0f172a" stroke="#475569" stroke-width="1.4"/>
  <text x="876" y="332" fill="#e2e8f0" font-size="12" font-weight="700">App VPC (10.20.0.0/24)</text>
  <rect x="880" y="356" width="160" height="82" rx="6" fill="#172033" stroke="#0d9488" stroke-width="1.3"/>
  <text x="960" y="384" text-anchor="middle" fill="#f8fafc" font-size="12.5" font-weight="600">Private App ECS</text>
  <text x="960" y="403" text-anchor="middle" fill="#94a3b8" font-size="10.5">10.20.0.11:443</text>
  <text x="960" y="421" text-anchor="middle" fill="#34d399" font-size="10">No Public IP</text>
  <text x="876" y="468" fill="#94a3b8" font-size="10">rt-app-vpc: 0/0 → CEN TR</text>
  <text x="876" y="485" fill="#94a3b8" font-size="10">app-poc.example.com</text>

  <!-- Links -->
  <line x1="146" y1="208" x2="146" y2="236" stroke="#0d9488" stroke-width="2" marker-end="url(#arrTeal)"/>
  <path d="M 236 270 L 391 270 L 391 235 L 530 235" fill="none" stroke="#0d9488" stroke-width="2" marker-end="url(#arrTeal)"/>
  <line x1="316" y1="366" x2="236" y2="366" stroke="#2563eb" stroke-width="2.2" marker-end="url(#arrBlue)"/>
  <path d="M 516 330 L 466 352" fill="none" stroke="#2563eb" stroke-width="2" marker-end="url(#arrBlue)"/>
  <path d="M 516 422 L 466 382" fill="none" stroke="#d97706" stroke-width="2" stroke-dasharray="5 3" marker-end="url(#arrAmber)"/>
  <line x1="662" y1="384" x2="662" y2="354" stroke="#2563eb" stroke-width="2" marker-end="url(#arrBlue)"/>
  <path d="M 808 434 L 836 434 L 836 200 L 858 200" fill="none" stroke="#2563eb" stroke-width="2" marker-start="url(#arrBlue)"/>
  <path d="M 794 235 L 830 235 L 830 180 L 858 180" fill="none" stroke="#0d9488" stroke-width="2" marker-end="url(#arrTeal)"/>
  <line x1="960" y1="308" x2="960" y2="264" stroke="#2563eb" stroke-width="2" marker-start="url(#arrBlue)" marker-end="url(#arrBlue)"/>

  <!-- Legend -->
  <line x1="36" y1="542" x2="64" y2="542" stroke="#0d9488" stroke-width="2.5"/>
  <text x="72" y="546" fill="#cbd5e1" font-size="11">ZPA Private App Inbound</text>
  <line x1="238" y1="542" x2="266" y2="542" stroke="#2563eb" stroke-width="2.5"/>
  <text x="274" y="546" fill="#cbd5e1" font-size="11">BC → ZIA Outbound Egress</text>
  <line x1="448" y1="542" x2="476" y2="542" stroke="#d97706" stroke-width="2.5" stroke-dasharray="5 3"/>
  <text x="484" y="546" fill="#cbd5e1" font-size="11">ZIA VIP Anti-Loop Bypass</text>
</svg>`;

const trafficFlowsSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1120 300" font-family="ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif">
  <rect width="1120" height="300" rx="14" fill="#0f172a"/>
  <text x="32" y="38" fill="#f8fafc" font-size="18" font-weight="700">Four Core Traffic Paths &amp; Failover Mechanics</text>
  <text x="32" y="58" fill="#94a3b8" font-size="12">Sanitized logical path summary · Interactive version available at GitHub Pages</text>

  <!-- Row 1 -->
  <rect x="32" y="80" width="1056" height="44" rx="7" fill="#1e293b" stroke="#0d9488" stroke-width="1.2"/>
  <text x="48" y="106" fill="#2dd4bf" font-size="12" font-weight="700">1. ZPA Inbound</text>
  <text x="190" y="106" fill="#e2e8f0" font-size="11.5">ZCC (100.64.x.x)  →  ZPA Service Edge  →  App Connector (outbound TLS)  →  CEN TR  →  App ECS :443</text>

  <!-- Row 2 -->
  <rect x="32" y="136" width="1056" height="44" rx="7" fill="#1e293b" stroke="#2563eb" stroke-width="1.2"/>
  <text x="48" y="162" fill="#60a5fa" font-size="12" font-weight="700">2. BC → ZIA Egress</text>
  <text x="190" y="162" fill="#e2e8f0" font-size="11.5">App ECS  →  CEN TR (Appliance Mode)  →  rt-bc-tr-custom (/1)  →  BC Svc ENI  →  NAT GW  →  ZIA ZEN</text>

  <!-- Row 3 -->
  <rect x="32" y="192" width="1056" height="44" rx="7" fill="#1e293b" stroke="#d97706" stroke-width="1.2"/>
  <text x="48" y="218" fill="#fbbf24" font-size="12" font-weight="700">3. Anti-Loop Bypass</text>
  <text x="190" y="218" fill="#e2e8f0" font-size="11.5">BC Outer Tunnel (ZIA VIP CIDR)  →  rt-bc-tr-custom (NatGateway rule)  →  NAT GW SNAT  →  ZIA Cloud</text>

  <!-- Row 4 -->
  <rect x="32" y="248" width="1056" height="36" rx="7" fill="#172033" stroke="#64748b" stroke-width="1"/>
  <text x="48" y="270" fill="#cbd5e1" font-size="12" font-weight="700">4. N+1 Failover</text>
  <text x="190" y="270" fill="#cbd5e1" font-size="11.5">TCP :50035 probe (HTTP 400 = OK)  →  Withdraw failed /1 route  →  Fallback 0.0.0.0/0 takes over on BC-03</text>
</svg>`;

fs.writeFileSync(path.join(outDir, 'architecture.svg'), architectureSvg, 'utf8');
fs.writeFileSync(path.join(outDir, 'traffic-flows.svg'), trafficFlowsSvg, 'utf8');
console.log('Generated docs/assets/architecture.svg and docs/assets/traffic-flows.svg');
