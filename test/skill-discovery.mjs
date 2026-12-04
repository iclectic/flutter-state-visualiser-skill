import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, realpath, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

const codex = process.argv[2] ?? 'codex';
const root = fileURLToPath(new URL('../flutter-state-visualiser/', import.meta.url));
const sandbox = await mkdtemp(join(tmpdir(), 'fsv-skill-discovery-'));
const installed = join(sandbox, '.agents', 'skills', 'flutter-state-visualiser');

async function discover() {
  const server = spawn(codex, ['app-server', '-c', 'analytics.enabled=false'], {
    cwd: sandbox,
    stdio: ['pipe', 'pipe', 'inherit'],
  });
  const input = createInterface({ input: server.stdout });
  let sequence = 0;
  const pending = new Map();
  function send(payload) {
    server.stdin.write(JSON.stringify(payload) + '\n');
  }
  function call(method, params) {
    return new Promise((resolve, reject) => {
      const id = ++sequence;
      pending.set(id, { resolve, reject });
      send({ jsonrpc: '2.0', id, method, params });
    });
  }
  function fail(error) {
    for (const request of pending.values()) request.reject(error);
    pending.clear();
  }
  input.on('line', line => {
    const reply = JSON.parse(line);
    const request = pending.get(reply.id);
    if (!request) return;
    pending.delete(reply.id);
    if (reply.error) request.reject(new Error(reply.error.message));
    else request.resolve(reply.result);
  });
  server.on('error', fail);
  server.on('exit', (code, signal) => fail(new Error(`Codex app-server exited (${code ?? signal})`)));
  const timeout = setTimeout(() => fail(new Error('Codex skill discovery timed out')), 10_000);
  try {
    await call('initialize', { clientInfo: { name: 'fsv-skill-smoke', version: '1.0.0' } });
    send({ jsonrpc: '2.0', method: 'initialized' });
    const result = await call('skills/list', { cwds: [sandbox], forceReload: true });
    const entry = result.data.find(item => item.skills.some(skill => skill.name === 'flutter-state-visualiser'));
    assert.ok(entry, JSON.stringify(result.data.map(item => item.errors)));
    const skill = entry.skills.find(skill => skill.name === 'flutter-state-visualiser');
    assert.equal(skill.scope, 'repo');
    assert.equal(skill.enabled, true);
    return skill.path;
  } finally {
    clearTimeout(timeout);
    input.close();
    server.stdin.end();
    server.kill();
  }
}

try {
  await mkdir(dirname(installed), { recursive: true });
  await cp(root, installed, { recursive: true, filter: path => !path.split('/').includes('.dart_tool') });
  const path = await discover();
  assert.equal(await realpath(path), await realpath(join(installed, 'SKILL.md')));
  const output = join(sandbox, 'output', 'provider-example.html');
  execFileSync(process.execPath, [join(dirname(path), 'scripts', 'generate.mjs'),
    '--scenario', 'provider', '--depth', 'internals', '--out', output], { cwd: sandbox });
  const html = await readFile(output, 'utf8');
  assert.match(html, /"ids":\["provider"\]/);
  assert.match(html, /"depth":"internals"/);
  console.log('Codex discovered the installed workspace skill and its bundled generator produced the Provider replay.');
} finally {
  await rm(sandbox, { recursive: true, force: true });
}
