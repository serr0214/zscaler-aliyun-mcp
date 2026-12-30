import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const serverEntry = path.join(root, 'dist', 'index.js');

const transport = new StdioClientTransport({
  command: process.execPath,
  args: [serverEntry],
});

const client = new Client({ name: 'smoke-test-client', version: '1.0.0' });

try {
  await client.connect(transport);

  const toolsResp = await client.listTools();
  const toolNames = toolsResp.tools.map((t) => t.name).sort();
  assert.deepEqual(toolNames, [
    'design_aliyun_architecture',
    'generate_aliyun_terraform',
    'generate_poc_checklist',
    'zscaler_pop_lookup',
  ]);
  console.log('[OK] listTools:', toolNames.join(', '));

  const resResp = await client.listResources();
  assert.ok(
    resResp.resources.some((r) => r.uri === 'ui://zscaler-aliyun/app.html'),
    'Missing UI resource ui://zscaler-aliyun/app.html',
  );
  console.log('[OK] listResources:', resResp.resources.map((r) => r.uri).join(', '));

  const uiRead = await client.readResource({ uri: 'ui://zscaler-aliyun/app.html' });
  const uiHtml = uiRead.contents[0]?.text ?? '';
  assert.ok(uiHtml.includes('<!doctype html>') || uiHtml.includes('<!DOCTYPE html>'), 'UI resource is not valid HTML');
  assert.ok(uiHtml.length > 5000, 'UI HTML bundle unexpectedly small');
  console.log(`[OK] readResource UI HTML (${(Buffer.byteLength(uiHtml) / 1024).toFixed(1)} KB)`);

  // Tool 1: design_aliyun_architecture with empty args (entrypoint launch test)
  const archRes = await client.callTool({ name: 'design_aliyun_architecture', arguments: {} });
  assert.ok(archRes.structuredContent && archRes.structuredContent.routeTables?.length === 4, 'Architecture structuredContent missing routeTables');
  assert.equal(archRes.structuredContent.gwlbAssessment.verdict, 'NO-GO');
  console.log('[OK] design_aliyun_architecture ({}) -> 4 route tables, GWLB NO-GO');

  // Tool 2: generate_aliyun_terraform
  const tfRes = await client.callTool({
    name: 'generate_aliyun_terraform',
    arguments: { bcNodeCount: 3, connectorVpcCidr: '10.10.0.0/24', includeAppConnector: true },
  });
  assert.ok(tfRes.structuredContent?.mainTf?.includes('source_dest_check    = false'));
  console.log('[OK] generate_aliyun_terraform -> HCL verified');

  // Tool 3: generate_poc_checklist
  const chkRes = await client.callTool({
    name: 'generate_poc_checklist',
    arguments: { scope: 'ha-failover', appDomain: 'app-poc.example.com' },
  });
  assert.ok(chkRes.structuredContent?.totalItems >= 2);
  console.log(`[OK] generate_poc_checklist -> ${chkRes.structuredContent.totalItems} items`);

  // Tool 4: zscaler_pop_lookup (uses live API or falls back gracefully offline)
  const popRes = await client.callTool({
    name: 'zscaler_pop_lookup',
    arguments: { cloud: 'zscalerthree.net', country: 'China', limit: 5 },
  });
  assert.ok(popRes.structuredContent?.aliyunAntiLoopRoutes?.length >= 1);
  console.log(`[OK] zscaler_pop_lookup -> source=${popRes.structuredContent.source}, routes=${popRes.structuredContent.aliyunAntiLoopRoutes.length}`);

  console.log('\nAll MCP smoke tests passed.');
} finally {
  await client.close();
}
