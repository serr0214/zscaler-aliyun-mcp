# zscaler-aliyun-mcp

[![CI](https://github.com/serr0214/zscaler-aliyun-mcp/actions/workflows/ci.yml/badge.svg)](https://github.com/serr0214/zscaler-aliyun-mcp/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![MCP](https://img.shields.io/badge/MCP-Server%20%2B%20Apps-0d9488.svg)](https://modelcontextprotocol.io/)

面向 **阿里云环境 Zscaler（ZIA / ZPA / Branch Connector）部署** 的 MCP Server 与交互式架构可视化工具。

- **在线交互式可视化（GitHub Pages）：** https://serr0214.github.io/zscaler-aliyun-mcp/
- **English README:** [README.md](./README.md)

![阿里云 Zscaler 参考架构](./docs/assets/architecture.svg)

## 核心能力

提供 4 个 MCP Tools 与 1 个单文件自包含 MCP App 交互界面（`ui://zscaler-aliyun/app.html`）：

| Tool 名称 | 功能说明 |
| --- | --- |
| `zscaler_pop_lookup` | 实时拉取 Zscaler 官方 Config API（`cenr/json`、`hubs/cidr/json/recommended`），覆盖 5 个云集群（`zscaler.net` / `zscalertwo.net` / `zscalerthree.net` / `zscloud.net` / `zscalerone.net`），支持按国家/城市筛选并生成阿里云防环路由条目；离线时自动回退至示例前缀。 |
| `design_aliyun_architecture` | 按输入的 VPC CIDR、可用区与节点数自动规划非重叠子网（`mgmt` / `svc` / `tr` / `ac`），生成 4 层阿里云路由表（CEN TR Appliance Mode + 双路由表防环隔离），输出 3 节点单 IP 突发瓶颈评估、GWLB GENEVE 兼容性结论（`NO-GO`）以及 **交互式可视化拓扑 UI**。 |
| `generate_aliyun_terraform` | 输出参数化且已脱敏的阿里云 Terraform HCL（`main.tf` + `terraform.tfvars.example`），内置 `alicloud >= 1.252.0`、`source_dest_check = false`、`ecs.c8i` NVMe 及防环路由约束。 |
| `generate_poc_checklist` | 按范围输出 ZPA SSO、Branch Connector 路由分流、ZIA 云防火墙/URL/IPS/DNS/SSL、`:50035` N+1 故障切换与 Z-Tunnel 2.0 排障的验证命令与日志核对位置。 |

![四类核心流量路径](./docs/assets/traffic-flows.svg)

## 可视化模式

前端经 `esbuild` 打包为单个无外部 CDN 依赖的 CSP 安全 HTML 文件：

1. **MCP App 模式（Antigravity 等支持 SEP-1865 的客户端）：** 通过 `ui://zscaler-aliyun/app.html` 在对话流、侧栏（`aux_pane`）或全局页面（`global`）中渲染，基于 `@modelcontextprotocol/ext-apps` 自动同步宿主深浅色主题并支持回调 MCP Server 工具。
2. **独立静态演示模式（GitHub Pages）：** 直接托管于 `docs/index.html`，支持在浏览器内实时调整 VPC CIDR 与节点数、高亮切换 4 条流量路径、查看 4 层路由表并复制脱敏 Terraform 代码。

## 本地运行

```bash
git clone https://github.com/serr0214/zscaler-aliyun-mcp.git
cd zscaler-aliyun-mcp
npm ci
npm run build
npm test
```

### MCP 客户端接入配置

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

## 阿里云实测工程要点

1. **GWLB 对接 Branch Connector（`NO-GO`）：** 隔离实测显示阿里云 GWLB GENEVE 封装与 ZscalerOS（FreeBSD 13.2）存在协议层不兼容，生产建议采用无 GWLB 自定义路由表引流或增强型 VPN 网关双隧道 IPsec。
2. **3 节点静态前缀路由瓶颈：** 无 GWLB 架构下，Branch Connector 节点分流与故障切换依赖自定义路由前缀（`0.0.0.0/1`、`128.0.0.0/1`、`0.0.0.0/0` 兜底）；单个目的 IP 的突发流量会固定落向单一节点，无法动态均摊。
3. **ECS 实例族约束：** ZscalerOS FreeBSD 13.2 在 VirtIO-blk 实例族（如 `ecs.u1`）启动报错 `vtblk0 attach returned 45`，须选用 `ecs.c8i`（NVMe）且镜像属性 `Features.NvmeSupport=supported`。
4. **双 ENI 与防环隔离：** 自定义镜像导入不支持多网卡，需在实例创建后附加辅助 ENI 并关闭源/目的检查（`source_dest_check = false`，要求 `alicloud >= 1.252.0`）；TR 挂载交换机须绑定独立自定义路由表，并将 ZIA VIP 网段指向 NAT 网关。
5. **健康探测：** Branch Connector TCP `50035` 端口返回 `HTTP 400 Bad Request` 代表数据面进程正常。

## 脱敏声明

仓库中所有域名（`example.com`）、IP 地址（`203.0.113.10` / RFC 5737）与网段（`10.10.0.0/24`、`10.20.0.0/24`）均为脱敏占位示例，不包含任何真实客户信息、资源 ID 或密钥。

## 许可证

[MIT](./LICENSE)
