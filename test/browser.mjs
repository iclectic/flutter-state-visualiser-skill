import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { setTimeout as wait } from 'node:timers/promises';

const [profile, file = 'dist/index.html', screenshots = 'docs/media', sourceMap, capture, devtools] = process.argv.slice(2);
if (!profile) throw new Error('Pass a Chrome user data directory with a DevToolsActivePort file.');
const port = (await readFile(resolve(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0];
const endpoint = await fetch(`http://127.0.0.1:${port}/json/list`).then(response => response.json());
const tab = endpoint.find(target => target.type === 'page');
const socket = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  socket.addEventListener('open', resolve, { once: true });
  socket.addEventListener('error', reject, { once: true });
});

let sequence = 0;
const pending = new Map();
const errors = [];
socket.addEventListener('message', ({ data }) => {
  const message = JSON.parse(data);
  if (message.id) {
    const handlers = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) handlers?.reject(new Error(message.error.message));
    else handlers?.resolve(message.result);
  } else if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails);
});

function cdp(method, params = {}) {
  const id = ++sequence;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params }));
  });
}

async function value(expression) {
  const response = await cdp('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (response.exceptionDetails) throw new Error(response.exceptionDetails.exception?.description ?? response.exceptionDetails.text);
  return response.result.value;
}

const query = selector => `document.querySelector(${JSON.stringify(selector)})`;
const click = selector => value(`${query(selector)}.click()`);
const text = selector => value(`${query(selector)}?.textContent.trim()`);
const select = (selector, selected) => value(`(() => {
  const element = ${query(selector)};
  element.value = ${JSON.stringify(selected)};
  element.dispatchEvent(new Event('change', { bubbles:true }));
})()`);

async function eventually(check) {
  for (let attempt = 0; attempt < 50; attempt++) {
    if (await check()) return;
    await wait(100);
  }
  assert.fail(`Timed out: ${check} ${JSON.stringify(errors)}`);
}

async function screenshot(name, width, height, colorScheme) {
  await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  if (await value('document.documentElement.dataset.theme') !== colorScheme) await click('#theme');
  await value('window.scrollTo(0, 0)');
  await wait(200);
  assert.equal(await value('document.documentElement.scrollWidth <= innerWidth'), true, `page overflows at ${width}`);
  assert.equal(await value('document.querySelectorAll("h1").length'), 1);
  assert.equal(await value('Array.from(document.querySelectorAll(".nav-link")).some(a => a.hasAttribute("aria-current"))'), true);
  const image = await cdp('Page.captureScreenshot', { format: 'png', fromSurface: true });
  await writeFile(resolve(screenshots, name + '.png'), Buffer.from(image.data, 'base64'));
}

try {
  await mkdir(screenshots, { recursive: true });
  await cdp('Runtime.enable');
  await cdp('Page.enable');
  await cdp('Network.enable');
  await cdp('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
  await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  const result = await cdp('Page.navigate', { url: pathToFileURL(resolve(file)).href });
  assert.equal(result.errorText, undefined);
  await eventually(async () => await text('#title') === 'The Anatomy of setState');
  await select('#mode', 'developer');
  const contrast = await value(`(() => {
    const root = document.documentElement;
    const initial = root.dataset.theme;
    const contrast = {};
    function luminance(hex) {
      const linear = v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
      if (hex.length === 4) hex = '#' + [...hex.slice(1)].map(digit => digit.repeat(2)).join('');
      const rgb = hex.match(/[a-fA-F0-9]{2}/g).map(value => linear(parseInt(value, 16) / 255));
      return .2126 * rgb[0] + .7152 * rgb[1] + .0722 * rgb[2];
    }
    for (const theme of ['light', 'dark']) {
      root.dataset.theme = theme;
      const style = getComputedStyle(root);
      const get = name => luminance(style.getPropertyValue('--' + name).trim());
      contrast[theme] = [['surface','muted'],['stage','copy'],['accent-wash','accent-ink'],['code','code-muted']]
        .map(([a,b]) => (Math.max(get(a),get(b))+.05)/(Math.min(get(a),get(b))+.05));
    }
    root.dataset.theme = initial;
    return contrast;
  })()`);
  for (const [theme, ratios] of Object.entries(contrast)) {
    assert.ok(ratios.every(ratio => ratio >= 4.5), `text contrast in ${theme}: ${ratios}`);
  }
  assert.match(await text('#position'), /Step 1 \/ 8/);
  assert.ok(await value('document.querySelectorAll("#graph [data-node]").length') >= 6);
  assert.equal(await value('getComputedStyle(document.querySelector(".node-outline")).transitionDuration'), '0s');

  await click('#next');
  assert.match(await text('#explanation'), /Invoke the event callback/);
  await click('#next');
  assert.match(await text('#explanation'), /Mutate the count/);
  assert.match(await text('.code-line.is-active'), /setState/);
  await click('#prev');
  assert.match(await text('#position'), /Step 2/);
  await click('#next');
  await screenshot('setstate-desktop', 1440, 1050, 'light');
  assert.equal(await text('#preview-memory'), '1');
  assert.equal(await text('#preview-screen'), '0');
  await click('#reset');
  assert.match(await text('#position'), /Step 1/);

  const cases = [
    ['#three-trees', 'Flutter’s Three Trees', 'update'],
    ['#keys', 'Element Reuse and the Mystery of Keys', 'reverse'],
    ['#notifier', 'ChangeNotifier and the Notification Lifecycle', 'notify'],
    ['#provider', 'Provider Rebuild Laboratory', 'name'],
  ];
  for (const [hash, title, action] of cases) {
    await value(`location.hash = ${JSON.stringify(hash)}`);
    await eventually(async () => await text('#title') === title);
    await select('#action', action);
    await value(`(() => {
      const seek = document.querySelector('#seek');
      seek.value = seek.max;
      seek.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    assert.ok(await value('Number(document.querySelector("#seek").value) > 0'));
    if (hash === '#three-trees') {
      await click('#zoom-in');
      assert.equal(await text('#zoom-reset'), '115%');
      await click('#zoom-reset');
      await screenshot('trees-tablet', 820, 1080, 'light');
    }
    if (hash === '#keys') {
      assert.match(await text('#state-panel'), /C → S1/);
      await click('[data-item="0"] [data-move="right"]');
      assert.match(await text('#state-panel'), /B → A → C/);
      await value(`(() => {
        const from = document.querySelector('[data-item="0"]');
        const to = document.querySelector('[data-item="2"]');
        const dataTransfer = new DataTransfer();
        from.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer }));
        to.dispatchEvent(new DragEvent('drop', { bubbles: true, dataTransfer }));
      })()`);
      assert.match(await text('#state-panel'), /A → C → B/);
      await select('#action', 'recreate');
      await value(`(() => {
        const seek = document.querySelector('#seek');
        seek.value = seek.max;
        seek.dispatchEvent(new Event('input', { bubbles: true }));
      })()`);
      assert.match(await text('#state-panel'), /ObjectKeyA → S4/);
    }
    if (hash === '#notifier') assert.match(await text('#state-panel'), /Callbacks2/);
    if (hash === '#provider') {
      assert.match(await text('#state-panel'), /select name builds1/);
      assert.match(await text('#state-panel'), /read|select builds0/);
      await click('#compare-toggle');
      await select('#compare-action', 'count');
      assert.match(await text('#comparison'), /Increment count/);
      assert.equal(await value('document.querySelectorAll(".compare-source pre").length'), 2);
      await click('#compare-toggle');
      await screenshot('provider-dark', 1440, 1050, 'dark');
      await screenshot('provider-mobile', 390, 980, 'light');
      assert.equal(await value('document.querySelector("#graph-view").scrollWidth <= document.querySelector("#graph-view").clientWidth'), true);
    }
  }
  await select('#mode', 'internals');
  await value('document.querySelector("[data-node=watch]").focus()');
  await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter' });
  assert.match(await text('#inspected'), /context.watch/);
  assert.equal(await value('document.activeElement.dataset.node'), 'watch');
  await select('#filter', 'build');
  assert.match(await text('#log'), /Rebuild invalidated dependents/);
  assert.ok(!(await text('#log')).includes('Call the Provider listener'));
  await click('[data-answer="0"]');
  assert.match(await text('#challenge'), /Correct/);
  await click('#presentation');
  assert.equal(await value('document.body.classList.contains("presenting")'), true);
  await click('#presentation');

  await select('#speed', '2');
  await click('#play');
  assert.match(await text('#play'), /Pause/);
  await click('#play');
  assert.match(await text('#play'), /Play/);
  const downloads = await mkdtemp(join(tmpdir(), 'fsv-download-'));
  try {
    await cdp('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: downloads });
    await value('document.querySelector("#graph-options").open = true');
    await click('#export-svg');
    await click('#export-json');
    await eventually(async () => {
      try {
        const svg = await readFile(join(downloads, 'provider.svg'), 'utf8');
        const payload = JSON.parse(await readFile(join(downloads, 'provider-name.json'), 'utf8'));
        return svg.includes('<svg') && payload.evidence === 'simulation' && payload.frames.length === 6;
      } catch {
        return false;
      }
    });
  } finally {
    await rm(downloads, { recursive: true, force: true });
  }
  if (sourceMap) {
    await cdp('Page.navigate', { url: pathToFileURL(resolve(sourceMap)).href });
    await eventually(async () => (await text('#title'))?.startsWith('Flutter source map'));
    await click('#next');
    assert.match(await text('#evidence'), /Static source analysis/);
    assert.match(await text('#source-description'), /lib\/main.dart/);
  }
  if (capture) {
    await cdp('Page.navigate', { url: pathToFileURL(resolve(capture)).href + '#recorded-counter' });
    await eventually(async () => await text('#title') === 'Recorded Counter Widget Test');
    assert.match(await text('#evidence'), /runtime observations/);
    await click('#next');
    assert.match(await text('.step-clock'), /µs/);
    assert.equal(await value('getComputedStyle(document.querySelector(".step-clock")).textTransform'), 'none');
    await click('#next');
    assert.match(await text('#state-panel'), /Count: 2/);
  }
  if (devtools) {
    await cdp('Page.navigate', { url: pathToFileURL(resolve(devtools)).href + '#devtools-frames' });
    await eventually(async () => await text('#title') === 'Flutter DevTools frame timings');
    assert.match(await text('#evidence'), /runtime observations/);
    await click('#next');
    assert.match(await text('#explanation'), /µs/);
    assert.match(await text('#state-panel'), /UI phase \(µs\)/);
    assert.match(await text('#state-panel'), /Raster phase \(µs\)/);
    await click('#prev');
    assert.match(await text('#position'), /Step 1/);
    await click('#next');
    await screenshot('devtools-desktop', 1440, 1150, 'light');
  }
  assert.deepEqual(errors, []);
  console.log('Offline browser journey passed at desktop, tablet, and mobile sizes.');
} finally {
  await cdp('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  socket.close();
}
