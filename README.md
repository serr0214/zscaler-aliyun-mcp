# zscaler-aliyun-mcp

[![CI](https://github.com/serr0214/zscaler-aliyun-mcp/actions/workflows/ci.yml/badge.svg)](https://github.com/serr0214/zscaler-aliyun-mcp/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![MCP](https://img.shields.io/badge/MCP-Server%20%2B%20Apps-0d9488.svg)](https://modelcontextprotocol.io/)

MCP server and interactive visual architect for **Zscaler (ZIA / ZPA / Branch Connector)** deployments on **Alibaba Cloud**.

- **Live interactive visualizer (GitHub Pages):** https://serr0214.github.io/zscaler-aliyun-mcp/
- **Chinese README:** [README.zh-CN.md](./README.zh-CN.md)

![Zscaler on Alibaba Cloud Architecture](./docs/assets/architecture.svg)

## Features

Four MCP tools plus a single-file interactive MCP App UI (`ui://zscaler-aliyun/app.html`):

| Tool | Description |
| --- | --- |
| `zscaler_pop_lookup` | Queries Zscaler Config API (`cenr/json` and `hubs/cidr/json/recommended`) across 5 cloud clusters (`zscaler.net`, `zscalertwo.net`, `zscalerthree.net`, `zscloud.net`, `zscalerone.net`), filters by country/city, and outputs Alibaba Cloud anti-loop route entries. Includes an offline fallback. |
| `design_aliyun_architecture` | Carves non-overlapping Multi-AZ subnets (`mgmt`, `svc`, `tr`, `ac`), builds the 4-layer Alibaba Cloud routing tables (CEN TR Appliance Mode + dual route-table anti-loop isolation), evaluates 3-node single-IP burst bottlenecks, documents GWLB GENEVE compatibility (`NO-GO`), and renders the **interactive MCP App UI**. |
| `generate_aliyun_terraform` | Generates sanitized, parameterized Terraform HCL (`main.tf` + `terraform.tfvars.example`) for Multi-AZ Branch Connector (`alicloud >= 1.252.0`, `source_dest_check = false`, `ecs.c8i` NVMe) and optional RHEL 9 ZPA App Connector subnets. |
| `generate_poc_checklist` | Produces structured PoC verification steps, CLI commands, and audit log locations for ZPA SSO, Branch Connector routing, ZIA Cloud Firewall/URL/IPS/DNS/SSL, `:50035` N+1 failover, and Z-Tunnel 2.0 diagnostics. |

![Traffic Paths](./docs/assets/traffic-flows.svg)

## Interactive Visualization

The UI is built once with `esbuild` as a self-contained, CSP-safe HTML document with zero external CDN scripts:

1. **Inside MCP App hosts (Antigravity, etc.):** Rendered inline, in the side pane (`aux_pane`), or full-page (`global`) via `ui://zscaler-aliyun/app.html` using `@modelcontextprotocol/ext-apps`. Supports host theme syncing and live tool callbacks.
2. **Standalone in browser (GitHub Pages):** Deployed at `docs/index.html` with pure client-side calculation for VPC CIDR planning, path highlighting (`ZPA Inbound`, `BC → ZIA Outbound`, `Anti-Loop`, `N+1 Failover`), 4-layer route inspection, and Terraform preview.

## Quick Start

### Build & Run Locally

```bash
git clone https://github.com/serr0214/zscaler-aliyun-mcp.git
cd zscaler-aliyun-mcp
npm ci
npm run build
npm test
```

### MCP Client Configuration

**Antigravity / Claude Desktop / Cursor (`mcp_config.json` / `claude_desktop_config.json`):**

```json
{
  "mcpServers": {
    "zscaler-aliyun": {
      "command": "node",
      "args": ["/absolute/path/to/zscaler-aliyun-mcp/dist/index.js"]
    }
  }
}
```

## Key Alibaba Cloud Engineering Notes

1. **No GWLB / GENEVE for Branch Connector (`NO-GO`):** Isolated testing with Alibaba Cloud GWLB and ZscalerOS (FreeBSD 13.2) showed protocol-layer incompatibility. Production designs use custom route-table redirection (`bc-no-gwlb`) with CEN Transit Router Appliance Mode, or dual-tunnel IPsec VPN (`vpn-dual-tunnel`).
2. **Static Prefix Routing Bottleneck:** Scaling Branch Connector to 3 nodes without GWLB splits traffic by destination CIDR prefix (e.g. `0.0.0.0/1` and `128.0.0.0/1`, with `0.0.0.0/0` as N+1 standby). A traffic burst toward a single destination IP hits a single node deterministically.
3. **ECS Instance Family Constraint:** ZscalerOS FreeBSD 13.2 fails to boot on VirtIO-blk families (e.g. `ecs.u1` reports `vtblk0 attach returned 45`). Use `ecs.c8i` (NVMe) with image attribute `Features.NvmeSupport=supported`.
4. **Dual-ENI & Anti-Loop Isolation:** Custom image import does not accept multiple NICs; attach the Service ENI after creation with `source_dest_check = false` (`alicloud >= 1.252.0`). Bind CEN TR attachment VSwitches to a dedicated custom route table separate from `rt-conn-system`, and add explicit ZIA VIP routes pointing to the NAT Gateway.
5. **Health Probe:** TCP port `50035` returns `HTTP 400 Bad Request` on healthy Branch Connector data planes.

## Disclaimer & Sanitization

All example CIDRs, domains (`example.com`, `example.zslogin.net`), and IP addresses (`203.0.113.10`, RFC 5737) in this repository are sanitized placeholders. No customer data, production resource IDs, or credentials are included.

## License

[MIT](./LICENSE)
