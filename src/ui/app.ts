import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
} from '@modelcontextprotocol/ext-apps';
import {
  type ArchitectureDesign,
  type TopologyMode,
  designAliyunArchitecture,
} from '../core/architecture.js';
import { generateAliyunTerraform } from '../core/terraform.js';

type PathFilter = 'all' | 'zpa-inbound' | 'bc-zia-outbound' | 'direct-antiloop' | 'n1-failover';

let currentDesign: ArchitectureDesign = designAliyunArchitecture({});
let activePath: PathFilter = 'all';
let connectedMcpApp: App | null = null;

function esc(str: string): string {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function clsForPath(tags: string[]): string {
  if (activePath === 'all') return 'hi';
  return tags.includes(activePath) ? 'hi' : 'dim';
}

function renderTopologySvg(d: ArchitectureDesign): string {
  const bc1 = d.bcNodes[0];
  const bc2 = d.bcNodes[1];
  const bc3 = d.bcNodes[2];
  const ac1 = d.acNodes[0];
  const ac2 = d.acNodes[1];
  const appSampleIp = d.appVpcCidr.split('/')[0].replace(/\.\d+$/, '.11');

  const isGwlb = d.topologyMode === 'gwlb-experimental';
  const modeLabel =
    d.topologyMode === 'gwlb-experimental'
      ? 'GWLB Mode (NO-GO Gap Analysis)'
      : d.topologyMode === 'vpn-dual-tunnel'
        ? 'Dual IPsec VPN Mode'
        : 'No GWLB · Custom Route Table';

  const bcNodesSvg = d.bcNodes
    .slice(0, 3)
    .map((node, i) => {
      const x = 530 + i * 91;
      const isStandby = i === 2;
      const stroke = isStandby ? '#64748b' : '#3b82f6';
      const dash = isStandby ? 'stroke-dasharray="4 3"' : '';
      const groupTags = isStandby
        ? ['n1-failover', 'direct-antiloop']
        : i === 0
          ? ['bc-zia-outbound', 'direct-antiloop']
          : ['bc-zia-outbound', 'n1-failover'];
      const prefixLabel = i === 0 ? '0.0.0.0/1' : i === 1 ? '128.0.0.0/1' : '0/0 Standby';
      return `<g class="${clsForPath(groupTags)}">
        <rect x="${x}" y="274" width="82" height="74" rx="6" fill="#0f172a" stroke="${stroke}" ${dash} stroke-width="1.4"/>
        <text x="${x + 41}" y="297" text-anchor="middle" fill="#f8fafc" font-size="11" font-weight="700">${esc(node.name.replace('ecs-', '').toUpperCase())}</text>
        <text x="${x + 41}" y="314" text-anchor="middle" fill="${isStandby ? '#cbd5e1' : '#60a5fa'}" font-size="9.5">${esc(prefixLabel)}</text>
        <text x="${x + 41}" y="330" text-anchor="middle" fill="#94a3b8" font-size="9">Svc ${esc(node.serviceIp.split('.').slice(2).join('.'))}</text>
      </g>`;
    })
    .join('');

  const gwlbBanner = isGwlb
    ? `<g>
        <rect x="516" y="138" width="292" height="24" rx="5" fill="#7f1d1d" stroke="#ef4444" stroke-width="1"/>
        <text x="662" y="154" text-anchor="middle" fill="#fecaca" font-size="10.5" font-weight="700">GWLB GENEVE INCOMPATIBLE (NO-GO)</text>
      </g>`
    : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1120 515" font-family="ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif">
    <defs>
      <marker id="mBlue" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
        <path d="M 0 1 L 10 5 L 0 9 z" fill="#3b82f6"/>
      </marker>
      <marker id="mTeal" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
        <path d="M 0 1 L 10 5 L 0 9 z" fill="#0d9488"/>
      </marker>
      <marker id="mAmber" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
        <path d="M 0 1 L 10 5 L 0 9 z" fill="#f59e0b"/>
      </marker>
      <marker id="mIndigo" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
        <path d="M 0 1 L 10 5 L 0 9 z" fill="#818cf8"/>
      </marker>
    </defs>

    <rect width="1120" height="515" rx="10" fill="#0f172a"/>
    <text x="30" y="34" fill="#f8fafc" font-size="16" font-weight="700">${esc(d.region)} · ${esc(modeLabel)}</text>
    <text x="30" y="53" fill="#94a3b8" font-size="11.5">AZs: ${esc(d.azs.join(' / '))} · Connector VPC: ${esc(d.connectorVpcCidr)} · App VPC: ${esc(d.appVpcCidr)}</text>

    <!-- Left Cloud Column -->
    <rect x="28" y="74" width="224" height="414" rx="9" fill="#1e293b" stroke="#334155" stroke-width="1.3"/>
    <text x="44" y="96" fill="#cbd5e1" font-size="11" font-weight="700" letter-spacing="0.05em">USERS &amp; ZSCALER CLOUD</text>

    <g class="${clsForPath(['zpa-inbound'])}">
      <rect x="46" y="114" width="188" height="66" rx="7" fill="#0f172a" stroke="#38bdf8" stroke-width="1.4"/>
      <text x="140" y="141" text-anchor="middle" fill="#f8fafc" font-size="12.5" font-weight="600">Client + ZCC</text>
      <text x="140" y="160" text-anchor="middle" fill="#94a3b8" font-size="10.5">Z-Tunnel 2.0 · 100.64.x.x</text>
    </g>

    <g class="${clsForPath(['zpa-inbound'])}">
      <rect x="46" y="202" width="188" height="66" rx="7" fill="#0f172a" stroke="#0d9488" stroke-width="1.4"/>
      <text x="140" y="229" text-anchor="middle" fill="#f8fafc" font-size="12.5" font-weight="600">ZPA Service Edge</text>
      <text x="140" y="248" text-anchor="middle" fill="#94a3b8" font-size="10.5">Zero-Trust Broker</text>
    </g>

    <g class="${clsForPath(['bc-zia-outbound', 'direct-antiloop', 'n1-failover'])}">
      <rect x="46" y="294" width="188" height="68" rx="7" fill="#0f172a" stroke="#3b82f6" stroke-width="1.4"/>
      <text x="140" y="322" text-anchor="middle" fill="#f8fafc" font-size="12.5" font-weight="600">ZIA Cloud (ZEN)</text>
      <text x="140" y="341" text-anchor="middle" fill="#94a3b8" font-size="10.5">FW · URL · IPS · DNS · SSL</text>
    </g>

    <g class="${clsForPath(['zpa-inbound'])}">
      <rect x="46" y="390" width="188" height="68" rx="7" fill="#0f172a" stroke="#64748b" stroke-dasharray="4 3" stroke-width="1.2"/>
      <text x="140" y="418" text-anchor="middle" fill="#e2e8f0" font-size="12" font-weight="600">Enterprise IdP</text>
      <text x="140" y="437" text-anchor="middle" fill="#94a3b8" font-size="10">SAML 2.0 + SCIM (SSL Bypass)</text>
    </g>

    <!-- Alibaba Cloud Container -->
    <rect x="284" y="74" width="808" height="414" rx="9" fill="#111827" stroke="#334155" stroke-width="1.3"/>
    <text x="302" y="96" fill="#cbd5e1" font-size="11" font-weight="700" letter-spacing="0.05em">ALIBABA CLOUD REGION (${esc(d.region.toUpperCase())})</text>

    <!-- NAT GW -->
    <g class="${clsForPath(['zpa-inbound', 'bc-zia-outbound', 'direct-antiloop', 'n1-failover'])}">
      <rect x="308" y="294" width="152" height="72" rx="7" fill="#1e293b" stroke="#f59e0b" stroke-width="1.5"/>
      <text x="384" y="321" text-anchor="middle" fill="#fbbf24" font-size="12.5" font-weight="700">NAT Gateway</text>
      <text x="384" y="340" text-anchor="middle" fill="#e2e8f0" font-size="10.5">Shared SNAT EIP</text>
      <text x="384" y="355" text-anchor="middle" fill="#94a3b8" font-size="9.5">203.0.113.10 (example)</text>
    </g>

    <!-- Connector VPC -->
    <rect x="496" y="112" width="332" height="360" rx="8" fill="#0f172a" stroke="#475569" stroke-width="1.3"/>
    <text x="514" y="132" fill="#e2e8f0" font-size="11.5" font-weight="700">Connector VPC (${esc(d.connectorVpcCidr)})</text>
    ${gwlbBanner}

    <!-- rt-conn-system -->
    <rect x="516" y="168" width="292" height="192" rx="6" fill="#172033" stroke="#334155" stroke-width="1"/>
    <text x="528" y="186" fill="#94a3b8" font-size="10" font-weight="600">rt-conn-system (0.0.0.0/0 → NAT GW)</text>

    <g class="${clsForPath(['zpa-inbound'])}">
      <rect x="530" y="198" width="126" height="60" rx="6" fill="#0f172a" stroke="#0d9488" stroke-width="1.3"/>
      <text x="593" y="222" text-anchor="middle" fill="#f8fafc" font-size="11" font-weight="600">${ac1 ? 'ZPA AC-01' : 'AC Disabled'}</text>
      <text x="593" y="240" text-anchor="middle" fill="#94a3b8" font-size="9.5">${ac1 ? esc(ac1.ip) : 'Optional'}</text>
    </g>
    <g class="${clsForPath(['zpa-inbound'])}">
      <rect x="668" y="198" width="126" height="60" rx="6" fill="#0f172a" stroke="#0d9488" stroke-width="1.3"/>
      <text x="731" y="222" text-anchor="middle" fill="#f8fafc" font-size="11" font-weight="600">${ac2 ? 'ZPA AC-02' : 'Single AZ'}</text>
      <text x="731" y="240" text-anchor="middle" fill="#94a3b8" font-size="9.5">${ac2 ? esc(ac2.ip) : '—'}</text>
    </g>

    ${bcNodesSvg}

    <!-- rt-bc-tr-custom -->
    <g class="${clsForPath(['bc-zia-outbound', 'direct-antiloop', 'n1-failover'])}">
      <rect x="516" y="372" width="292" height="86" rx="6" fill="#172033" stroke="#f59e0b" stroke-width="1.2"/>
      <text x="528" y="392" fill="#fbbf24" font-size="10.5" font-weight="700">rt-bc-tr-custom (TR Attachment VSwitches)</text>
      <text x="528" y="411" fill="#cbd5e1" font-size="10">• ZIA VIP CIDRs → NAT GW (Anti-Loop)</text>
      <text x="528" y="427" fill="#cbd5e1" font-size="10">• 0/1 → ${esc(bc1 ? bc1.name : 'BC-01')}   |   128/1 → ${esc(bc2 ? bc2.name : bc1?.name ?? 'BC-02')}</text>
      <text x="528" y="443" fill="#94a3b8" font-size="10">• 0.0.0.0/0 → ${esc(bc3 ? `${bc3.name} (N+1 Standby)` : 'Active Fallback')}</text>
    </g>

    <!-- CEN TR & App VPC -->
    <g class="${clsForPath(['zpa-inbound', 'bc-zia-outbound', 'n1-failover'])}">
      <rect x="862" y="112" width="206" height="122" rx="8" fill="#1e293b" stroke="#6366f1" stroke-width="1.5"/>
      <text x="965" y="144" text-anchor="middle" fill="#c7d2fe" font-size="13" font-weight="700">CEN Transit Router</text>
      <text x="965" y="165" text-anchor="middle" fill="#94a3b8" font-size="10.5">Appliance Mode: Enabled</text>
      <text x="965" y="185" text-anchor="middle" fill="#cbd5e1" font-size="10">0.0.0.0/0 → Connector VPC</text>
      <text x="965" y="202" text-anchor="middle" fill="#cbd5e1" font-size="10">${esc(d.appVpcCidr)} → App VPC</text>
    </g>

    <g class="${clsForPath(['zpa-inbound', 'bc-zia-outbound', 'n1-failover'])}">
      <rect x="862" y="282" width="206" height="190" rx="8" fill="#0f172a" stroke="#475569" stroke-width="1.3"/>
      <text x="880" y="306" fill="#e2e8f0" font-size="11.5" font-weight="700">App VPC (${esc(d.appVpcCidr)})</text>
      <rect x="884" y="328" width="162" height="80" rx="6" fill="#172033" stroke="#0d9488" stroke-width="1.3"/>
      <text x="965" y="356" text-anchor="middle" fill="#f8fafc" font-size="12" font-weight="600">Private App ECS</text>
      <text x="965" y="375" text-anchor="middle" fill="#94a3b8" font-size="10.5">${esc(appSampleIp)}:443</text>
      <text x="965" y="393" text-anchor="middle" fill="#34d399" font-size="10">Zero Public IP</text>
      <text x="880" y="438" fill="#94a3b8" font-size="10">rt-app-vpc: 0/0 → CEN TR</text>
      <text x="880" y="454" fill="#94a3b8" font-size="10">app-poc.example.com</text>
    </g>

    <!-- Arrows: ZPA Inbound -->
    <g class="${clsForPath(['zpa-inbound'])}">
      <line x1="140" y1="180" x2="140" y2="202" stroke="#0d9488" stroke-width="2.2" marker-end="url(#mTeal)"/>
      <path d="M 234 235 L 384 235 L 384 226 L 530 226" fill="none" stroke="#0d9488" stroke-width="2.2" marker-end="url(#mTeal)"/>
      <path d="M 794 228 L 836 228 L 836 164 L 862 164" fill="none" stroke="#0d9488" stroke-width="2.2" marker-end="url(#mTeal)"/>
    </g>

    <!-- Arrows: BC -> ZIA -->
    <g class="${clsForPath(['bc-zia-outbound'])}">
      <line x1="965" y1="282" x2="965" y2="234" stroke="#3b82f6" stroke-width="2.2" marker-end="url(#mBlue)" marker-start="url(#mBlue)"/>
      <path d="M 862 186 L 840 186 L 840 412 L 808 412" fill="none" stroke="#3b82f6" stroke-width="2.2" marker-end="url(#mBlue)"/>
      <line x1="662" y1="372" x2="662" y2="348" stroke="#3b82f6" stroke-width="2.2" marker-end="url(#mBlue)"/>
      <path d="M 516 312 L 460 324" fill="none" stroke="#3b82f6" stroke-width="2.2" marker-end="url(#mBlue)"/>
      <line x1="308" y1="328" x2="234" y2="328" stroke="#3b82f6" stroke-width="2.2" marker-end="url(#mBlue)"/>
    </g>

    <!-- Arrows: Anti-loop -->
    <g class="${clsForPath(['direct-antiloop'])}">
      <path d="M 516 410 L 460 350" fill="none" stroke="#f59e0b" stroke-width="2.4" stroke-dasharray="6 3" marker-end="url(#mAmber)"/>
      <line x1="308" y1="342" x2="234" y2="342" stroke="#f59e0b" stroke-width="2" stroke-dasharray="6 3" marker-end="url(#mAmber)"/>
    </g>

    <!-- Arrows: N+1 Failover -->
    <g class="${clsForPath(['n1-failover'])}">
      <path d="M 753 372 L 753 348" fill="none" stroke="#818cf8" stroke-width="2.4" stroke-dasharray="5 3" marker-end="url(#mIndigo)"/>
      <path d="M 808 430 L 848 430 L 848 202 L 862 202" fill="none" stroke="#818cf8" stroke-width="2" stroke-dasharray="5 3" marker-end="url(#mIndigo)"/>
    </g>
  </svg>`;
}

function render(): void {
  const svgHost = document.getElementById('svg-host');
  const caption = document.getElementById('path-caption');
  const tabRoutes = document.getElementById('tab-routes');
  const tabSubnets = document.getElementById('tab-subnets');
  const tabAnalysis = document.getElementById('tab-analysis');
  const tfCode = document.getElementById('tf-code');

  if (svgHost) svgHost.innerHTML = renderTopologySvg(currentDesign);

  if (caption) {
    if (activePath === 'all') {
      caption.innerHTML =
        '<strong>All paths active.</strong> Select a path filter above to isolate ZPA inbound, BC → ZIA outbound, anti-loop bypass, or N+1 route failover.';
    } else {
      const p = currentDesign.trafficPaths.find((x) => x.id === activePath);
      if (p) {
        caption.innerHTML = `<strong>${esc(p.name)}:</strong> ${p.hops.map(esc).join(' → ')} — ${esc(p.description)}`;
      }
    }
  }

  if (tabRoutes) {
    tabRoutes.innerHTML = `<div class="rt-grid">${currentDesign.routeTables
      .map(
        (rt) => `<div class="rt-box">
          <div class="rt-title">${esc(rt.name)}<span>${esc(rt.boundTo)}</span></div>
          <table>
            <thead><tr><th>Destination</th><th>Next Hop</th><th>Purpose</th></tr></thead>
            <tbody>${rt.entries
              .map(
                (e) =>
                  `<tr><td class="mono">${esc(e.destination)}</td><td class="mono">${esc(e.nextHopType)}: ${esc(e.nextHop)}</td><td>${esc(e.note)}</td></tr>`,
              )
              .join('')}</tbody>
          </table>
        </div>`,
      )
      .join('')}</div>`;
  }

  if (tabSubnets) {
    const subnetRows = currentDesign.subnets
      .map(
        (s) =>
          `<tr><td class="mono">${esc(s.name)}</td><td class="mono">${esc(s.az)}</td><td class="mono">${esc(s.cidr)}</td><td class="mono">${esc(s.routeTable)}</td><td>${esc(s.purpose)}</td></tr>`,
      )
      .join('');
    const bcRows = currentDesign.bcNodes
      .map(
        (n) =>
          `<tr><td class="mono">${esc(n.name)}</td><td class="mono">${esc(n.az)}</td><td class="mono">${esc(n.mgmtIp)}</td><td class="mono">${esc(n.serviceIp)}</td><td class="mono">${esc(n.assignedPrefix)}</td><td>${esc(n.role)}</td></tr>`,
      )
      .join('');
    const acRows = currentDesign.acNodes
      .map(
        (n) =>
          `<tr><td class="mono">${esc(n.name)}</td><td class="mono">${esc(n.az)}</td><td class="mono">${esc(n.ip)}</td><td colspan="3">${esc(n.os)}</td></tr>`,
      )
      .join('');
    tabSubnets.innerHTML = `
      <h3 style="margin:0 0 6px;font-size:12px">Subnets</h3>
      <div style="overflow-x:auto;margin-bottom:12px">
        <table>
          <thead><tr><th>Subnet</th><th>AZ</th><th>CIDR</th><th>Route Table</th><th>Purpose</th></tr></thead>
          <tbody>${subnetRows}</tbody>
        </table>
      </div>
      <h3 style="margin:0 0 6px;font-size:12px">Compute Nodes (Branch Connector &amp; ZPA App Connector)</h3>
      <div style="overflow-x:auto">
        <table>
          <thead><tr><th>Node</th><th>AZ</th><th>Mgmt / Primary IP</th><th>Service ENI IP</th><th>Assigned Prefix</th><th>Role / OS</th></tr></thead>
          <tbody>${bcRows}${acRows}</tbody>
        </table>
      </div>`;
  }

  if (tabAnalysis) {
    const b = currentDesign.bottleneck;
    const g = currentDesign.gwlbAssessment;
    tabAnalysis.innerHTML = `<div class="verdict-grid">
      <div class="alert">
        <h3><span class="badge">${esc(g.verdict)}</span>Alibaba Cloud GWLB GENEVE Compatibility</h3>
        <div style="font-size:12px">${esc(g.summary)}</div>
        <ul>${g.observedGap.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
      </div>
      <div class="alert warn">
        <h3><span class="badge" style="background:#92400e;color:#fde68a">STATIC</span>${b.bcNodeCount}-Node Load Balancing &amp; Burst Analysis</h3>
        <div style="font-size:12px">${esc(b.verdict)}</div>
        <ul>${b.recommendations.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
      </div>
      <div class="alert info">
        <h3><span class="badge ok">CONSTRAINTS</span>Alibaba Cloud ECS &amp; ZscalerOS Requirements</h3>
        <ul>${currentDesign.ecsConstraints.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
      </div>
    </div>`;
  }

  if (tfCode) {
    const tf = generateAliyunTerraform({
      region: currentDesign.region,
      connectorVpcCidr: currentDesign.connectorVpcCidr,
      appVpcCidr: currentDesign.appVpcCidr,
      bcNodeCount: Math.max(2, currentDesign.bcNodeCount),
      includeAppConnector: currentDesign.includeAppConnector,
    });
    tfCode.textContent = tf.mainTf;
  }
}

function syncInputsFromDesign(d: ArchitectureDesign): void {
  (document.getElementById('in-region') as HTMLInputElement).value = d.region;
  (document.getElementById('in-app-cidr') as HTMLInputElement).value = d.appVpcCidr;
  (document.getElementById('in-conn-cidr') as HTMLInputElement).value = d.connectorVpcCidr;
  (document.getElementById('in-bc-count') as HTMLSelectElement).value = String(Math.min(3, Math.max(2, d.bcNodeCount)));
  (document.getElementById('in-mode') as HTMLSelectElement).value = d.topologyMode;
}

function wireEvents(): void {
  document.getElementById('path-pills')?.addEventListener('click', (ev) => {
    const btn = (ev.target as HTMLElement).closest('button[data-path]') as HTMLButtonElement | null;
    if (!btn) return;
    activePath = btn.dataset.path as PathFilter;
    document.querySelectorAll('#path-pills .pill').forEach((el) => el.classList.remove('active'));
    btn.classList.add('active');
    render();
  });

  document.querySelector('.tabs')?.addEventListener('click', (ev) => {
    const btn = (ev.target as HTMLElement).closest('button[data-tab]') as HTMLButtonElement | null;
    if (!btn) return;
    const tab = btn.dataset.tab;
    document.querySelectorAll('.tab-btn').forEach((el) => el.classList.remove('active'));
    document.querySelectorAll('.tab-panel').forEach((el) => el.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(`tab-${tab}`)?.classList.add('active');
  });

  document.getElementById('btn-apply')?.addEventListener('click', async () => {
    const errEl = document.getElementById('err-banner')!;
    errEl.style.display = 'none';
    const args = {
      region: (document.getElementById('in-region') as HTMLInputElement).value.trim() || 'cn-shanghai',
      appVpcCidr: (document.getElementById('in-app-cidr') as HTMLInputElement).value.trim() || '10.20.0.0/24',
      connectorVpcCidr: (document.getElementById('in-conn-cidr') as HTMLInputElement).value.trim() || '10.10.0.0/24',
      bcNodeCount: Number((document.getElementById('in-bc-count') as HTMLSelectElement).value) || 3,
      topologyMode: (document.getElementById('in-mode') as HTMLSelectElement).value as TopologyMode,
    };

    try {
      if (connectedMcpApp && connectedMcpApp.getHostCapabilities()?.serverTools) {
        const res = await connectedMcpApp.callServerTool({
          name: 'design_aliyun_architecture',
          arguments: args,
        });
        if (res.structuredContent) {
          currentDesign = res.structuredContent as unknown as ArchitectureDesign;
          render();
          return;
        }
      }
      currentDesign = designAliyunArchitecture(args);
      render();
    } catch (err) {
      errEl.textContent = err instanceof Error ? err.message : String(err);
      errEl.style.display = 'block';
    }
  });

  document.getElementById('btn-copy-tf')?.addEventListener('click', async () => {
    const text = document.getElementById('tf-code')?.textContent ?? '';
    const status = document.getElementById('copy-status');
    try {
      await navigator.clipboard.writeText(text);
      if (status) status.textContent = 'Copied.';
      setTimeout(() => { if (status) status.textContent = ''; }, 2000);
    } catch {
      if (status) status.textContent = 'Select code block to copy.';
    }
  });
}

async function init(): Promise<void> {
  wireEvents();
  render();

  const isEmbedded = window.parent && window.parent !== window;
  if (!isEmbedded) return;

  try {
    const app = new App({ name: 'Zscaler Aliyun Architect', version: '1.0.0' }, {});
    app.ontoolresult = (result) => {
      if (result.structuredContent && typeof result.structuredContent === 'object' && 'routeTables' in result.structuredContent) {
        currentDesign = result.structuredContent as unknown as ArchitectureDesign;
        syncInputsFromDesign(currentDesign);
        render();
      }
    };
    app.onhostcontextchanged = (ctx) => {
      if (ctx.theme) applyDocumentTheme(ctx.theme);
      if (ctx.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
    };

    await app.connect();
    connectedMcpApp = app;
    const label = document.getElementById('host-mode-label');
    if (label) label.textContent = 'MCP App Connected';
    const ctx = app.getHostContext();
    if (ctx?.theme) applyDocumentTheme(ctx.theme);
    if (ctx?.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
  } catch {
    // Graceful fallback to standalone mode when opened in an iframe outside an MCP host
  }
}

void init();
