import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { designAliyunArchitecture } from './core/architecture.js';
import { generatePocChecklist } from './core/checklist.js';
import { lookupZscalerPops, ZSCALER_CLOUDS } from './core/pop.js';
import { generateAliyunTerraform } from './core/terraform.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_URI = 'ui://zscaler-aliyun/app.html';
const DEFAULT_UI_HTML_PATH = path.resolve(__dirname, 'ui', 'app.html');

function loadUiHtml(): string {
  const override = process.env.ZSCALER_ALIYUN_APP_HTML;
  const target = override ? path.resolve(override) : DEFAULT_UI_HTML_PATH;
  return fs.readFileSync(target, 'utf8');
}

const server = new McpServer({
  name: 'zscaler-aliyun-mcp',
  version: '1.0.0',
});

// UI Resource (SEP-1865 MCP Apps)
server.registerResource(
  'zscaler-aliyun-architect-ui',
  APP_URI,
  {
    title: 'Zscaler Alibaba Cloud Visual Architect',
    description: 'Interactive multi-AZ topology, 4-layer route tables, bottleneck analysis, and Terraform preview.',
    mimeType: 'text/html;profile=mcp-app',
    _meta: {
      ui: {
        prefersBorder: false,
      },
    },
  },
  async (uri) => ({
    contents: [
      {
        uri: uri.href,
        mimeType: 'text/html;profile=mcp-app',
        text: loadUiHtml(),
      },
    ],
  }),
);

// Tool 1: zscaler_pop_lookup
server.registerTool(
  'zscaler_pop_lookup',
  {
    title: 'Zscaler POP IP Lookup & Anti-Loop Routes',
    description:
      'Fetch official Zscaler POP CIDRs and recommended hub prefixes from api.config.zscaler.com (with offline fallback) and generate Alibaba Cloud anti-loop NatGateway route entries.',
    inputSchema: {
      cloud: z.enum(ZSCALER_CLOUDS).optional().describe('Zscaler cloud cluster (default: zscalerthree.net)'),
      country: z.string().optional().describe('Filter by country or continent name, e.g. China, Singapore, Europe'),
      city: z.string().optional().describe('Filter by city name, e.g. Shanghai, Hong Kong, Frankfurt'),
      natGatewayPlaceholder: z.string().optional().describe('NAT Gateway ID placeholder for generated route entries'),
      limit: z.number().int().min(1).max(200).optional().describe('Maximum POP city entries to return (default: 25)'),
    },
  },
  async (args) => {
    const result = await lookupZscalerPops(args);
    const lines = [
      `Zscaler Cloud: ${result.cloud} (source: ${result.source})`,
      `Matched: ${result.matchedCities} cities / ${result.matchedCidrs} CIDRs (cloud total: ${result.totalCitiesInCloud} cities)`,
      `Anti-loop NatGateway routes generated: ${result.aliyunAntiLoopRoutes.length}`,
      ...result.aliyunAntiLoopRoutes.slice(0, 10).map((r) => `  - ${r.destinationCidr} -> ${r.nextHopType}:${r.nextHop}`),
    ];
    return {
      content: [{ type: 'text', text: lines.join('\n') }],
      structuredContent: result as unknown as Record<string, unknown>,
    };
  },
);

// Tool 2: design_aliyun_architecture (with MCP App UI & entrypoints)
server.registerTool(
  'design_aliyun_architecture',
  {
    title: 'Design Zscaler Alibaba Cloud Architecture',
    description:
      'Plan non-overlapping Multi-AZ subnets, 4-layer routing tables (CEN TR Appliance Mode + dual route-table anti-loop isolation), 3-node single-IP burst bottleneck evaluation, and GWLB compatibility verdict (NO-GO). Renders an interactive visual architect UI.',
    inputSchema: {
      region: z.string().optional().describe('Alibaba Cloud region (default: cn-shanghai)'),
      appVpcCidr: z.string().optional().describe('Application VPC CIDR (default: 10.20.0.0/24)'),
      connectorVpcCidr: z.string().optional().describe('Connector VPC CIDR (default: 10.10.0.0/24)'),
      azCount: z.number().int().min(1).max(2).optional().describe('Number of availability zones (1 or 2, default: 2)'),
      bcNodeCount: z.number().int().min(1).max(4).optional().describe('Number of Branch Connector nodes (default: 3)'),
      topologyMode: z
        .enum(['bc-no-gwlb', 'gwlb-experimental', 'vpn-dual-tunnel'])
        .optional()
        .describe('Deployment topology mode (default: bc-no-gwlb)'),
      ziaZenPrefixes: z.array(z.string()).optional().describe('ZIA ZEN VIP CIDRs to bypass via NAT Gateway'),
      includeAppConnector: z.boolean().optional().describe('Include ZPA App Connector subnets/nodes (default: true)'),
    },
    _meta: {
      ui: {
        resourceUri: APP_URI,
      },
      'com.google.antigravity/ui': {
        entrypoints: [
          { type: 'aux_pane', title: 'Zscaler Aliyun Architect' },
          { type: 'global', title: 'Zscaler Aliyun Architect' },
        ],
      },
    },
  },
  async (args) => {
    const design = designAliyunArchitecture(args);
    const summary = [
      `Region: ${design.region} | Topology: ${design.topologyMode} | AZs: ${design.azs.join(', ')}`,
      `App VPC: ${design.appVpcCidr} | Connector VPC: ${design.connectorVpcCidr}`,
      `Nodes: ${design.bcNodeCount} Branch Connector(s), ${design.acNodes.length} ZPA App Connector(s)`,
      `GWLB GENEVE Verdict: ${design.gwlbAssessment.verdict} — ${design.gwlbAssessment.summary}`,
      `Bottleneck Verdict: ${design.bottleneck.verdict}`,
      `Route Tables: ${design.routeTables.map((rt) => `${rt.name} (${rt.entries.length} rules)`).join(', ')}`,
    ];
    return {
      content: [{ type: 'text', text: summary.join('\n') }],
      structuredContent: design as unknown as Record<string, unknown>,
    };
  },
);

// Tool 3: generate_aliyun_terraform
server.registerTool(
  'generate_aliyun_terraform',
  {
    title: 'Generate Sanitized Alibaba Cloud Terraform',
    description:
      'Generate parameterized Terraform HCL (main.tf and terraform.tfvars.example) for Multi-AZ Zscaler Branch Connector (ecs.c8i NVMe, source_dest_check = false) and optional ZPA App Connector subnets with anti-loop routes.',
    inputSchema: {
      region: z.string().optional().describe('Alibaba Cloud region (default: cn-shanghai)'),
      zoneA: z.string().optional().describe('Primary availability zone'),
      zoneB: z.string().optional().describe('Secondary availability zone'),
      prefix: z.string().optional().describe('Resource naming prefix (default: zscaler-poc)'),
      connectorVpcCidr: z.string().optional().describe('Connector VPC CIDR (default: 10.10.0.0/24)'),
      appVpcCidr: z.string().optional().describe('Application VPC CIDR (default: 10.20.0.0/24)'),
      bcNodeCount: z.number().int().min(2).max(4).optional().describe('Branch Connector node count (default: 3)'),
      includeAppConnector: z.boolean().optional().describe('Include ZPA App Connector subnets/SG (default: true)'),
      ziaZenPrefixes: z.array(z.string()).optional().describe('ZIA ZEN VIP CIDRs for anti-loop NatGateway routes'),
    },
  },
  async (args) => {
    const out = generateAliyunTerraform(args);
    const text = [
      'Generated sanitized Terraform templates (alicloud >= 1.252.0).',
      '--- main.tf ---',
      out.mainTf,
      '--- terraform.tfvars.example ---',
      out.tfvarsExample,
      '--- Deployment Notes ---',
      ...out.deploymentNotes.map((n) => `- ${n}`),
    ].join('\n');
    return {
      content: [{ type: 'text', text }],
      structuredContent: out as unknown as Record<string, unknown>,
    };
  },
);

// Tool 4: generate_poc_checklist
server.registerTool(
  'generate_poc_checklist',
  {
    title: 'Generate Zscaler Alibaba Cloud PoC Checklist',
    description:
      'Generate structured PoC verification steps, CLI test commands, and audit log locations covering ZPA SSO, Branch Connector routing, ZIA security policies, :50035 N+1 failover, and Z-Tunnel 2.0 diagnostics.',
    inputSchema: {
      scope: z
        .enum(['all', 'zpa-sso', 'bc-routing', 'zia-security', 'ha-failover', 'ztunnel-diagnostics'])
        .optional()
        .describe('Verification scope filter (default: all)'),
      appDomain: z.string().optional().describe('Example private application FQDN (default: app-poc.example.com)'),
      idpDomain: z.string().optional().describe('Example enterprise IdP domain (default: idp.example.com)'),
      bcServiceIps: z.array(z.string()).optional().describe('Branch Connector Service ENI IPs for :50035 probe commands'),
    },
  },
  async (args) => {
    const out = generatePocChecklist(args);
    const lines = [
      `PoC Checklist (scope: ${out.scope}, ${out.totalItems} items)`,
      ...out.items.map(
        (item) =>
          `\n[${item.id}] ${item.title}\n  Precondition: ${item.precondition}\n  Commands:\n${item.commands.map((c) => `    ${c}`).join('\n')}\n  Expected: ${item.expectedResult}\n  Verify in: ${item.verificationLocation}`,
      ),
    ];
    return {
      content: [{ type: 'text', text: lines.join('\n') }],
      structuredContent: out as unknown as Record<string, unknown>,
    };
  },
);

const transport = new StdioServerTransport();
await server.connect(transport);
