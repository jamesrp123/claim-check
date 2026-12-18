// Injected into the active tab ONLY after the user clicks the toolbar button or a
// context-menu item. Reads what is already on screen; never scrolls, clicks or
// navigates. The last expression is returned to the extension.
(() => {
  const MAX_TEXT = 20000;
  const MAX_LINKS = 300;
  const meta = (sel) => document.querySelector(sel)?.getAttribute('content') || '';
  const sel = window.getSelection();
  const selection = sel ? sel.toString().trim() : '';

  // Scope: the post container around the selection if there is one (article,
  // [role=article], or dialog), else the main content, else the body.
  let scope = null;
  if (sel && sel.rangeCount && selection) {
    let node = sel.getRangeAt(0).commonAncestorContainer;
    if (node.nodeType !== 1) node = node.parentElement;
    scope = node?.closest('article, [role="article"], [role="dialog"], main') || node;
  }
  if (!scope) scope = document.querySelector('[role="dialog"] article, article, main, [role="main"]') || document.body;

  const visible = (el) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  const text = (scope.innerText || '').slice(0, MAX_TEXT);

  const seen = new Set();
  const links = [];
  for (const a of scope.querySelectorAll('a[href]')) {
    if (links.length >= MAX_LINKS) break;
    const href = a.href;
    if (!/^https?:/i.test(href) || seen.has(href) || !visible(a)) continue;
    seen.add(href);
    links.push({ href, text: (a.innerText || a.getAttribute('aria-label') || '').trim().slice(0, 200) });
  }

  return {
    platform: platformDetails(scope),
    url: location.href,
    canonicalUrl: document.querySelector('link[rel="canonical"]')?.href || '',
    title: document.title,
    selection: selection.slice(0, MAX_TEXT),
    text,
    meta: {
      ogTitle: meta('meta[property="og:title"]'),
      ogDescription: meta('meta[property="og:description"]'),
      description: meta('meta[name="description"]'),
      author: meta('meta[name="author"]') || meta('meta[property="article:author"]'),
      siteName: meta('meta[property="og:site_name"]')
    },
    links,
    capturedAt: new Date().toISOString()
  };

  // ---- Platform adapters (read-only; they never click "more" or open anything) ----
  function platformDetails(root) {
    if (/(^|\.)instagram\.com$/.test(location.hostname)) return instagram(root);
    const hub = linkHub();
    if (hub) return hub;
    return null;
  }

  function instagram(root) {
    const path = location.pathname.split('/').filter(Boolean);
    const RESERVED = new Set(['p', 'reel', 'reels', 'stories', 'explore', 'tv', 'direct', 'accounts', 'about', 'legal', 'developer']);
    const isHandleHref = (href) => /^\/[A-Za-z0-9_.]{1,30}\/?$/.test(href) && !RESERVED.has(href.replace(/\//g, ''));
    const handleOf = (a) => a.getAttribute('href').replace(/\//g, '');
    const textOf = (el) => (el?.innerText || '').trim();

    // Profile page: instagram.com/<handle>/
    if (path.length === 1 && !RESERVED.has(path[0])) {
      const header = document.querySelector('main header') || document.querySelector('header');
      const bioLinks = [...(header?.querySelectorAll('a[href]') || [])]
        .map((a) => ({ href: a.href, text: textOf(a) }))
        .filter((l) => /l\.instagram\.com|^https?:\/\/(?!([a-z]+\.)?instagram\.com)/.test(l.href));
      // Instagram now shows the link in bio as a button ("shopmy.us/shop/x and 2 more"), not a link.
      let hiddenLinks = 0;
      for (const b of header?.querySelectorAll('button, [role="button"]') || []) {
        const m = textOf(b).match(/^((?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/\S*)?)(?:\s+and\s+(\d+)\s+more)?$/i);
        if (!m) continue;
        bioLinks.push({ href: 'https://' + m[1].replace(/\/$/, ''), text: textOf(b), fromButton: true });
        hiddenLinks += Number(m[2] || 0);
      }
      // If the person opened the "Links" list, read the full set from it.
      const dlg = [...document.querySelectorAll('[role="dialog"]')].find((d) => /^\s*Links\b/.test(textOf(d)));
      for (const a of dlg?.querySelectorAll('a[href]') || []) {
        if (!bioLinks.some((l) => l.href === a.href)) bioLinks.push({ href: a.href, text: textOf(a), fromDialog: true });
      }
      if (dlg) hiddenLinks = 0;
      const highlights = [...document.querySelectorAll('main a[href*="/stories/highlights/"]')].map(textOf).filter(Boolean).slice(0, 30);
      const displayName = (document.querySelector('meta[property="og:title"]')?.content || '').match(/^(.+?)\s*\(@/)?.[1] || '';
      return { name: 'instagram', type: 'profile', author: path[0], displayName, bioText: textOf(header).slice(0, 3000), bioLinks, hiddenLinks, highlights };
    }

    // Post URLs are /p/CODE/, /reel/CODE/ or /<handle>/p/CODE/.
    const type = path.some((x) => x === 'reel' || x === 'reels') ? 'reel' : path.includes('p') ? 'post' : 'feed';
    // The post container: the article around the selection, else the open dialog/post.
    // Post-detail pages no longer use <article>; there the whole <main> is the post.
    const detail = /\/(p|reel|reels)\/[^/]+/.test(location.pathname);
    const post = (root && root.closest?.('article')) || document.querySelector('[role="dialog"] article') ||
      mostVisible([...document.querySelectorAll('main article')]) || (detail && document.querySelector('main')) || root;

    const headerLinks = [...(post.querySelectorAll('header a[href]') || [])];
    const handleLinks = headerLinks.filter((a) => isHandleHref(a.getAttribute('href')));
    const pathHandle = path.length >= 3 && (path[1] === 'p' || path[1] === 'reel') ? path[0] : '';
    const firstHandle = [...post.querySelectorAll('a[href]')].find((a) => isHandleHref(a.getAttribute('href')));
    const author = handleLinks[0] ? handleOf(handleLinks[0]) : pathHandle || (firstHandle ? handleOf(firstHandle) : '');
    let collaborators = [...new Set(handleLinks.map(handleOf))].filter((h) => h !== author);

    // Instagram's own "Paid partnership" label sits in the post header.
    // The label sits above the caption; without a <header>, look at the top of the post text only
    // (so a comment that says "paid partnership" is not mistaken for the label).
    const headerText = [...post.querySelectorAll('header')].map(textOf).join('\n') || textOf(post).slice(0, 400);
    const pp = headerText.match(/Paid partnership(?: with ([^\n]+))?/i);
    let partner = pp?.[1]?.trim() || '';
    if (pp && !partner) {
      const ppEl = [...post.querySelectorAll(post.querySelector('header') ? 'header *' : '*')].find((el) => /^Paid partnership/i.test(textOf(el)) && el.children.length <= 3);
      const a = ppEl?.querySelector('a[href]') || ppEl?.parentElement?.querySelector('a[href]:not([href="' + (handleLinks[0]?.getAttribute('href') || '') + '"])');
      if (a && isHandleHref(a.getAttribute('href'))) partner = handleOf(a);
    }

    collaborators = collaborators.filter((h) => h !== partner);

    // Caption: the post-detail view renders it in an h1; feed posts put it in the first text block after the author link.
    let caption = textOf(post.querySelector('h1'));
    // On a post page the og:title meta carries the caption: 'Name on Instagram: "caption"'.
    if (!caption && detail) caption = (document.querySelector('meta[property="og:title"]')?.content || '').match(/on Instagram:\s*"([\s\S]*)"\s*$/)?.[1] || '';
    if (!caption) {
      const candidates = [...post.querySelectorAll('span[dir="auto"], div[dir="auto"], span')]
        .map(textOf).filter((t) => t.length > 40 && !/^(Paid partnership|Liked by|View all \d+ comments)/.test(t));
      caption = candidates.sort((a, b) => b.length - a.length)[0] || '';
    }
    const timeEl = post.querySelector('time[datetime]');
    const truncated = /(…|\.\.\.)\s*more\s*$/im.test(textOf(post)) && !/\/(p|reel)\//.test(location.pathname);
    return {
      name: 'instagram', type, author, collaborators,
      caption: caption.slice(0, MAX_TEXT),
      paidPartnership: pp ? { present: true, partner } : { present: false, partner: '' },
      postedAt: timeEl?.getAttribute('datetime') || '',
      truncated
    };
  }

  // In a scrolling feed with nothing selected, use the post that fills most of the screen.
  function mostVisible(els) {
    let best = null, bestArea = 0;
    for (const el of els) {
      const r = el.getBoundingClientRect();
      const h = Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0));
      const w = Math.max(0, Math.min(r.right, innerWidth) - Math.max(r.left, 0));
      if (h * w > bestArea) { best = el; bestArea = h * w; }
    }
    return best;
  }

  function linkHub() {
    const hubs = { 'linktr.ee': 'Linktree', 'beacons.ai': 'Beacons', 'stan.store': 'Stan', 'lnk.bio': 'lnk.bio', 'linkin.bio': 'Linkin.bio', 'campsite.bio': 'Campsite', 'hoo.be': 'hoo.be', 'bio.link': 'bio.link', 'solo.to': 'solo.to', 'shopmy.us': 'ShopMy', 'shopltk.com': 'LTK' };
    const host = location.hostname.replace(/^www\./, '');
    if (!hubs[host]) return null;
    const handle = location.pathname.split('/').filter(Boolean)[0] || '';
    return { name: hubs[host], type: 'link-hub', author: handle.replace(/^@/, '') };
  }
})();
