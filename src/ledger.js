// Sponsor ledger: started by the person on one Instagram tab. While it runs it reads
// posts that are ON SCREEN as the person browses (it never scrolls, clicks, opens posts
// or loads pages itself) and reports sponsor signals for one creator. A badge shows it is on.
(() => {
  const api = globalThis.browser ?? globalThis.chrome;
  if (window.__claimCheckLedger) { window.__claimCheckLedger.stop(); return 'stopped'; }

  const RESERVED = new Set(['p', 'reel', 'reels', 'stories', 'explore', 'tv', 'direct', 'accounts', 'about', 'legal']);
  const isHandleHref = (h) => /^\/[A-Za-z0-9_.]{1,30}\/?$/.test(h || '') && !RESERVED.has((h || '').replace(/\//g, ''));
  const handleOf = (a) => a.getAttribute('href').replace(/\//g, '');
  const textOf = (el) => (el?.innerText || '').trim();
  const path = location.pathname.split('/').filter(Boolean);

  // Whose ledger: the profile being viewed, else the author of the open post.
  let target = path.length === 1 && !RESERVED.has(path[0]) ? path[0] : '';
  if (!target) {
    const a = [...document.querySelectorAll('[role="dialog"] article header a[href], main article header a[href]')].find((x) => isHandleHref(x.getAttribute('href')));
    if (a) target = handleOf(a);
    // Post-detail URLs like /handle/p/CODE/ name the author.
    else if (path.length >= 3 && (path[1] === 'p' || path[1] === 'reel')) target = path[0];
  }
  if (!target) return 'no-creator';
  target = target.toLowerCase();

  const CODE_RE = /\b(?:use|with|enter)?\s*(?:my\s+)?(?:code|promo(?:\s*code)?|coupon)\s*[:\-"“]?\s*([A-Z0-9][A-Z0-9_-]{2,24})\b/gi;
  const seen = new Set();
  let count = 0;

  const badge = document.createElement('div');
  badge.style.cssText = 'position:fixed;z-index:2147483647;right:16px;bottom:16px;background:#1f5fbf;color:#fff;font:13px -apple-system,Segoe UI,sans-serif;padding:8px 12px;border-radius:999px;box-shadow:0 2px 10px rgba(0,0,0,.3);cursor:pointer';
  const setBadge = () => { badge.textContent = `Claim Check sponsor ledger: @${target} · ${count} item(s) · click to stop`; };
  setBadge();
  badge.onclick = () => stop();
  document.documentElement.appendChild(badge);

  function send(obs) {
    const key = obs.kind + '|' + (obs.postUrl || '') + '|' + JSON.stringify(obs.data);
    if (seen.has(key)) return;
    seen.add(key); count++; setBadge();
    api.runtime.sendMessage({ type: 'ledger-observation', target, obs: { ...obs, seenAt: new Date().toISOString(), pageUrl: location.href } });
  }

  function onScreen(el) {
    const r = el.getBoundingClientRect();
    return r.bottom > 0 && r.top < innerHeight && r.width > 0;
  }

  function scanProfile() {
    const p = location.pathname.split('/').filter(Boolean);
    if (!(p.length === 1 && p[0].toLowerCase() === target)) return;
    const header = document.querySelector('main header');
    if (!header) return;
    const links = [...header.querySelectorAll('a[href]')].map((a) => a.href).filter((h) => /l\.instagram\.com|^https?:\/\/(?!([a-z]+\.)?instagram\.com)/.test(h));
    // Link in bio shown as a button: "shopmy.us/shop/x and 2 more".
    for (const b of header.querySelectorAll('button, [role="button"]')) {
      const m = textOf(b).match(/^((?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/\S*)?)(?:\s+and\s+\d+\s+more)?$/i);
      if (m) links.push('https://' + m[1].replace(/\/$/, ''));
    }
    if (links.length) send({ kind: 'bio', data: { links, bio: textOf(header).slice(0, 1500) } });
  }

  function scanPosts() {
    const detail = /\/(p|reel|reels)\/[^/]+/.test(location.pathname);
    let posts = [...document.querySelectorAll('[role="dialog"] article, main article, article')].filter(onScreen);
    if (!posts.length && detail && document.querySelector('main')) posts = [document.querySelector('main')]; // post pages have no <article> now
    for (const post of posts) {
      const hasHeader = !!post.querySelector('header');
      let handles = [...post.querySelectorAll('header a[href]')].filter((a) => isHandleHref(a.getAttribute('href'))).map(handleOf);
      if (!hasHeader) {
        const pathHandle = location.pathname.split('/').filter(Boolean);
        const first = [...post.querySelectorAll('a[href]')].find((a) => isHandleHref(a.getAttribute('href')));
        handles = [pathHandle.length >= 3 ? pathHandle[0] : first ? handleOf(first) : ''].filter(Boolean);
      }
      if (!handles.map((h) => h.toLowerCase()).includes(target)) continue; // only this creator's posts (incl. collabs)
      const postLink = post.querySelector('a[href*="/p/"], a[href*="/reel/"]');
      const postUrl = /\/(p|reel)\//.test(location.pathname) && post.closest('[role="dialog"], main') ? location.href.split('?')[0] : (postLink ? postLink.href.split('?')[0] : '');
      const headerText = [...post.querySelectorAll('header')].map(textOf).join('\n') || textOf(post).slice(0, 400);
      const pp = /Paid partnership/i.test(headerText);
      let partner = (headerText.match(/Paid partnership with ([^\n]+)/i)?.[1] || '').trim();
      if (pp && !partner) {
        const other = handles.find((h) => h.toLowerCase() !== target);
        if (other) partner = other;
      }
      const ogCap = detail && post.tagName === 'MAIN' ? ((document.querySelector('meta[property="og:title"]')?.content || '').match(/on Instagram:\s*"([\s\S]*)"\s*$/)?.[1] || '') : '';
      const caption = textOf(post.querySelector('h1')) || ogCap || [...post.querySelectorAll('span[dir="auto"]')].map(textOf).sort((a, b) => b.length - a.length)[0] || '';
      const mentions = [...new Set([...caption.matchAll(/(^|[\s(])@([A-Za-z0-9_.]{2,30})/g)].map((m) => m[2].replace(/\.$/, '')))].filter((m) => m.toLowerCase() !== target);
      const codes = [...new Set([...caption.matchAll(CODE_RE)].map((m) => m[1].toUpperCase()))].filter((c) => !/^(THE|AND|FOR|YOUR|MY|OFF|LINK|BIO|HERE|IN)$/.test(c));
      const links = [...post.querySelectorAll('a[href*="l.instagram.com"]')].map((a) => a.href);
      const collaborators = handles.filter((h) => h.toLowerCase() !== target && h !== partner);
      const postedAt = post.querySelector('time[datetime]')?.getAttribute('datetime') || '';
      if (pp || mentions.length || codes.length || links.length || collaborators.length) {
        send({ kind: 'post', postUrl, data: { paidPartnership: pp, partner, mentions, codes, links, collaborators, postedAt, caption: caption.slice(0, 400) } });
      }
    }
  }

  const tick = () => { try { scanProfile(); scanPosts(); } catch (e) { /* page changed mid-scan */ } };
  const obs = new MutationObserver(() => { clearTimeout(window.__ccT); window.__ccT = setTimeout(tick, 400); });
  obs.observe(document.body, { childList: true, subtree: true });
  addEventListener('scroll', tick, { passive: true });
  const timeout = setTimeout(stop, 30 * 60 * 1000); // auto-stop after 30 minutes
  tick();

  function stop() {
    obs.disconnect(); removeEventListener('scroll', tick); clearTimeout(timeout); badge.remove();
    delete window.__claimCheckLedger;
    api.runtime.sendMessage({ type: 'ledger-stopped', target });
  }
  window.__claimCheckLedger = { stop };
  return 'started:' + target;
})();
