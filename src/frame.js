  // Industry page tools. This runs inside every proxied page: from file:// the
  // shell cannot reach into a page, so it asks. Replies are treated as untrusted.
  if (d.type === 'gust:page') {
    const reply = data => parent.postMessage({ t: 'gust:pageReply', id: d.id, data }, '*');
    const txt = n => (n && n.textContent || '').trim();
    if (d.cmd === 'prefs') {
      const apply = () => {
        const root = document.documentElement;
        if (!root) return;
        root.style.zoom = d.zoom && d.zoom !== 100 ? d.zoom / 100 : '';
        let st = document.getElementById('industry-dark');
        if (d.dark && !st) {
          st = document.createElement('style'); st.id = 'industry-dark';
          // Invert the page, then invert pictures and video back.
          st.textContent = 'html{background:#fff!important;filter:invert(.92) hue-rotate(180deg)!important}img,video,canvas,iframe,embed,object,svg image,[style*="background-image"]{filter:invert(1) hue-rotate(180deg)!important}';
          (document.head || root).appendChild(st);
        } else if (!d.dark && st) st.remove();
      };
      apply();
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', apply, { once: true });
    } else if (d.cmd === 'dirty') {
      let dirty = true;
      try {
        dirty = [...document.querySelectorAll('textarea,input:not([type=hidden]):not([type=search]),[contenteditable=""],[contenteditable=true]')]
          .some(n => n.isContentEditable ? txt(n) : /^(checkbox|radio)$/.test(n.type) ? n.checked !== n.defaultChecked : n.value !== n.defaultValue);
      } catch (_) {}
      reply(!!dirty);
    } else if (d.cmd === 'pip') {
      const v = [...document.querySelectorAll('video')].filter(x => x.readyState > 0).sort((a, b) => b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight)[0];
      if (!v) return reply('none');
      if (document.pictureInPictureElement) { document.exitPictureInPicture().catch(() => {}); return reply('ok'); }
      v.disablePictureInPicture = false;
      v.requestPictureInPicture().then(() => reply('ok'), () => {
        // The click happened outside this document, so the browser wants one inside it.
        document.getElementById('industry-pip')?.remove();
        const r = v.getBoundingClientRect(), b = document.createElement('button');
        b.id = 'industry-pip'; b.textContent = 'Pop out video';
        b.style.cssText = 'all:initial;position:fixed;z-index:2147483647;cursor:pointer;background:#ffcc00;color:#000;font:600 15px system-ui,sans-serif;padding:12px 18px;left:' + Math.max(8, r.left + 12) + 'px;top:' + Math.max(8, r.top + 12) + 'px';
        b.onclick = ev => { ev.stopPropagation(); v.requestPictureInPicture().catch(() => {}); b.remove(); };
        document.documentElement.appendChild(b); setTimeout(() => b.remove(), 8000);
        reply('click');
      });
    } else if (d.cmd === 'extract') {
      let best = null, top = 0;
      const score = new Map();
      for (const p of document.querySelectorAll('p,pre,blockquote')) {
        const len = txt(p).length;
        if (len < 40 || p.closest('nav,aside,footer,header,form,[role=navigation],[aria-hidden=true]')) continue;
        let n = p.parentElement, w = 1;
        for (let hop = 0; n && hop < 3; hop++, n = n.parentElement, w /= 2) {
          const hint = (n.id + ' ' + (typeof n.className === 'string' ? n.className : '')).toLowerCase();
          const bias = /article|content|post|story|entry|body|main/.test(hint) || /^(ARTICLE|MAIN)$/.test(n.tagName) ? 1.4 : /comment|sidebar|related|promo|share|foot|menu/.test(hint) ? .3 : 1;
          const s = (score.get(n) || 0) + len * w * bias;
          score.set(n, s);
          if (s > top) { top = s; best = n; }
        }
      }
      if (!best || top < 350) return reply(null);
      const copy = best.cloneNode(true), from = [...best.querySelectorAll('img')], to = [...copy.querySelectorAll('img')];
      from.forEach((img, i) => {
        let src = '';
        // Blob URLs belong to this page's origin, so pictures travel as data.
        if (i < 30 && img.complete && img.naturalWidth >= 80) try {
          const k = Math.min(1, 1100 / img.naturalWidth), c = document.createElement('canvas');
          c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
          const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
          src = c.toDataURL('image/jpeg', .84);
        } catch (_) {}
        if (src) to[i].setAttribute('src', src); else to[i].remove();
      });
      const meta = s => (document.querySelector(s)?.getAttribute('content') || '').trim();
      reply({ title: txt(document.querySelector('h1')) || meta('meta[property="og:title"]') || document.title, by: meta('meta[name=author]'), html: copy.innerHTML });
    }
    return;
  }
