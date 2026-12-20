// Rooting Board on RedZone: the part that runs on tv.youtube.com.
// It shows the Rooting Board's cards in a see-through frame over the video and takes them into full screen. About once
// a second it sends the board a screenshot of the tab, with where the overlay sits so the board can blank it out
// before reading, plus the caption text from YouTube TV's own page.
(() => {
  if (window.__rzwContent) return;
  window.__rzwContent = true;
  const EXT = chrome.runtime.getURL('').replace(/\/$/, '');
  let host = null, frame = null, timer = null, ready = false, busy = false, on = false, capErr = '', wide = false;
  const pos = { right: 24, top: 90, w: 380 };

  // YouTube TV's captions, if it draws them as text on the page (they may only be in the picture; the board reads those too)
  const ccText = () => {
    const segs = document.querySelectorAll('.ytp-caption-segment, [class*="caption-segment"]');
    let t = segs.length ? [...segs].map((e) => e.textContent || '').join('\n') : '';
    if (!t) {
      const w = document.querySelector('.ytp-caption-window-container, [class*="caption-window"], [class*="captions-text"], [class*="caption-text"]');
      t = w ? w.innerText || w.textContent || '' : '';
    }
    return t.split('\n').map((x) => x.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n').slice(0, 500);
  };
  const post = (m) => { try { if (frame && frame.contentWindow) frame.contentWindow.postMessage(Object.assign({ rzwDown: 1 }, m), EXT); } catch (e) { /* frame gone */ } };
  // a split screen's two games get half again the width, growing toward the middle
  const place = () => { if (!host) return; host.style.right = pos.right + 'px'; host.style.top = pos.top + 'px'; host.style.width = Math.min(Math.round(window.innerWidth * 0.9), Math.round(pos.w * (wide ? 1.5 : 1))) + 'px'; };
  // in full screen only the full-screen element and what's inside it shows, so the overlay moves in there
  const reparent = () => {
    if (!host) return;
    const fe = document.fullscreenElement;
    const parent = fe && !/^(VIDEO|IFRAME|IMG|CANVAS)$/.test(fe.tagName) ? fe : document.documentElement;
    if (host.parentNode !== parent) parent.appendChild(host);
  };
  const drag = (el, move) => {
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      el.setPointerCapture(e.pointerId);
      const x0 = e.clientX, y0 = e.clientY, start = Object.assign({}, pos);
      const mv = (ev) => move(ev.clientX - x0, ev.clientY - y0, start);
      const up = () => { el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); chrome.storage.local.set({ rzwPos: pos }); };
      el.addEventListener('pointermove', mv);
      el.addEventListener('pointerup', up);
    });
  };
  function mount() {
    host = document.createElement('div');
    host.id = 'rzw-overlay-host';
    const sh = host.attachShadow({ mode: 'open' });
    sh.innerHTML = '<style>' +
      ':host{all:initial;position:fixed;z-index:2147483647;display:block}' +
      '.bar{height:14px;display:flex;align-items:center;justify-content:center;cursor:move;opacity:0;transition:opacity .15s}' +
      '.bar i{display:block;width:44px;height:4px;border-radius:2px;background:rgba(255,255,255,.6)}' +
      ':host(:hover) .bar{opacity:1}' +
      'iframe{display:block;border:0;width:100%;height:120px;background:transparent;color-scheme:normal}' +
      '.sz{position:absolute;left:-2px;bottom:-2px;width:16px;height:16px;cursor:nesw-resize;opacity:0}' +
      '.sz::after{content:"";position:absolute;left:4px;bottom:4px;width:8px;height:8px;border-left:2px solid rgba(255,255,255,.65);border-bottom:2px solid rgba(255,255,255,.65)}' +
      ':host(:hover) .sz{opacity:1}' +
      '</style><div class="bar" title="Drag to move"><i></i></div><iframe allowtransparency="true"></iframe><div class="sz" title="Drag to resize"></div>';
    frame = sh.querySelector('iframe');
    frame.src = EXT + '/overlay.html';
    place();
    drag(sh.querySelector('.bar'), (dx, dy, s) => { pos.right = Math.max(0, s.right - dx); pos.top = Math.max(0, s.top + dy); place(); });
    // the corner handle sits bottom-left, so the overlay grows toward the middle of the screen
    drag(sh.querySelector('.sz'), (dx, dy, s) => { pos.w = Math.min(900, Math.max(260, s.w - dx)); place(); });
    reparent();
  }
  window.addEventListener('message', (e) => {
    if (!frame || e.source !== frame.contentWindow) return;
    const m = e.data;
    if (!m || !m.rzwUp) return;
    if (m.type === 'rzw-ready') ready = true;
    else if (m.type === 'rzw-size') {
      frame.style.height = Math.max(36, Math.min(Math.round(window.innerHeight * 0.85), m.h || 0)) + 'px';
      if (!!m.wide !== wide) { wide = !!m.wide; place(); }
    }
    else if (m.type === 'rzw-close') setOn(false);
  });
  function tick() {
    if (!on || !ready || busy || document.visibilityState !== 'visible') return;
    busy = true;
    const r = host.getBoundingClientRect();
    try {
      chrome.runtime.sendMessage({ type: 'rzw-cap' }, (res) => {
        busy = false;
        if (chrome.runtime.lastError || !res) return;
        if (res.err) { capErr = res.err; post({ type: 'rzw-caperr', err: res.err }); return; }
        capErr = '';
        post({ type: 'rzw-frame', url: res.url, vw: window.innerWidth, vh: window.innerHeight, mask: { x: r.left, y: r.top, w: r.width, h: r.height }, cc: ccText() });
      });
    } catch (e) {
      // the extension was reloaded or removed: stop quietly
      busy = false;
      setOn(false);
    }
  }
  function setOn(v) {
    on = v;
    if (on) {
      if (!host) mount(); else { host.style.display = 'block'; reparent(); }
      if (!timer) timer = setInterval(tick, 1000);
    } else {
      if (host) host.style.display = 'none';
      if (timer) { clearInterval(timer); timer = null; }
    }
    try { chrome.storage.local.set({ rzwOn: on }); } catch (e) { /* extension gone */ }
  }
  document.addEventListener('fullscreenchange', reparent);
  chrome.runtime.onMessage.addListener((m, sender, reply) => {
    if (!m || m.type !== 'rzw-toggle') return undefined;
    // a click while it couldn't read the screen is the permission it needed: keep it showing
    if (on && capErr) { capErr = ''; reply({ on: true }); return undefined; }
    setOn(!on);
    reply({ on });
    return undefined;
  });
  chrome.storage.local.get(['rzwPos', 'rzwOn'], (v) => {
    if (v && v.rzwPos) Object.assign(pos, v.rzwPos);
    // it was showing before this page loaded: show it again on a watch page (reading the screen needs one click on the icon)
    if (v && v.rzwOn && /^\/watch/.test(location.pathname)) setOn(true);
  });
})();
