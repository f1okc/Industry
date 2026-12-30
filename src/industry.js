
            // ═════════════════════════════════════════════════════════════════
            //  Industry layer. Runs inside the engine's scope, so it uses the
            //  engine's own tabs, storage (`ls`) and navigation (`go`).
            // ═════════════════════════════════════════════════════════════════
            const ind = {
                get: (k, d) => { const v = ls.getItem('industry:' + k); return v === null ? d : v; },
                set: (k, v) => ls.setItem('industry:' + k, String(v)),
                json: (k, d) => { try { return JSON.parse(ls.getItem('industry:' + k)) ?? d; } catch { return d; } },
                save: (k, v) => ls.setItem('industry:' + k, JSON.stringify(v)),
                on: (k, d = true) => ind.get(k, d ? '1' : '0') === '1',
                web: u => /^https?:/i.test(u || ''),
                host: u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } },
                el(tag, props = {}, ...kids) {
                    const n = document.createElement(tag);
                    for (const [k, v] of Object.entries(props)) {
                        if (k === 'class') n.className = v;
                        else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
                        else if (/^aria[A-Z]/.test(k)) n.setAttribute('aria-' + k.slice(4).toLowerCase(), v);
                        else if (k !== 'role' && k in n) n[k] = v;
                        else n.setAttribute(k, v);
                    }
                    n.append(...kids.filter(k => k != null));
                    return n;
                },
                icon: c => ind.el('i', { class: c, ariaHidden: 'true' }),
                ago(t) {
                    const s = (Date.now() - t) / 1000;
                    return s < 60 ? 'just now' : s < 3600 ? Math.floor(s / 60) + ' min ago' : s < 86400 ? Math.floor(s / 3600) + ' h ago' : new Date(t).toLocaleDateString();
                },
                bytes: b => !b ? '' : b < 1048576 ? Math.max(1, Math.round(b / 1024)) + ' KB' : (b / 1048576).toFixed(1) + ' MB'
            };
            const _rootEl = document.documentElement;

            // ── Tracking parameters ──────────────────────────────────────────
            function stripTrackingParams(url) {
                if (!ind.web(url) || url.indexOf('?') === -1 || !ind.on('strip:v1')) return url;
                const junk = /^(utm_\w+|fbclid|gclid|gclsrc|dclid|wbraid|gbraid|msclkid|yclid|twclid|ttclid|igshid|igsh|mc_cid|mc_eid|_hsenc|_hsmi|mkt_tok|vero_id|oly_(anon|enc)_id|s_cid|wickedid|srsltid|ml_subscriber(_hash)?)$/i;
                try {
                    // Rebuild from the raw pairs: going through URLSearchParams would
                    // re-encode what is left and break signed links.
                    const [head, frag] = url.split(/#(.*)/s), q = head.indexOf('?');
                    const pairs = head.slice(q + 1).split('&');
                    const kept = pairs.filter(p => { try { return !junk.test(decodeURIComponent(p.split('=')[0])); } catch { return true; } });
                    if (kept.length === pairs.length) return url;
                    return head.slice(0, q) + (kept.length ? '?' + kept.join('&') : '') + (frag !== undefined ? '#' + frag : '');
                } catch { return url; }
            }

            // ── Bangs ────────────────────────────────────────────────────────
            function bangUrl(text) {
                const sites = bangUrl.sites;
                const m = /(?:^|\s)!([a-z]+)(?=\s|$)/i.exec(text);
                const site = m && sites[m[1].toLowerCase()];
                if (!site) return '';
                const q = (text.slice(0, m.index) + ' ' + text.slice(m.index + m[0].length)).trim();
                return q ? site[1].replace('%s', encodeURIComponent(q)) : new URL(site[1]).origin + '/';
            }
            bangUrl.sites = {
                w: ['Wikipedia', 'https://en.wikipedia.org/w/index.php?search=%s'], yt: ['YouTube', 'https://www.youtube.com/results?search_query=%s'],
                gh: ['GitHub', 'https://github.com/search?q=%s'], r: ['Reddit', 'https://www.reddit.com/search/?q=%s'],
                so: ['Stack Overflow', 'https://stackoverflow.com/search?q=%s'], mdn: ['MDN', 'https://developer.mozilla.org/en-US/search?q=%s'],
                npm: ['npm', 'https://www.npmjs.com/search?q=%s'], maps: ['OpenStreetMap', 'https://www.openstreetmap.org/search?query=%s'],
                ia: ['Internet Archive', 'https://archive.org/search?query=%s'], d: ['Wiktionary', 'https://en.wiktionary.org/w/index.php?search=%s'],
                hn: ['Hacker News', 'https://hn.algolia.com/?q=%s'], imdb: ['IMDb', 'https://www.imdb.com/find/?q=%s'],
                b: ['Brave', 'https://search.brave.com/search?q=%s'], ddg: ['DuckDuckGo', 'https://duckduckgo.com/?q=%s']
            };

            // ── Arithmetic in the address bar (a parser, not eval) ───────────
            function calc(src) {
                const s = src.replace(/\s+/g, '').replace(/×/g, '*').replace(/÷/g, '/').replace(/(\d),(?=\d{3}(\D|$))/g, '$1');
                if (!/^[-+(.\d]/.test(s) || !/\d[%)]*[-+*/^%]/.test(s) || !/^[-+*/^%().\d]+$/.test(s)) return null;
                let i = 0;
                const expr = () => { let v = term(); while (s[i] === '+' || s[i] === '-') v = s[i++] === '+' ? v + term() : v - term(); return v; };
                const term = () => { let v = unary(); while (s[i] === '*' || s[i] === '/') v = s[i++] === '*' ? v * unary() : v / unary(); return v; };
                const unary = () => { if (s[i] === '-') { i++; return -unary(); } if (s[i] === '+') { i++; return unary(); } return power(); };
                const power = () => { const v = post(); if (s[i] === '^') { i++; return Math.pow(v, unary()); } return v; };
                const post = () => { let v = atom(); while (s[i] === '%') { i++; v /= 100; } return v; };
                const atom = () => {
                    if (s[i] === '(') { i++; const v = expr(); if (s[i++] !== ')') throw 0; return v; }
                    const m = /^(\d+\.?\d*|\.\d+)/.exec(s.slice(i)); if (!m) throw 0; i += m[0].length; return parseFloat(m[0]);
                };
                try { const v = expr(); return i === s.length && Number.isFinite(v) ? String(parseFloat(v.toPrecision(12))) : null; } catch { return null; }
            }

            const _renderOmniSuggest = renderOmniSuggest;
            renderOmniSuggest = function (query) {
                _renderOmniSuggest(query);
                const box = $('omniSuggest'), q = String(query || '').trim();
                const answer = calc(q), bang = /(?:^|\s)!([a-z]+)(?=\s|$)/i.exec(q), site = bang && bangUrl.sites[bang[1].toLowerCase()];
                if (!box || (answer === null && !site)) return;
                const row = answer !== null
                    ? ind.el('button', { type: 'button', class: 'ind-omni-row', title: 'Copy the result', onmousedown: e => { e.preventDefault(); copyText(answer, 'Result copied'); hideOmniSuggest(); } }, ind.icon('fas fa-equals'), ind.el('b', {}, answer), ind.el('span', {}, 'Click to copy'))
                    : ind.el('div', { class: 'ind-omni-row' }, ind.icon('fas fa-magnifying-glass'), ind.el('b', {}, 'Search ' + site[0]), ind.el('span', {}, 'Press Enter'));
                box.prepend(row);
                box.style.display = 'block';
            };

            // ── Toasts ───────────────────────────────────────────────────────
            const _toasts = ind.el('div', { id: 'indToasts', role: 'status', ariaLive: 'polite' });
            document.body.appendChild(_toasts);
            function toast(text, action, fn, ms = 5000) {
                const t = ind.el('div', { class: 'ind-toast' }, ind.el('span', {}, text));
                const done = () => { if (t._out) return; t._out = true; t.classList.add('out'); setTimeout(() => t.remove(), 180); };
                if (action) t.append(ind.el('button', { type: 'button', onclick: () => { done(); fn(); } }, action));
                _toasts.append(t);
                while (_toasts.children.length > 3) _toasts.firstChild.remove();
                setTimeout(done, ms);
            }
            async function copyText(text, msg = 'Copied') {
                try { await navigator.clipboard.writeText(text); }
                catch {
                    const ta = ind.el('textarea', { value: text }); document.body.append(ta); ta.select();
                    try { document.execCommand('copy'); } catch {} ta.remove();
                }
                toast(msg, null, null, 1800);
            }

            // ── Tabs: pin, sleep, undo close, bulk close ─────────────────────
            const _byId = id => tabs.find(t => t.id === id);
            const _renderTabs = renderTabs;
            // The engine rebuilds the whole strip on every load event. If that lands
            // between press and release, the click is lost, so wait for the release.
            let _pressed = false, _renderDue = false;
            $('tabStrip').addEventListener('pointerdown', () => { _pressed = true; }, true);
            for (const ev of ['pointerup', 'pointercancel', 'blur']) window.addEventListener(ev, () => {
                _pressed = false;
                if (_renderDue) setTimeout(() => { if (_renderDue) renderTabs(); }, 30);
            }, true);
            renderTabs = function () {
                if (_pressed) { _renderDue = true; return; }
                _renderDue = false;
                _renderTabs();
                for (const n of document.querySelectorAll('#tabStrip .tab[data-tab-id]')) {
                    const t = _byId(+n.dataset.tabId);
                    if (!t) continue;
                    n.classList.toggle('pinned', !!t.pinned);
                    n.classList.toggle('asleep', !!t._asleep);
                    n.setAttribute('aria-label', (t.title || 'New Tab') + (t.pinned ? ', pinned' : '') + (t._asleep ? ', asleep' : ''));
                    if (t.id === activeTabId) n.setAttribute('aria-current', 'page');
                    n.querySelector('.tab-close')?.setAttribute('aria-label', 'Close ' + (t.title || 'tab'));
                    n.addEventListener('auxclick', e => { if (e.button === 1) { e.preventDefault(); closeTabAnimated(t.id); } });
                }
            };
            function togglePin(id) {
                const t = _byId(id);
                if (!t) return;
                t.pinned = !t.pinned;
                tabs.sort((a, b) => !!b.pinned - !!a.pinned);
                saveTabs(); renderTabs();
            }
            const _closeTabAnimated = closeTabAnimated;
            closeTabAnimated = function (id, force) {
                const t = _byId(id);
                if (t && t.pinned && !force) { toast('That tab is pinned.', 'Unpin', () => togglePin(id)); return; }
                const undo = t && ind.web(t.url);
                _closeTabAnimated(id);
                if (undo && force !== 'quiet') toast('Closed ' + (t.title || 'tab').slice(0, 40), 'Undo', () => reopenClosedTab());
            };
            function closeMany(ids) {
                ids = ids.filter(id => !_byId(id)?.pinned && id !== activeTabId);
                ids.forEach(id => closeTab(id));
                if (ids.length) toast(ids.length === 1 ? 'Closed 1 tab' : 'Closed ' + ids.length + ' tabs', 'Undo', () => ids.forEach(() => reopenClosedTab()));
            }
            function sleepTab(id) {
                const t = _byId(id);
                if (!t || id === activeTabId || !ind.web(t.url)) return false;
                unloadTabFrame(id, true);
                freeTabBlob(t);
                t.hasAudio = false; t._asleep = true;
                renderTabs();
                return true;
            }
            const _switchToTab = switchToTab;
            switchToTab = function (id) {
                const prev = _byId(activeTabId), next = _byId(id);
                if (prev) prev._left = Date.now();
                if (next) next._asleep = false;
                closeReader();
                _switchToTab(id);
                const n = document.querySelector(`#tabStrip .tab[data-tab-id="${id}"]`);
                document.querySelectorAll('#tabStrip .tab').forEach(x => x.removeAttribute('aria-current'));
                n?.setAttribute('aria-current', 'page'); n?.classList.remove('asleep');
            };
            // Ask the script inside a page something; null if it does not answer.
            const _asks = new Map(); let _askId = 0;
            function askPage(ifr, cmd, data = {}, ms = 1500) {
                return new Promise(res => {
                    const id = ++_askId, win = ifr?.contentWindow;
                    if (!win) return res(null);
                    const tm = setTimeout(() => { _asks.delete(id); res(null); }, ms);
                    _asks.set(id, { win, done: v => { clearTimeout(tm); _asks.delete(id); res(v); } });
                    _sendToFrame(win, { type: 'industry:page', cmd, id, ...data }, '*');
                });
            }
            window.addEventListener('message', e => {
                const d = e.data;
                if (!d || typeof d !== 'object') return;
                if (d.t === 'industry:pageReply') { const a = _asks.get(d.id); if (a && a.win === e.source) a.done(d.data); }
                else if (d.t === 'ready') for (const [id, f] of tabFrames) if (f.contentWindow === e.source) applySitePrefs(f, _byId(id)?.url);
            });
            setInterval(async () => {
                const mins = +ind.get('sleep:v1', '30');
                if (!mins) return;
                for (const t of [...tabs]) {
                    const idle = () => t.id !== activeTabId && !t.pinned && !t.hasAudio && !t._asleep && t._left && Date.now() - t._left >= mins * 60000;
                    if (!idle() || tabFrames.get(t.id)?.dataset.loaded !== '1') continue;
                    // No answer counts as unsaved work: never throw typing away on a guess.
                    if (await askPage(tabFrames.get(t.id), 'dirty') === false && idle()) sleepTab(t.id);
                }
            }, 30000);

            // Extra entries in the engine's tab menu
            (() => {
                const menu = $('tabCtxMute')?.parentNode;
                if (!menu) return;
                const add = (icon, label, fn, before) => {
                    const b = ind.el('button', { class: 'tab-ctx-item', type: 'button', onclick: () => { const id = tabCtxTargetId; closeTabContextMenu(); fn(id); } }, ind.icon('fas ' + icon), ind.el('span', {}, label));
                    menu.insertBefore(b, before);
                    return b;
                };
                const pin = add('fa-thumbtack', 'Pin Tab', togglePin, $('tabCtxMute'));
                add('fa-moon', 'Put to Sleep', id => { if (!sleepTab(id)) toast('Only a background web page can sleep.'); }, $('tabCtxMute'));
                add('fa-bookmark', 'Read Later', id => saveLater(_byId(id)), $('tabCtxMute'));
                add('fa-xmark', 'Close Other Tabs', id => { if (id !== activeTabId) switchToTab(id); closeMany(tabs.map(t => t.id)); }, $('tabCtxClose'));
                add('fa-angles-right', 'Close Tabs After This', id => { const i = tabs.findIndex(t => t.id === id); const ids = tabs.slice(i + 1).map(t => t.id); if (ids.includes(activeTabId)) switchToTab(id); closeMany(ids); }, $('tabCtxClose'));
                const _open = openTabContextMenu;
                openTabContextMenu = function (id, x, y) {
                    pin.querySelector('span').textContent = _byId(id)?.pinned ? 'Unpin Tab' : 'Pin Tab';
                    _open(id, x, y);
                };
            })();

            // ── Per-site zoom and dark pages ─────────────────────────────────
            const _sitePrefs = ind.json('sites:v1', {});
            const _siteOf = url => ind.web(url) ? ind.host(url) : '';
            function sitePref(url) { return _sitePrefs[_siteOf(url)] || {}; }
            function setSitePref(url, patch) {
                const h = _siteOf(url);
                if (!h) return;
                const next = { ...(_sitePrefs[h] || {}), ...patch };
                if ((next.zoom || 100) === 100) delete next.zoom;
                if (!next.dark) delete next.dark;
                if (Object.keys(next).length) _sitePrefs[h] = next; else delete _sitePrefs[h];
                ind.save('sites:v1', _sitePrefs);
                for (const [id, f] of tabFrames) if (_siteOf(_byId(id)?.url) === h) applySitePrefs(f, _byId(id).url);
            }
            function applySitePrefs(ifr, url) {
                const p = sitePref(url);
                if (!ind.web(url) || (!ifr._indStyled && !p.zoom && !p.dark)) return;
                ifr._indStyled = true;
                _sendToFrame(ifr.contentWindow, { type: 'industry:page', cmd: 'prefs', zoom: p.zoom || 100, dark: !!p.dark }, '*');
            }
            function zoomBy(step) {
                if (!ind.web(pageUrl)) return toast('Open a page first.');
                const steps = [50, 67, 80, 90, 100, 110, 125, 150, 175, 200, 250, 300], z = sitePref(pageUrl).zoom || 100;
                setSitePref(pageUrl, { zoom: step === 0 ? 100 : step > 0 ? steps.find(s => s > z) || 300 : [...steps].reverse().find(s => s < z) || 50 });
                renderPageMenu();
            }

            // ── Reader ───────────────────────────────────────────────────────
            const _reader = ind.el('div', { id: 'indReader', hidden: true, tabIndex: -1, role: 'region', ariaLabel: 'Reader' });
            document.querySelector('.view').appendChild(_reader);
            const _KEEP = new Set('P,H2,H3,H4,H5,H6,UL,OL,LI,BLOCKQUOTE,PRE,CODE,EM,I,STRONG,B,A,IMG,FIGURE,FIGCAPTION,TABLE,THEAD,TBODY,TR,TD,TH,BR,HR,SUB,SUP,DL,DT,DD'.split(','));
            const _DROP = 'script,style,noscript,iframe,form,button,input,select,textarea,nav,aside,footer,svg,video,audio,object,embed,template,h1,[hidden],[aria-hidden=true],[role=navigation]';
            // Rebuild the page's HTML from scratch. Only known tags, and only the
            // attributes set here, make it into the shell.
            function rebuildArticle(html, base) {
                const body = document.createElement('div');
                const copy = (from, to) => {
                    for (const c of from.childNodes) {
                        if (c.nodeType === 3) { if (c.nodeValue.trim() || to.childNodes.length) to.append(c.nodeValue); continue; }
                        if (c.nodeType !== 1 || c.matches(_DROP)) continue;
                        if (/(^|[-_ ])(share|social|related|newsletter|promo|advert|comments?)([-_ ]|$)/i.test((c.getAttribute('class') || '') + ' ' + c.id)) continue;
                        if (!_KEEP.has(c.tagName)) { copy(c, to); continue; }
                        const n = document.createElement(c.tagName);
                        if (c.tagName === 'IMG') {
                            const src = c.getAttribute('src') || '';
                            if (!/^data:image\/(jpeg|png|webp);base64,[a-z0-9+/=]+$/i.test(src)) continue;
                            n.src = src; n.alt = c.getAttribute('alt') || '';
                        } else {
                            if (c.tagName === 'A') { let abs = ''; try { abs = new URL(c.getAttribute('href') || '', base).href; } catch {} if (ind.web(abs)) { n.href = abs; n.dataset.go = abs; } }
                            copy(c, n);
                        }
                        if (/^(IMG|BR|HR)$/.test(n.tagName) || n.textContent.trim() || n.querySelector('img')) to.append(n);
                    }
                };
                copy(new DOMParser().parseFromString(html, 'text/html').body, body);
                return body;
            }
            function closeReader() {
                if (_reader.hidden) return;
                try { speechSynthesis.cancel(); } catch {}
                _reader.hidden = true; _reader.replaceChildren();
            }
            async function openReader() {
                if (!_reader.hidden) return closeReader();
                const url = pageUrl, got = ind.web(url) && await askPage(frame, 'extract', {}, 4000);
                if (url !== pageUrl) return;
                if (!got || typeof got.html !== 'string') return toast('No article found on this page.');
                const art = { title: String(got.title || '').slice(0, 400), by: String(got.by || '').slice(0, 120), site: ind.host(url), body: rebuildArticle(got.html, url) };
                art.words = art.body.textContent.trim().split(/\s+/).length;
                let size = +ind.get('reader:size', '19');
                const page = ind.el('article', { class: 'ind-article' },
                    ind.el('h1', {}, art.title),
                    ind.el('p', { class: 'ind-by' }, [art.by, art.site, Math.max(1, Math.round(art.words / 220)) + ' min read'].filter(Boolean).join(', ')), art.body);
                const setSize = d => { size = Math.min(30, Math.max(14, size + d)); ind.set('reader:size', size); page.style.fontSize = size + 'px'; };
                setSize(0);
                const paper = ind.el('button', { type: 'button', title: 'Light or dark page', onclick: () => ind.set('reader:paper', _reader.classList.toggle('paper') ? '1' : '0') }, ind.icon('fas fa-sun'));
                const speak = ind.el('button', { type: 'button', title: 'Read aloud', onclick: () => {
                    if (speechSynthesis.speaking) { speechSynthesis.cancel(); speak.classList.remove('on'); return; }
                    const parts = [...page.querySelectorAll('h1,h2,h3,p,li,blockquote')].map(n => n.textContent.trim()).filter(Boolean);
                    parts.forEach((t, i) => { const u = new SpeechSynthesisUtterance(t); if (i === parts.length - 1) u.onend = () => speak.classList.remove('on'); speechSynthesis.speak(u); });
                    speak.classList.add('on');
                } }, ind.icon('fas fa-volume-high'));
                _reader.classList.toggle('paper', ind.get('reader:paper', '0') === '1');
                _reader.replaceChildren(ind.el('div', { class: 'ind-reader-bar' },
                    ind.el('button', { type: 'button', title: 'Smaller text', onclick: () => setSize(-1) }, 'A−'),
                    ind.el('button', { type: 'button', title: 'Larger text', onclick: () => setSize(1) }, 'A+'), paper, 'speechSynthesis' in window ? speak : null,
                    ind.el('button', { type: 'button', title: 'Close reader', onclick: closeReader }, ind.icon('fas fa-xmark'))), page);
                page.addEventListener('click', e => { const a = e.target.closest('a[data-go]'); if (a) { e.preventDefault(); closeReader(); go(a.dataset.go); } });
                _reader.hidden = false; _reader.scrollTop = 0; _reader.focus();
            }
            const _go = go;
            go = function (url, push, method, body, retry, ref, target, opts) {
                if (target == null || target === activeTabId) closeReader();
                const t = _byId(target ?? activeTabId); if (t) t._asleep = false;
                return _go(...arguments);
            };

            async function popOutVideo() {
                const r = ind.web(pageUrl) ? await askPage(frame, 'pip') : null;
                if (r === 'click') toast('Press “Pop out video” on the video.');
                else if (r !== 'ok') toast('No video is loaded on this page.');
            }

            // ── Drawer: read later, downloads, notes, sessions ───────────────
            let _later = ind.json('later:v1', []);
            function saveLater(t = getActiveTab()) {
                if (!t || !ind.web(t.url)) return toast('Open a page first.');
                if (_later.some(x => x.url === t.url)) return toast('Already saved for later.');
                _later.unshift({ url: t.url, title: t.title || t.url, at: Date.now() });
                _later = _later.slice(0, 500); ind.save('later:v1', _later); renderDrawer();
                toast('Saved for later', 'View', () => openDrawer('later'));
            }

            let _dlHistory = ind.json('downloads:v1', []);
            // Every kind of download ends here, whichever way it started.
            const _finishDownload = finishDownloadStatus, _updateDownload = updateDownloadStatus;
            updateDownloadStatus = function (id, progress) { _updateDownload(id, progress); renderDrawerSoon(); };
            finishDownloadStatus = function (id, state, error) {
                const job = downloadStatusJobs.get(id), rec = window.__gustDownloads.find(d => d.id === id);
                _finishDownload(id, state, error);
                if (!job || _IS_INCOGNITO) return;
                _dlHistory.unshift({ name: job.name, url: ind.web(rec?.url) ? rec.url : '', bytes: rec?.bytes || job.bytes || 0, ok: state === 'complete', at: Date.now() });
                _dlHistory = _dlHistory.slice(0, 200); ind.save('downloads:v1', _dlHistory); renderDrawer();
            };

            let _sessions = ind.json('sessions:v1', []);
            const _webTabs = () => tabs.filter(t => ind.web(t.url)).map(t => ({ url: t.url, title: t.title, pinned: !!t.pinned }));
            function saveSession(name) {
                const list = _webTabs();
                if (!list.length) return toast('There are no web pages open to save.');
                _sessions.unshift({ name: name || new Date().toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }), at: Date.now(), tabs: list });
                _sessions = _sessions.slice(0, 50); ind.save('sessions:v1', _sessions); renderDrawer();
                toast('Saved ' + (list.length === 1 ? '1 tab' : list.length + ' tabs'));
            }
            function openSession(s, replace) {
                const old = tabs.map(t => t.id);
                let first = null;
                for (const x of s.tabs) {
                    // Opened asleep: twenty tabs should not mean twenty page loads.
                    const id = nextTabId;
                    createTab(HOME_INTERNAL, { activate: false });
                    Object.assign(_byId(id), { url: x.url, title: x.title, pinned: x.pinned, history: [x.url], historyIndex: 0, _asleep: true });
                    first ??= id;
                }
                tabs.sort((a, b) => !!b.pinned - !!a.pinned);
                if (first != null) switchToTab(first);
                if (replace) old.forEach(id => { const t = _byId(id); if (t) t.pinned = false; closeTab(id); });
                saveTabs(); renderTabs();
            }

            const _drawer = ind.el('aside', { id: 'indDrawer', class: 'hidden', ariaLabel: 'Toolbox' });
            document.querySelector('main').appendChild(_drawer);
            const DRAWER_TABS = [['later', 'Later'], ['downloads', 'Downloads'], ['notes', 'Notes'], ['sessions', 'Sessions']];
            let _drawerTab = ind.get('drawer:v1', 'later'), _drawerRaf = 0;
            const drawerOpen = () => !_drawer.classList.contains('hidden');
            function renderDrawerSoon() { if (!_drawerRaf) _drawerRaf = requestAnimationFrame(() => { _drawerRaf = 0; if (_drawerTab === 'downloads') renderDrawer(); }); }
            function _row(title, sub, onclick, ...actions) {
                return ind.el('li', {}, ind.el('button', { type: 'button', class: 'ind-row-main', title, onclick }, ind.el('b', {}, title), ind.el('span', {}, sub)), ...actions);
            }
            const _act = (icon, title, onclick) => ind.el('button', { type: 'button', class: 'ind-act', title, ariaLabel: title, onclick }, ind.icon('fas ' + icon));
            function renderDrawer() {
                if (!drawerOpen()) return;
                if (_drawerTab === 'notes' && _drawer.contains(document.activeElement) && document.activeElement.tagName === 'TEXTAREA') return;
                const body = ind.el('div', { class: 'ind-drawer-body' });
                if (_drawerTab === 'later') {
                    body.append(ind.el('button', { type: 'button', class: 'ind-btn wide', onclick: () => saveLater() }, ind.icon('fas fa-plus'), 'Save this page'));
                    body.append(_later.length ? ind.el('ul', {}, ..._later.map(x => _row(x.title, ind.host(x.url) + ', ' + ind.ago(x.at), () => createTab(x.url),
                        _act('fa-check', 'Done, remove from list', () => { _later = _later.filter(y => y !== x); ind.save('later:v1', _later); renderDrawer(); }))))
                        : ind.el('p', { class: 'ind-empty' }, 'Pages you save show up here. Right-click a tab, or use the button above.'));
                } else if (_drawerTab === 'downloads') {
                    const live = window.__gustDownloads.filter(d => d.status === 'downloading');
                    if (live.length) body.append(ind.el('ul', {}, ...live.map(d => { const li = _row(d.filename, (ind.bytes(d.bytes) || 'Starting') + (d.total ? ' of ' + ind.bytes(d.total) : ''), () => {}); li.append(ind.el('progress', d.total ? { max: d.total, value: d.bytes } : {})); return li; })));
                    if (_dlHistory.length) body.append(ind.el('ul', {}, ..._dlHistory.map(d => _row(d.name, (d.ok ? ind.bytes(d.bytes) : 'Failed') + ', ' + ind.ago(d.at), () => { if (d.url) copyText(d.url, 'Link copied'); },
                        d.url ? _act('fa-rotate-right', 'Download again', () => downloadFromUrl(d.url, d.name)) : null))),
                        ind.el('button', { type: 'button', class: 'ind-btn', onclick: () => { _dlHistory = []; ind.save('downloads:v1', []); renderDrawer(); } }, 'Clear list'));
                    else if (!live.length) body.append(ind.el('p', { class: 'ind-empty' }, 'Files you download are listed here, so you can find the link or fetch them again.'));
                } else if (_drawerTab === 'notes') {
                    const count = ind.el('span'), ta = ind.el('textarea', { value: ind.get('notes:v1', ''), placeholder: 'Type anything. It saves as you go, on this device only.', ariaLabel: 'Notes', spellcheck: true });
                    const upd = () => { const n = ta.value.trim(); count.textContent = n ? n.split(/\s+/).length + ' words' : 'Empty'; };
                    ta.addEventListener('input', () => { ind.set('notes:v1', ta.value); upd(); }); upd();
                    body.classList.add('notes');
                    body.append(ta, ind.el('div', { class: 'ind-notes-foot' }, count,
                        ind.el('button', { type: 'button', class: 'ind-btn', onclick: () => { const p = getActiveTab(); if (p && ind.web(p.url)) { ta.value += (ta.value && !ta.value.endsWith('\n') ? '\n' : '') + p.title + '\n' + p.url + '\n'; ta.dispatchEvent(new Event('input')); } else toast('Open a page first.'); } }, 'Insert page link'),
                        ind.el('button', { type: 'button', class: 'ind-btn', onclick: () => { const a = ind.el('a', { href: URL.createObjectURL(new Blob([ta.value], { type: 'text/plain' })), download: 'notes.txt' }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); } }, 'Save as .txt')));
                } else {
                    const name = ind.el('input', { type: 'text', placeholder: 'Name, e.g. Research', ariaLabel: 'Session name', maxLength: 60, onkeydown: e => { if (e.key === 'Enter') saveSession(name.value.trim()); } });
                    body.append(ind.el('div', { class: 'ind-form' }, name, ind.el('button', { type: 'button', class: 'ind-btn', onclick: () => saveSession(name.value.trim()) }, 'Save open tabs')));
                    body.append(_sessions.length ? ind.el('ul', {}, ..._sessions.map(s => _row(s.name, (s.tabs.length === 1 ? '1 tab' : s.tabs.length + ' tabs') + ', ' + ind.ago(s.at), () => openSession(s),
                        _act('fa-arrows-rotate', 'Replace open tabs with these', () => openSession(s, true)),
                        _act('fa-trash', 'Delete session', () => { _sessions = _sessions.filter(y => y !== s); ind.save('sessions:v1', _sessions); renderDrawer(); toast('Deleted ' + s.name, 'Undo', () => { _sessions.unshift(s); ind.save('sessions:v1', _sessions); renderDrawer(); }); }))))
                        : ind.el('p', { class: 'ind-empty' }, 'Save the tabs you have open as a set, then bring the whole set back later.'));
                }
                _drawer.replaceChildren(ind.el('div', { class: 'ind-drawer-head', role: 'tablist' }, ...DRAWER_TABS.map(([id, label]) => ind.el('button', { type: 'button', role: 'tab', ariaSelected: String(id === _drawerTab), onclick: () => openDrawer(id) }, label)),
                    _act('fa-xmark', 'Close', () => closeDrawer())), body);
            }
            function closeDrawer() { _drawer.classList.add('hidden'); $('indDrawerBtn')?.classList.remove('active'); document.body.classList.remove('panel-open'); }
            function openDrawer(tab) {
                if (!logsEl.classList.contains('hidden')) _toggleLogs();
                if (!elementsEl.classList.contains('hidden')) _toggleElements();
                if (!$('aiSidebar').classList.contains('hidden')) $('aiBtn').click();
                _drawerTab = tab || _drawerTab; ind.set('drawer:v1', _drawerTab);
                document.activeElement?.blur?.();
                _drawer.classList.remove('hidden'); $('indDrawerBtn')?.classList.add('active'); document.body.classList.add('panel-open');
                renderDrawer();
            }
            const toggleDrawer = () => drawerOpen() ? closeDrawer() : openDrawer();
            const _toggleLogs = toggleLogs, _toggleElements = toggleElements;
            toggleLogs = function () { closeDrawer(); _toggleLogs(); };
            toggleElements = function () { closeDrawer(); _toggleElements(); };
            $('aiBtn')?.addEventListener('click', () => { if (drawerOpen()) closeDrawer(); }, true);
            for (const [id, fn] of [['devToggle', () => toggleLogs()], ['codeBtn', () => toggleElements()]]) { const b = $(id); if (b) b.onclick = fn; }

            // ── Page menu ────────────────────────────────────────────────────
            const _pageMenu = ind.el('div', { id: 'indPageMenu', class: 'ind-pop', hidden: true, role: 'menu' });
            document.body.appendChild(_pageMenu);
            function renderPageMenu() {
                if (_pageMenu.hidden) return;
                const web = ind.web(pageUrl), p = sitePref(pageUrl);
                const item = (icon, label, fn, on) => ind.el('button', { type: 'button', role: 'menuitem', disabled: !web, class: on ? 'on' : '', onclick: () => { _pageMenu.hidden = true; fn(); } }, ind.icon('fas ' + icon), label);
                _pageMenu.replaceChildren(
                    ind.el('div', { class: 'ind-zoom' }, ind.el('span', {}, 'Zoom'),
                        ind.el('button', { type: 'button', title: 'Zoom out', disabled: !web, onclick: () => zoomBy(-1) }, '−'),
                        ind.el('button', { type: 'button', title: 'Reset zoom', disabled: !web, class: 'val', onclick: () => zoomBy(0) }, (p.zoom || 100) + '%'),
                        ind.el('button', { type: 'button', title: 'Zoom in', disabled: !web, onclick: () => zoomBy(1) }, '+')),
                    item('fa-book-open', 'Reader', openReader),
                    item('fa-moon', p.dark ? 'Stop darkening this site' : 'Darken this site', () => setSitePref(pageUrl, { dark: !p.dark }), p.dark),
                    item('fa-bookmark', 'Read later', () => saveLater()),
                    item('fa-up-right-from-square', 'Pop out video', popOutVideo),
                    item('fa-link', 'Copy address', () => copyText(stripTrackingParams(pageUrl), 'Address copied')),
                    item('fa-print', 'Print', () => window.printActivePage && window.printActivePage()));
            }
            function togglePageMenu(btn) {
                _pageMenu.hidden = !_pageMenu.hidden;
                if (_pageMenu.hidden) return;
                renderPageMenu();
                const r = btn.getBoundingClientRect();
                _pageMenu.style.top = r.bottom + 8 + 'px';
                _pageMenu.style.left = Math.max(8, Math.min(innerWidth - _pageMenu.offsetWidth - 8, r.right - _pageMenu.offsetWidth)) + 'px';
                _pageMenu.querySelector('button:not(:disabled)')?.focus({ preventScroll: true });
            }
            document.addEventListener('pointerdown', e => { if (!_pageMenu.hidden && !_pageMenu.contains(e.target) && !e.target.closest('#indPageBtn')) _pageMenu.hidden = true; });
            window.addEventListener('blur', () => { _pageMenu.hidden = true; });

            // ── Command palette ──────────────────────────────────────────────
            const _pal = ind.el('dialog', { id: 'indPalette', ariaLabel: 'Search tabs, history and commands' });
            const _palInput = ind.el('input', { type: 'text', placeholder: 'Search tabs, bookmarks, history, commands', autocomplete: 'off', spellcheck: false, role: 'combobox', ariaExpanded: 'true', ariaLabel: 'Search' });
            _palInput.setAttribute('aria-controls', 'indPalList');
            const _palList = ind.el('ul', { id: 'indPalList', role: 'listbox' });
            _pal.append(ind.el('div', { class: 'ind-pal-top' }, ind.icon('fas fa-magnifying-glass'), _palInput), _palList);
            document.body.appendChild(_pal);
            const _key = n => { const k = Object.entries(scMap).find(([, v]) => v === n); return k ? 'Alt ' + k[0] : ''; };
            function commands() {
                const s = (id, name, icon, sec) => ({ name, icon, key: _key(id), run: () => SC_ACTIONS[id](), sec });
                return [
                    s('newtab', 'New tab', 'fa-plus'), { name: 'Reopen closed tab', icon: 'fa-rotate-left', key: 'Alt Shift T', run: reopenClosedTab },
                    s('closetab', 'Close tab', 'fa-xmark'), { name: 'Close other tabs', icon: 'fa-xmark', run: () => closeMany(tabs.map(t => t.id)) },
                    { name: getActiveTab()?.pinned ? 'Unpin tab' : 'Pin tab', icon: 'fa-thumbtack', run: () => togglePin(activeTabId) },
                    { name: 'Put background tabs to sleep', icon: 'fa-moon', run: () => { const n = tabs.filter(t => !t.pinned && !t.hasAudio && !t._asleep && sleepTab(t.id)).length; toast(n ? (n === 1 ? '1 tab is asleep' : n + ' tabs are asleep') : 'Nothing to put to sleep.'); } },
                    { name: _rootEl.classList.contains('ind-side') ? 'Tabs on top' : 'Tabs on the side', icon: 'fa-table-columns', run: () => setSide(!_rootEl.classList.contains('ind-side')) },
                    s('reload', 'Reload page', 'fa-rotate-right'), s('find', 'Find in page', 'fa-magnifying-glass'), s('bookmark', 'Bookmark page', 'fa-bookmark'),
                    { name: 'Reader', icon: 'fa-book-open', run: openReader }, { name: 'Darken this site', icon: 'fa-moon', run: () => setSitePref(pageUrl, { dark: !sitePref(pageUrl).dark }) },
                    { name: 'Zoom in', icon: 'fa-plus', run: () => zoomBy(1) }, { name: 'Zoom out', icon: 'fa-minus', run: () => zoomBy(-1) }, { name: 'Reset zoom', icon: 'fa-rotate-left', run: () => zoomBy(0) },
                    { name: 'Pop out video', icon: 'fa-up-right-from-square', run: popOutVideo }, { name: 'Read later', icon: 'fa-bookmark', run: () => saveLater() },
                    { name: 'Copy address', icon: 'fa-link', run: () => copyText(stripTrackingParams(pageUrl), 'Address copied') },
                    { name: 'Print page', icon: 'fa-print', key: 'Ctrl P', run: () => window.printActivePage && window.printActivePage() },
                    { name: 'Save open tabs as a session', icon: 'fa-floppy-disk', run: () => saveSession() },
                    { name: 'Open notes', icon: 'fa-pen', run: () => openDrawer('notes') }, { name: 'Open downloads', icon: 'fa-download', run: () => openDrawer('downloads') },
                    { name: 'Open read later list', icon: 'fa-bookmark', run: () => openDrawer('later') }, { name: 'Open sessions', icon: 'fa-floppy-disk', run: () => openDrawer('sessions') },
                    s('history', 'History', 'fa-clock-rotate-left'), s('ai', 'Assistant', 'fa-wand-magic-sparkles'), s('logs', 'Request log', 'fa-server'), s('inspector', 'Page inspector', 'fa-code'), s('metrics', 'Metrics', 'fa-chart-simple'),
                    { name: 'Share and watch party', icon: 'fa-tower-broadcast', run: () => setTimeout(() => $('gustLinkBtn').click()) }, { name: 'Extensions', icon: 'fa-puzzle-piece', run: () => go('industry://extensions') },
                    s('fullscreen', 'Full screen', 'fa-expand'), { name: 'Private window', icon: 'fa-user', run: () => openIncognitoWindow() }, { name: 'Take the tour', icon: 'fa-map', run: () => startTutorial(true) },
                    ...[...document.querySelectorAll('.settings-nav-item')].map(b => ({ name: 'Settings: ' + b.textContent.trim(), icon: 'fa-gear', run: () => showSettingsPage(true, b.dataset.section) }))
                ];
            }
            function _fuzzy(q, text) {
                text = text.toLowerCase();
                const at = text.indexOf(q);
                if (at !== -1) return 1000 - at - text.length / 100 + (at === 0 || /[\s./:-]/.test(text[at - 1]) ? 200 : 0);
                const parts = q.split(/\s+/);
                if (parts.length > 1 && parts.every(p => text.includes(p))) return 600 - text.length / 100;
                if (q.length < 3) return 0;
                let i = 0, gaps = 0, last = -1;
                for (let j = 0; j < text.length && i < q.length; j++) if (text[j] === q[i]) { if (last >= 0) gaps += j - last - 1; last = j; i++; }
                return i === q.length && gaps < q.length * 3 ? 200 - gaps : 0;
            }
            let _palItems = [], _palIdx = 0;
            function renderPalette() {
                const raw = _palInput.value.trim(), q = raw.toLowerCase();
                const src = [
                    ...tabs.map(t => ({ kind: 'Tab', name: t.title || t.url, sub: ind.host(t.url), icon: 'fa-window-maximize', boost: 60, hide: t.id === activeTabId, run: () => switchToTab(t.id) })),
                    ...commands().map(c => ({ kind: '', boost: 40, ...c })),
                    ...bookmarks.map(b => ({ kind: 'Bookmark', name: b.name, sub: ind.host(b.url), icon: 'fa-bookmark', boost: 30, run: () => go(b.url) })),
                    ..._later.map(b => ({ kind: 'Later', name: b.title, sub: ind.host(b.url), icon: 'fa-bookmark', boost: 20, run: () => go(b.url) })),
                    ...(q ? recentSites.slice(0, 800).map(r => ({ kind: 'History', name: r.title || r.url, sub: ind.host(r.url), icon: 'fa-clock-rotate-left', boost: 0, run: () => go(r.url) })) : [])
                ].filter(x => !x.hide);
                if (!q) _palItems = [...src.filter(x => x.kind === 'Tab').slice(0, 5), ...src.filter(x => x.kind === '').slice(0, 9)];
                else {
                    _palItems = src.map(x => [Math.max(_fuzzy(q, x.name), _fuzzy(q, x.sub || '') * .8), x]).filter(x => x[0] > 0).map(([s, x]) => [s + x.boost, x]).sort((a, b) => b[0] - a[0]).slice(0, 11).map(x => x[1]);
                    const sum = calc(raw), dest = normUrl(raw), isUrl = !dest.startsWith(getSearchBase()) && ind.web(dest);
                    const goRow = { kind: '', name: isUrl ? 'Go to ' + raw : 'Search for “' + raw + '”', icon: isUrl ? 'fa-arrow-right' : 'fa-magnifying-glass', run: () => go(raw) };
                    if (sum !== null) _palItems.unshift({ kind: '', name: '= ' + sum, sub: 'Copy result', icon: 'fa-equals', run: () => copyText(sum, 'Result copied') });
                    if (isUrl) _palItems.unshift(goRow); else _palItems.push(goRow);
                }
                _palIdx = 0;
                _palList.replaceChildren(..._palItems.map((x, i) => ind.el('li', { id: 'indPal' + i, role: 'option', onclick: () => runPalette(i), onpointermove: () => { if (_palIdx !== i) { _palIdx = i; markPalette(); } } },
                    ind.icon('fas ' + x.icon), ind.el('b', {}, x.name), x.sub ? ind.el('span', {}, x.sub) : null, ind.el('kbd', {}, x.key || x.kind))));
                markPalette();
            }
            function markPalette() {
                [..._palList.children].forEach((n, i) => { n.setAttribute('aria-selected', String(i === _palIdx)); if (i === _palIdx) n.scrollIntoView({ block: 'nearest' }); });
                _palInput.setAttribute('aria-activedescendant', 'indPal' + _palIdx);
            }
            function runPalette(i) { const x = _palItems[i]; _pal.close(); if (x) x.run(); }
            function togglePalette() { if (_pal.open) return _pal.close(); _palInput.value = ''; _pal.showModal(); renderPalette(); _palInput.focus(); }
            _palInput.addEventListener('input', renderPalette);
            _pal.addEventListener('keydown', e => {
                e.stopPropagation();
                const n = _palItems.length;
                if (e.key === 'ArrowDown' || (e.key === 'Tab' && !e.shiftKey)) { e.preventDefault(); _palIdx = (_palIdx + 1) % n; markPalette(); }
                else if (e.key === 'ArrowUp' || e.key === 'Tab') { e.preventDefault(); _palIdx = (_palIdx - 1 + n) % n; markPalette(); }
                else if (e.key === 'Enter') { e.preventDefault(); runPalette(_palIdx); }
                else if ((e.ctrlKey || e.metaKey) && e.code === 'KeyK') { e.preventDefault(); _pal.close(); }
            });
            _pal.addEventListener('click', e => { if (e.target === _pal) _pal.close(); });

            document.addEventListener('keydown', e => {
                if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.code === 'KeyK') { e.preventDefault(); togglePalette(); return; }
                if (e.key === 'Escape') { if (!_pageMenu.hidden) _pageMenu.hidden = true; else if (!_reader.hidden) closeReader(); return; }
                if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && /^Digit[1-9]$/.test(e.code) && ls.getItem('industry:shortcutsEnabled') !== '0') {
                    const n = +e.code.slice(5), t = n === 9 ? tabs[tabs.length - 1] : tabs[n - 1];
                    if (t) { e.preventDefault(); switchToTab(t.id); }
                }
            });
            // Shortcuts pressed while a page has focus are forwarded from its frame
            window.addEventListener('message', e => {
                const d = e.data;
                if (!d || d.type !== 'industry:shortcut' || e.source !== frame?.contentWindow) return;
                if (d.palette) return togglePalette();
                const phys = /^Key([A-Z])$/.exec(d.code || '')?.[1] || (d.code === 'Comma' ? ',' : '');
                const action = scMap[String(d.key).toUpperCase()] || scMap[phys];
                if (action && SC_ACTIONS[action]) { window.focus(); SC_ACTIONS[action](); }
            });

            // ── Toolbar ──────────────────────────────────────────────────────
            (() => {
                const tool = (id, icon, title, fn, before) => before && before.parentNode.insertBefore(ind.el('button', { type: 'button', class: 'tool-btn', id, title, onclick: e => fn(e.currentTarget) }, ind.icon('fas ' + icon)), before);
                document.querySelector('.navbar').prepend(ind.el('button', { type: 'button', id: 'indMark', class: 'ind-mark', title: 'Commands (Ctrl+K)', onclick: togglePalette, innerHTML: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 2h18v6h-6.5v8H21v6H3v-6h6.5V8H3z"/></svg>' }));
                tool('indDrawerBtn', 'fa-toolbox', 'Toolbox: read later, downloads, notes, sessions', toggleDrawer, $('settingsBtn'));
                $('findOmniBtn')?.before(ind.el('button', { type: 'button', class: 'omni-btn', id: 'indPageBtn', title: 'Page tools: zoom, reader, dark', onclick: e => { e.stopPropagation(); togglePageMenu(e.currentTarget); } }, ind.icon('fas fa-sliders')));
                for (const b of document.querySelectorAll('button[title]:not([aria-label])')) if (!b.textContent.trim()) b.setAttribute('aria-label', b.title);
                urlInput.setAttribute('aria-label', 'Search or enter address');
                urlInput.setAttribute('enterkeyhint', 'go');
                urlInput.setAttribute('autocapitalize', 'off');
            })();

            // ── Layout and motion preferences ────────────────────────────────
            function setSide(on, store = true) {
                _rootEl.classList.toggle('ind-side', on);
                if (store) ind.set('side:v1', on ? '1' : '0');
                updateTabScrollBtns();
                $('indSideSwitch')?.classList.toggle('on', on);
            }
            function setCalm(on, store = true) { _rootEl.classList.toggle('ind-calm', on); if (store) ind.set('calm:v1', on ? '1' : '0'); }
            setSide(ind.on('side:v1', false), false);
            setCalm(ind.get('calm:v1', matchMedia('(prefers-reduced-motion: reduce)').matches ? '1' : '0') === '1', false);

            // ── Settings: General ────────────────────────────────────────────
            (() => {
                const ref = document.querySelector('.settings-nav-item'), secRef = document.querySelector('.settings-section');
                if (!ref || !secRef) return;
                const nav = ind.el('button', { class: 'settings-nav-item', type: 'button', onclick: () => showSettingsPage(true, 'general') }, ind.icon('fas fa-industry'), ind.el('span', {}, 'General'));
                nav.dataset.section = 'general'; ref.before(nav);
                const sw = (id, label, hint, on, fn) => {
                    const s = ind.el('div', { class: 'settings-switch' + (on ? ' on' : ''), id, role: 'switch', tabIndex: 0, ariaChecked: String(!!on), ariaLabel: label }, ind.el('div', { class: 'settings-switch-track' }, ind.el('div', { class: 'settings-switch-thumb' })));
                    const flip = () => { const v = s.classList.toggle('on'); s.setAttribute('aria-checked', String(v)); fn(v); };
                    s.onclick = flip; s.onkeydown = e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); flip(); } };
                    return ind.el('div', { class: 'settings-switch-row' }, ind.el('div', {}, ind.el('div', { class: 'settings-switch-label' }, label), ind.el('div', { class: 'settings-hint' }, hint)), s);
                };
                const pref = (key, def) => [ind.on(key, def), v => ind.set(key, v ? '1' : '0')];
                const card = (icon, title, ...rows) => ind.el('div', { class: 'settings-card' }, ind.el('div', { class: 'settings-card-head' }, ind.icon('fas ' + icon), title), ind.el('div', { class: 'settings-card-body ind-rows' }, ...rows));
                const sleep = ind.el('select', { class: 'settings-input', ariaLabel: 'Sleep after', onchange: () => ind.set('sleep:v1', sleep.value) }, ...[['5', '5 minutes'], ['15', '15 minutes'], ['30', '30 minutes'], ['60', '1 hour'], ['0', 'Never']].map(([v, t]) => ind.el('option', { value: v }, t)));
                sleep.value = ind.get('sleep:v1', '30');
                const sec = ind.el('div', { class: 'settings-section' },
                    card('fa-table-columns', 'Layout',
                        sw('indSideSwitch', 'Tabs on the side', 'Stack tabs in a rail on the left instead of a row on top.', ind.on('side:v1', false), v => setSide(v)),
                        sw('indCalmSwitch', 'Less motion', 'Turn off the belt, the stamp and other movement.', _rootEl.classList.contains('ind-calm'), v => setCalm(v))),
                    card('fa-moon', 'Memory', ind.el('div', { class: 'settings-switch-row' }, ind.el('div', {}, ind.el('div', { class: 'settings-switch-label' }, 'Sleep background tabs after'), ind.el('div', { class: 'settings-hint' }, 'A sleeping tab frees its memory and reloads when you open it. Pinned tabs, tabs playing sound and tabs with unsaved typing stay awake.')), sleep)),
                    card('fa-shield-halved', 'Privacy',
                        sw('indStripSwitch', 'Remove tracking from links', 'Drops tags such as utm_source, fbclid and gclid before a page is requested.', ...pref('strip:v1', true)),
                        sw('indGpcSwitch', 'Ask sites not to sell your data', 'Sends the Global Privacy Control signal with every request.', ...pref('gpc:v1', true)),
                        sw('indLinkSwitch', 'Connect sharing at startup', 'Lets nearby people see you without opening the Share panel. This looks up your public IP address and joins a public message broker each time you start.', ...pref('link:auto:v1', false))));
                sec.dataset.section = 'general'; sec.style.display = 'none';
                secRef.before(sec);
                document.querySelector('.settings-section[data-section="shortcuts"]')?.append(card('fa-keyboard', 'Always available', ind.el('div', { class: 'ind-keys' },
                    ...[['Search tabs, history and commands', 'Ctrl K'], ['Go to tab 1 to 8, or the last tab', 'Alt 1 to Alt 9'], ['Reopen the last closed tab', 'Alt Shift T'], ['Find in page', 'Ctrl F'], ['Print', 'Ctrl P'], ['Close a tab', 'Middle-click it']].flatMap(([a, b]) => [ind.el('span', {}, a), ind.el('kbd', {}, b)]))));
                document.querySelectorAll('.settings-switch').forEach(s => {
                    if (!s.getAttribute('aria-label')) s.setAttribute('aria-label', s.closest('.settings-switch-row')?.querySelector('.settings-switch-label')?.textContent.trim().replace(/\s+/g, ' ') || 'Setting');
                    if (s.getAttribute('role')) return;
                    s.setAttribute('role', 'switch'); s.tabIndex = 0;
                    s.setAttribute('aria-checked', String(s.classList.contains('on')));
                    new MutationObserver(() => s.setAttribute('aria-checked', String(s.classList.contains('on')))).observe(s, { attributes: true, attributeFilter: ['class'] });
                    s.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); s.click(); } });
                });
            })();

            // ── New tab page: crates on a belt ───────────────────────────────
            const _renderFavorites = renderFavorites;
            renderFavorites = function () {
                _renderFavorites();
                for (const box of document.querySelectorAll('#ntFavorites .nt-fav-box')) {
                    const img = box.querySelector('img'), name = box.parentNode.querySelector('.nt-fav-title')?.textContent || '?';
                    const letter = ind.el('span', { class: 'ind-letter', ariaHidden: 'true' }, name.trim()[0]?.toUpperCase() || '?');
                    img.before(letter);
                    const ok = () => { if (img.naturalWidth > 1) { img.classList.add('ok'); letter.remove(); } };
                    img.addEventListener('load', ok); if (img.complete) ok();
                    box.setAttribute('aria-label', name);
                }
                const add = document.querySelector('#ntFavAddBtn');
                if (add) add.setAttribute('aria-label', 'Add favorite');
            };
            let _introPlayed = false;
            window.playIndustryIntro = () => {
                const nt = $('newtab');
                nt.classList.remove('ind-run', 'ind-stamp');
                if (_rootEl.classList.contains('ind-calm')) return;
                void nt.offsetWidth;
                nt.classList.add('ind-run');
                if (!_introPlayed) { _introPlayed = true; nt.classList.add('ind-stamp'); }
            };
            $('newtab').addEventListener('animationend', e => { if (e.animationName === 'ind-roll-in') $('newtab').classList.remove('ind-run'); });
            document.querySelector('.ind-scroll').addEventListener('wheel', e => { const s = e.currentTarget; if (s.scrollWidth > s.clientWidth && !e.deltaX) { s.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
            document.querySelector('.ind-scroll').addEventListener('scroll', e => document.querySelector('.ind-belt').style.setProperty('--slide', -e.currentTarget.scrollLeft + 'px'), { passive: true });

            // ── Tour additions ───────────────────────────────────────────────
            tutSteps.splice(1, 0, { target: '#indMark', icon: '<i class="fas fa-magnifying-glass"></i>', title: 'Commands', body: 'Press Ctrl+K, or this mark, to search open tabs, bookmarks, history, settings and every command.', pos: 'below' });
            tutSteps.splice(tutSteps.findIndex(s => s.target === '#extPuzzleBtn'), 0,
                { target: '#indPageBtn', icon: '<i class="fas fa-sliders"></i>', title: 'Page Tools', body: 'Zoom, a clean reader, dark pages and pop-out video. Zoom and dark are remembered for each site.', pos: 'below' },
                { target: '#indDrawerBtn', icon: '<i class="fas fa-toolbox"></i>', title: 'Toolbox', body: 'Your read-later list, downloads, notes and saved sets of tabs.', pos: 'below-left' });
            // ═════════════════════════════════════ end of Industry layer ═════
