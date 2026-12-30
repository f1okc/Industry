"""Every change Industry makes to GUST's own code, one named patch each.

Patches run against vendor/gust/index.html *before* GUST is renamed to Industry,
so they are written in upstream's names. A patch whose text is not found exactly
`n` times stops the build: that is how you notice upstream moved something.
"""

P = []


def patch(name, old, new, n=1):
    P.append((name, old, new, n))


# ── Correctness ──────────────────────────────────────────────────────────────

patch("reopened tabs get their history back",
      # createTab() returned the tab, not its id (and nothing once skins wrap it),
      # so the lookup never matched.
      "const newId = createTab(entry.url || HOME_INTERNAL);\n                const t = tabs.find(x => x.id === newId);",
      "const newId = nextTabId;\n                createTab(entry.url || HOME_INTERNAL);\n                const t = tabs.find(x => x.id === newId);")
patch("reopened tab: keep the restored history in the live state",
      "if (entry.title) t.title = entry.title;\n                    saveTabs();",
      "if (entry.title) t.title = entry.title;\n                    if (activeTabId === t.id) { hist = [...t.history]; histIdx = t.historyIndex; updateNav(); }\n                    saveTabs();")

patch("tab titles are not escaped twice (Q&A showed as Q&amp;A)",
      "if (tabEl) tabEl.textContent = escapeHtml(title);",
      "if (tabEl) tabEl.textContent = title;")

patch("mute and pin survive a restart",
      "                        historyIndex: t.historyIndex\n                    }));\n                    ls.setItem(TAB_CACHE_KEY",
      "                        historyIndex: t.historyIndex,\n                        muted: !!t.muted,\n                        pinned: !!t.pinned\n                    }));\n                    ls.setItem(TAB_CACHE_KEY")

patch("host:port, localhost and 'word: word' in the address bar",
      # new URL('example.com:8080') parses with the scheme "example.com:".
      "                try {\n                    const _p = canonicalizeHost(new URL(u));\n                    if (_isDiscordNav(_p)) return DISCORD_INTERNAL;\n                    return _p.href;\n                } catch { }",
      "                const _hp = /^(localhost|\\[[0-9a-f:]+\\]|(?:[a-z0-9_-]+\\.)+[a-z0-9-]+|[a-z0-9-]+(?=:\\d))(:\\d{1,5})?(?=[/?#]|$)/i.exec(u);\n"
      "                if (_hp && !/\\s/.test(u) && (_hp[2] || /^(localhost|\\[)/i.test(_hp[1]) || /^\\d{1,3}(\\.\\d{1,3}){3}$/.test(_hp[1]))) {\n"
      "                    const _local = /^(localhost$|\\[|127\\.|10\\.|192\\.168\\.|172\\.(1[6-9]|2\\d|3[01])\\.)/i.test(_hp[1]) || !_hp[1].includes('.');\n"
      "                    try { return new URL((_local ? 'http://' : 'https://') + u).href; } catch { }\n"
      "                }\n"
      "                try {\n                    const _raw = new URL(u);\n"
      "                    // Only real web schemes are addresses; \"define: entropy\" is a search.\n"
      "                    if (!/^(https?|chrome-extension|blob|data|about):$/i.test(_raw.protocol)) throw 0;\n"
      "                    const _p = canonicalizeHost(_raw);\n                    if (_isDiscordNav(_p)) return DISCORD_INTERNAL;\n                    return _p.href;\n                } catch { }")

patch("Brave stays selected as the search engine after a restart",
      "if (selectedEngine === 'google' || selectedEngine === 'brave') {",
      "if (selectedEngine === 'google') {")

patch("closing the last tab opens a fresh one (animated path)",
      "if (!tabs.some(t => t.id === tabId) || tabs.length === 1) return;",
      "if (!tabs.some(t => t.id === tabId)) return;\n                if (tabs.length === 1) { if (tabs[0].url === HOME_INTERNAL) return; createTab(); }")
patch("closing the last tab opens a fresh one",
      "if (index === -1 || tabs.length === 1) return;",
      "if (index === -1) return;\n                if (tabs.length === 1) { if (tabs[0].url === HOME_INTERNAL) return; createTab(); }")
patch("close shortcut works on the last tab",
      "closetab: () => { if (tabs.length > 1) closeTabAnimated(activeTabId); },",
      "closetab: () => closeTabAnimated(activeTabId),")
patch("tab menu can close the last tab",
      "const canClose = tabs.length > 1;\n                closeBtn.disabled",
      "const canClose = tabs.length > 1 || (tab && tab.url !== HOME_INTERNAL);\n                closeBtn.disabled")
patch("tab menu can close the last tab (click)",
      "if (tabs.length > 1 && tabCtxTargetId != null) {",
      "if (tabCtxTargetId != null) {")

patch("Alt shortcuts work on macOS and non-US layouts",
      # Option+T types a dagger on a Mac, so e.key never matched a letter there.
      "const k = e.key === ',' ? ',' : e.key.toUpperCase();\n                    const action = scMap[k] || scMap[e.key.toUpperCase()];",
      "const k = e.key === ',' ? ',' : e.key.toUpperCase();\n                    const _phys = /^Key([A-Z])$/.exec(e.code || '')?.[1] || /^Digit(\\d)$/.exec(e.code || '')?.[1] || (e.code === 'Comma' ? ',' : '');\n                    const action = scMap[k] || scMap[_phys];")

patch("Alt shortcuts and Ctrl+K work while a page has focus",
      "  } else if ((e.altKey || e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 't' || e.key === 'T')) {\n    e.preventDefault();\n    try { parent.postMessage({ type: 'gust:reopenClosedTab' }, '*'); } catch (_) {}\n  }\n}, true);",
      "  } else if ((e.altKey || e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 't' || e.key === 'T')) {\n    e.preventDefault();\n    try { parent.postMessage({ type: 'gust:reopenClosedTab' }, '*'); } catch (_) {}\n  }\n}, true);\n"
      "(function () {\n"
      "  var bound = new Set(${JSON.stringify(ls.getItem('gust:shortcutsEnabled') === '0' ? [] : Object.keys(scMap))});\n"
      "  window.addEventListener('keydown', function (e) {\n"
      "    if (e.defaultPrevented || e.isComposing) return;\n"
      "    var el = e.composedPath ? e.composedPath()[0] : e.target;\n"
      "    var editing = !!(el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName || '')));\n"
      "    var phys = /^Key([A-Z])$/.exec(e.code || ''); phys = phys ? phys[1] : (e.code === 'Comma' ? ',' : '');\n"
      "    var palette = (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && phys === 'K';\n"
      "    var alt = e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && !editing && (bound.has(phys) || bound.has(String(e.key).toUpperCase()));\n"
      "    if (!palette && !alt) return;\n"
      "    e.preventDefault();\n"
      "    try { parent.postMessage({ type: 'gust:shortcut', key: e.key, code: e.code, palette: palette }, '*'); } catch (_) {}\n"
      "  });\n"
      "})();")

patch("clock keeps ticking after being switched back on",
      "if (ls.getItem('gust:showclock:v1') !== 'false') setInterval(updateClock, 1000 * 10);",
      "setInterval(() => { if (!document.hidden && newtab && newtab.classList.contains('active')) updateClock(); }, 1000 * 10);")

patch("engine falls back to the main thread when its worker dies or hangs",
      "  const api = {\n    _workerMode: true,",
      "  // GUST only fell back if `new Worker` threw. Policies and extensions can also let\n"
      "  // it start and then kill or stall it, which left the browser unable to load anything.\n"
      "  let fallbackPromise = null;\n"
      "  function recoverOnMainThread(cause) {\n"
      "    if (fallbackPromise) return fallbackPromise;\n"
      "    console.warn('[engine] worker unavailable, using the main thread:', cause && cause.message || cause);\n"
      "    try { worker.terminate(); } catch (_) {}\n"
      "    fallbackPromise = (async () => {\n"
      "      const inst = bootMainThreadFallback();\n"
      "      await inst.load_wasm();\n"
      "      if (websocketUrl) inst.set_websocket(websocketUrl);\n"
      "      const d = Object.getOwnPropertyDescriptors(inst);\n"
      "      for (const k of Object.keys(d)) d[k].configurable = true;\n"
      "      Object.defineProperties(api, d);\n"
      "      api._workerMode = false;\n"
      "      wasmReady = true;\n"
      "    })();\n"
      "    return fallbackPromise;\n"
      "  }\n\n"
      "  const api = {\n    _workerMode: true,")
patch("engine fallback: used by load_wasm",
      "    load_wasm() {\n      if (wasmReady) return Promise.resolve();\n      return readyPromise;\n    },",
      "    load_wasm() {\n      if (wasmReady) return Promise.resolve();\n"
      "      const stalled = new Promise((_, rj) => setTimeout(() => rj(new Error('worker did not answer in 15s')), 15000));\n"
      "      return Promise.race([readyPromise, stalled]).catch(recoverOnMainThread);\n    },")

# ── Security ─────────────────────────────────────────────────────────────────

patch("log messages cannot inject markup",
      # URLs, filenames and server headers reach log() and were set as innerHTML.
      "msgSpan.innerHTML = msg;\n                const fullText = msgSpan.textContent || msg;",
      "msg = _cleanLogHtml(msg);\n                msgSpan.innerHTML = msg;\n                const fullText = msgSpan.textContent || msg;")
patch("log messages cannot inject markup (sanitizer)",
      "            function _buildLogEl(msg, type, ts, dupCount) {",
      "            const _LOG_TAGS = new Set(['I', 'B', 'STRONG', 'SPAN', 'CODE', 'BR']);\n"
      "            function _cleanLogHtml(html) {\n"
      "                html = String(html == null ? '' : html);\n"
      "                if (html.indexOf('<') === -1) return html;\n"
      "                const doc = new DOMParser().parseFromString('<body>' + html, 'text/html');\n"
      "                for (const el of [...doc.body.querySelectorAll('*')]) {\n"
      "                    if (!_LOG_TAGS.has(el.tagName)) { el.replaceWith(doc.createTextNode(el.outerHTML)); continue; }\n"
      "                    for (const a of [...el.attributes]) if (a.name !== 'class' && a.name !== 'style') el.removeAttribute(a.name);\n"
      "                    if (/url\\s*\\(/i.test(el.getAttribute('style') || '')) el.removeAttribute('style');\n"
      "                }\n"
      "                return doc.body.innerHTML;\n"
      "            }\n"
      "            function _buildLogEl(msg, type, ts, dupCount) {")

patch("bookmark names are text, not markup",
      # The name defaults to the page's title, which the page controls.
      "            <span>${bm.name}</span>\n            <button class=\"bookmark-delete\"",
      "            <span>${escapeHtml(bm.name)}</span>\n            <button class=\"bookmark-delete\"")

patch("internal error pages escape the address",
      "<code>${url}</code>", "<code>${escapeHtml(url)}</code>", 3)

patch("only the Discord frame may write Discord storage; its login is kept for the session only",
      "                if (d.t === 'discordLS') {\n                    try {",
      "                if (d.t === 'discordLS') {\n                    if (!dframe || ev.source !== dframe.contentWindow) return;\n"
      "                    // An account token in plain localStorage is a stolen account waiting to happen.\n"
      "                    if (d.k === 'dtoken' && d.v != null) return;\n                    try {")
patch("Discord token is not written into preference backups",
      "'gust_ai_wisp_user_pref', 'dtoken'];", "'gust_ai_wisp_user_pref'];")
patch("built-in Discord client is opt-in: discord.com opens discord.com",
      "try { return ls.getItem('gust:discord:shim:v1') !== '0'; } catch { return true; }",
      "try { return ls.getItem('gust:discord:shim:v1') === '1'; } catch { return false; }")

# ── Privacy ──────────────────────────────────────────────────────────────────

patch("favicons go through the tunnel unless you turn that off",
      # Direct loading told Google every hostname you had open, from your real IP.
      "if (ls.getItem('gust:favicon-proxy:v1') === '1') {",
      "if (ls.getItem('gust:favicon-proxy:v1') !== '0') {")
patch("favicon switch shows the new default",
      "key: 'gust:favicon-proxy:v1',  defaultOn: false },",
      "key: 'gust:favicon-proxy:v1',  defaultOn: true },")

patch("tracking parameters are stripped before a page is requested",
      "                const redirectPolicy = SITE_POLICIES.find(policy =>\n                    policy.action === 'redirect'",
      "                if (typeof stripTrackingParams === 'function') url = stripTrackingParams(url);\n"
      "                const redirectPolicy = SITE_POLICIES.find(policy =>\n                    policy.action === 'redirect'")
patch("Global Privacy Control header",
      "                // Accept-Language\n                if (!headers['Accept-Language']",
      "                if (ls.getItem('gust:gpc:v1') !== '0') headers['Sec-GPC'] = '1';\n\n"
      "                // Accept-Language\n                if (!headers['Accept-Language']")

patch("assistant: no contact with the AI provider until you open it",
      "                setTimeout(_loadAIModels, 0);",
      "                if (_aiModelSelect) {\n"
      "                    const seen = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { seen.disconnect(); _loadAIModels(); } });\n"
      "                    seen.observe(_aiModelSelect); if (_aiQuickSelect) seen.observe(_aiQuickSelect);\n"
      "                }")

# Sharing (GUST Link). Upstream: on every launch it looked up your public IP on two
# websites, joined public MQTT brokers, and used unencrypted rooms behind a
# 4-character code; peers' fields went into innerHTML, so any stranger on the
# broker could run script in the browser shell.
patch("sharing: nothing connects until you open the panel",
      "                setTimeout(() => { ensureOnline(); broadcastPresence(); }, 2500);\n",
      "                if (ls.getItem('gust:link:auto:v1') === '1') setTimeout(() => { ensureOnline(); broadcastPresence(); }, 2500);\n")
patch("sharing: 8-character codes", "const myDropCode = randCode(4);", "const myDropCode = randCode(8);")
patch("sharing: 8-character room codes", "(codeOverride || randCode(4))", "(codeOverride || randCode(8))")
patch("sharing: accept 8-character codes", "/^[A-Z0-9]{4}$/.test(code)", "/^[A-Z0-9]{8}$/.test(code)", 2)
patch("sharing: code fields", 'maxlength="4" placeholder="4-LETTER CODE"', 'maxlength="8" placeholder="8-character code"')
patch("sharing: join field", 'maxlength="4" placeholder="JOIN CODE"', 'maxlength="8" placeholder="Room code"')
patch("sharing: copy", "Your 4-letter Drop code", "Your Drop code")
patch("sharing: copy", "type their 4-letter code to send", "type their code to send")
patch("sharing: copy", "enter a 4-letter code first", "enter an 8-character code first")
patch("sharing: copy", "Start Watch Party (4-Letter Code)", "Start a watch party")
patch("sharing: nearby group uses the full address, not a 32-bit hash",
      "nearbyTopic = 'gust/v1/nb/n_' + fnvHash(ip);", "nearbyTopic = 'gust/v1/nb/n_' + ip;")
patch("sharing: separate channel from GUST", "new BroadcastChannel('gust-link-local-v1')", "new BroadcastChannel('gust-link-local-v2')")

patch("sharing: end-to-end encryption (keys come from the code)",
      "                class GustMqttClient {\n",
      "                // Topic name and AES-256-GCM key are both derived from the code, so the public\n"
      "                // broker sees neither the code nor anything sent with it.\n"
      "                const _chan = new Map(), _wire = new Map();\n"
      "                function channel(logical) {\n"
      "                    if (!_chan.has(logical)) _chan.set(logical, (async () => {\n"
      "                        const base = await crypto.subtle.importKey('raw', enc.encode(logical), 'PBKDF2', false, ['deriveBits']);\n"
      "                        const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('industry-link-v2'), iterations: 200000 }, base, 384));\n"
      "                        const key = await crypto.subtle.importKey('raw', bits.slice(16), 'AES-GCM', false, ['encrypt', 'decrypt']);\n"
      "                        const wire = 'industry/v2/' + [...bits.slice(0, 16)].map(b => b.toString(16).padStart(2, '0')).join('');\n"
      "                        _wire.set(wire, { logical, key });\n"
      "                        return { wire, key };\n"
      "                    })());\n"
      "                    return _chan.get(logical);\n"
      "                }\n"
      "                async function seal(key, obj) {\n"
      "                    const iv = crypto.getRandomValues(new Uint8Array(12));\n"
      "                    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(obj))));\n"
      "                    return concatU8(iv, ct);\n"
      "                }\n"
      "                async function unseal(key, u8) {\n"
      "                    return JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u8.slice(0, 12) }, key, u8.slice(12))));\n"
      "                }\n\n"
      "                class GustMqttClient {\n")
patch("sharing: refuse to run without encryption",
      "                        if (this.connected || this.connecting) return;\n                        this.connecting = true;",
      "                        if (this.connected || this.connecting) return;\n"
      "                        if (!(window.crypto && crypto.subtle)) { this.onStatus('Needs HTTPS or a local file', 'warn'); return; }\n"
      "                        this.connecting = true;")
patch("sharing: decrypt incoming",
      "                                    const text = dec.decode(payload.slice(bodyOff));\n                                    try { this._deliver(topic, JSON.parse(text)); } catch {}",
      "                                    const known = _wire.get(topic);\n"
      "                                    if (known) {\n"
      "                                        const sealed = payload.slice(bodyOff);\n"
      "                                        this.inChain = (this.inChain || Promise.resolve()).then(() => unseal(known.key, sealed)).then(o => this._deliver(known.logical, o)).catch(() => {});\n"
      "                                    }")
patch("sharing: subscribe to the derived topic",
      "                    _sendSub(topic) {\n                        if (!this.connected || !this.ws) return;",
      "                    async _sendSub(logical) {\n                        const topic = (await channel(logical)).wire;\n                        if (!this.connected || !this.ws || !this.topics.has(logical)) return;")
patch("sharing: unsubscribe from the derived topic",
      "                    unsubscribe(topic) {\n                        if (!this.topics.has(topic)) return;\n                        this.topics.delete(topic);",
      "                    async unsubscribe(logical) {\n                        if (!this.topics.has(logical)) return;\n                        this.topics.delete(logical);\n                        const topic = (await channel(logical)).wire;\n                        await this.outChain;")
patch("sharing: encrypt outgoing, in order",
      "                        if (!this.connected || !this.ws) return;\n                        const body = concatU8(encodeStr(topic), enc.encode(JSON.stringify(wrapped)));\n                        const pkt = concatU8(new Uint8Array([0x30]), new Uint8Array(encodeVarLen(body.length)), body);\n                        try { this.ws.send(pkt); } catch {}",
      "                        if (!this.connected || !this.ws) return;\n"
      "                        this.outChain = (this.outChain || Promise.resolve()).then(async () => {\n"
      "                            const { wire, key } = await channel(topic);\n"
      "                            const body = concatU8(encodeStr(wire), await seal(key, wrapped));\n"
      "                            const pkt = concatU8(new Uint8Array([0x30]), new Uint8Array(encodeVarLen(body.length)), body);\n"
      "                            this.ws.send(pkt);\n"
      "                        }).catch(() => {});")
patch("sharing: everything a peer sends is checked before use",
      "                function handleIncoming(topic, msg) {\n                    if (!msg || msg.id === peerId) return;",
      "                const _PEER_MAX_CHUNKS = Math.ceil(MAX_FILE_BYTES / CHUNK_BYTES);\n"
      "                function cleanPeerMsg(m) {\n"
      "                    if (!m || typeof m !== 'object' || Array.isArray(m)) return null;\n"
      "                    const str = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';\n"
      "                    const num = (v, lo, hi, d) => Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d;\n"
      "                    const code = v => /^[A-Z0-9]{8}$/.test(v) ? v : '';\n"
      "                    const o = { t: str(m.t, 24), id: str(m.id, 24), name: str(m.name, m.t === 'drop-file-offer' ? 160 : 24), from: str(m.from, 24) };\n"
      "                    if (!o.t || !o.id) return null;\n"
      "                    o.color = /^#[0-9a-f]{3,8}$/i.test(m.color) ? m.color : '#ffcc00';\n"
      "                    o.url = /^https?:\\/\\//i.test(m.url) ? str(m.url, 4000) : '';\n"
      "                    o.title = str(m.title, 200); o.text = str(m.text, 4000); o.partyTitle = str(m.partyTitle, 120);\n"
      "                    o.emoji = str(m.emoji, 8); o.action = str(m.action, 12);\n"
      "                    o.dropCode = code(m.dropCode); o.partyCode = code(m.partyCode); o.replyCode = code(m.replyCode);\n"
      "                    o.xid = /^[A-Z0-9]{6}$/.test(m.xid) ? m.xid : '';\n"
      "                    for (const k of ['x', 'y', 'x1', 'y1', 'x2', 'y2']) o[k] = num(m[k], 0, 1, 0);\n"
      "                    o.time = num(m.time, 0, 1e7, 0); o.rate = num(m.rate, 0.1, 8, 1);\n"
      "                    o.size = num(m.size, 0, MAX_FILE_BYTES, 0);\n"
      "                    o.totalChunks = Math.floor(num(m.totalChunks, 1, _PEER_MAX_CHUNKS, 1));\n"
      "                    o.idx = Math.floor(num(m.idx, 0, _PEER_MAX_CHUNKS, 0));\n"
      "                    o.mime = /^[\\w.+-]+\\/[\\w.+-]+$/.test(m.mime) ? m.mime : 'application/octet-stream';\n"
      "                    o.data = typeof m.data === 'string' && m.data.length <= CHUNK_BYTES * 1.5 ? m.data : '';\n"
      "                    return o;\n"
      "                }\n\n"
      "                function handleIncoming(topic, msg) {\n                    msg = cleanPeerMsg(msg);\n                    if (!msg || msg.id === peerId) return;")

# ── Updates come from this repository ────────────────────────────────────────

patch("updater points at Industry", "const GUST_UPDATE_REPO = 'nautilus-os/GUST';", "const GUST_UPDATE_REPO = '@@REPO@@';")
patch("updater build stamp", "const GUST_BUILD_DATE = '2026-12-04T23:17:45Z';", "const GUST_BUILD_DATE = '@@BUILD_DATE@@';")
patch("updater: allow a build a day to reach GitHub before calling it new",
      "return latestTime - buildTime > 5 * 60 * 1000;", "return latestTime - buildTime > (installedSha ? 5 * 60 * 1000 : 24 * 60 * 60 * 1000);")
patch("updater: only accept a real Industry build",
      "if (candidate && /<!doctype\\s+html/i.test(candidate) && candidate.indexOf('</html>') !== -1) {",
      "if (candidate && /<!doctype\\s+html/i.test(candidate) && candidate.trimEnd().endsWith('</html>') && candidate.indexOf('industry-build') !== -1) {")
patch("update toast link", "https://github.com/nautilus-os/GUST/commits/main", "https://github.com/@@REPO@@/commits/main")
patch("update settings link",
      '<a href="https://github.com/nautilus-os/GUST" target="_blank" rel="noopener" style="color:var(--ac);">nautilus-os/GUST</a>',
      '<a href="https://github.com/@@REPO@@" target="_blank" rel="noopener" style="color:var(--ac);">@@REPO@@</a>')
patch("new tab GitHub button", 'window.open("https://github.com/nautilus-os/GUST"', 'window.open("https://github.com/@@REPO@@"')
patch("menus link to this repository", "createTab('https://github.com/nautilus-os')", "createTab('https://github.com/@@REPO@@/issues')", 4)

# ── Preferences ──────────────────────────────────────────────────────────────

patch("GUST preference files import cleanly",
      "                    const inst = (payload.instData && typeof payload.instData === 'object') ? payload.instData : {};",
      "                    const _own = o => Object.fromEntries(Object.entries(o || {}).map(([k, v]) => [k.replace(/^g\\u0075st(?=[:_])/, 'industry'), typeof v === 'string' ? v.replace(/g\\u0075st:\\/\\//g, 'industry://') : v]));\n"
      "                    payload = { ...payload, instData: _own(payload.instData), sharedData: _own(payload.sharedData) };\n"
      "                    const inst = (payload.instData && typeof payload.instData === 'object') ? payload.instData : {};")

# ── Self-contained: no CDN for the interface ─────────────────────────────────

patch("embedded icons and fonts replace the CDN stylesheets",
      "            let _gustEpoxyBlobPromise = null;\n",
      "            let _gustEpoxyBlobPromise = null;\n"
      "            window._gustProxiedFontAwesomeCss = document.getElementById('industryIcons')?.textContent || '';\n"
      "            window._gustProxiedFontsCss = document.getElementById('industryFonts')?.textContent || '';\n")

# ── First-run copy that was wrong or about another project ───────────────────

patch("tour: welcome", "A fast, private browser by Nautilus Labs. This tour covers all the key controls and takes under a minute, and can be restarted anytime from Settings.",
      "A whole browser in one file. This tour covers the main controls in under a minute, and you can restart it from Settings.")
patch("tour: history keeps 2,000 entries, not 10", "No browsing data ever leaves your device, or is saved longer than 10 entries.",
      "The last 2,000 sites are kept, on this device only.")
patch("tour: 24 favorites, not 5",
      "You can add up to 5. Discord Anywhere — a full Discord client built into GUST — comes pinned by default.",
      "You can add up to 24.")
patch("tour: ending", "That's the full tour! GUST is made with lots of love by the Nautilus Labs dev team, and we'd be overjoyed if you gave our repository a star on GitHub. Enjoy the experience!",
      "That's the tour. Press Ctrl+K at any time to search tabs, history, settings and commands from one place.")
patch("tour: wind icon", "icon: '<i class=\"fas fa-wind\"></i>',\n                    title: 'Welcome to GUST'",
      "icon: '<svg viewBox=\"0 0 24 24\" width=\"22\" height=\"22\" fill=\"currentColor\"><path d=\"M4 3h16v5h-5.5v8H20v5H4v-5h5.5V8H4z\"/></svg>',\n                    title: 'Welcome to GUST'")
patch("tour: no Discord server step",
      "                {\n                    target: '#ntDiscordBtn',\n                    icon: '<i class=\"fab fa-discord\"></i>',\n                    title: 'Join the GUST Discord',\n                    body: 'Join the GUST community on Discord to chat with other users, get help, and stay up to date.',\n                    pos: 'above',\n                    requiresNewTab: true\n                },\n", "")
patch("holiday toast", "Happy Holidays from Nautilus Labs!", "Happy Holidays!")
patch("default favorites",
      "[{ url: DISCORD_INTERNAL, name: 'Discord' }]",
      "[{ url: 'https://www.wikipedia.org/', name: 'Wikipedia' }, { url: 'https://github.com/', name: 'GitHub' }, { url: 'https://news.ycombinator.com/', name: 'Hacker News' }, { url: 'https://archive.org/', name: 'Internet Archive' }]")
patch("default wallpaper is none", 'ntBg.style.backgroundImage = WALLPAPER_GRADIENTS[0];', "ntBg.style.backgroundImage = 'none';", 3)
patch("wordmark animation is ours", "            function playGustAnimation(delay) {\n", "            function playGustAnimation(delay) {\n                if (window.playIndustryIntro) return window.playIndustryIntro();\n")

# ── Hooks for src/industry.js ────────────────────────────────────────────────

patch("bangs (!w, !yt ...) before falling back to search",
      "                return getSearchBase() + encodeURIComponent(u);\n            }",
      "                return (typeof bangUrl === 'function' && bangUrl(u)) || getSearchBase() + encodeURIComponent(u);\n            }")
patch("settings open on General", 'if (!section) section = "skins";', 'if (!section) section = "general";')
patch("settings open on General (address bar)", 'const cleanSection = section === "gust://settings" ? "skins" :', 'const cleanSection = section === "gust://settings" ? "general" :')
patch("settings open on General (address)", '|| "skins";', '|| "general";', 3)
patch("settings open on General (tab restore)", 'section === "gust://settings" ? "skins" : section)', 'section === "gust://settings" ? "general" : section)', 2)
patch("General is a valid settings page", "'connection','search','privacy','cache',", "'general','connection','search','privacy','cache',")

patch("tab dragging: works in side-tab layout",
      "                function getSlotIdx(clientX) {\n                    const others = getTabEls();",
      "                const vertical = () => document.documentElement.classList.contains('ind-side');\n"
      "                function getSlotIdx(clientX, clientY) {\n                    const others = getTabEls();\n"
      "                    if (vertical()) {\n"
      "                        for (let i = 0; i < others.length; i++) { const r = others[i].getBoundingClientRect(); if (clientY < r.top + r.height / 2) return i; }\n"
      "                        return others.length;\n"
      "                    }")
patch("tab dragging: start threshold", "if (!active && Math.abs(ev.clientX - startX) > 6) {", "if (!active && Math.hypot(ev.clientX - startX, vertical() ? ev.clientY - startY : 0) > 6) {")
patch("tab dragging: remember y", "                    const startX = e.clientX;\n                    let active = false;", "                    const startX = e.clientX, startY = e.clientY;\n                    let active = false;")
patch("tab dragging: do not freeze heights", "                            document.querySelectorAll('#tabStrip .tab[data-tab-id]').forEach(t => {\n                                const w =", "                            if (!vertical()) document.querySelectorAll('#tabStrip .tab[data-tab-id]').forEach(t => {\n                                const w =")
patch("tab dragging: first slot", "slotIdx = getSlotIdx(ev.clientX);", "slotIdx = getSlotIdx(ev.clientX, ev.clientY);")
patch("tab dragging: ghost follows down the rail", "                        ghostEl.style.left = (ev.clientX - cursorOffX) + 'px';\n", "                        if (vertical()) ghostEl.style.top = (ev.clientY - 16) + 'px'; else ghostEl.style.left = (ev.clientX - cursorOffX) + 'px';\n")
patch("tab dragging: slot under pointer", "const newIdx = getSlotIdx(ev.clientX);", "const newIdx = getSlotIdx(ev.clientX, ev.clientY);")
patch("tab dragging: pinned tabs stay first", "                            tabs.length = 0;\n                            newOrder.forEach(t => tabs.push(t));", "                            tabs.length = 0;\n                            newOrder.sort((a, b) => !!b.pinned - !!a.pinned);\n                            newOrder.forEach(t => tabs.push(t));")

patch("page tools bridge (src/frame.js)",
      "  if (d.type === 'gust:setMuted') {\n    try {\n      const _prevMuted",
      "@@FRAME@@  if (d.type === 'gust:setMuted') {\n    try {\n      const _prevMuted")
patch("one unreachable site no longer resets the whole tunnel",
      # "Could not connect" from a live relay is about the site, not the relay.
      "const isPerHostTlsOrDns = /ssl connect|tls handshake|could not resolve|couldn't resolve/i.test(msg);",
      "const isPerHostTlsOrDns = /ssl connect|tls handshake|could not resolve|couldn't resolve|could not connect|couldn't connect|failed to connect|connection refused/i.test(msg) ||\n"
      "                        (/server returned nothing|empty reply from server/i.test(msg) && Date.now() - (libcurl?.wisp?.wisp_connections?.[WISP]?.last_rx || 0) < 8000);")
patch("the shell knows when the relay last spoke",
      "      this._last_rx = Date.now();\n      if (this.connecting) {",
      "      this._last_rx = Date.now();\n"
      "      if (!this.connecting && this._last_rx - (this._told_rx || 0) > 1000 && typeof self !== \"undefined\" && typeof self.__gustOnWispState === \"function\") {\n"
      "        this._told_rx = this._last_rx;\n"
      "        self.__gustOnWispState(this.wisp_url, true, this._last_rx);\n"
      "      }\n"
      "      if (this.connecting) {")
patch("skins: say what they do", "Disguise GUST as another\n                                            browser. Tabs, toolbar, menus and browser-specific extras are all\n                                            re-dressed to match the real thing.",
      "Prefer the layout of a browser you already know? Tabs, toolbar and menus rearrange to match it.")


patch("a closing tab cannot get stuck",
      # renderTabs() rebuilds the strip, so animationend may never arrive.
      "tabEl.addEventListener('animationend', () => closeTab(tabId), { once: true });",
      "let done = false;\n                    const finish = () => { if (done) return; done = true; closeTab(tabId); };\n                    tabEl.addEventListener('animationend', finish, { once: true });\n                    setTimeout(finish, 260);")
patch("Assistant settings page survives a reload",
      "'appearance','skins','homescreen',", "'appearance','skins','aiassistant','homescreen',")

patch("downloads know their size",
      "const downloadData = d.t === 'gust:download-blob' ? d.blob : d.data;",
      "const downloadData = d.t === 'gust:download-blob' ? d.blob : d.data;\n"
      "                    const _dlJob = downloadStatusJobs.get(downloadId);\n"
      "                    if (_dlJob) _dlJob.bytes = downloadData instanceof Blob ? downloadData.size : typeof downloadData === 'string' ? Math.floor((downloadData.length - downloadData.indexOf(',') - 1) * 3 / 4) : 0;")

# ── Browser layouts keep the arrangement, not other companies' logos ─────────

_MARK = '<svg viewBox="0 0 24 24" width="1em" height="1em" fill="currentColor" aria-hidden="true"><path d="M3 2h18v6h-6.5v8H21v6H3v-6h6.5V8H3z"/></svg>'
patch("Chrome layout: our name on the start page", "'<div class=\"cntp-logo\"></div>' +", "'<div class=\"ind-skin-name\">Industry</div>' +")
patch("Chrome layout: our name in the search box", "Search Google or type a URL", "Search or type a URL", 2)
patch("Chrome layout: customize button", "miSpan('edit') + 'Customize Chrome</button>'", "miSpan('edit') + 'Customize</button>'")
patch("Opera layout: our name on the start page", '<div class="gxntp-logo"><i class="fa-brands fa-opera"></i><span>Opera <b>GX</b></span></div>', '<div class="ind-skin-name">Industry</div>')
