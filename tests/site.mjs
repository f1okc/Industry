// A small website for the tests, plus a Wisp relay that reaches it.
import http from 'node:http';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { server: wisp, logging } = require('@mercuryworkshop/wisp-js/server');

const para = 'The mill opened in 1911 and ran three shifts a day until the furnaces were relined. Every beam that left the yard was stamped with the heat number, the date and the name of the crew that rolled it. ';
const page = (title, body, head = '') => `<!doctype html><html><head><meta charset="utf-8"><title>${title}</title>${head}</head><body>${body}</body></html>`;
export const seen = [];
const routes = {
    '/': () => page('Home', '<h1>Home</h1><a id="next" href="/article?utm_source=x&id=7&fbclid=abc#top">Article</a> <a id="file" href="/report.zip">File</a><p id="late"></p>', '<script>setTimeout(()=>document.getElementById("late").textContent="script ran",50)</script>'),
    '/article': () => page('Q&amp;A: Steel &amp; Fire', `<nav><p>${para}</p></nav><article class="post"><h1>Steel &amp; Fire</h1><p>${para.repeat(2)}</p><h2>The yard</h2><p onclick="alert(1)">${para.repeat(2)} <a href="/two">two</a></p><img src="/pic.svg" width="200" onerror="1"><script>1</script><p>${para}</p></article><aside><p>${para}</p></aside>`, '<meta name="author" content="R. Mill">'),
    '/two': () => page('Two', '<h1>Two</h1><p>needle</p><textarea id="t"></textarea><input id="i">'),
    '/evil': () => page('&lt;img src=x onerror="window.top.__pwned=1"&gt;Deal', '<h1>evil</h1>'),
    '/api': () => JSON.stringify({ ok: true }),
    '/fetcher': () => page('Fetcher', '<pre id="o"></pre>', '<script>fetch("/api").then(r=>r.json()).then(j=>{document.getElementById("o").textContent=JSON.stringify(j)})</script>'),
    '/deadsub': () => page('Dead sub', '<pre id="o"></pre>', '<script>fetch("http://127.0.0.1:1/x").catch(()=>0).then(()=>{document.getElementById("o").textContent="done"})</script>'),
    '/form': () => page('Form', '<form method="post" action="/posted"><input name="q" value="hello"><button id="go">Send</button></form>'),
    '/cookie': () => page('Cookie', 'set')
};
export function start() {
    logging.set_level(logging.NONE);
    wisp.options.allow_loopback_ips = true; wisp.options.allow_private_ips = true;
    const site = http.createServer((q, r) => {
        const path = q.url.split('?')[0];
        seen.push({ url: q.url, method: q.method, headers: q.headers });
        if (path === '/posted') { let b = ''; q.on('data', d => b += d); q.on('end', () => { r.setHeader('content-type', 'text/html'); r.end(page('Posted', `<h1 id="got">${b}</h1>`)); }); return; }
        if (path === '/pic.svg') { r.setHeader('content-type', 'image/svg+xml'); return r.end('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="120"><path d="M0 0h400v120H0z"/></svg>'); }
        if (path === '/report.zip') { r.setHeader('content-type', 'application/zip'); r.setHeader('content-length', 300000); return r.end(Buffer.alloc(300000, 7)); }
        if (path === '/cookie') r.setHeader('set-cookie', 'heat=42; Path=/');
        if (path === '/moved') { r.statusCode = 302; r.setHeader('location', '/two'); return r.end(); }
        const f = routes[path];
        r.statusCode = f ? 200 : 404;
        r.setHeader('content-type', path === '/api' ? 'application/json' : 'text/html; charset=utf-8');
        r.end(f ? f() : page('Missing', '404'));
    });
    const relay = http.createServer((q, r) => r.end('relay'));
    relay.on('upgrade', (q, s, h) => wisp.routeRequest(q, s, h));
    return new Promise(res => site.listen(0, '127.0.0.1', () => relay.listen(0, '127.0.0.1', () => res({
        site: `http://127.0.0.1:${site.address().port}`, relay: `ws://127.0.0.1:${relay.address().port}/`,
        stop: () => { site.closeAllConnections?.(); relay.closeAllConnections?.(); site.close(); relay.close(); }
    }))));
}
