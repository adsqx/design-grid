import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { build } from 'esbuild';
import { bundle } from '../bench/bundle.mjs';
import { serve } from '../bench/serve.mjs';

let browser, core, apps;
before(async () => {
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  core = new TextDecoder().decode(await bundle({ globalName: 'api' }));
  apps = (await build({
    entryPoints: ['test/frameworks.js'], write: false, bundle: true,
    define: { 'process.env.NODE_ENV': '"development"' },
  })).outputFiles[0].text;
});
after(() => browser?.close());

const fixture = `<!doctype html>
<style>
  body { margin:0; height:200vh }
  main { width:812px; padding:16px; border:2px solid; display:grid;
    grid-template-columns:repeat(2,1fr); --g:12px; gap:var(--g) }
  article { height:80px }
</style>
<main><article></article><article></article><article></article><article></article></main>
<demo-root></demo-root>`;

async function setup(t, script = core, query = '') {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  t.after(async () => { await page.close(); assert.deepEqual(errors, []); });
  await page.route('http://grid.test/**', route => route.fulfill({ contentType: 'text/html', body: fixture }));
  await page.goto('http://grid.test/' + query);
  await page.addScriptTag({ content: script });
  await page.evaluate(() => {
    window.settle = async (count = 4) => {
      for (let i = 0; i < count; i++) await new Promise(resolve => requestAnimationFrame(resolve));
    };
    window.mount = options => {
      window.grid = api.mountDesignGrid({ gap: 'var(--g)', ...options });
      window.host = document.querySelector('[data-design-grid]');
      window.root = host.shadowRoot;
    };
  });
  return page;
}

test('content box, labels, CSS variables, column reuse, URL and persistence', async t => {
  const page = await setup(t, core, '?grid=12&baseline=1');
  const data = await page.evaluate(async () => {
    mount();
    grid.set({ audit: true, sizes: true });
    await settle();
    const col = root.querySelector('.col'), rect = col.getBoundingClientRect();
    const before = [rect.left, rect.top, rect.width, root.querySelectorAll('.rows').length,
      root.querySelectorAll('[data-fits]').length, root.querySelector('.mark span').textContent];
    document.querySelector('main').style.setProperty('--g', '24px');
    await settle();
    const resized = [root.querySelector('.col') === col, col.getBoundingClientRect().width, grid.audit().every(p => p.fits)];
    document.querySelector('article').style.transform = 'translateX(5px)';
    await settle();
    const misses = root.querySelectorAll('.mark:not([data-fits])').length;
    scrollTo(0, 60);
    await settle();
    const top = col.getBoundingClientRect().top;
    root.querySelector('button').click();
    return { before, resized, misses, top, saved: JSON.parse(localStorage['design-grid']).on };
  });
  assert.deepEqual(data.before.slice(0, 2), [18, 18]);
  assert.ok(Math.abs(data.before[2] - (812 - 132) / 12) < .02);
  assert.deepEqual(data.before.slice(3), [1, 4, '1-6  400 x 80  p 0  m 0']);
  assert.ok(data.resized[0] && data.resized[2] && data.resized[1] < data.before[2]);
  assert.equal(data.misses, 1);
  assert.equal(data.top, -42);
  assert.equal(data.saved, false);
});

test('audit preserves card isolation, solitary rows and the exact 2 px boundary', async t => {
  const page = await setup(t);
  const output = await page.evaluate(() => {
    const main = document.querySelector('main');
    main.innerHTML = '<section style="grid-column:span 2;display:flex;padding:5px"><article style="width:100px"></article><article style="width:100px"></article></section><article style="width:100px"></article><article></article>';
    mount();
    const last = main.lastElementChild;
    const run = y => {
      last.style.transform = 'translateY(' + y + 'px)';
      return grid.audit().map(p => [p.element.tagName, p.fits]);
    };
    return [run(1.75), run(2), run(-1.75), run(-2)];
  });
  const aligned = [['SECTION', true], ['ARTICLE', true]];
  const missed = [['SECTION', true], ['ARTICLE', false], ['ARTICLE', true]];
  assert.deepEqual(output, [missed, aligned, missed, aligned]);
});

test('no polling, measurement probes do not loop, no work after hide or dispose', async t => {
  const page = await setup(t);
  const samples = await page.evaluate(async () => {
    let reads = 0;
    const main = document.querySelector('main');
    const read = main.getBoundingClientRect.bind(main);
    main.getBoundingClientRect = () => { reads++; return read(); };
    mount({ gap: 'calc(6px + 6px)' });
    grid.set({ on: true, audit: true, measure: true });
    await settle();
    reads = 0;
    await settle();
    const idle = reads;
    grid.set({ on: true });
    await settle();
    const same = reads;
    for (let i = 0; i < 10; i++) main.style.color = 'rgb(0,0,' + i + ')';
    await settle();
    const afterBurst = reads;
    dispatchEvent(new PointerEvent('pointermove', { clientX: 40, clientY: 40 }));
    grid.set({ on: false });
    dispatchEvent(new Event('resize'));
    main.style.width = '780px';
    await settle();
    const off = [reads, root.querySelectorAll('.box,.mark,.tip').length];
    grid.dispose();
    grid.dispose();
    grid.set({ on: true });
    dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyG', ctrlKey: true, altKey: true }));
    await settle();
    return { idle, same, afterBurst, off, disposed: [reads, host.isConnected, grid.audit().length, grid.state().on] };
  });
  assert.deepEqual(samples, { idle: 0, same: 0, afterBurst: 1, off: [1, 0], disposed: [1, false, 0, false] });
});

test('accessible compact controls fit the viewport and keyboard shortcuts work', async t => {
  const page = await setup(t);
  await page.setViewportSize({ width: 360, height: 720 });
  await page.evaluate(() => mount());
  const grid = page.getByRole('button', {name:'Grid', exact:true});
  assert.equal(await grid.getAttribute('aria-pressed'), 'false');
  await page.keyboard.press('Control+Alt+g');
  assert.equal(await grid.getAttribute('aria-pressed'), 'true');
  await page.getByRole('combobox', { name: 'Number of columns' }).selectOption('8');
  assert.equal(await page.evaluate(() => window.grid.state().columns), 8);
  const panel = await page.getByRole('group', { name: 'Design grid' }).boundingBox();
  assert.ok(panel.x >= 0 && panel.x + panel.width <= 360);
});

for (const name of ['angular', 'react', 'solid']) {
  test(name + ' owns one overlay and releases it on unmount', async t => {
    const page = await setup(t, apps);
    await page.evaluate(name => window.apps[name](), name);
    await page.waitForFunction(() => window.getGrid?.(), null, {timeout: 3000});
    assert.equal(await page.locator('[data-design-grid]').count(), 1);
    assert.equal(await page.evaluate(() => getGrid().state().columns), 8);
    if (name === 'react') {
      await page.evaluate(() => { window.initialGrid = getGrid(); updateApp('updated'); });
      await page.getByText('updated').waitFor();
      assert.equal(await page.evaluate(() => getGrid() === initialGrid), true);
    }
    await page.evaluate(() => stopApp());
    assert.equal(await page.locator('[data-design-grid]').count(), 0);
    assert.equal(await page.evaluate(() => getGrid()), undefined);
  });
}

test('React hydrates server markup with one overlay', async t => {
  const page = await setup(t, apps);
  await page.evaluate(() => window.apps.reactHydrate());
  await page.waitForFunction(() => window.getGrid?.(), null, {timeout: 3000});
  assert.deepEqual(await page.evaluate(() => [serverHosts, recovered, document.querySelectorAll('[data-design-grid]').length]), [0, [], 1]);
  await page.evaluate(() => stopApp());
  assert.equal(await page.locator('[data-design-grid]').count(), 0);
});

test('Angular with zone.js runs no change detection for the overlay, but reports changes inside the zone', async t => {
  const page = await setup(t, apps);
  await page.evaluate(() => window.apps.angularZone());
  await page.waitForFunction(() => window.getGrid?.(), null, {timeout: 3000});
  // As from a click handler of the component.
  await page.evaluate(async () => {
    zone.run(() => getGrid().set({ on: true, measure: true }));
    await new Promise(resolve => setTimeout(resolve, 50));
    window.turns = 0;
  });
  for (let i = 1; i <= 10; i++) await page.mouse.move(20 * i, 30);
  assert.deepEqual(await page.evaluate(() => [inZone, turns]), [true, 0]);
});

/** The app of test/solid2, compiled for a page or a server, with the Solid 2 that is installed beside it. */
async function solid2(contents, { server = false, dev = false } = {}) {
  const { transformAsync } = await import('./solid2/node_modules/@solidjs/compiler/index.js');
  const jsx = { name: 'solid-2-jsx', setup(run) {
    run.onLoad({ filter: /\.jsx$/ }, async ({ path }) => ({ contents: (await transformAsync(await readFile(path, 'utf8'), { filename: path, generate: server ? 'ssr' : 'dom', hydratable: true })).code }));
    // The adapter is the package around this folder, and has to get the same Solid as the page.
    run.onResolve({ filter: /^(@adsq\/|solid-js$)/ }, ({ path, kind, pluginData }) => pluginData ? undefined : run.resolve(path, { kind, resolveDir: path === 'solid-js' ? solid2Folder : '.', pluginData: true }));
  } };
  return (await build({ stdin: { contents, resolveDir: solid2Folder }, plugins: [jsx], write: false, bundle: true,
    platform: server ? 'node' : 'browser', format: server ? 'esm' : 'iife', conditions: dev ? ['development'] : [] })).outputFiles[0].text;
}
const solid2Folder = fileURLToPath(new URL('./solid2', import.meta.url));
before(() => {
  if (!existsSync(solid2Folder + '/node_modules/solid-js')) execFileSync('npm', ['ci', '--no-audit', '--no-fund'], { cwd: solid2Folder, stdio: 'inherit' });
});

for (const dev of [true, false]) test(`an app on Solid 2 owns one overlay, ${dev ? 'development' : 'production'} build`, async t => {
  const page = await setup(t, ';');
  const said = [];
  page.on('console', message => { if (['warning', 'error'].includes(message.type())) said.push(message.text()); });
  await page.addScriptTag({ content: await solid2(`
    import { version } from 'solid-js/package.json';
    import { createComponent, render } from '@solidjs/web';
    import { App } from './page.jsx';
    window.changes = []; window.version = version;
    window.stopApp = render(() => createComponent(App, { columns: 6 }), document.querySelector('demo-root'));
  `, { dev }) });
  await page.waitForFunction(() => window.getGrid?.(), null, { timeout: 3000 });
  assert.match(await page.evaluate(() => version), /^2\./);
  const overlays = page.locator('[data-design-grid]'), press = name => page.getByRole('button', { name, exact: true }).click();
  assert.equal(await overlays.count(), 1);
  // The page changes and the overlay follows: columns on the drawn section, twelve pixels apart.
  await press('Add');
  await page.evaluate(() => settle());
  assert.equal(await page.locator('.cards p').count(), 4);
  assert.deepEqual(await page.evaluate(() => {
    const cards = document.querySelector('.cards').getBoundingClientRect(), all = [...document.querySelector('[data-design-grid]').shadowRoot.querySelectorAll('.col')].map(one => one.getBoundingClientRect());
    return [all.length, all[0].left === cards.left, Math.round(all[1].left - all[0].right), changes.at(-1)];
  }), [6, true, 12, true]);
  // Away with its component, and a new one with the next.
  await page.evaluate(() => { window.first = getGrid(); });
  await press('Hide');
  await page.getByRole('button', { name: 'Show', exact: true }).waitFor();
  assert.equal(await overlays.count(), 0);
  await press('Show');
  await page.waitForFunction(() => window.getGrid?.(), null, { timeout: 3000 });
  assert.deepEqual([await overlays.count(), await page.evaluate(() => getGrid() === first)], [1, false]);
  await page.evaluate(() => stopApp());
  assert.equal(await overlays.count(), 0);
  assert.equal(await page.evaluate(() => getGrid()), undefined);
  assert.deepEqual(said, []);
});

test('Solid 2 hydrates server markup with one overlay', async t => {
  const server = await solid2(`
    import { createComponent, renderToString } from '@solidjs/web';
    import { App } from './page.jsx';
    export const html = renderToString(() => createComponent(App, { columns: 6 }));
  `, { server: true });
  const { html } = await import('data:text/javascript,' + encodeURIComponent(server));
  assert.match(html, /<section[^>]*class="cards"/);
  assert.doesNotMatch(html, /data-design-grid/);
  const page = await setup(t, ';');
  await page.evaluate(html => { document.querySelector('demo-root').innerHTML = html; window.section = document.querySelector('.cards'); }, html);
  await page.addScriptTag({ content: await solid2(`
    import { createComponent, hydrate } from '@solidjs/web';
    import { App } from './page.jsx';
    window._$HY ??= { events: [], completed: new WeakSet(), r: {}, fe() {} };
    window.stopApp = hydrate(() => createComponent(App, { columns: 6 }), document.querySelector('demo-root'));
  `) });
  await page.waitForFunction(() => window.getGrid?.(), null, { timeout: 3000 });
  assert.deepEqual(await page.evaluate(() => [section === document.querySelector('.cards'), document.querySelectorAll('.cards').length, document.querySelectorAll('[data-design-grid]').length]), [true, 1, 1]);
  await page.evaluate(() => stopApp());
  assert.equal(await page.locator('[data-design-grid]').count(), 0);
});

test('benchmark verifies the fixture on narrow screens with no idle reads', async t => {
  const { server, url } = await serve();
  const page = await browser.newPage({ viewport: { width: 320, height: 800 } });
  t.after(async () => { await page.close(); server.close(); });
  await page.goto(url);
  const panel = await page.getByRole('group', {name:'Design grid'}).boundingBox();
  const header = await page.locator('header').boundingBox();
  assert.ok(panel.y + panel.height <= header.y);
  await page.selectOption('#count', '128');
  await page.click('#run');
  await page.getByText('Verified 128 placements').waitFor({ timeout: 5000 });
  assert.equal(await page.locator('#results tr:last-child td:last-child').textContent(), '0');
});

test('live mode follows CSS transforms and stops when disabled', async t => {
  const page = await setup(t);
  const positions = await page.evaluate(async () => {
    mount({ live: true });
    grid.set({ on: true });
    await settle();
    const box = root.querySelector('.box');
    const before = box.getBoundingClientRect().left;
    // CSSOM changes do not emit attribute or child-list mutations.
    document.styleSheets[0].insertRule('main { transform:translateX(15px) }');
    await settle();
    const after = box.getBoundingClientRect().left;
    grid.set({ on: false });
    await settle();
    return [before, after, box.isConnected];
  });
  assert.deepEqual(positions, [18, 33, false]);
});

test('a host drives the overlay without its panel and hears every change', async t => {
  const page = await setup(t);
  const data = await page.evaluate(async () => {
    const seen = [];
    mount({ panel: false, onChange: state => seen.push([state.on, state.columns]) });
    const controls = () => root.querySelectorAll('button,select,.panel').length;
    const before = controls();
    dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyG', ctrlKey: true, altKey: true }));
    grid.set({ columns: 8 });
    grid.set({ columns: 8 });
    await settle();
    return { before, after: controls(), seen, columns: root.querySelectorAll('.col').length };
  });
  assert.deepEqual(data, { before: 0, after: 0, seen: [[true, 12], [true, 8]], columns: 8 });
});

test('the overlay never stands between another tool and the page', async t => {
  const page = await setup(t);
  await page.evaluate(async () => {
    const points = [];
    for (let x = 5; x < innerWidth; x += 40) for (let y = 5; y < innerHeight; y += 40) points.push([x, y]);
    const hits = () => points.map(([x, y]) => document.elementFromPoint(x, y));
    window.claimed = [];
    // Registered before measure mode, as an editor that mounts first would be.
    addEventListener('click', event => {
      if (event.target.tagName === 'ARTICLE') { event.preventDefault(); claimed.push(event.altKey); }
    }, true);
    document.addEventListener('click', event => claimed.push('document:' + event.target.tagName));
    const bare = hits();
    mount({ panel: false });
    grid.set({ on: true, audit: true, baseline: true, measure: true });
    await settle();
    window.same = hits().every((element, i) => element === bare[i]);
  });
  assert.equal(await page.evaluate(() => same), true);
  await page.keyboard.down('Alt');
  await page.mouse.click(40, 40);
  await page.mouse.move(60, 50);
  const data = await page.evaluate(async () => {
    await settle();
    return { claimed, pins: root.querySelectorAll('.pin').length, tip: root.querySelectorAll('.tip').length };
  });
  assert.deepEqual(data, { claimed: [true, 'document:ARTICLE'], pins: 0, tip: 1 });
  await page.mouse.click(600, 600);
  await page.keyboard.up('Alt');
  await page.mouse.move(60, 52);
  assert.deepEqual(await page.evaluate(async () => {
    await settle();
    return [claimed.length, root.querySelectorAll('.pin').length];
  }), [2, 1]);
});

test('the panel respects insets for a sticky header and docked UI', async t => {
  const page = await setup(t);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.evaluate(() => {
    document.documentElement.style.setProperty('--header', '56px');
    mount({ panelInset: { top: 'var(--header)', left: 320, bottom: 40, right: 0 } });
    grid.set({ on: true });
  });
  const panel = () => page.getByRole('group', { name: 'Design grid' }).boundingBox();
  const wide = await panel();
  assert.equal(wide.x, 332);
  assert.equal(wide.y + wide.height, 720 - 52);
  await page.evaluate(() => { grid.dispose(); mount({ panelInset: { top: 'var(--header)' } }); });
  await page.setViewportSize({ width: 390, height: 720 });
  const narrow = await panel();
  assert.equal(narrow.y, 64);
  assert.ok(narrow.x >= 0 && narrow.x + narrow.width <= 390);
});

test('measure loads on first use and follows fast toggling', async t => {
  const page = await setup(t);
  await page.evaluate(async () => {
    mount({ panel: false });
    grid.set({ on: true, measure: true });
    grid.set({ measure: false });
    grid.set({ measure: true });
    await settle();
  });
  const views = () => page.evaluate(async () => { await settle(); return [root.querySelectorAll('style').length, root.querySelectorAll('.tip').length]; });
  await page.mouse.move(60, 40);
  assert.deepEqual(await views(), [2, 1]);
  await page.evaluate(() => grid.set({ measure: false }));
  await page.mouse.move(70, 40);
  assert.deepEqual(await views(), [1, 0]);
  await page.evaluate(() => { grid.set({ measure: true }); grid.dispose(); });
  await page.mouse.move(80, 40);
  assert.deepEqual(await views(), [1, 0]);
});
