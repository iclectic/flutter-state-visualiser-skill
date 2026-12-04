import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const name = 'flutter-state-visualiser';
const source = fileURLToPath(new URL(`../${name}/`, import.meta.url));
const sandbox = await mkdtemp(join(tmpdir(), 'fsv-claude-skills-'));
const project = join(sandbox, 'project');
const installed = join(project, '.claude', 'skills', name);
const config = join(sandbox, 'claude-config');

try {
  await mkdir(config);
  await mkdir(dirname(installed), { recursive: true });
  await cp(source, installed, {
    recursive: true,
    filter: path => !path.split('/').includes('.dart_tool'),
  });

  const env = {
    ...process.env, CLAUDE_CONFIG_DIR: config, CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1',
  };
  for (const key of ['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'CLAUDE_CODE_OAUTH_TOKEN']) delete env[key];
  const request = { type: 'control_request', request_id: 'fsv-init', request: { subtype: 'initialize' } };
  const output = execFileSync(process.argv[2] ?? 'claude', [
    '--print', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose',
    '--no-session-persistence', '--setting-sources', 'project', '--strict-mcp-config', '--mcp-config', '{"mcpServers":{}}',
  ], { cwd: project, env, input: JSON.stringify(request) + '\n', encoding: 'utf8', timeout: 15_000 });
  const reply = output.trim().split('\n').map(line => JSON.parse(line))
    .find(event => event.type === 'control_response' && event.response.request_id === request.request_id);
  assert.equal(reply?.response.subtype, 'success');
  assert.ok(reply.response.response.commands.some(command => command.name === name), 'Claude did not register the project skill.');

  const html = join(sandbox, 'provider.html');
  execFileSync(process.execPath, [join(installed, 'scripts', 'generate.mjs'),
    '--scenario', 'provider', '--out', html], { cwd: project });
  assert.match(await readFile(html, 'utf8'), /"ids":\["provider"\]/);
  console.log('Claude Code discovered the installed project skill and its generator produced a Provider replay.');
} finally {
  await rm(sandbox, { recursive: true, force: true });
}
