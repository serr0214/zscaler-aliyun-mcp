export type TopologyMode = 'bc-no-gwlb' | 'gwlb-experimental' | 'vpn-dual-tunnel';

export interface SubnetPlan {
  role: string;
  name: string;
  az: string;
  cidr: string;
  routeTable: string;
  purpose: string;
}

export interface RouteEntrySpec {
  destination: string;
  nextHopType: string;
  nextHop: string;
  note: string;
}

export interface RouteTablePlan {
  name: string;
  boundTo: string;
  entries: RouteEntrySpec[];
}

export interface BottleneckAssessment {
  bcNodeCount: number;
  dynamicPerFlowBalancing: boolean;
  singleDestIpBurstMitigated: boolean;
  singleSrcIpBurstMitigated: boolean;
  effectiveRoutingPattern: string;
  verdict: string;
  recommendations: string[];
}

export interface GwlbAssessment {
  supported: boolean;
  verdict: 'NO-GO' | 'N/A';
  summary: string;
  observedGap: string[];
}

export interface ArchitectureInput {
  region?: string;
  appVpcCidr?: string;
  connectorVpcCidr?: string;
  azCount?: number;
  bcNodeCount?: number;
  topologyMode?: TopologyMode;
  ziaZenPrefixes?: string[];
  includeAppConnector?: boolean;
}

export interface ArchitectureDesign {
  region: string;
  topologyMode: TopologyMode;
  azs: string[];
  appVpcCidr: string;
  connectorVpcCidr: string;
  bcNodeCount: number;
  includeAppConnector: boolean;
  subnets: SubnetPlan[];
  routeTables: RouteTablePlan[];
  bcNodes: Array<{
    name: string;
    az: string;
    mgmtIp: string;
    serviceIp: string;
    role: string;
    assignedPrefix: string;
  }>;
  acNodes: Array<{
    name: string;
    az: string;
    ip: string;
    os: string;
  }>;
  trafficPaths: Array<{
    id: string;
    name: string;
    hops: string[];
    description: string;
  }>;
  bottleneck: BottleneckAssessment;
  gwlbAssessment: GwlbAssessment;
  ecsConstraints: string[];
}

function ipToInt(ip: string): number {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    throw new Error(`Invalid IPv4 address: ${ip}`);
  }
  return (((parts[0] << 24) >>> 0) + (parts[1] << 16) + (parts[2] << 8) + parts[3]) >>> 0;
}

function intToIp(num: number): string {
  return [
    (num >>> 24) & 255,
    (num >>> 16) & 255,
    (num >>> 8) & 255,
    num & 255,
  ].join('.');
}

function parseCidrBase(cidr: string): { base: number; prefix: number } {
  const match = cidr.trim().match(/^(\d+\.\d+\.\d+\.\d+)\/(\d{1,2})$/);
  if (!match) {
    throw new Error(`Invalid IPv4 CIDR: ${cidr}`);
  }
  const prefix = Number(match[2]);
  if (prefix < 16 || prefix > 24) {
    throw new Error(`CIDR prefix must be between /16 and /24 for Connector VPC planning (received /${prefix})`);
  }
  const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
  return { base: (ipToInt(match[1]) & mask) >>> 0, prefix };
}

export function designAliyunArchitecture(input: ArchitectureInput = {}): ArchitectureDesign {
  const region = input.region?.trim() || 'cn-shanghai';
  const appVpcCidr = input.appVpcCidr?.trim() || '10.20.0.0/24';
  const connectorVpcCidr = input.connectorVpcCidr?.trim() || '10.10.0.0/24';
  const azCount = Math.max(1, Math.min(input.azCount ?? 2, 2));
  const bcNodeCount = Math.max(1, Math.min(input.bcNodeCount ?? 3, 4));
  const topologyMode: TopologyMode = input.topologyMode ?? 'bc-no-gwlb';
  const includeAppConnector = input.includeAppConnector ?? true;
  const ziaZenPrefixes = (input.ziaZenPrefixes && input.ziaZenPrefixes.length > 0)
    ? input.ziaZenPrefixes
    : ['165.225.0.0/16', '147.161.192.0/22'];

  const appBase = parseCidrBase(appVpcCidr).base;
  const connBase = parseCidrBase(connectorVpcCidr).base;
  const azs = azCount === 2 ? [`${region}-e`, `${region}-f`] : [`${region}-e`];

  // Carve deterministic non-overlapping subnets from the lower /24 block of connectorVpcCidr
  const subnets: SubnetPlan[] = [
    {
      role: 'ac',
      name: 'snet-zpa-ac-a',
      az: azs[0],
      cidr: `${intToIp(connBase + 0)}/26`,
      routeTable: 'rt-conn-system',
      purpose: 'ZPA App Connector primary subnet (outbound-only via NAT)',
    },
    ...(azCount === 2
      ? [{
          role: 'ac',
          name: 'snet-zpa-ac-b',
          az: azs[1],
          cidr: `${intToIp(connBase + 64)}/26`,
          routeTable: 'rt-conn-system',
          purpose: 'ZPA App Connector secondary AZ subnet (outbound-only via NAT)',
        }]
      : []),
    {
      role: 'bc-mgmt',
      name: 'snet-bc-mgmt-a',
      az: azs[0],
      cidr: `${intToIp(connBase + 128)}/27`,
      routeTable: 'rt-conn-system',
      purpose: 'Branch Connector Management ENI (control plane & SSH)',
    },
    ...(azCount === 2
      ? [{
          role: 'bc-mgmt',
          name: 'snet-bc-mgmt-b',
          az: azs[1],
          cidr: `${intToIp(connBase + 160)}/27`,
          routeTable: 'rt-conn-system',
          purpose: 'Branch Connector Management ENI (secondary AZ)',
        }]
      : []),
    {
      role: 'bc-svc',
      name: 'snet-bc-svc-a',
      az: azs[0],
      cidr: `${intToIp(connBase + 192)}/28`,
      routeTable: 'rt-conn-system',
      purpose: 'Branch Connector Service ENI (SourceDestCheck=false)',
    },
    ...(azCount === 2
      ? [{
          role: 'bc-svc',
          name: 'snet-bc-svc-b',
          az: azs[1],
          cidr: `${intToIp(connBase + 208)}/28`,
          routeTable: 'rt-conn-system',
          purpose: 'Branch Connector Service ENI (secondary AZ, SourceDestCheck=false)',
        }]
      : []),
    {
      role: 'tr',
      name: 'snet-bc-tr-a',
      az: azs[0],
      cidr: `${intToIp(connBase + 224)}/28`,
      routeTable: 'rt-bc-tr-custom',
      purpose: 'Dedicated CEN TR attachment VSwitch (anti-loop isolation)',
    },
    ...(azCount === 2
      ? [{
          role: 'tr',
          name: 'snet-bc-tr-b',
          az: azs[1],
          cidr: `${intToIp(connBase + 240)}/28`,
          routeTable: 'rt-bc-tr-custom',
          purpose: 'Dedicated CEN TR attachment VSwitch (secondary AZ)',
        }]
      : []),
  ];

  const acNodes = includeAppConnector
    ? azs.map((az, idx) => ({
        name: `ecs-zpa-ac-0${idx + 1}`,
        az,
        ip: intToIp(connBase + idx * 64 + 10),
        os: 'RHEL 9.x + zpa-connector RPM',
      }))
    : [];

  const bcNodes = Array.from({ length: bcNodeCount }, (_, idx) => {
    const azIdx = idx % azs.length;
    const mgmtOffset = azIdx === 0 ? 128 : 160;
    const svcOffset = azIdx === 0 ? 192 : 208;
    const perAzSeq = Math.floor(idx / azs.length);
    let assignedPrefix = '0.0.0.0/0 (N+1 Standby)';
    let role = 'N+1 Standby Fallback';
    if (bcNodeCount === 1) {
      assignedPrefix = '0.0.0.0/0';
      role = 'Single Active';
    } else if (idx === 0) {
      assignedPrefix = '0.0.0.0/1';
      role = 'Primary Active (Lower Half)';
    } else if (idx === 1) {
      assignedPrefix = '128.0.0.0/1';
      role = 'Primary Active (Upper Half)';
    }
    return {
      name: `ecs-bc-0${idx + 1}`,
      az: azs[azIdx],
      mgmtIp: intToIp(connBase + mgmtOffset + 8 + perAzSeq),
      serviceIp: intToIp(connBase + svcOffset + 4 + perAzSeq),
      role,
      assignedPrefix,
    };
  });

  const trCustomEntries: RouteEntrySpec[] = [];
  for (const cidr of ziaZenPrefixes) {
    trCustomEntries.push({
      destination: cidr,
      nextHopType: 'NatGateway',
      nextHop: '<NAT_GATEWAY_ID>',
      note: 'Anti-loop: ZIA outer tunnel VIPs bypass BC Service ENI',
    });
  }
  if (bcNodeCount === 1) {
    trCustomEntries.push({
      destination: '0.0.0.0/0',
      nextHopType: 'NetworkInterface',
      nextHop: `${bcNodes[0].name}-svc (${bcNodes[0].serviceIp})`,
      note: 'All workload egress routed to single BC Service ENI',
    });
  } else {
    trCustomEntries.push({
      destination: '0.0.0.0/1',
      nextHopType: 'NetworkInterface',
      nextHop: `${bcNodes[0].name}-svc (${bcNodes[0].serviceIp})`,
      note: 'Static lower-half split to BC-01',
    });
    trCustomEntries.push({
      destination: '128.0.0.0/1',
      nextHopType: 'NetworkInterface',
      nextHop: `${bcNodes[1].name}-svc (${bcNodes[1].serviceIp})`,
      note: 'Static upper-half split to BC-02',
    });
    const standby = bcNodes[2] ?? bcNodes[0];
    trCustomEntries.push({
      destination: '0.0.0.0/0',
      nextHopType: 'NetworkInterface',
      nextHop: `${standby.name}-svc (${standby.serviceIp})`,
      note: bcNodes[2]
        ? 'N+1 fallback route to BC-03 when a /1 route is withdrawn'
        : 'Fallback default route (promote standby or automate via :50035 probe)',
    });
  }

  const routeTables: RouteTablePlan[] = [
    {
      name: 'rt-app-vpc-system',
      boundTo: `App VPC (${appVpcCidr})`,
      entries: [
        {
          destination: '0.0.0.0/0',
          nextHopType: 'TR Attachment',
          nextHop: '<TR_ATTACH_APP>',
          note: 'Forward workload egress to CEN Transit Router',
        },
        {
          destination: connectorVpcCidr,
          nextHopType: 'TR Attachment',
          nextHop: '<TR_ATTACH_APP>',
          note: 'Private reachability between App VPC and Connector VPC',
        },
      ],
    },
    {
      name: 'rt-cen-tr-default',
      boundTo: 'CEN Transit Router (Appliance Mode = Enabled)',
      entries: [
        {
          destination: appVpcCidr,
          nextHopType: 'VPC Attachment',
          nextHop: '<TR_ATTACH_APP>',
          note: 'Return traffic and ZPA App Connector access to app ECS',
        },
        {
          destination: connectorVpcCidr,
          nextHopType: 'VPC Attachment',
          nextHop: '<TR_ATTACH_CONN>',
          note: 'Connector VPC local prefixes',
        },
        {
          destination: '0.0.0.0/0',
          nextHopType: 'VPC Attachment',
          nextHop: '<TR_ATTACH_CONN>',
          note: 'Send internet-bound egress to Connector VPC TR VSwitches',
        },
      ],
    },
    {
      name: 'rt-bc-tr-custom',
      boundTo: 'snet-bc-tr-a / snet-bc-tr-b (TR Attachment VSwitches)',
      entries: trCustomEntries,
    },
    {
      name: 'rt-conn-system',
      boundTo: 'AC / BC-Mgmt / BC-Svc Subnets',
      entries: [
        {
          destination: appVpcCidr,
          nextHopType: 'TR Attachment',
          nextHop: '<TR_ATTACH_CONN>',
          note: 'ZPA App Connector reaches private apps & BC returns traffic',
        },
        {
          destination: '0.0.0.0/0',
          nextHopType: 'NatGateway',
          nextHop: '<NAT_GATEWAY_ID>',
          note: 'Outbound internet & Zscaler cloud tunnels via shared SNAT EIP (anti-loop)',
        },
      ],
    },
  ];

  const bottleneck: BottleneckAssessment = {
    bcNodeCount,
    dynamicPerFlowBalancing: false,
    singleDestIpBurstMitigated: false,
    singleSrcIpBurstMitigated: false,
    effectiveRoutingPattern: bcNodeCount >= 3
      ? 'Prefix-based static split (0.0.0.0/1 -> BC-01, 128.0.0.0/1 -> BC-02, 0.0.0.0/0 -> BC-03 standby)'
      : bcNodeCount === 2
        ? 'Prefix-based static split (0.0.0.0/1 -> BC-01, 128.0.0.0/1 -> BC-02)'
        : 'Single active node (0.0.0.0/0 -> BC-01)',
    verdict: bcNodeCount >= 3
      ? 'Scaling Branch Connector to 3 nodes without GWLB does NOT provide dynamic flow-level load balancing. A burst to a single destination IP or prefix hashes deterministically to a single /1 route owner, creating a structural single-node bottleneck.'
      : 'Static route prefix splitting distributes traffic by destination CIDR only; it does not balance hot single-destination flows dynamically.',
    recommendations: [
      'Use static prefix splitting (/1 or finer destination CIDRs) for predictable SaaS/destination partitioning and N+1 failover.',
      'Pair external HTTP probes on TCP port 50035 (healthy response: HTTP 400 Bad Request) with automation to withdraw failed /1 routes.',
      'Scale ECS instance capacity vertically (ecs.c8i family) for single-node burst headroom instead of adding un-balanced BC nodes.',
      'Consider Enhanced VPN Gateway (dual IPsec IKEv2 tunnels) when strict cloud-native managed HA is preferred over self-managed BC VMs.',
    ],
  };

  const gwlbAssessment: GwlbAssessment = topologyMode === 'gwlb-experimental'
    ? {
        supported: false,
        verdict: 'NO-GO',
        summary: 'Alibaba Cloud GWLB GENEVE encapsulation with Zscaler Branch Connector (ZscalerOS FreeBSD 13.2) failed protocol-layer validation in isolated testing.',
        observedGap: [
          'Zscaler Branch Connector image is certified for AWS/Azure GWLB control-plane/GENEVE conventions rather than Alibaba Cloud GWLB option TLVs.',
          'Alibaba Cloud provides no native Cloud/Branch Connector marketplace template with automated GWLB integration.',
          'Use custom route-table redirection (bc-no-gwlb) or dual-tunnel IPsec VPN (vpn-dual-tunnel) for production-grade deployments.',
        ],
      }
    : {
        supported: false,
        verdict: 'NO-GO',
        summary: 'Alibaba Cloud GWLB GENEVE forwarding is not recommended for Zscaler Branch Connector; current design uses dual route-table isolation without GWLB.',
        observedGap: [
          'Isolated GENEVE testing on Alibaba Cloud GWLB resulted in protocol incompatibility (NO-GO).',
          'Route-table based forwarding with Appliance Mode on CEN TR provides deterministic symmetric paths and clean anti-loop separation.',
        ],
      };

  const appExampleIp = intToIp(appBase + 11);

  return {
    region,
    topologyMode,
    azs,
    appVpcCidr,
    connectorVpcCidr,
    bcNodeCount,
    includeAppConnector,
    subnets,
    routeTables,
    bcNodes,
    acNodes,
    trafficPaths: [
      {
        id: 'zpa-inbound',
        name: 'ZPA Private App Access (Inbound)',
        hops: ['Client (ZCC)', 'ZPA Service Edge', `App Connector (${acNodes[0]?.ip ?? 'snet-zpa-ac'})`, 'CEN TR', `App ECS (${appExampleIp}:443)`],
        description: 'Pure outbound TLS micro-tunnels from both ZCC and App Connector; zero public inbound exposure on App ECS.',
      },
      {
        id: 'bc-zia-outbound',
        name: 'Workload Egress via BC to ZIA',
        hops: [`App ECS (${appExampleIp})`, 'CEN TR (Appliance Mode)', 'rt-bc-tr-custom (/1)', `${bcNodes[0].name} Svc ENI`, 'rt-conn-system', 'NAT GW (SNAT EIP)', 'ZIA Cloud'],
        description: 'Traffic is redirected symmetrically through BC Service ENI, inspected by Branch Connector, then tunneled to ZIA over NAT GW.',
      },
      {
        id: 'direct-antiloop',
        name: 'Direct Bypass & ZIA Anti-Loop',
        hops: [`${bcNodes[0].name}`, 'rt-bc-tr-custom (ZIA VIP CIDR)', 'NAT GW (SNAT EIP)', 'ZIA Enforcement Node'],
        description: 'Specific ZIA VIP CIDR routes point directly to NAT GW so outer Z-Tunnel packets never loop back into BC Service ENI.',
      },
      {
        id: 'n1-failover',
        name: 'N+1 Route Failover (:50035 Probe)',
        hops: ['Probe TCP :50035', 'Withdraw failed /1 route', 'Fallback 0.0.0.0/0', `${(bcNodes[2] ?? bcNodes[bcNodes.length - 1]).name} Svc ENI`, 'NAT GW', 'ZIA Cloud'],
        description: 'External monitor probes TCP 50035 (HTTP 400 = healthy). Removing a /1 route promotes the 0.0.0.0/0 standby BC node.',
      },
    ],
    bottleneck,
    gwlbAssessment,
    ecsConstraints: [
      'Instance family constraint: ZscalerOS FreeBSD 13.2 fails to boot on VirtIO-blk families (e.g. ecs.u1 returns vtblk0 attach error 45). Use ecs.c8i (NVMe) with custom image property Features.NvmeSupport=supported.',
      'Dual-ENI constraint: Alibaba Cloud custom image import does not accept multiple NICs; attach the Service ENI after ECS creation and set source_dest_check = false (alicloud provider >= 1.252.0).',
      'Metadata constraint: ZscalerOS (nimbus) does not consume Alibaba Cloud 100.100.100.200 HTTP user-data or generic cidata disks; pre-stage bootstrap config inside the golden image ZFS dataset.',
      'Anti-loop constraint: Always place CEN TR attachment in dedicated VSwitches bound to rt-bc-tr-custom, separate from rt-conn-system used by BC/AC egress.',
    ],
  };
}
