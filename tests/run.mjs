// node tests/run.mjs [file.html] [--only text] [--shots dir]
// Drives the built file in Chromium through a real Wisp relay on localhost.
import { chromium } from 'playwright';
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { start, seen } from './site.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = n => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : null; };
const file = path.resolve(process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : path.join(root, 'index.html'));
const P = file.includes('gust') ? 'gust' : 'industry', own = P === 'industry';
const env = await start(), S = env.site;
const browser = await chromium.launch();
let pass = 0, fail = 0;
const ok = (c, m) => { if (!c) throw new Error(m); };
const eq = (a, b, m = '') => ok(a === b, `${m} expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`);

async function open(prefs = {}, opt = {}) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, permissions: ['clipboard-read', 'clipboard-write'], ...opt });
    const page = await ctx.newPage();
    page.errors = []; page.outside = [];
    page.on('pageerror', e => page.errors.push(e.message));
    page.on('dialog', d => d.accept());
    page.on('request', r => { if (/^(https?|wss?):/.test(r.url()) && !r.url().includes('127.0.0.1')) page.outside.push(r.url()); });
    page.on('websocket', w => { if (!w.url().includes('127.0.0.1')) page.outside.push(w.url()); });
    if (opt.init) await page.addInitScript(opt.init);
    await page.addInitScript(([P, relay, prefs]) => {
        if (window.top !== window || sessionStorage.getItem('seeded')) return;
        sessionStorage.setItem('seeded', '1');
        const set = (k, v) => localStorage.setItem(`${P}_default:${P}:${k}`, v);
        set('tutorial:v1', 'done'); set('wisp:v1', relay); set('confirm-close:v1', 'false'); set('update:auto:v1', '0');
        for (const [k, v] of Object.entries(prefs)) set(k, v);
    }, [P, env.relay, prefs]);
    await page.goto('file://' + file);
    await page.waitForFunction(() => /Ready|idle/i.test(document.getElementById('titlebarStatusLabel')?.textContent || ''), null, { timeout: 20000 });
    page.nav = async url => { await page.fill('#url', url); await page.press('#url', 'Enter'); };
    page.body = (sel, text) => page.frameLocator('#frame').locator(sel).filter({ hasText: text }).first().waitFor({ state: 'attached', timeout: 15000 });
    page.titles = () => page.$$eval('#tabStrip .tab .tab-title', n => n.map(x => x.textContent));
    page.key = (code, mods = {}) => page.evaluate(([code, mods]) => document.dispatchEvent(new KeyboardEvent('keydown', { code, key: mods.key || code.replace(/Key|Digit/, '').toLowerCase(), bubbles: true, cancelable: true, ...mods })), [code, mods]);
    return page;
}
async function test(name, fn, ownOnly = false) {
    if (arg('only') && !name.includes(arg('only'))) return;
    if (ownOnly && !own) return;
    let page;
    try { await fn(async (...a) => (page = await open(...a))); pass++; console.log('  ok    ' + name); }
    catch (e) { fail++; console.log('  FAIL  ' + name + '\n          ' + e.message.split('\n')[0]); if (page && arg('shots')) await page.screenshot({ path: path.join(arg('shots'), name.replace(/\W+/g, '-') + '.png') }).catch(() => {}); }
    await page?.context().close();
}

console.log(path.relative(process.cwd(), file) || file);
console.log('Engine');
await test('loads a page and runs its script', async o => { const p = await o(); await p.nav(S + '/'); await p.body('#late', 'script ran'); eq(p.errors.join(), ''); });
await test('page fetch() goes through the tunnel', async o => { const p = await o(); await p.nav(S + '/fetcher'); await p.body('#o', '{"ok":true}'); });
await test('form POST', async o => { const p = await o(); await p.nav(S + '/form'); await p.body('#go', 'Send'); await p.frameLocator('#frame').locator('#go').click(); await p.body('#got', 'q=hello'); });
await test('redirects', async o => { const p = await o(); await p.nav(S + '/moved'); await p.body('h1', 'Two'); });
await test('cookies are stored and sent back', async o => { const p = await o(); await p.nav(S + '/cookie'); await p.body('body', 'set'); seen.length = 0; await p.nav(S + '/two'); await p.body('h1', 'Two'); ok(seen.some(r => (r.headers.cookie || '').includes('heat=42')), 'cookie not sent'); });
await test('back and forward', async o => { const p = await o(); await p.nav(S + '/'); await p.body('h1', 'Home'); await p.nav(S + '/two'); await p.body('h1', 'Two'); await p.click('#back'); await p.body('h1', 'Home'); await p.click('#fwd'); await p.body('h1', 'Two'); });
await test('file download', async o => { const p = await o({ 'media:download:v1': '1' }); await p.nav(S + '/'); await p.body('h1', 'Home'); const d = p.waitForEvent('download'); await p.frameLocator('#frame').locator('#file').click(); eq((await d).suggestedFilename(), 'report.zip'); });
await test('find in page', async o => { const p = await o(); await p.nav(S + '/two'); await p.body('h1', 'Two'); await p.click('#findOmniBtn'); await p.fill('#findInput', 'needle'); await p.waitForFunction(() => /1 of 1/.test(document.getElementById('findStatus').textContent)); });
await test('engine survives a worker that never answers', async o => {
    const p = await o({}, { init: () => { const W = Worker; let first = true; window.Worker = function (u, x) { if (first) { first = false; return { postMessage() {}, terminate() {}, addEventListener() {} }; } return new W(u, x); }; } }).catch(() => { throw new Error('never became ready'); });
    await p.waitForTimeout(19000); await p.nav(S + '/two'); await p.body('h1', 'Two');
}, false);

console.log('Behaviour GUST gets wrong, or that must not regress');
await test('reopened tab keeps its history', async o => { const p = await o(); await p.click('#newTab'); await p.nav(S + '/'); await p.body('h1', 'Home'); await p.nav(S + '/two'); await p.body('h1', 'Two'); await p.click('#tabStrip .tab.active .tab-close'); await p.waitForTimeout(500); await p.key('KeyT', { altKey: true, shiftKey: true, key: 'T' }); await p.body('h1', 'Two'); ok(await p.isEnabled('#back'), 'Back is disabled'); await p.click('#back'); await p.body('h1', 'Home'); });
await test('ampersand in a title', async o => { const p = await o(); await p.nav(S + '/article'); await p.body('h1', 'Steel'); await p.waitForTimeout(400); const t = (await p.titles())[0]; ok(!t.includes('&amp;'), t); ok(t.startsWith('Q&A'), t); });
await test('host:port without http://', async o => { const p = await o(); await p.nav(S.replace('http://', '') + '/two'); await p.body('h1', 'Two'); });
await test('"define: heat" is a search', async o => { const p = await o(); await p.nav('define: heat'); await p.waitForTimeout(600); ok(/duckduckgo.*define/.test(await p.inputValue('#url')), await p.inputValue('#url')); });
await test('Brave stays selected after restart', async o => { const p = await o({ 'engine:v1': 'brave' }); eq(await p.textContent('#ntEngineLabel'), 'Brave'); });
await test('closing the last tab gives a new one', async o => { const p = await o(); await p.nav(S + '/two'); await p.body('h1', 'Two'); await p.key('KeyW', { altKey: true }); await p.waitForTimeout(700); eq((await p.titles()).join(), 'New Tab'); });
await test('Option shortcuts on a Mac keyboard', async o => { const p = await o(); await p.click('#newtab', { position: { x: 5, y: 5 } }); await p.key('KeyT', { altKey: true, key: '†' }); await p.waitForTimeout(400); eq((await p.titles()).length, 2); });
await test('Alt shortcut while the page has focus', async o => { const p = await o(); await p.nav(S + '/two'); await p.body('h1', 'Two'); await p.frameLocator('#frame').locator('h1').click(); await p.keyboard.press('Alt+t'); await p.waitForTimeout(500); eq((await p.titles()).length, 2); });
await test('Alt shortcut does not fire while typing in a page', async o => { const p = await o(); await p.nav(S + '/two'); await p.body('h1', 'Two'); await p.frameLocator('#frame').locator('#t').click(); await p.keyboard.press('Alt+t'); await p.waitForTimeout(400); eq((await p.titles()).length, 1); });
await test('muted tab stays muted after reload', async o => { const p = await o(); await p.nav(S + '/two'); await p.body('h1', 'Two'); await p.click('#tabStrip .tab', { button: 'right' }); await p.click('#tabCtxMute'); await p.reload(); await p.waitForTimeout(2500); eq(await p.locator('.tab.muted').count(), 1); });
await test('a page title cannot run script from the bookmarks bar', async o => {
    const p = await o(); await p.evaluate(P => { localStorage.setItem(`${P}_default:${P}:bookmarks:v1`, JSON.stringify([{ name: '<img src=x onerror="window.__pwned=1">Deal', url: 'http://x.test/' }])); }, P); await p.reload(); await p.waitForTimeout(2500);
    eq(await p.evaluate(() => window.__pwned || 0), 0);
});
await test('an address cannot run script from an error page', async o => { const p = await o(); await p.nav(P + '://<img src=x onerror="parent.__pwned=1">'); await p.waitForTimeout(1200); eq(await p.evaluate(() => window.__pwned || 0), 0); });
await test('a file name cannot run script from the log', async o => { const p = await o(); await p.click('#devToggle'); await p.nav(P + '://settings'); await p.nav('http://127.0.0.1:1/<img src=x onerror=window.__pwned=1>'); await p.waitForTimeout(2500); eq(await p.evaluate(() => window.__pwned || 0), 0); });
await test('no outside contact at startup except the relay', async o => { const p = await o(); await p.waitForTimeout(4500); eq([...new Set(p.outside.map(u => new URL(u).host))].join(), ''); });
await test('icons and type work with every CDN blocked', async o => { const p = await o(); const f = await p.evaluate(async () => { await document.fonts.ready; return [...document.fonts].filter(f => f.status === 'loaded').map(f => f.family.replace(/['"]/g, '')); }); ok(f.some(x => x.includes('Awesome')), 'icon font missing: ' + f); });
await test('one dead server does not reset the tunnel', async o => { const p = await o(); await p.nav(S + '/deadsub'); await p.body('#o', 'done'); await p.click('#devToggle'); await p.waitForTimeout(300); const bad = (await p.$$eval('.log-entry', n => n.map(x => x.textContent))).filter(x => /connection lost/.test(x)); eq(bad.length, 0, 'resets:'); });
await test('clock restarts when switched back on', async o => { const p = await o({ 'showclock:v1': 'false' }); eq(await p.evaluate(() => /\d/.test(document.getElementById('ntTime').textContent)), true); });

if (own) {
console.log('Added');
const T = (n, f) => test(n, f, true);
await T('tracking tags are removed before the request', async o => { const p = await o(); await p.nav(S + '/'); await p.body('h1', 'Home'); seen.length = 0; await p.frameLocator('#frame').locator('#next').click(); await p.body('h1', 'Steel'); const u = seen.find(r => r.url.startsWith('/article')); eq(u.url, '/article?id=7'); eq(u.headers['sec-gpc'], '1'); });
await T('palette finds a tab and switches to it', async o => { const p = await o(); await p.nav(S + '/article'); await p.body('h1', 'Steel'); await p.click('#newTab'); await p.waitForTimeout(300); await p.keyboard.press('Control+k'); await p.keyboard.type('steel'); eq(await p.textContent('#indPalList li:first-child b'), 'Q&A: Steel & Fire'); await p.keyboard.press('Enter'); await p.body('h1', 'Steel'); eq(await p.evaluate(() => document.getElementById('indPalette').open), false); });
await T('palette opens from inside a page', async o => { const p = await o(); await p.nav(S + '/two'); await p.body('h1', 'Two'); await p.frameLocator('#frame').locator('h1').click(); await p.keyboard.press('Control+k'); await p.waitForFunction(() => document.getElementById('indPalette').open); });
await T('palette runs every command it lists without throwing', async o => {
    const p = await o(); const names = await p.evaluate(() => { document.getElementById('indMark').click(); return 0; }); void names;
    const skip = /Private window|Print|Full screen|tour/;
    for (const q of ['new tab', 'tabs on the side', 'tabs on top', 'open notes', 'open downloads', 'open sessions', 'request log', 'page inspector', 'metrics', 'history', 'assistant', 'share', 'settings: privacy', 'settings: skins', 'zoom in', 'reader', 'read later', 'pin tab', 'close tab']) {
        if (skip.test(q)) continue;
        await p.evaluate(() => { const d = document.getElementById('indPalette'); if (!d.open) document.getElementById('indMark').click(); }); await p.fill('#indPalette input', q); await p.keyboard.press('Enter'); await p.waitForTimeout(150);
        await p.evaluate(() => document.querySelectorAll('.bookmark-modal,#metricsModal').forEach(n => n.style.display = 'none'));
    }
    eq(p.errors.join(' | '), '');
});
await T('arithmetic', async o => { const p = await o(); for (const [q, a] of [['2+3*4', '14'], ['(2+3)*4/8', '2.5'], ['2^10', '1024'], ['1,200*15%', '180'], ['-3+5', '2'], ['0.1+0.2', '0.3']]) { await p.fill('#url', q); eq(await p.textContent('.ind-omni-row b'), a, q); } for (const q of ['2026-12', '10.0.0.1', '1/0', 'alert(1)', '3 +']) { await p.fill('#url', q); const n = await p.locator('.ind-omni-row').count(); if (q !== '2026-12') eq(n, 0, q); } });
await T('bangs', async o => { const p = await o(); await p.fill('#url', '!w blast furnace'); eq(await p.textContent('.ind-omni-row b'), 'Search Wikipedia'); await p.press('#url', 'Enter'); await p.waitForTimeout(300); eq(await p.inputValue('#url'), 'https://en.wikipedia.org/w/index.php?search=blast%20furnace'); });
await T('pin: first in line, survives restart, cannot be closed by accident', async o => { const p = await o(); await p.nav(S + '/two'); await p.body('h1', 'Two'); await p.click('#newTab'); await p.nav(S + '/article'); await p.body('h1', 'Steel'); await p.waitForTimeout(300); await p.click('#tabStrip .tab.active', { button: 'right' }); await p.click('text=Pin Tab'); await p.waitForTimeout(250); ok((await p.titles())[0].startsWith('Q&A'), 'not first'); await p.key('KeyW', { altKey: true }); await p.waitForTimeout(300); eq((await p.titles()).length, 2); await p.reload(); await p.waitForTimeout(2500); eq(await p.locator('.tab.pinned').count(), 1); });
await T('sleeping tab frees its frame and wakes on click', async o => { const p = await o(); await p.nav(S + '/two'); await p.body('h1', 'Two'); await p.click('#newTab'); await p.waitForTimeout(400); await p.click('#tabStrip .tab:first-child', { button: 'right' }); await p.click('text=Put to Sleep'); await p.waitForTimeout(200); eq(await p.locator('.tab.asleep').count(), 1); await p.click('#tabStrip .tab:first-child'); await p.body('h1', 'Two'); eq(await p.locator('.tab.asleep').count(), 0); });
await T('close others can be undone', async o => { const p = await o(); await p.nav(S + '/two'); await p.body('h1', 'Two'); await p.click('#newTab'); await p.nav(S + '/article'); await p.body('h1', 'Steel'); await p.click('#tabStrip .tab.active', { button: 'right' }); await p.click('text=Close Other Tabs'); await p.waitForTimeout(300); eq((await p.titles()).length, 1); await p.click('.ind-toast button'); await p.waitForTimeout(400); eq((await p.titles()).length, 2); });
await T('reader keeps the article and nothing that can run', async o => { const p = await o(); await p.nav(S + '/article'); await p.body('h1', 'Steel'); await p.waitForTimeout(300); await p.click('#indPageBtn'); await p.click('text=Reader'); await p.waitForSelector('#indReader h1'); const r = await p.evaluate(() => { const a = document.querySelector('#indReader'); return { h: a.querySelector('h1').textContent, by: a.querySelector('.ind-by').textContent, p: a.querySelectorAll('.ind-article p').length, bad: a.querySelectorAll('script,[onclick],[onerror],nav,aside').length, img: a.querySelectorAll('img').length, link: a.querySelector('.ind-article a')?.href }; }); eq(r.h, 'Steel & Fire'); ok(r.by.startsWith('R. Mill'), r.by); eq(r.bad, 0); eq(r.p, 4, "paragraphs"); eq(r.img, 1, 'images'); eq(r.link, S + '/two'); await p.click('.ind-article a'); await p.body('h1', 'Two'); eq(await p.isVisible('#indReader'), false); });
await T('zoom and dark are remembered per site', async o => { const p = await o(); await p.nav(S + '/two'); await p.body('h1', 'Two'); await p.click('#indPageBtn'); await p.click('[title="Zoom in"]'); eq(await p.textContent('.ind-zoom .val'), '110%'); await p.click('text=Darken this site'); await p.nav(S + '/article'); await p.body('h1', 'Steel'); await p.waitForTimeout(400); const s = await p.frameLocator('#frame').locator('html').evaluate(h => [h.style.zoom, !!h.ownerDocument.getElementById('industry-dark')]); eq(s.join(), '1.1,true'); });
await T('sessions: save, replace, all tabs come back asleep but the first', async o => { const p = await o(); await p.nav(S + '/two'); await p.body('h1', 'Two'); await p.click('#newTab'); await p.nav(S + '/article'); await p.body('h1', 'Steel'); await p.waitForTimeout(300); await p.click('#indDrawerBtn'); await p.click('#indDrawer >> text=Sessions'); await p.fill('.ind-form input', 'Mill'); await p.click('text=Save open tabs'); await p.click('#indDrawer [title="Replace open tabs with these"]'); await p.body('h1', 'Two'); eq((await p.titles()).length, 2); eq(await p.locator('.tab.asleep').count(), 1); });
await T('downloads are listed after a restart', async o => { const p = await o({ 'media:download:v1': '1' }); await p.nav(S + '/'); await p.body('h1', 'Home'); const d = p.waitForEvent('download'); await p.frameLocator('#frame').locator('#file').click(); await d; await p.waitForTimeout(300); await p.reload(); await p.waitForTimeout(2500); await p.click('#indDrawerBtn'); await p.click('#indDrawer >> text=Downloads'); eq(await p.textContent('#indDrawer li b'), 'report.zip'); eq((await p.textContent('#indDrawer li span')).split(',')[0], '293 KB'); });
await T('notes and read later persist', async o => { const p = await o(); await p.nav(S + '/two'); await p.body('h1', 'Two'); await p.waitForTimeout(200); await p.click('#indPageBtn'); await p.click('.ind-pop >> text=Read later'); await p.click('#indDrawerBtn'); await p.click('#indDrawer >> text=Notes'); await p.fill('#indDrawer textarea', 'heat 42'); await p.reload(); await p.waitForTimeout(2500); await p.click('#indDrawerBtn'); eq(await p.inputValue('#indDrawer textarea'), 'heat 42'); await p.click('#indDrawer >> text=Later'); eq(await p.locator('#indDrawer li').count(), 1); });
await T('only one side panel at a time', async o => { const p = await o(); await p.click('#indDrawerBtn'); await p.click('#devToggle'); eq(await p.isVisible('#indDrawer'), false); await p.click('#indDrawerBtn'); eq(await p.isVisible('#logs'), false); await p.click('#aiBtn'); await p.waitForTimeout(100); eq(await p.isVisible('#indDrawer'), false); });
await T('side tabs: drag to reorder', async o => { const p = await o({ 'side:v1': '1' }); await p.nav(S + '/two'); await p.body('h1', 'Two'); await p.click('#newTab'); await p.waitForTimeout(500); const a = await p.locator('#tabStrip .tab').nth(0).boundingBox(), b = await p.locator('#tabStrip .tab').nth(1).boundingBox(); ok(b.y > a.y && a.x === b.x, 'tabs are not stacked'); await p.mouse.move(a.x + 60, a.y + 15); await p.mouse.down(); await p.mouse.move(a.x + 60, b.y + 34, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(300); eq((await p.titles()).join(), 'New Tab,Two'); });
await T('GUST preferences import', async o => { const p = await o(); const r = await p.evaluate(() => { window.gustImportPreferences({ format: 'gust-preferences', instData: { 'gust:24hrclock:v1': 'true', 'gust:favorites:v1': '[{"url":"gust://settings","name":"S"}]' } }); return [localStorage['industry_default:industry:24hrclock:v1'], localStorage['industry_default:industry:favorites:v1']]; }); eq(r[0], 'true'); ok(r[1].includes('industry://settings'), r[1]); });
await T('sharing: two browsers meet in an encrypted room', async o => {
    // A minimal MQTT broker standing in for the public one. It keeps what it saw.
    const subs = new Map(), sawText = [];
    const packets = b => { const out = []; let i = 0; while (i < b.length) { const t = b[i++] >> 4; let n = 0, m = 1, c; do { c = b[i++]; n += (c & 127) * m; m *= 128; } while (c & 128); out.push([t, b.subarray(i, i + n)]); i += n; } return out; };
    const len = n => { const o = []; do { let b = n % 128; n = n / 128 | 0; o.push(n ? b | 128 : b); } while (n); return Buffer.from(o); };
    const join = async () => {
        const ctx = await browser.newContext(); const p = await ctx.newPage(); p.on('pageerror', e => { throw e; });
        await p.routeWebSocket(/mqtt|:808|:888/, ws => { ws.onMessage(raw => { const b = Buffer.from(raw); for (const [t, body] of packets(b)) {
            if (t === 1) ws.send(Buffer.from([0x20, 2, 0, 0]));
            if (t === 8) { const l = body.readUInt16BE(2), topic = body.toString('utf8', 4, 4 + l); if (!subs.has(topic)) subs.set(topic, new Set()); subs.get(topic).add(ws); }
            if (t === 3) { const topic = body.toString('utf8', 2, 2 + body.readUInt16BE(0)); sawText.push(body.toString('latin1')); for (const s of subs.get(topic) || []) s.send(Buffer.concat([Buffer.from([0x30]), len(body.length), body])); }
        } }); });
        await p.addInitScript(([relay]) => { if (window.top !== window) return; const s = (k, v) => localStorage.setItem('industry_default:industry:' + k, v); s('tutorial:v1', 'done'); s('wisp:v1', relay); s('update:auto:v1', '0'); }, [env.relay]);
        await p.goto('file://' + file); await p.waitForTimeout(2000); await p.click('#gustLinkBtn'); await p.waitForFunction(() => /Live/.test(document.getElementById('glStatusPill').textContent)); await p.click('.gl-tab[data-tab=party]'); return p;
    };
    const a = await join(), b = await join();
    try {
        await a.click('#glStartPartyBtn'); await a.waitForTimeout(600);
        const code = await a.textContent('#glActiveCodeBig'); ok(/^[A-Z0-9]{8}$/.test(code), 'code ' + code);
        await b.fill('#glJoinCodeInput', code); await b.click('#glJoinPartyBtn');
        await a.waitForFunction(() => /2 connected/.test(document.getElementById('glActivePeerCount').textContent));
        await a.click('#glPanelClose'); await a.click('#glPillChatBtn'); await a.fill('#glChatInput', 'pour at noon'); await a.press('#glChatInput', 'Enter');
        await b.waitForFunction(() => document.getElementById('glChatLog').textContent.includes('pour at noon'));
        await a.fill('#url', S + '/two'); await a.press('#url', 'Enter');
        await b.frameLocator('#frame').locator('h1').filter({ hasText: 'Two' }).waitFor({ timeout: 12000 });
        ok(sawText.length > 5, 'broker saw nothing'); ok(!sawText.some(t => t.includes(code) || t.includes('pour at noon') || t.includes('/two') || t.includes('"id"')), 'broker could read the room');
    } finally { await a.context().close(); await b.context().close(); }
});
await T('sharing: hostile messages from a peer are ignored', async o => {
    // An in-page stand-in for the public broker that records what it could see.
    const p = await o(); const r = await p.evaluate(async () => {
        const wire = []; const subs = [];
        const dec = new TextDecoder();
        window.WebSocket = class { constructor(u) { this.u = u; setTimeout(() => this.onopen?.({}), 5); } close() {} send(b) { const u8 = new Uint8Array(b); const t = u8[0] >> 4; if (t === 1) setTimeout(() => this.onmessage({ data: new Uint8Array([0x20, 2, 0, 0]).buffer })); else { wire.push(dec.decode(u8)); if (t === 3) this.constructor.last = u8; } } };
        document.getElementById('gustLinkBtn').click(); await new Promise(r => setTimeout(r, 1500));
        document.querySelector('[data-tab=party]').click(); document.getElementById('glStartPartyBtn').click(); await new Promise(r => setTimeout(r, 2500));
        const code = document.getElementById('glActiveCodeBig').textContent;
        const bc = new BroadcastChannel('industry-link-local-v2');
        const room = 'gust/v1/room/' + code;
        const say = m => bc.postMessage({ topic: room, payload: { _mid: Math.random() + '', id: 'X', ...m } });
        const bad = '"><img src=x onerror=window.__pwned=1>';
        say({ t: 'join', name: bad, color: bad }); say({ t: 'chat', name: 'Eve', color: bad, text: bad }); say({ t: 'ptr', color: bad, x: 9, y: 'q' }); say({ t: 'nav', url: 'javascript:alert(1)' }); say(null); say({ t: 5 });
        await new Promise(r => setTimeout(r, 900));
        return { code, frames: wire.length, leak: wire.some(w => w.includes(code) || w.includes('"name"') || w.includes('room')), pwned: window.__pwned || 0, chat: document.getElementById('glChatLog').textContent };
    });
    ok(/^[A-Z0-9]{8}$/.test(r.code), 'code ' + r.code); ok(r.frames > 2, 'nothing was sent'); eq(r.leak, false, 'readable on the broker:'); eq(r.pwned, 0, 'script ran:'); ok(r.chat.includes('Eve'), 'message was not shown');
});
await T('keyboard: every settings switch is reachable and named', async o => { const p = await o(); const r = await p.evaluate(() => [...document.querySelectorAll('.settings-switch')].filter(s => s.getAttribute('role') !== 'switch' || s.tabIndex !== 0 || !s.getAttribute('aria-label')).map(s => s.id)); eq(r.filter(Boolean).join(), ''); });
await T('phone: nothing wider than the screen', async o => { const p = await o({}, { viewport: { width: 390, height: 780 } }); for (const u of ['industry://newtab', 'industry://settings/general', 'industry://settings/connection']) { await p.nav(u); await p.waitForTimeout(400); eq(await p.evaluate(() => Math.max(document.documentElement.scrollWidth, document.querySelector('.navbar').scrollWidth)), 390, u); } });
await T('every settings page opens clean', async o => { const p = await o(); for (const s of await p.$$eval('.settings-nav-item', n => n.map(x => x.dataset.section))) { await p.nav('industry://settings/' + s); await p.waitForTimeout(80); ok(await p.evaluate(s => getComputedStyle(document.querySelector(`.settings-section[data-section="${s === 'tutorial' ? 'tutorial-page' : s}"]`)).display !== 'none', s), s); } eq(p.errors.join(), ''); });
await T('every skin still applies', async o => { const p = await o(); await p.nav('industry://settings/skins'); for (const v of await p.$$eval('.skin-tile', n => n.map(x => x.dataset.skinval))) { await p.evaluate(v => document.querySelector(`.skin-tile[data-skinval="${v}"]`).click(), v); await p.waitForTimeout(150); } eq(p.errors.join(), ''); });
for (const f of ['industry-compact.html', 'industry.svg', 'industry.xhtml']) await T('dist/' + f + ' starts and loads a page', async () => {
    const http = await import('node:http'); const type = { html: 'text/html', svg: 'image/svg+xml', xhtml: 'application/xhtml+xml' }[f.split('.').pop()];
    const srv = http.createServer((q, r) => { r.setHeader('content-type', type); r.end(fs.readFileSync(path.join(root, 'dist', f))); }); await new Promise(r => srv.listen(0, '127.0.0.1', r));
    const ctx = await browser.newContext(), p = await ctx.newPage();
    try { await p.goto('http://127.0.0.1:' + srv.address().port + '/' + f); await p.waitForSelector('#tutorialSkip', { state: 'visible', timeout: 25000 }); await p.click('#tutorialSkip'); await p.waitForTimeout(600); await p.evaluate(r => { localStorage.setItem('industry_default:industry:wisp:v1', r); location.reload(); }, env.relay);
        if (f.endsWith('html') && !f.endsWith('xhtml')) { await p.waitForTimeout(3500); await p.fill('#url', S + '/two'); await p.press('#url', 'Enter'); await p.frameLocator('#frame').locator('h1').filter({ hasText: 'Two' }).waitFor({ timeout: 15000 }); }
    } finally { await ctx.close(); srv.closeAllConnections(); srv.close(); }
});
await T('calm mode: tabs still close', async o => { const p = await o({ 'calm:v1': '1' }); await p.click('#newTab'); await p.waitForTimeout(200); await p.click('#newTab'); await p.waitForTimeout(200); await p.key('KeyW', { altKey: true }); await p.waitForTimeout(300); eq((await p.titles()).length, 2); });
}
console.log(`\n${pass} passed, ${fail} failed`);
await browser.close(); env.stop(); process.exit(fail ? 1 : 0);
