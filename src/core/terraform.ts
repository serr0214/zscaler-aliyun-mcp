export interface TerraformInput {
  region?: string;
  zoneA?: string;
  zoneB?: string;
  prefix?: string;
  connectorVpcCidr?: string;
  appVpcCidr?: string;
  bcNodeCount?: number;
  includeAppConnector?: boolean;
  ziaZenPrefixes?: string[];
}

export interface TerraformOutput {
  mainTf: string;
  tfvarsExample: string;
  deploymentNotes: string[];
}

export function generateAliyunTerraform(input: TerraformInput = {}): TerraformOutput {
  const region = input.region?.trim() || 'cn-shanghai';
  const zoneA = input.zoneA?.trim() || `${region}-e`;
  const zoneB = input.zoneB?.trim() || `${region}-f`;
  const prefix = input.prefix?.trim() || 'zscaler-poc';
  const connCidr = input.connectorVpcCidr?.trim() || '10.10.0.0/24';
  const appCidr = input.appVpcCidr?.trim() || '10.20.0.0/24';
  const bcCount = Math.max(2, Math.min(input.bcNodeCount ?? 3, 4));
  const includeAc = input.includeAppConnector ?? true;
  const zenPrefixes = (input.ziaZenPrefixes && input.ziaZenPrefixes.length > 0)
    ? input.ziaZenPrefixes
    : ['165.225.0.0/16', '147.161.192.0/22'];

  const baseParts = connCidr.split('/')[0].split('.').map(Number);
  const netPrefix = `${baseParts[0]}.${baseParts[1]}.${baseParts[2]}`;

  const acBlock = includeAc
    ? `
# ------------------------------------------------------------------------------
# Optional: ZPA App Connector (RHEL 9.x + zpa-connector RPM, outbound-only)
# ------------------------------------------------------------------------------
resource "alicloud_vswitch" "ac_a" {
  vpc_id       = var.existing_conn_vpc_id
  cidr_block   = "${netPrefix}.0/26"
  zone_id      = var.zone_a
  vswitch_name = "\${var.prefix}-snet-ac-a"
}

resource "alicloud_vswitch" "ac_b" {
  vpc_id       = var.existing_conn_vpc_id
  cidr_block   = "${netPrefix}.64/26"
  zone_id      = var.zone_b
  vswitch_name = "\${var.prefix}-snet-ac-b"
}

resource "alicloud_security_group" "ac_sg" {
  vpc_id              = var.existing_conn_vpc_id
  security_group_name = "\${var.prefix}-sg-ac"
}

resource "alicloud_security_group_rule" "ac_out_all" {
  type              = "egress"
  ip_protocol       = "all"
  policy            = "accept"
  port_range        = "-1/-1"
  cidr_ip           = "0.0.0.0/0"
  security_group_id = alicloud_security_group.ac_sg.id
}
`
    : '';

  const fallbackBlock = bcCount >= 3
    ? `
resource "alicloud_route_entry" "tr_default_to_bc_standby" {
  route_table_id        = alicloud_route_table.bc_tr_rt.id
  destination_cidrblock = "0.0.0.0/0"
  nexthop_type          = "NetworkInterface"
  nexthop_id            = alicloud_ecs_network_interface.svc_eni[2].id
}
`
    : '';

  const mainTf = `# ==============================================================================
# Zscaler Branch Connector (Multi-AZ, No-GWLB) on Alibaba Cloud
# Requires alicloud provider >= 1.252.0 for ENI source_dest_check = false
# Generated with sanitized placeholders — supply environment values via tfvars.
# ==============================================================================

terraform {
  required_version = ">= 1.5.0"
  required_providers {
    alicloud = {
      source  = "aliyun/alicloud"
      version = ">= 1.252.0"
    }
  }
}

provider "alicloud" {
  region = var.region
}

variable "region" { type = string }
variable "zone_a" { type = string }
variable "zone_b" { type = string }
variable "prefix" { type = string }
variable "existing_conn_vpc_id" { type = string }
variable "existing_nat_gateway_id" { type = string }
variable "existing_app_vpc_cidr" { type = string }
variable "existing_bc_image_id" {
  type        = string
  description = "Custom FreeBSD 13.2 ZscalerOS image ID with Features.NvmeSupport=supported"
}
variable "bc_instance_type" {
  type    = string
  default = "ecs.c8i.large"
}
variable "bc_node_count" {
  type    = number
  default = ${bcCount}
}
variable "zia_zen_vip_cidrs" {
  type    = list(string)
  default = ${JSON.stringify(zenPrefixes)}
}
variable "bastion_ssh_cidr" {
  type    = string
  default = "10.0.0.0/8"
}

# ------------------------------------------------------------------------------
# Subnets: Management / Service / Dedicated CEN TR Attachment
# ------------------------------------------------------------------------------
resource "alicloud_vswitch" "bc_mgmt_a" {
  vpc_id       = var.existing_conn_vpc_id
  cidr_block   = "${netPrefix}.128/27"
  zone_id      = var.zone_a
  vswitch_name = "\${var.prefix}-snet-bc-mgmt-a"
}

resource "alicloud_vswitch" "bc_mgmt_b" {
  vpc_id       = var.existing_conn_vpc_id
  cidr_block   = "${netPrefix}.160/27"
  zone_id      = var.zone_b
  vswitch_name = "\${var.prefix}-snet-bc-mgmt-b"
}

resource "alicloud_vswitch" "bc_svc_a" {
  vpc_id       = var.existing_conn_vpc_id
  cidr_block   = "${netPrefix}.192/28"
  zone_id      = var.zone_a
  vswitch_name = "\${var.prefix}-snet-bc-svc-a"
}

resource "alicloud_vswitch" "bc_svc_b" {
  vpc_id       = var.existing_conn_vpc_id
  cidr_block   = "${netPrefix}.208/28"
  zone_id      = var.zone_b
  vswitch_name = "\${var.prefix}-snet-bc-svc-b"
}

resource "alicloud_vswitch" "bc_tr_a" {
  vpc_id       = var.existing_conn_vpc_id
  cidr_block   = "${netPrefix}.224/28"
  zone_id      = var.zone_a
  vswitch_name = "\${var.prefix}-snet-bc-tr-a"
}

resource "alicloud_vswitch" "bc_tr_b" {
  vpc_id       = var.existing_conn_vpc_id
  cidr_block   = "${netPrefix}.240/28"
  zone_id      = var.zone_b
  vswitch_name = "\${var.prefix}-snet-bc-tr-b"
}

# ------------------------------------------------------------------------------
# Security Group (Branch Connector)
# ------------------------------------------------------------------------------
resource "alicloud_security_group" "bc_sg" {
  vpc_id              = var.existing_conn_vpc_id
  security_group_name = "\${var.prefix}-sg-bc"
}

resource "alicloud_security_group_rule" "bc_in_app_vpc" {
  type              = "ingress"
  ip_protocol       = "all"
  policy            = "accept"
  port_range        = "-1/-1"
  cidr_ip           = var.existing_app_vpc_cidr
  security_group_id = alicloud_security_group.bc_sg.id
}

resource "alicloud_security_group_rule" "bc_in_ssh" {
  type              = "ingress"
  ip_protocol       = "tcp"
  policy            = "accept"
  port_range        = "22/22"
  cidr_ip           = var.bastion_ssh_cidr
  security_group_id = alicloud_security_group.bc_sg.id
}

resource "alicloud_security_group_rule" "bc_out_all" {
  type              = "egress"
  ip_protocol       = "all"
  policy            = "accept"
  port_range        = "-1/-1"
  cidr_ip           = "0.0.0.0/0"
  security_group_id = alicloud_security_group.bc_sg.id
}

# ------------------------------------------------------------------------------
# Branch Connector ECS Instances + Secondary Service ENIs
# ------------------------------------------------------------------------------
locals {
  mgmt_vsws = [alicloud_vswitch.bc_mgmt_a.id, alicloud_vswitch.bc_mgmt_b.id]
  svc_vsws  = [alicloud_vswitch.bc_svc_a.id, alicloud_vswitch.bc_svc_b.id]
  azs       = [var.zone_a, var.zone_b]
}

resource "alicloud_instance" "bc" {
  count                = var.bc_node_count
  instance_name        = "\${var.prefix}-bc-0\${count.index + 1}"
  availability_zone    = local.azs[count.index % 2]
  image_id             = var.existing_bc_image_id
  instance_type        = var.bc_instance_type
  vswitch_id           = local.mgmt_vsws[count.index % 2]
  security_groups      = [alicloud_security_group.bc_sg.id]
  system_disk_category = "cloud_essd"
  system_disk_size     = 80
}

resource "alicloud_ecs_network_interface" "svc_eni" {
  count                = var.bc_node_count
  network_interface_name = "\${var.prefix}-bc-svc-eni-0\${count.index + 1}"
  vswitch_id           = local.svc_vsws[count.index % 2]
  security_group_ids   = [alicloud_security_group.bc_sg.id]
  source_dest_check    = false
}

resource "alicloud_ecs_network_interface_attachment" "svc_attach" {
  count                = var.bc_node_count
  instance_id          = alicloud_instance.bc[count.index].id
  network_interface_id = alicloud_ecs_network_interface.svc_eni[count.index].id
}

# ------------------------------------------------------------------------------
# Custom Route Table for TR Attachment VSwitches (Anti-Loop + /1 Split)
# ------------------------------------------------------------------------------
resource "alicloud_route_table" "bc_tr_rt" {
  vpc_id           = var.existing_conn_vpc_id
  route_table_name = "\${var.prefix}-rt-bc-tr"
}

resource "alicloud_route_table_attachment" "bc_tr_rt_a" {
  vswitch_id     = alicloud_vswitch.bc_tr_a.id
  route_table_id = alicloud_route_table.bc_tr_rt.id
}

resource "alicloud_route_table_attachment" "bc_tr_rt_b" {
  vswitch_id     = alicloud_vswitch.bc_tr_b.id
  route_table_id = alicloud_route_table.bc_tr_rt.id
}

resource "alicloud_route_entry" "tr_half_low_to_bc1" {
  route_table_id        = alicloud_route_table.bc_tr_rt.id
  destination_cidrblock = "0.0.0.0/1"
  nexthop_type          = "NetworkInterface"
  nexthop_id            = alicloud_ecs_network_interface.svc_eni[0].id
}

resource "alicloud_route_entry" "tr_half_high_to_bc2" {
  route_table_id        = alicloud_route_table.bc_tr_rt.id
  destination_cidrblock = "128.0.0.0/1"
  nexthop_type          = "NetworkInterface"
  nexthop_id            = alicloud_ecs_network_interface.svc_eni[1].id
}
${fallbackBlock}
resource "alicloud_route_entry" "tr_zia_antiloop" {
  for_each              = toset(var.zia_zen_vip_cidrs)
  route_table_id        = alicloud_route_table.bc_tr_rt.id
  destination_cidrblock = each.value
  nexthop_type          = "NatGateway"
  nexthop_id            = var.existing_nat_gateway_id
}
${acBlock}
output "bc_instance_ids" {
  value = alicloud_instance.bc[*].id
}

output "bc_service_eni_ips" {
  value = alicloud_ecs_network_interface.svc_eni[*].primary_ip_address
}

output "tr_vswitch_ids" {
  value = [alicloud_vswitch.bc_tr_a.id, alicloud_vswitch.bc_tr_b.id]
}
`;

  const tfvarsExample = `region                  = "${region}"
zone_a                  = "${zoneA}"
zone_b                  = "${zoneB}"
prefix                  = "${prefix}"
existing_conn_vpc_id    = "<VPC_CONNECTOR_ID>"
existing_nat_gateway_id = "<NAT_GATEWAY_ID>"
existing_app_vpc_cidr   = "${appCidr}"
existing_bc_image_id    = "<CUSTOM_BC_NVME_IMAGE_ID>"
bc_instance_type        = "ecs.c8i.large"
bc_node_count           = ${bcCount}
bastion_ssh_cidr        = "10.0.0.0/8"
zia_zen_vip_cidrs       = ${JSON.stringify(zenPrefixes)}
`;

  return {
    mainTf,
    tfvarsExample,
    deploymentNotes: [
      'Ensure the custom Branch Connector image has Features.NvmeSupport=supported before deploying ecs.c8i instances.',
      'Bind your CEN Transit Router VPC attachment to the dedicated outputs.tr_vswitch_ids and enable Appliance Mode.',
      'Never commit populated terraform.tfvars or *.tfstate files to source control.',
      'Probe each BC Service ENI IP on TCP port 50035 (HTTP 400 Bad Request confirms a healthy data-plane process).',
    ],
  };
}
