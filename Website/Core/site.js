const UP = (document.body && /^(\.\.\/){1,3}$/.test(document.body.dataset.up || '')) ? document.body.dataset.up : '';
const ROOT = UP;
const DATA = UP + 'Data/';
const PAGES = {
  'Blog/blog.html': 'Website/Blog/Main/blog.html',
  'about.html': 'Website/Resources/about.html',
  'acceptable-use.html': 'Website/Policies/acceptable-use.html',
  'analytics.html': 'Extra/Analytics/analytics.html',
  'changelog.html': 'Website/Resources/changelog.html',
  'custombots.html': 'Website/Premium/custombots.html',
  'dashboard.html': 'Extra/Dashboard/dashboard.html',
  'docs.html': 'Website/Documentation/docs.html',
  'donations.html': 'Website/Premium/donations.html',
  'features.html': 'Website/Resources/features.html',
  'index.html': 'Website/Core/index.html',
  'keys.html': 'Website/Premium/Keys/keys.html',
  'premium.html': 'Website/Premium/premium.html',
  'privacy.html': 'Website/Policies/privacy.html',
  'projects.html': 'Website/Resources/projects.html',
  'purchases.html': 'Website/Premium/purchases.html',
  'redeem.html': 'Website/Premium/Keys/redeem.html',
  'refunds.html': 'Website/Policies/refunds.html',
  'staff.html': 'Website/Resources/staff.html',
  'status.html': 'Website/Resources/status.html',
  'terms.html': 'Website/Policies/terms.html',
  'tools.html': 'Website/Resources/tools.html',
  'transcript.html': 'Extra/Transcripts/transcript.html'
};
const siteHref = href => {
  if (!href || /^(https?:|mailto:|#)/i.test(href)) return href;
  const cut = href.search(/[?#]/);
  const file = cut < 0 ? href : href.slice(0, cut);
  return UP + (PAGES[file] || file) + (cut < 0 ? '' : href.slice(cut));
};

const NEXUS = {
  invite:  'https://discord.com/oauth2/authorize?client_id=1516923666787602725&permissions=1460557835510&integration_type=0&scope=bot+applications.commands',
  support: 'https://discord.gg/grVrz6TrsY',
  topgg:   'https://top.gg/bot/1516923666787602725',
  kofi:    'https://ko-fi.com/fishthe4th',
  api:     'https://api.nexusbothq.com'
};

const REDUCED = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function safeDecode(text) {
  try {
    return decodeURIComponent(text);
  } catch (e) {
    return '';
  }
}

function el(tag, attrs, kids) {
  const e = document.createElement(tag);
  for (const k in (attrs || {})) {
    if (k === 'class') e.className = attrs[k];
    else if (k === 'text') e.textContent = attrs[k];
    else if (k === 'style') e.setAttribute('style', attrs[k]);
    else e.setAttribute(k, attrs[k]);
  }
  (kids || []).forEach(c => e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c));
  return e;
}

async function loadJSON(path) {
  const res = await fetch(DATA + path + '?v=' + Math.floor(Date.now() / 60000), { cache: 'no-store' });
  if (!res.ok) throw new Error('Could not load ' + path);
  return res.json();
}

async function loadAPI(path) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await fetch(NEXUS.api + path, { cache: 'no-store', signal: ctrl.signal });
    if (!res.ok) throw new Error('Nexus answered with ' + res.status);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

const LOGIN_TRIES = 'nexus_logins';
const LOGIN_MINUTES = 15;

function loginTries(save) {
  try {
    if (save) localStorage.setItem(LOGIN_TRIES, JSON.stringify(save));
    const saved = JSON.parse(localStorage.getItem(LOGIN_TRIES) || 'null');
    const now = Date.now();
    return (Array.isArray(saved) ? saved : []).filter(t => t && typeof t.c === 'string' && typeof t.v === 'string' && t.at <= now && t.at > now - LOGIN_MINUTES * 60000);
  } catch (e) { return []; }
}

function base64Url(bytes) {
  return btoa(String.fromCharCode.apply(null, bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function startLogin(page) {
  const plain = NEXUS.api + '/auth/login?next=' + encodeURIComponent(page);
  try {
    const secret = base64Url(crypto.getRandomValues(new Uint8Array(48)));
    const mark = base64Url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret))));
    loginTries([{ c: mark, v: secret, at: Date.now() }].concat(loginTries()).slice(0, 5));
    location.assign(plain + '&c=' + mark);
  } catch (e) {
    location.assign(plain);
  }
}

function loginLink(page, attrs) {
  const link = el('a', Object.assign({ href: NEXUS.api + '/auth/login?next=' + encodeURIComponent(page), text: 'Log in with Discord' }, attrs || {}));
  let started = false;
  const go = e => {
    if (e.button > 1) return;
    e.preventDefault();
    if (started) return;
    started = true;
    setTimeout(() => { started = false; }, 4000);
    startLogin(page);
  };
  link.addEventListener('click', go);
  link.addEventListener('auxclick', go);
  return link;
}

async function loginProof(params) {
  const ticket = params.get('ticket');
  const mark = params.get('c') || '';
  const tries = loginTries();
  const mine = mark ? tries.find(t => t.c === mark) : null;
  if (mine) {
    loginTries(tries.filter(t => t !== mine));
    return { ticket: ticket, verifier: mine.v };
  }
  if (!mark && tries.length) {
    let marked = true;
    try { marked = (await loadAPI('/public/stats')).sign_in >= 2; } catch (e) {}
    if (!marked) {
      loginTries([]);
      return { ticket: ticket };
    }
  }
  throw new Error('That login was not started in this browser, so it was stopped to keep you safe. Log in again here.');
}

function safeColor(c, fallback) {
  return (typeof c === 'string' && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(c.trim())) ? c.trim() : (fallback || '#5865F2');
}

function safeLink(url) {
  return typeof url === 'string' && /^https:\/\/[^\s"'<>]+$/i.test(url.trim()) ? url.trim() : null;
}

function fmtDate(str, withTime) {
  if (!str) return '';
  let d;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str);
  if (m) d = new Date(+m[1], +m[2] - 1, +m[3]);
  else d = new Date(str);
  if (isNaN(d)) return str;
  const opts = { year: 'numeric', month: 'short', day: 'numeric' };
  if (withTime && !m) { opts.hour = 'numeric'; opts.minute = '2-digit'; }
  return d.toLocaleString(undefined, opts);
}

function fmtUptime(ms) {
  const mins = Math.max(0, Math.floor(ms / 60000));
  const d = Math.floor(mins / 1440), h = Math.floor((mins % 1440) / 60), m = mins % 60;
  if (d > 0) return d + 'd ' + h + 'h';
  if (h > 0) return h + 'h ' + m + 'm';
  return m + 'm';
}

function fmtMinutes(m) {
  if (m < 60) return m + (m === 1 ? ' minute' : ' minutes');
  const h = Math.floor(m / 60), r = m % 60;
  return h + (h === 1 ? ' hour' : ' hours') + (r ? ' ' + r + ' min' : '');
}

function skeleton(n) {
  const s = el('div', { class: 'skeleton', 'aria-label': 'Loading' });
  for (let i = 0; i < (n || 3); i++) s.appendChild(el('i'));
  return s;
}

const ICONS = {
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20h14V9.5"/><path d="M10 20v-6h4v6"/></svg>',
  about: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><path d="M12 7.5h.01"/></svg>',
  docs: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 1 6.5 18H20v3H6.5"/></svg>',
  community: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7"/><path d="M18 14.5a6.5 6.5 0 0 1 3.5 5.5"/></svg>',
  ticket: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8a2 2 0 0 0 2-2h14a2 2 0 0 0 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 0-2 2H5a2 2 0 0 0-2-2v-2a2 2 0 0 0 0-4z"/><path d="M14 6v12" stroke-dasharray="2 2.5"/></svg>',
  info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12h4l3-8 4 16 3-8h4"/></svg>',
  dash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7.5" height="9" rx="2"/><rect x="13.5" y="3" width="7.5" height="5.5" rx="2"/><rect x="13.5" y="11.5" width="7.5" height="9.5" rx="2"/><rect x="3" y="15" width="7.5" height="6" rx="2"/></svg>',
  link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.07 0l3-3a5 5 0 0 0-7.07-7.07l-1.5 1.5"/><path d="M14 11a5 5 0 0 0-7.07 0l-3 3a5 5 0 0 0 7.07 7.07l1.5-1.5"/></svg>',
  star: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/></svg>',
  chat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  caret: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>',
  up: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5"/><path d="m5 12 7-7 7 7"/></svg>',
  left: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>',
  right: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>',
  list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6h11M9 12h11M9 18h11"/><path d="M4 6h.01M4 12h.01M4 18h.01"/></svg>',
  wrench: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3.5a5 5 0 0 0-5.6 6.6L3.6 15.9a2.1 2.1 0 0 0 3 3l5.8-5.8a5 5 0 0 0 6.6-5.6l-3 3-2.6-.4-.4-2.6z"/></svg>',
  sparkle: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/></svg>',
  board: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M9 4v16M15 4v16"/><path d="M5.5 8h1.5M11.2 8h1.6M17 8h1.5M11.2 11.5h1.6"/></svg>',
  pen: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/><path d="M13.5 6.5l4 4"/></svg>',
  rocket: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 15c-1.5 1.3-2 4-2 6 2 0 4.7-.5 6-2"/><path d="M9 18l-3-3c1-4.5 4.5-10 12-12-.7 7.5-6.5 11-9 15z"/><circle cx="14.5" cy="9.5" r="1.6"/></svg>',
  buoy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.8"/><path d="M5.6 5.6l3.7 3.7M14.7 14.7l3.7 3.7M18.4 5.6l-3.7 3.7M9.3 14.7l-3.7 3.7"/></svg>',
  terminal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="m7.5 9.5 3 2.5-3 2.5M12.5 15h4"/></svg>',
  shield: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 4.5 6v6c0 4.5 3.2 7.8 7.5 9 4.3-1.2 7.5-4.5 7.5-9V6z"/><path d="m9 12 2.2 2.2L15.5 10"/></svg>',
  file: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/></svg>',
  lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4.5" y="10.5" width="15" height="10.5" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/><path d="M12 14.5v2.5"/></svg>',
  receipt: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="m8 12.5 2.8 2.8L16.5 9.5"/></svg>',
  bot: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="8" width="16" height="12" rx="3"/><path d="M12 8V4.5M12 4.5h.01"/><path d="M9 13h.01M15 13h.01M9.5 16.5h5"/></svg>',
  heart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20z"/></svg>',
  mail: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="m4 7 8 6 8-6"/></svg>',
  bag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 8h14l-1 12.5H6z"/><path d="M9 10.5V7a3 3 0 0 1 6 0v3.5"/></svg>'
};

function svgIcon(name, cls) {
  const s = el('span', { 'aria-hidden': 'true', class: 'svg-i' + (cls ? ' ' + cls : '') });
  s.innerHTML = ICONS[name];
  return s;
}

const NAV = [
  { id: 'resources', label: 'Resources', short: 'Resources', icon: 'about', items: [
    ['about', 'about.html', 'About Nexus', 'What it is, and the FAQ', 'about'],
    ['status', 'status.html', 'Status', 'Live uptime and incidents', 'info'],
    ['changelog', 'changelog.html', 'Changelog', 'Every update and fix', 'list'],
    ['tools', 'tools.html', 'Tools', 'What Nexus is built with', 'wrench'],
    ['features', 'features.html', 'Features', 'Everything Nexus can do', 'sparkle'],
    ['staff', 'staff.html', 'Staff Team', 'The people behind Nexus', 'community'],
    ['projects', 'projects.html', 'Projects', 'What\'s launched and coming', 'board'],
    ['blog', 'Blog/blog.html', 'Blog', 'News and longer write-ups', 'pen']
  ] },
  { id: 'docs', label: 'Docs', short: 'Docs', icon: 'docs', items: [
    ['docs', 'docs.html', 'Documentation', 'Guides for every feature', 'docs'],
    ['', 'docs.html#/getting-started', 'Getting Started', 'Your first five minutes', 'rocket'],
    ['', 'docs.html#/troubleshooting', 'Troubleshooting', 'Fixes for common problems', 'buoy'],
    ['', 'docs.html#/commands', 'Command List', 'Every command, searchable', 'terminal']
  ] },
  { id: 'policies', label: 'Policies', short: 'Policies', icon: 'shield', items: [
    ['terms', 'terms.html', 'Terms of Service', 'The rules for using Nexus', 'file'],
    ['privacy', 'privacy.html', 'Privacy Policy', 'What we collect and why', 'lock'],
    ['refunds', 'refunds.html', 'Refund Policy', 'Refunds and cancelling', 'receipt'],
    ['acceptable-use', 'acceptable-use.html', 'Acceptable Use', 'What you can\'t use Nexus for', 'check']
  ] },
  { id: 'premium', label: 'Premium', short: 'Premium', icon: 'star', items: [
    ['premium', 'premium.html', 'Premium Plans', 'Coming soon', 'star'],
    ['custombots', 'custombots.html', 'Custom Bots', 'Coming soon', 'bot'],
    ['donations', 'donations.html', 'Donations', 'Help keep Nexus free', 'heart'],
    ['purchases', 'purchases.html', 'Purchase Manager', 'Your purchases and privacy', 'bag']
  ] }
];

const LINKS = [
  ['listings', 'Listing Sites', 'Find, vote for and review Nexus', 'star'],
  ['support', 'Support server', 'Ask questions, report bugs', 'chat'],
  ['contact', 'Contact Us', 'Our email addresses', 'mail'],
  ['invite', 'Add Nexus', 'Invite it to your server', 'plus']
];

const CONTACTS = [
  { name: 'Support', email: 'support@nexusbothq.com', mark: '?', color: '#4fc3e0', desc: 'Help with Nexus, questions, data and privacy requests, and reporting problems.' },
  { name: 'Billing', email: 'billing@nexusbothq.com', mark: '$', color: '#3ba55d', desc: 'Premium payments, refunds, cancelling and anything else about a purchase.' }
];

let contactModal = null;
function openContact() {
  closeAllMenus();
  if (contactModal) { contactModal(); return; }
  const close = el('button', { class: 'modal-x', type: 'button', 'aria-label': 'Close', text: '×' });
  const box = el('div', { class: 'modal-box', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'contact-title' }, [
    close,
    el('p', { class: 'eyebrow', text: 'Contact us' }),
    el('h2', { id: 'contact-title', text: 'Get in touch' }),
    el('p', { class: 'modal-lead', text: 'Email the right address and we\'ll get back to you as soon as we can. For quick help, the support server is usually fastest.' }),
    el('div', { class: 'listing-grid' }, CONTACTS.map((c, i) => el('a', { class: 'listing', href: 'mailto:' + c.email, style: '--lc:' + c.color + ';--i:' + i }, [
      el('span', { class: 'listing-mark', 'aria-hidden': 'true', text: c.mark }),
      el('span', { class: 'listing-text' }, [el('b', {}, [c.name, el('span', { class: 'listing-arrow', 'aria-hidden': 'true', text: ' · ' + c.email })]), el('small', { text: c.desc })])
    ])))
  ]);
  const overlay = el('div', { class: 'modal', hidden: '' }, [box]);
  let last = null;
  function hide() {
    overlay.classList.remove('show');
    document.removeEventListener('keydown', onKey);
    setTimeout(() => { overlay.hidden = true; }, REDUCED ? 0 : 220);
    if (last && last.focus) last.focus();
  }
  function onKey(e) {
    if (e.key === 'Escape') hide();
    if (e.key !== 'Tab') return;
    const items = Array.from(box.querySelectorAll('a, button'));
    const first = items[0], end = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); end.focus(); }
    else if (!e.shiftKey && document.activeElement === end) { e.preventDefault(); first.focus(); }
  }
  close.addEventListener('click', hide);
  overlay.addEventListener('click', e => { if (e.target === overlay) hide(); });
  document.body.appendChild(overlay);
  contactModal = () => {
    last = document.activeElement;
    overlay.hidden = false;
    requestAnimationFrame(() => overlay.classList.add('show'));
    document.addEventListener('keydown', onKey);
    close.focus();
  };
  contactModal();
}

const LISTING_SITES = [
  { name: 'Top.gg', url: 'https://top.gg/bot/1516923666787602725', mark: 'T', color: '#ff3366',
    desc: 'The biggest Discord bot list. Vote every 12 hours and leave a review to help Nexus climb the rankings.' },
  { name: 'Discord Bot List', url: 'https://discordbotlist.com/bots/nexus-3519', mark: 'D', color: '#5865F2',
    desc: 'A popular list with votes and reviews. Upvotes here help new servers discover Nexus.' },
  { name: 'Discord Bots', url: 'https://discord.bots.gg/bots/1516923666787602725', mark: 'B', color: '#22c55e',
    desc: 'A long-running, clean bot directory with Nexus\'s description and stats.' }
];

let listingsModal = null;
function openListings() {
  closeAllMenus();
  if (listingsModal) { listingsModal.open(); return; }
  const lastFocus = { el: null };
  const close = el('button', { class: 'modal-x', type: 'button', 'aria-label': 'Close', text: '×' });
  const box = el('div', { class: 'modal-box', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'listings-title' }, [
    close,
    el('p', { class: 'eyebrow', text: 'Listing sites' }),
    el('h2', { id: 'listings-title', text: 'Find Nexus on bot lists' }),
    el('p', { class: 'modal-lead', text: 'Nexus is listed on these sites. Voting and leaving a review takes a few seconds and helps other servers find it. Thank you!' }),
    el('div', { class: 'listing-grid' }, LISTING_SITES.map((s, i) => el('a', { class: 'listing', href: s.url, target: '_blank', rel: 'noopener', style: '--lc:' + s.color + ';--i:' + i }, [
      el('span', { class: 'listing-mark', 'aria-hidden': 'true', text: s.mark }),
      el('span', { class: 'listing-text' }, [el('b', {}, [s.name, el('span', { class: 'listing-arrow', 'aria-hidden': 'true', text: ' ↗' })]), el('small', { text: s.desc })])
    ])))
  ]);
  const overlay = el('div', { class: 'modal', hidden: '' }, [box]);
  function hide() {
    overlay.classList.remove('show');
    document.removeEventListener('keydown', onKey);
    setTimeout(() => { overlay.hidden = true; }, REDUCED ? 0 : 220);
    if (lastFocus.el && lastFocus.el.focus) lastFocus.el.focus();
  }
  function onKey(e) {
    if (e.key === 'Escape') hide();
    if (e.key === 'Tab') {
      const items = Array.from(box.querySelectorAll('a, button'));
      const first = items[0], last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  }
  close.addEventListener('click', hide);
  overlay.addEventListener('click', e => { if (e.target === overlay) hide(); });
  document.body.appendChild(overlay);
  listingsModal = {
    open() {
      lastFocus.el = document.activeElement;
      overlay.hidden = false;
      requestAnimationFrame(() => overlay.classList.add('show'));
      document.addEventListener('keydown', onKey);
      close.focus();
    }
  };
  listingsModal.open();
}

function groupOf(page) {
  const g = NAV.find(group => group.items.some(i => i[0] && i[0] === page));
  return g ? g.id : '';
}

function closeAllMenus(except) {
  document.querySelectorAll('.dd.open').forEach(d => {
    if (d !== except) {
      d.classList.remove('open');
      const b = d.querySelector('.dd-btn');
      if (b) b.setAttribute('aria-expanded', 'false');
    }
  });
}

function dropdown(label, items, opts) {
  const wrap = el('div', { class: 'dd' + (opts.cls ? ' ' + opts.cls : '') });
  const btn = el('button', { class: 'dd-btn' + (opts.active ? ' active' : ''), type: 'button', 'aria-haspopup': 'true', 'aria-expanded': 'false' });
  if (opts.icon) btn.appendChild(svgIcon(opts.icon));
  if (label) btn.appendChild(el('span', { class: 'dd-label', text: label }));
  if (opts.ariaLabel) btn.setAttribute('aria-label', opts.ariaLabel);
  if (opts.caret !== false) btn.appendChild(svgIcon('caret', 'caret'));
  const menu = el('div', { class: 'dd-menu' + (opts.grid ? ' dd-grid' : ''), role: 'menu' });
  items.forEach((it, i) => {
    const a = el('a', { href: siteHref(it.href), role: 'menuitem', class: it.active ? 'active' : '', style: '--i:' + i });
    if (it.icon) a.appendChild(svgIcon(it.icon, 'dd-ico'));
    a.appendChild(el('span', {}, [el('b', { text: it.label }), el('small', { text: it.desc })]));
    if (it.external) { a.setAttribute('target', '_blank'); a.setAttribute('rel', 'noopener'); }
    if (it.onClick) a.addEventListener('click', e => { e.preventDefault(); it.onClick(); });
    menu.appendChild(a);
  });
  const set = open => {
    if (open) closeAllMenus(wrap);
    wrap.classList.toggle('open', open);
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
  };
  btn.addEventListener('click', e => { e.stopPropagation(); set(!wrap.classList.contains('open')); });
  let hoverTimer = null;
  const fine = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  if (fine) {
    wrap.addEventListener('mouseenter', () => { clearTimeout(hoverTimer); set(true); });
    wrap.addEventListener('mouseleave', () => { hoverTimer = setTimeout(() => set(false), 160); });
  }
  menu.addEventListener('click', e => { if (e.target.closest('a')) set(false); });
  wrap.appendChild(btn);
  wrap.appendChild(menu);
  return wrap;
}

function buildChrome() {
  const page = document.body.dataset.page || '';
  const activeGroup = groupOf(page);

  const navHost = document.getElementById('site-nav');
  if (navHost) {
    const nav = el('nav', { class: 'site-nav', 'aria-label': 'Main' });
    const brand = el('a', { class: 'nav-brand', href: siteHref('index.html'), 'aria-label': 'Nexus home' }, [
      el('img', { src: ROOT + 'Assets/Logo/logo.png', alt: '', width: '30', height: '30' }), el('span', { text: 'Nexus' })
    ]);
    const list = el('div', { class: 'nav-links' });
    NAV.forEach(group => {
      list.appendChild(dropdown(group.label, group.items.map(([id, href, label, desc, icon]) => ({
        href, label, desc, icon, active: id && id === page
      })), { active: group.id === activeGroup, grid: true, cls: 'dd-wide' }));
    });

    const cta = el('a', { class: 'nav-cta' + (page === 'dashboard' ? ' active' : ''), href: siteHref('dashboard.html') }, [svgIcon('dash'), el('span', { class: 'lbl', text: 'Dashboard' })]);
    const linkMenu = dropdown('', LINKS.map(([key, label, desc, icon]) => key === 'listings'
      ? { href: '#listing-sites', label, desc, icon, onClick: openListings }
      : key === 'contact' ? { href: '#contact', label, desc, icon, onClick: openContact }
      : { href: NEXUS[key], label, desc, icon, external: true }
    ), { icon: 'link', caret: false, cls: 'dd-links', ariaLabel: 'Quick links' });
    linkMenu.querySelector('.dd-btn').classList.add('icon-btn');

    nav.appendChild(brand);
    nav.appendChild(list);
    nav.appendChild(el('div', { class: 'nav-actions' }, [cta, linkMenu]));
    navHost.replaceWith(nav);

    const dock = el('nav', { class: 'dock', 'aria-label': 'Quick navigation' });
    const sheet = el('div', { class: 'dock-sheet', role: 'menu' });
    dock.appendChild(el('a', { href: siteHref('index.html'), class: page === 'home' ? 'active' : '' }, [svgIcon('home'), el('span', { text: 'Home' })]));
    NAV.forEach(group => {
      const b = el('button', { type: 'button', class: group.id === activeGroup ? 'active' : '', 'aria-expanded': 'false' }, [svgIcon(group.icon), el('span', { text: group.short || group.label })]);
      b.addEventListener('click', e => {
        e.stopPropagation();
        const open = sheet.dataset.group === group.id && sheet.classList.contains('open');
        dock.querySelectorAll('button').forEach(x => x.setAttribute('aria-expanded', 'false'));
        if (open) { sheet.classList.remove('open'); return; }
        sheet.replaceChildren(el('h6', { text: group.label }));
        const gridBox = el('div', { class: 'dock-grid' });
        group.items.forEach(([id, href, label, desc, icon], i) => gridBox.appendChild(el('a', { href: siteHref(href), class: id && id === page ? 'active' : '', style: '--i:' + i }, [svgIcon(icon || group.icon, 'dd-ico'), el('span', {}, [el('b', { text: label }), el('small', { text: desc })])])));
        sheet.appendChild(gridBox);
        sheet.dataset.group = group.id;
        sheet.classList.add('open');
        b.setAttribute('aria-expanded', 'true');
      });
      dock.appendChild(b);
    });
    document.body.appendChild(sheet);
    document.body.appendChild(dock);

    document.addEventListener('click', e => {
      if (!e.target.closest('.dd')) closeAllMenus();
      if (!e.target.closest('.dock-sheet, .dock')) {
        sheet.classList.remove('open');
        dock.querySelectorAll('button').forEach(x => x.setAttribute('aria-expanded', 'false'));
      }
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') { closeAllMenus(); sheet.classList.remove('open'); }
    });

    const bar = el('div', { class: 'scroll-bar', 'aria-hidden': 'true' });
    const top = el('button', { class: 'icon-btn to-top', type: 'button', 'aria-label': 'Back to top' }, [svgIcon('up')]);
    top.addEventListener('click', () => window.scrollTo({ top: 0, behavior: REDUCED ? 'auto' : 'smooth' }));
    document.body.appendChild(bar);
    document.body.appendChild(top);

    let ticking = false;
    const onScroll = () => {
      ticking = false;
      const y = window.scrollY;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      nav.classList.toggle('scrolled', y > 20);
      bar.style.transform = 'scaleX(' + (max > 0 ? Math.min(1, y / max) : 0) + ')';
      top.classList.toggle('show', y > 700);
    };
    window.addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
    onScroll();
  }

  const footHost = document.getElementById('site-footer');
  if (footHost) {
    const f = el('footer', { class: 'site-footer' });
    const col = (title, items) => el('div', {}, [el('h6', { text: title })].concat(items.map(([href, label, ext]) => {
      const a = el('a', { href: ext ? NEXUS[href] : siteHref(href), text: label });
      if (ext) { a.setAttribute('target', '_blank'); a.setAttribute('rel', 'noopener'); }
      return a;
    })));
    const wrap = el('div', { class: 'wrap' }, [
      el('div', { class: 'footer-grid footer-grid-5' }, [
        el('div', {}, [
          el('div', { class: 'footer-brand' }, [el('img', { src: ROOT + 'Assets/Logo/logo.png', alt: '' }), 'Nexus']),
          el('p', { class: 'footer-note', text: 'Built on logic, built for everyone.' })
        ]),
        col('Resources', NAV[0].items.map(i => [i[1], i[2]])),
        col('Docs', NAV[1].items.map(i => [i[1], i[2]])),
        col('Policies', NAV[2].items.map(i => [i[1], i[2]])),
        col('Premium', NAV[3].items.map(i => [i[1], i[2]]))
      ]),
      el('div', { class: 'footer-bottom' }, [
        el('span', { text: 'Nexus is an independent project and is not affiliated with Discord Inc.' }),
        el('span', { text: '© ' + new Date().getFullYear() + ' Nexus' })
      ])
    ]);
    f.appendChild(wrap);
    f.appendChild(el('div', { class: 'footer-word', 'aria-hidden': 'true', text: 'Nexus' }));
    footHost.replaceWith(f);
  }

  document.querySelectorAll('[data-link]').forEach(a => {
    const url = NEXUS[a.dataset.link];
    if (url) a.setAttribute('href', url);
  });
}

const REVEAL_SELECTOR = '.section-head, .tile, .card, .member, .component, .incident, .tl-item, details.faq, .cmp-scroll, .cmp-verdict, .cta-band, .quote, .marquee, .staff-section > h2, .reveal-me, .project, .app-card, .cal-wrap, .feat-row, .soon, .fx-foot';
let revealObserver = null;

function reveal(scope) {
  const nodes = Array.from((scope || document).querySelectorAll(REVEAL_SELECTOR))
    .filter(n => !n.closest('.doc-page, #dash-root, .dd-menu') && !n.classList.contains('reveal'));
  if (scope && scope.matches && scope.matches(REVEAL_SELECTOR) && !scope.classList.contains('reveal')) nodes.unshift(scope);
  if (!nodes.length) return;
  const counts = new Map();
  nodes.forEach(n => {
    const parent = n.parentElement;
    const k = counts.get(parent) || 0;
    counts.set(parent, k + 1);
    n.style.setProperty('--d', Math.min(k, 8) * 70 + 'ms');
    n.classList.add('reveal');
  });
  if (REDUCED || !('IntersectionObserver' in window)) { nodes.forEach(n => n.classList.add('in')); return; }
  if (!revealObserver) {
    revealObserver = new IntersectionObserver(entries => {
      entries.forEach(en => {
        if (en.isIntersecting) { en.target.classList.add('in'); revealObserver.unobserve(en.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
  }
  nodes.forEach(n => revealObserver.observe(n));
}

function animateNumber(node, to) {
  const from = typeof node._val === 'number' ? node._val : 0;
  node._val = to;
  const fmt = v => Math.round(v).toLocaleString();
  if (REDUCED || from === to) { node.textContent = fmt(to); return; }
  const start = performance.now();
  const dur = from === 0 ? 1400 : 700;
  const token = (node._anim = (node._anim || 0) + 1);
  const step = now => {
    if (node._anim !== token) return;
    const p = Math.min(1, (now - start) / dur);
    node.textContent = fmt(from + (to - from) * (1 - Math.pow(1 - p, 4)));
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
  setTimeout(() => { if (node._anim === token) { node._anim++; node.textContent = fmt(to); } }, dur + 150);
  if (from !== 0) { node.classList.remove('bump'); void node.offsetWidth; node.classList.add('bump'); }
}

function memberCount(n) {
  return n.toLocaleString('en-US') + (n === 1 ? ' member' : ' members');
}

function serverChip(s) {
  const icon = typeof s.icon === 'string' && s.icon.indexOf('https://cdn.discordapp.com/') === 0 ? s.icon : null;
  const name = String(s.name || 'Server');
  const mark = icon
    ? el('img', { class: 'gi', src: icon, alt: '', width: '34', height: '34', loading: 'lazy', referrerpolicy: 'no-referrer' })
    : el('span', { class: 'gi', text: name.charAt(0).toUpperCase() });
  return el('span', { class: 'chip-card' }, [mark, el('span', {}, [el('b', { text: name }), el('small', { text: memberCount(Number(s.members) || 0) })])]);
}

async function initMarquee() {
  const belt = document.getElementById('belt');
  const track = document.getElementById('belt-track');
  if (!belt || !track) return;
  let servers = [];
  try { servers = (await loadAPI('/public/servers')).servers || []; } catch (e) {}
  servers = servers.filter(s => s && typeof s === 'object').slice(0, 12);
  if (servers.length < 3) return;
  const chips = servers.map(serverChip);
  while (chips.length < 8) servers.forEach(s => chips.push(serverChip(s)));
  chips.forEach(c => track.appendChild(c));
  Array.from(track.children).forEach(c => { const k = c.cloneNode(true); k.setAttribute('aria-hidden', 'true'); track.appendChild(k); });
  belt.hidden = false;
}

function money(cents, currency) {
  const value = (Number(cents) || 0) / 100;
  const cur = /^[A-Z]{3}$/.test(currency || '') ? currency : 'USD';
  try { return value.toLocaleString(undefined, { style: 'currency', currency: cur, minimumFractionDigits: value % 1 ? 2 : 0, maximumFractionDigits: 2 }); }
  catch (e) { return '$' + value.toFixed(2); }
}

function supporterChip(s) {
  const name = String(s.name || 'Supporter');
  const icon = typeof s.avatar === 'string' && s.avatar.indexOf('https://cdn.discordapp.com/') === 0 ? s.avatar : null;
  const mark = icon
    ? el('img', { class: 'gi round', src: icon, alt: '', width: '34', height: '34', loading: 'lazy', referrerpolicy: 'no-referrer' })
    : el('span', { class: 'gi round', text: name.charAt(0).toUpperCase() });
  return el('span', { class: 'chip-card' }, [mark, el('span', {}, [el('b', { text: name }), el('small', { text: money(s.amount, s.currency) + ' donated' })])]);
}

async function initSupporters() {
  const wrap = document.getElementById('supporters');
  const belt = document.getElementById('sup-belt');
  const track = document.getElementById('sup-track');
  const num = document.getElementById('sup-num');
  if (!wrap || !track || !num) return;
  let data;
  try { data = await loadAPI('/public/supporters'); } catch (e) { return; }
  const count = Math.max(0, Number(data && data.count) || 0);
  const list = (Array.isArray(data && data.belt) ? data.belt : []).filter(s => s && typeof s === 'object');
  for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  if (list.length >= (Number(data.belt_minimum) || 12)) {
    list.forEach(s => track.appendChild(supporterChip(s)));
    Array.from(track.children).forEach(c => { const k = c.cloneNode(true); k.setAttribute('aria-hidden', 'true'); track.appendChild(k); });
    belt.hidden = false;
  }
  document.getElementById('sup-label').textContent = count === 1 ? 'supporter' : 'supporters';
  wrap.hidden = false;
  animateNumber(num, count);
}

function initFeatures() {
  const root = document.getElementById('fx');
  if (!root) return;
  const items = Array.from(root.querySelectorAll('a.fx-item'));
  const panels = Array.from(root.querySelectorAll('.fx-panel'));
  if (!items.length || items.length !== panels.length) return;
  const ids = panels.map(p => p.id);
  root.classList.add('fx-js');

  function show(id, opts) {
    const i = ids.indexOf(id);
    if (i < 0) return;
    panels.forEach((p, k) => p.classList.toggle('on', k === i));
    items.forEach((a, k) => {
      a.classList.toggle('on', k === i);
      if (k === i) a.setAttribute('aria-current', 'true');
      else a.removeAttribute('aria-current');
    });
    const rail = root.querySelector('.fx-rail');
    const cur = items[i];
    if (rail && rail.scrollWidth > rail.clientWidth) {
      rail.scrollTo({ left: Math.max(0, cur.offsetLeft - (rail.clientWidth - cur.offsetWidth) / 2), behavior: (REDUCED || !(opts && opts.write)) ? 'auto' : 'smooth' });
    }
    if (opts && opts.write) {
      try { history.replaceState(null, '', '#' + id); } catch (err) {}
    }
    if (opts && opts.scroll) {
      const top = root.getBoundingClientRect().top + window.scrollY - 84;
      if (window.scrollY > top) window.scrollTo({ top: Math.max(0, top), behavior: REDUCED ? 'auto' : 'smooth' });
    }
  }

  root.addEventListener('click', e => {
    const a = e.target.closest ? e.target.closest('a[href^="#"]') : null;
    if (!a || !root.contains(a)) return;
    const id = safeDecode(a.getAttribute('href').slice(1));
    if (ids.indexOf(id) < 0) return;
    e.preventDefault();
    show(id, { write: true, scroll: true });
  });

  root.querySelector('.fx-rail').addEventListener('keydown', e => {
    const keys = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 };
    if (!(e.key in keys)) return;
    const at = items.indexOf(document.activeElement);
    if (at < 0) return;
    const next = items[(at + keys[e.key] + items.length) % items.length];
    e.preventDefault();
    next.focus();
    show(ids[items.indexOf(next)], { write: true });
  });

  window.addEventListener('hashchange', () => {
    show(safeDecode((location.hash || '').slice(1)), {});
  });

  const start = safeDecode((location.hash || '').slice(1));
  show(ids.indexOf(start) >= 0 ? start : ids[0], {});
  if (ids.indexOf(start) >= 0) {
    setTimeout(() => window.scrollTo({ top: Math.max(0, root.getBoundingClientRect().top + window.scrollY - 84), behavior: 'auto' }), 60);
  }
}

const STATE_LABEL = {
  operational: 'Operational',
  degraded: 'Degraded performance',
  outage: 'Outage',
  maintenance: 'Under maintenance'
};
const STATE_RANK = { operational: 0, maintenance: 1, degraded: 2, outage: 3 };
const OVERALL_TEXT = {
  operational: 'All systems operational',
  maintenance: 'Scheduled maintenance in progress',
  degraded: 'Some systems are running slower than usual',
  outage: 'Nexus is not responding right now'
};
function normState(s) { return STATE_RANK.hasOwnProperty(s) ? s : 'operational'; }
function worst(states) {
  return states.reduce((w, s) => STATE_RANK[s] > STATE_RANK[w] ? s : w, 'operational');
}

function isIncidentActive(i) {
  if (!i || i.status === 'resolved') return false;
  const last = String(i.ends || i.date || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(last)) return true;
  const n = new Date();
  return last >= utcKey(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate());
}

const Live = {
  stats: null,
  error: null,
  incidents: [],
  listeners: [],
  timer: null,
  subscribe(fn) { this.listeners.push(fn); if (this.stats || this.error) fn(this); },
  emit() { this.listeners.forEach(fn => { try { fn(this); } catch (e) {} }); },
  async refresh() {
    try { this.stats = await loadAPI('/public/stats'); this.error = null; }
    catch (e) { this.error = e; }
    this.emit();
  },
  async start() {
    try {
      const data = await loadJSON('status.json');
      this.incidents = (data.incidents || []).filter(isIncidentActive);
    } catch (e) {}
    await this.refresh();
    const tick = () => { if (!document.hidden) this.refresh(); };
    this.timer = setInterval(tick, 30000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) this.refresh(); });
  },
  state() {
    if (this.error || !this.stats) return this.error ? 'outage' : 'operational';
    const base = this.stats.online ? 'operational' : 'degraded';
    const extra = this.incidents.map(i => i.status === 'maintenance' ? 'maintenance' : 'degraded');
    return worst([base].concat(extra));
  }
};

function statPill(label) {
  const b = el('b', { text: '–' });
  const span = el('span', { text: label });
  const pill = el('div', { class: 'stat-pill rise' }, [b, span]);
  pill.value = b;
  pill.label = span;
  return pill;
}

async function initHomeStats() {
  const host = document.getElementById('home-stats');
  if (!host) return;
  const servers = statPill('servers');
  const users = statPill('users');
  const cmds = statPill('commands');
  const up = statPill('uptime, last 30 days');
  const live = el('span', { class: 'live-tag', title: 'Numbers come straight from the bot and update every 30 seconds' }, [el('i'), 'LIVE']);
  [servers, users, cmds, up].forEach((p, i) => { p.style.setProperty('--d', 350 + i * 90 + 'ms'); host.appendChild(p); });
  host.appendChild(live);
  host.style.display = 'flex';

  try {
    const cats = await loadJSON('commands.json');
    animateNumber(cmds.value, cats.reduce((n, c) => n + (c.commands || []).length, 0));
  } catch (e) { cmds.remove(); }


  let pct = null;
  const showUptime = off => {
    up.hidden = off || pct === null;
    if (!up.hidden) up.value.textContent = pct + '%';
  };
  up.hidden = true;
  loadAPI('/public/status').then(d => { pct = uptimePercent(uptimeDays(d.days)); showUptime(!!Live.error); }).catch(() => {});

  Live.subscribe(async liveData => {
    const s = liveData.stats;
    if (s && !liveData.error) {
      animateNumber(servers.value, s.servers);
      servers.label.textContent = s.servers === 1 ? 'server' : 'servers';
      animateNumber(users.value, s.users);
      users.label.textContent = s.users === 1 ? 'user' : 'users';
      showUptime(false);
      users.hidden = false;
      live.classList.remove('off');
      live.lastChild.textContent = 'LIVE';
    } else {
      live.classList.add('off');
      live.lastChild.textContent = 'OFFLINE';
      showUptime(true);
      if (!users.value._val) users.hidden = true;
    }
  });
}

function initCommandsDemo() {
  const root = document.getElementById('dc-demo');
  const reply = document.getElementById('dc-reply');
  if (!root || !reply) return;
  const buttons = Array.from(root.querySelectorAll('.dc-btn[data-cat]'));
  const panels = Array.from(reply.querySelectorAll('.dc-cat[data-cat]'));
  buttons.forEach(btn => {
    btn.setAttribute('aria-pressed', 'false');
    btn.addEventListener('click', () => {
      const cat = btn.dataset.cat;
      buttons.forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
      panels.forEach(p => { p.hidden = p.dataset.cat !== cat; });
      reply.hidden = false;
    });
  });
}

function initStatusPill() {
  const host = document.getElementById('status-pill');
  if (!host) return;
  Live.subscribe(live => {
    const s = live.state();
    host.className = 'status-pill rise';
    host.replaceChildren(el('span', { class: 'dot ' + s }), document.createTextNode(OVERALL_TEXT[s]));
    host.style.display = 'inline-flex';
  });
}

function initLiveNumbers() {
  const nodes = document.querySelectorAll('[data-live]');
  if (!nodes.length) return;
  Live.subscribe(live => {
    nodes.forEach(n => {
      const key = n.dataset.live;
      if (live.stats && typeof live.stats[key] === 'number') animateNumber(n, live.stats[key]);
    });
  });
}

async function initCompare() {
  const root = document.getElementById('cmp-root');
  if (!root) return;
  let data;
  try { data = await loadJSON('compare.json'); }
  catch (e) { root.replaceChildren(el('p', { class: 'empty', text: 'The comparison could not be loaded right now. Try again in a minute.' })); return; }

  const bots = data.bots || [];
  const rows = data.rows || [];
  const table = el('table', { class: 'cmp-table' });
  const headRow = el('tr', {}, [el('th', { class: 'cmp-corner' })]);
  bots.forEach(b => {
    const logo = el('div', { class: 'cmp-logo' });
    if (b.logo) logo.appendChild(el('img', { src: ROOT + 'Assets/Logo/' + b.logo, alt: '' }));
    else logo.textContent = (b.name || '?').charAt(0);
    headRow.appendChild(el('th', { class: 'cmp-col-head' + (b.highlight ? ' win' : ''), scope: 'col' }, [
      el('span', { class: 'cmp-col-name', text: b.name }),
      el('div', { class: 'cmp-col-body' }, [
        logo,
        el('span', { class: 'cmp-badge' }, [el('span', { class: 'tick', text: '✓' }), b.badge || ''])
      ])
    ]));
  });
  table.appendChild(el('thead', {}, [headRow]));

  const body = el('tbody');
  rows.forEach(r => {
    const tr = el('tr', {}, [el('th', { class: 'cmp-row-label', scope: 'row' }, [el('span', { text: r.icon || '•' }), r.label || ''])]);
    bots.forEach(b => {
      const c = (r.cells || {})[b.id] || {};
      const cell = el('td', { class: 'cmp-cell' + (b.highlight ? ' win' : '') + (c.tone ? ' ' + c.tone : '') });
      cell.appendChild(el('span', { class: 'val', text: (c.shield ? '🛡 ' : '') + (c.text || '') }));
      if (typeof c.dots === 'number') {
        const dots = el('span', { class: 'cmp-dots', 'aria-label': c.dots + ' out of 5' });
        for (let i = 1; i <= 5; i++) dots.appendChild(el('i', { class: i <= c.dots ? 'on' : '' }));
        cell.appendChild(dots);
      }
      tr.appendChild(cell);
    });
    body.appendChild(tr);
  });
  table.appendChild(body);

  root.replaceChildren(el('div', { class: 'cmp-scroll' }, [table]));
  if (data.verdict) root.appendChild(el('div', { class: 'callout cmp-verdict' }, [el('strong', { text: 'The verdict. ' }), data.verdict]));
  if (data.note) root.appendChild(el('p', { class: 'cmp-note', text: data.note }));
  reveal(root);
}

function renderIncident(i) {
  const live = i.status !== 'resolved';
  const box = el('div', { class: 'incident ' + (live ? 'live' : 'done') });
  box.appendChild(el('div', { class: 'incident-head' }, [
    el('h3', { text: i.title || 'Incident' }),
    el('span', { class: 'tag ' + (i.status || ''), text: i.status || 'update' })
  ]));
  if (i.date) box.appendChild(el('div', { class: 'date', text: fmtDate(i.date) }));
  if (i.message) box.appendChild(el('p', { text: i.message }));
  if (Array.isArray(i.updates) && i.updates.length) {
    const u = el('div', { class: 'updates' });
    i.updates.forEach(x => u.appendChild(el('div', {}, [
      el('div', { class: 'u-date', text: fmtDate(x.date, true) }),
      el('div', { class: 'u-text', text: x.text || '' })
    ])));
    box.appendChild(u);
  }
  return box;
}

const UPTIME_FROM = '2026-12-28';
const UPTIME_MIN_DOWN = 3;

function uptimeDays(list) {
  const days = {};
  (Array.isArray(list) ? list : []).forEach(d => {
    if (!d || !d.date) return;
    if (!d.tracked || d.date < UPTIME_FROM) days[d.date] = { date: d.date, tracked: false };
    else days[d.date] = Object.assign({}, d, { down: d.down >= UPTIME_MIN_DOWN ? d.down : 0 });
  });
  return days;
}

function uptimePercent(days) {
  const recent = Object.keys(days).sort().slice(-30).map(k => days[k]).filter(d => d.tracked);
  const expected = recent.reduce((n, d) => n + d.expected, 0);
  if (expected <= 0) return null;
  return Math.floor((1 - recent.reduce((n, d) => n + d.down, 0) / expected) * 10000) / 100;
}

function dayLevel(d) {
  if (!d || !d.tracked) return 'none';
  if (d.down <= 0) return 'green';
  if (d.down <= 30) return 'yellow';
  if (d.down <= 240) return 'orange';
  return 'red';
}

const LEVEL_TEXT = {
  green: 'Online all day',
  yellow: 'Down for 3 to 30 minutes',
  orange: 'Down for 30 minutes to 4 hours',
  red: 'Down for more than 4 hours',
  none: 'Not tracked yet'
};

function utcKey(y, m, d) {
  return y + '-' + String(m + 1).padStart(2, '0') + '-' + String(d).padStart(2, '0');
}

async function initStatus() {
  const root = document.getElementById('status-root');
  if (!root) return;
  const head = document.getElementById('status-headline');
  const dot = document.getElementById('status-dot');
  const meta = document.getElementById('status-meta');
  const comps = el('div', { class: 'components' });
  const calHost = document.getElementById('status-calendar');
  const incHost = document.getElementById('status-incidents');
  root.replaceChildren(comps);
  comps.appendChild(skeleton(1));

  let incidents = [];
  try { incidents = ((await loadJSON('status.json')).incidents || []).filter(Boolean); } catch (e) {}
  const notes = {};
  incidents.forEach(i => {
    const key = String(i.date || '').slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(key)) (notes[key] = notes[key] || []).push(i);
  });

  const active = incidents.filter(isIncidentActive);
  if (incHost) {
    incHost.replaceChildren();
    if (active.length) active.forEach(i => incHost.appendChild(renderIncident(i)));
    else incHost.appendChild(el('div', { class: 'incident done' }, [el('div', { class: 'incident-head' }, [el('h3', { text: 'Nothing going on' }), el('span', { class: 'tag resolved', text: 'all clear' })]), el('p', { text: 'There are no open incidents right now.' })]));
  }

  let days = {};
  let calendar = null;

  function component(name, state, note) {
    return el('div', { class: 'component' }, [
      el('div', { class: 'top' }, [
        el('div', { class: 'name', text: name }),
        el('span', { class: 'state ' + state }, [el('span', { class: 'dot ' + state }), STATE_LABEL[state]])
      ]),
      el('div', { class: 'note', text: note })
    ]);
  }

  function paint(data, error) {
    const botState = error ? 'outage' : (data.online ? 'operational' : 'degraded');
    const extra = active.map(i => i.status === 'maintenance' ? 'maintenance' : 'degraded');
    const overall = worst([botState].concat(extra));
    if (head) head.textContent = OVERALL_TEXT[overall];
    if (dot) dot.className = 'dot ' + overall;

    comps.replaceChildren(
      component('Discord bot', botState, error ? 'Not responding. The team is notified when Nexus goes quiet.' : (data.online ? 'Online and responding' + (data.latency_ms ? ' in ' + data.latency_ms + ' ms' : '') : 'Reconnecting to Discord')),
      component('Dashboard', error ? 'outage' : 'operational', error ? 'Could not be reached' : 'Reachable, logins and settings work')
    );
    reveal(comps);

    if (meta) {
      meta.replaceChildren();
      if (!error) {
        const since = Math.max(Number(data.online_since) || 0, Date.parse(UPTIME_FROM + 'T00:00:00Z') / 1000);
        if (data.online) meta.appendChild(el('span', { text: 'ONLINE FOR ' + fmtUptime((data.now - since) * 1000).toUpperCase() }));
        const pct = uptimePercent(days);
        if (pct !== null) meta.appendChild(el('span', { text: pct + '% UPTIME, LAST 30 DAYS' }));
      } else {
        meta.appendChild(el('span', { text: 'CAN\'T REACH NEXUS' }));
      }
      meta.appendChild(el('span', { class: 'live-tag' + (error ? ' off' : ''), text: '' }, [el('i'), error ? 'OFFLINE' : 'LIVE']));
    }
  }

  async function load() {
    try {
      const data = await loadAPI('/public/status');
      days = uptimeDays(data.days);
      paint(data, null);
      if (calendar) calendar.update(days, false); else calendar = buildCalendar(calHost, days, notes, false);
    } catch (e) {
      paint(null, e);
      if (calendar) calendar.update(days, true); else calendar = buildCalendar(calHost, days, notes, true);
    }
  }
  await load();
  setInterval(() => { if (!document.hidden) load(); }, 60000);
}

function buildCalendar(host, days, notes, offline) {
  if (!host) return null;
  let now = new Date();
  let todayKey = utcKey(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  let view = { y: now.getUTCFullYear(), m: now.getUTCMonth() };
  let selected = todayKey;

  function earliestMonth() {
    const keys = Object.keys(days).filter(k => days[k].tracked).concat(Object.keys(notes)).sort();
    if (!keys.length) return { y: view.y, m: view.m };
    const [y, m] = keys[0].split('-').map(Number);
    return { y, m: m - 1 };
  }

  const title = el('h3', { class: 'cal-title' });
  const prev = el('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Previous month' }, [svgIcon('left')]);
  const next = el('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Next month' }, [svgIcon('right')]);
  const grid = el('div', { class: 'cal-grid', role: 'grid' });
  const detail = el('div', { class: 'cal-detail', 'aria-live': 'polite' });
  const warn = el('div', { class: 'callout warn', hidden: '' }, [el('strong', { text: 'Uptime history is unavailable. ' }), 'Nexus could not be reached, so only the notes the team wrote are shown.']);
  const legend = el('div', { class: 'cal-legend' });
  ['green', 'yellow', 'orange', 'red', 'none'].forEach(l => legend.appendChild(el('span', {}, [el('i', { class: 'lvl-' + l }), LEVEL_TEXT[l]])));

  host.replaceChildren(el('div', { class: 'cal-wrap' }, [
    el('div', { class: 'cal-main' }, [
      el('div', { class: 'cal-head' }, [prev, title, next]),
      el('div', { class: 'cal-week' }, ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => el('span', { text: d }))),
      grid,
      legend
    ]),
    detail
  ]));
  host.prepend(warn);

  function showDetail(key) {
    selected = key;
    grid.querySelectorAll('.cal-day').forEach(b => b.classList.toggle('sel', b.dataset.key === key));
    const d = days[key];
    const lvl = dayLevel(d);
    const [y, m, dd] = key.split('-').map(Number);
    const date = new Date(Date.UTC(y, m - 1, dd));
    detail.replaceChildren(
      el('div', { class: 'cal-detail-date', text: date.toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' }) + (key === todayKey ? ' (today)' : '') }),
      el('div', { class: 'cal-detail-state' }, [el('i', { class: 'lvl-' + lvl }), el('b', { text: lvl === 'green' ? (key === todayKey ? 'Online all day so far' : 'Online all day') : lvl === 'none' ? 'Not tracked' : 'Down for about ' + fmtMinutes(d.down) })])
    );
    if (lvl === 'none') detail.appendChild(el('p', { class: 'hint', text: offline ? 'Nexus could not be reached, so this day\'s uptime can\'t be shown right now.' : 'Uptime tracking had not started yet on this day.' }));
    const list = notes[key] || [];
    if (list.length) list.forEach(i => detail.appendChild(renderIncident(i)));
    else if (lvl !== 'green' && lvl !== 'none') detail.appendChild(el('p', { class: 'hint', text: 'No explanation has been written for this day yet.' }));
    else detail.appendChild(el('p', { class: 'hint', text: 'Nothing was reported on this day.' }));
  }

  function render() {
    const first = earliestMonth();
    const cur = { y: now.getUTCFullYear(), m: now.getUTCMonth() };
    prev.disabled = view.y * 12 + view.m <= first.y * 12 + first.m;
    next.disabled = view.y * 12 + view.m >= cur.y * 12 + cur.m;
    title.textContent = new Date(Date.UTC(view.y, view.m, 1)).toLocaleDateString(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' });
    grid.replaceChildren();
    const lead = (new Date(Date.UTC(view.y, view.m, 1)).getUTCDay() + 6) % 7;
    for (let i = 0; i < lead; i++) grid.appendChild(el('span', { class: 'cal-blank' }));
    const count = new Date(Date.UTC(view.y, view.m + 1, 0)).getUTCDate();
    for (let d = 1; d <= count; d++) {
      const key = utcKey(view.y, view.m, d);
      const future = key > todayKey;
      const lvl = future ? 'future' : dayLevel(days[key]);
      const b = el('button', { type: 'button', class: 'cal-day lvl-' + lvl + (key === todayKey ? ' today' : '') + (key === selected ? ' sel' : ''), 'data-key': key, style: '--i:' + (lead + d) }, [el('span', { text: String(d) })]);
      if (notes[key]) b.appendChild(el('i', { class: 'cal-note', 'aria-hidden': 'true' }));
      b.setAttribute('aria-label', key + ': ' + (future ? 'upcoming' : LEVEL_TEXT[lvl]) + (notes[key] ? ', has a note' : ''));
      if (future) b.disabled = true;
      else b.addEventListener('click', () => showDetail(key));
      grid.appendChild(b);
    }
  }

  prev.addEventListener('click', () => { view.m--; if (view.m < 0) { view.m = 11; view.y--; } render(); });
  next.addEventListener('click', () => { view.m++; if (view.m > 11) { view.m = 0; view.y++; } render(); });

  render();
  showDetail(selected);
  warn.hidden = !offline;
  return {
    update(newDays, isOffline) {
      days = newDays;
      offline = isOffline;
      now = new Date();
      const key = utcKey(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
      if (key !== todayKey) {
        if (selected === todayKey) { selected = key; view = { y: now.getUTCFullYear(), m: now.getUTCMonth() }; }
        todayKey = key;
      }
      warn.hidden = !offline;
      render();
      showDetail(selected);
    }
  };
}

function slugify(text) {
  return String(text).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

function initDocs() {
  const root = document.getElementById('doc-root');
  const side = document.querySelector('.docs-side');
  if (!root || !side) return;

  const pages = Array.from(root.querySelectorAll('.doc-page'));
  const links = Array.from(side.querySelectorAll('a[data-doc]'));
  const order = links.map(a => a.dataset.doc);
  const byId = {};
  pages.forEach(p => { byId[p.dataset.doc] = p; });

  const LEGACY = {
    'g-moderation': 'moderation', 'g-automod': 'automod', 'g-logging': 'logging', 'g-tickets': 'tickets',
    'g-roles': 'roles', 'g-stats': 'stats', 'durations': 'time-formats', 'permissions': 'command-access',
    'getting-started': 'getting-started', 'troubleshooting': 'troubleshooting'
  };

  const titleOf = slug => (links.find(a => a.dataset.doc === slug) || {}).textContent.trim();
  const groupOfDoc = slug => { const a = links.find(x => x.dataset.doc === slug); const g = a && a.closest('.docs-group'); return g ? g.dataset.group : ''; };
  const shell = root.closest('.docs-shell');
  const rail = el('aside', { class: 'docs-rail', 'aria-label': 'On this page' });
  if (shell) shell.appendChild(rail);

  pages.forEach(page => {
    const slug = page.dataset.doc;
    page.querySelectorAll('h2, h3').forEach(h => { if (!h.id) h.id = slug + '-' + slugify(h.textContent); });
    const crumb = page.querySelector('.doc-crumb');
    if (crumb) crumb.replaceChildren(el('a', { href: '#/overview', text: 'Docs' }), el('span', { class: 'sep', text: '/' }), el('span', { text: groupOfDoc(slug) || crumb.textContent }), el('span', { class: 'sep', text: '/' }), el('b', { text: titleOf(slug) || page.dataset.title }));
    const i = order.indexOf(slug);
    const pager = el('div', { class: 'pager' });
    if (i > 0) pager.appendChild(el('a', { class: 'prev', href: '#/' + order[i - 1] }, [el('small', { text: '← Previous' }), el('b', { text: titleOf(order[i - 1]) })]));
    if (i >= 0 && i < order.length - 1) pager.appendChild(el('a', { class: 'next', href: '#/' + order[i + 1] }, [el('small', { text: 'Next →' }), el('b', { text: titleOf(order[i + 1]) })]));
    page.appendChild(el('div', { class: 'doc-help' }, [
      el('div', {}, [el('b', { text: 'Still need help?' }), el('span', { text: 'Ask in the support server and we\'ll get you sorted.' })]),
      el('a', { class: 'btn btn-outline', href: NEXUS.support, target: '_blank', rel: 'noopener', text: 'Support server' })
    ]));
    if (pager.children.length) page.appendChild(pager);
  });

  side.querySelectorAll('.docs-group-head').forEach(h => h.addEventListener('click', () => {
    const g = h.closest('.docs-group');
    const closed = g.classList.toggle('closed');
    h.setAttribute('aria-expanded', closed ? 'false' : 'true');
  }));

  let spy = null;
  function fillRail(slug) {
    rail.replaceChildren();
    if (spy) { spy.disconnect(); spy = null; }
    const hs = Array.from(byId[slug].querySelectorAll('h2'));
    if (hs.length < 2) { rail.classList.add('empty'); return; }
    rail.classList.remove('empty');
    rail.appendChild(el('h6', { text: 'On this page' }));
    const map = new Map();
    hs.forEach(h => {
      const a = el('a', { href: '#/' + slug + '/' + h.id.slice(slug.length + 1), text: h.textContent });
      map.set(h, a);
      rail.appendChild(a);
    });
    if ('IntersectionObserver' in window) {
      spy = new IntersectionObserver(entries => {
        entries.forEach(en => {
          if (en.isIntersecting) {
            rail.querySelectorAll('a').forEach(x => x.classList.remove('on'));
            const a = map.get(en.target);
            if (a) a.classList.add('on');
          }
        });
      }, { rootMargin: '-90px 0px -70% 0px' });
      hs.forEach(h => spy.observe(h));
    }
  }

  side.classList.add('collapsible');
  const menuBtn = document.getElementById('doc-menu');
  if (menuBtn) {
    menuBtn.addEventListener('click', () => {
      const open = side.classList.toggle('open');
      menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
  }

  const search = document.getElementById('doc-search');
  const noMatch = document.getElementById('doc-nomatch');
  const index = {};
  pages.forEach(p => { index[p.dataset.doc] = (p.dataset.title + ' ' + (p.dataset.keywords || '') + ' ' + p.textContent).toLowerCase(); });
  if (search) {
    search.addEventListener('input', () => {
      const terms = search.value.toLowerCase().split(/\s+/).filter(Boolean);
      let shown = 0;
      links.forEach(a => {
        const ok = !terms.length || terms.every(t => index[a.dataset.doc].includes(t));
        a.classList.toggle('hidden', !ok);
        if (ok) shown++;
      });
      side.querySelectorAll('.docs-group').forEach(g => {
        const any = Array.from(g.querySelectorAll('a[data-doc]')).some(a => !a.classList.contains('hidden'));
        g.classList.toggle('hidden', terms.length > 0 && !any);
        g.classList.toggle('searching', terms.length > 0);
      });
      if (noMatch) noMatch.hidden = !terms.length || shown > 0;
    });
    document.addEventListener('keydown', e => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = document.activeElement;
      if (t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable)) return;
      e.preventDefault();
      search.focus();
    });
  }

  async function include(page) {
    const host = page.querySelector('[data-include]');
    if (!host || host.dataset.loaded) return;
    host.dataset.loaded = '1';
    try {
      const res = await fetch(host.dataset.include, { cache: 'no-cache' });
      const doc = new DOMParser().parseFromString(await res.text(), 'text/html');
      const main = doc.querySelector('main');
      if (!main) throw new Error('missing');
      main.querySelectorAll('script').forEach(s => s.remove());
      const slug = page.dataset.doc;
      main.querySelectorAll('[id]').forEach(n => { n.id = slug + '-' + n.id; });
      main.querySelectorAll('a[href^="#"]').forEach(a => { a.setAttribute('href', '#/' + slug + '/' + a.getAttribute('href').slice(1)); });
      host.replaceChildren(...Array.from(main.childNodes).map(n => document.importNode(n, true)));
      host.classList.add('prose');
      index[slug] += ' ' + host.textContent.toLowerCase();
      reveal(host);
    } catch (e) {
      host.replaceChildren(el('p', {}, ['This could not be loaded. Open the ', el('a', { class: 'inline', href: host.dataset.include, text: 'full page' }), ' instead.']));
    }
  }

  function show(slug, anchor) {
    if (!byId[slug]) slug = 'overview';
    include(byId[slug]);
    pages.forEach(p => p.classList.toggle('active', p.dataset.doc === slug));
    links.forEach(a => a.classList.toggle('active', a.dataset.doc === slug));
    const activeLink = links.find(a => a.dataset.doc === slug);
    const activeGroup = activeLink && activeLink.closest('.docs-group');
    if (activeGroup && activeGroup.classList.contains('closed')) { activeGroup.classList.remove('closed'); activeGroup.querySelector('.docs-group-head').setAttribute('aria-expanded', 'true'); }
    fillRail(slug);
    if (activeLink && side.scrollHeight > side.clientHeight) {
      side.scrollTo({ top: Math.max(0, activeLink.offsetTop - side.clientHeight / 2), behavior: REDUCED ? 'auto' : 'smooth' });
    }
    document.title = (slug === 'overview' ? 'Nexus Docs' : byId[slug].dataset.title + ' - Nexus Docs');
    side.classList.remove('open');
    if (menuBtn) {
      menuBtn.setAttribute('aria-expanded', 'false');
      const label = menuBtn.querySelector('span');
      if (label) label.textContent = byId[slug].dataset.title;
    }
    if (anchor) {
      const target = document.getElementById(slug + '-' + anchor);
      if (target) { target.scrollIntoView(); return; }
    }
    window.scrollTo(0, 0);
  }

  function route() {
    const raw = safeDecode(location.hash.replace(/^#\/?/, ''));
    const parts = raw.split('/');
    const first = parts[0];
    if (first === 'privacy') { location.replace(siteHref('privacy.html')); return; }
    show(LEGACY[first] || first || 'overview', parts.slice(1).join('/'));
  }
  window.addEventListener('hashchange', route);
  route();
}

function changelogCard(entry) {
  const card = el('div', { class: 'tl-card' });
  card.appendChild(el('div', { class: 'incident-head' }, [
    el('h3', { text: entry.title || 'Update' }),
    el('span', { class: 'tag', text: entry.type || 'update' })
  ]));
  const lines = String(entry.text || '').split('\n').map(l => l.trim()).filter(Boolean);
  const bullets = lines.filter(l => l.startsWith('- '));
  if (lines.length && bullets.length === lines.length) {
    const ul = el('ul', {});
    bullets.forEach(l => ul.appendChild(el('li', { text: l.slice(2) })));
    card.appendChild(ul);
  } else {
    lines.forEach(l => card.appendChild(el('p', { text: l.replace(/^- /, '') })));
  }
  return el('div', { class: 'tl-item' }, [el('div', { class: 'tl-date', text: fmtDate(entry.date) }), card]);
}

async function initChangelog() {
  const root = document.getElementById('changelog-root');
  if (!root) return;
  const limit = Number(root.dataset.limit) || 0;
  root.replaceChildren(skeleton(3));
  let entries;
  try { entries = await loadJSON('changelog.json'); }
  catch (e) { root.replaceChildren(el('p', { class: 'empty', text: 'The changelog could not be loaded right now. Try again in a minute.' })); return; }

  root.replaceChildren();
  if (!Array.isArray(entries) || !entries.length) {
    root.appendChild(el('p', { class: 'empty', text: 'Nothing here yet.' }));
    return;
  }
  const stamp = e => { const t = new Date(String(e.date || '') + (/^\d{4}-\d{2}-\d{2}$/.test(e.date) ? 'T00:00:00' : '')).getTime(); return isNaN(t) ? 0 : t; };
  const sorted = entries.slice().sort((a, b) => stamp(b) - stamp(a));
  const cutoff = Date.now() - 90 * 86400000;
  const recent = sorted.filter(e => stamp(e) >= cutoff);
  const older = sorted.filter(e => stamp(e) < cutoff);
  const line = el('div', { class: 'timeline' });
  (limit ? recent.slice(0, limit) : recent).forEach(e => line.appendChild(changelogCard(e)));
  if (line.children.length) root.appendChild(line);
  else root.appendChild(el('p', { class: 'empty', text: 'No updates in the last 90 days.' }));
  if (!limit && older.length) {
    const more = el('button', { class: 'btn btn-outline tl-more', type: 'button', text: 'View older updates' });
    more.addEventListener('click', () => {
      const olderLine = el('div', { class: 'timeline' });
      older.forEach(e => olderLine.appendChild(changelogCard(e)));
      more.replaceWith(olderLine);
      reveal(olderLine);
    });
    root.appendChild(more);
  }
  reveal(root);
}

const safeUrl = u => /^https:\/\/[^\s"'<>]+$/i.test(String(u || '')) ? String(u) : '';

async function initTools() {
  const root = document.getElementById('tools-root');
  if (!root) return;
  root.replaceChildren(skeleton(3));
  let data;
  try { data = await loadJSON('tools.json'); }
  catch (e) { root.replaceChildren(el('p', { class: 'empty', text: 'The tools list could not be loaded right now. Try again in a minute.' })); return; }

  const groups = [
    { title: 'Tools', intro: 'The programs and services Nexus runs on.', items: data && data.tools },
    { title: 'Libraries', intro: 'The code Nexus uses to do its work.', items: data && data.libraries }
  ];
  root.replaceChildren();
  groups.forEach(group => {
    const items = Array.isArray(group.items) ? group.items : [];
    if (!items.length) return;
    const section = el('section', { class: 'tool-group' });
    section.appendChild(el('h2', { class: 'faq-group', text: group.title }));
    section.appendChild(el('p', { class: 'tool-intro', text: group.intro }));
    const grid = el('div', { class: 'tool-grid' });
    items.forEach(item => {
      const card = el('div', { class: 'tool-card reveal-me' });
      const head = el('div', { class: 'tool-head' }, [el('h3', { text: item.name || 'Untitled' })]);
      const url = safeUrl(item.link);
      if (url) head.appendChild(el('a', { class: 'tool-link', href: url, target: '_blank', rel: 'noopener noreferrer', 'aria-label': 'Open ' + (item.name || 'link'), text: 'Open ↗' }));
      card.appendChild(head);
      if (item.what) card.appendChild(el('p', { class: 'tool-what', text: item.what }));
      if (item.why) card.appendChild(el('p', { class: 'tool-why' }, [el('b', { text: 'Why Nexus uses it: ' }), item.why]));
      grid.appendChild(card);
    });
    section.appendChild(grid);
    root.appendChild(section);
  });
  if (!root.children.length) root.appendChild(el('p', { class: 'empty', text: 'Nothing here yet.' }));
  reveal(root);
}

async function initFaq() {
  const root = document.getElementById('faq-root');
  if (!root) return;
  root.replaceChildren(skeleton(4));
  let groups;
  try { groups = await loadJSON('faq.json'); }
  catch (e) { root.replaceChildren(el('p', { class: 'empty', text: 'The FAQ could not be loaded right now. Try again in a minute.' })); return; }

  root.replaceChildren();
  (Array.isArray(groups) ? groups : []).forEach(group => {
    if (group.title && !(root.dataset.heading && groups.length === 1)) root.appendChild(el(root.dataset.heading || 'h2', { class: 'faq-group', text: group.title }));
    (group.items || []).forEach(item => {
      root.appendChild(el('details', { class: 'faq' }, [
        el('summary', { text: item.q || '' }),
        el('div', { class: 'a' }, [el('p', { text: item.a || '' })])
      ]));
    });
  });
  if (!root.children.length) root.appendChild(el('p', { class: 'empty', text: 'No questions yet.' }));
  reveal(root);
}

function initFilter() {
  document.querySelectorAll('[data-filter-for]').forEach(input => {
    const scope = document.getElementById(input.dataset.filterFor);
    if (!scope) return;
    const none = el('p', { class: 'empty', text: 'Nothing matches that. Try other words, or ask in the support server.', hidden: '' });
    scope.appendChild(none);
    input.addEventListener('input', () => {
      const terms = input.value.toLowerCase().split(/\s+/).filter(Boolean);
      let shown = 0;
      scope.querySelectorAll('details.faq').forEach(d => {
        const ok = !terms.length || terms.every(t => d.textContent.toLowerCase().includes(t));
        d.hidden = !ok;
        if (ok) shown++;
      });
      scope.querySelectorAll('.faq-group').forEach(h => {
        let n = h.nextElementSibling, any = false;
        while (n && !n.classList.contains('faq-group')) { if (n.matches('details.faq') && !n.hidden) any = true; n = n.nextElementSibling; }
        h.hidden = !any;
      });
      none.hidden = shown > 0;
    });
  });
}

function initials(name) {
  const parts = String(name || '?').trim().split(/\s+/).slice(0, 2);
  return parts.map(p => p.charAt(0).toUpperCase()).join('') || '?';
}

const TEAM_GROUPS = [
  { key: 'staff', label: 'Staff', icon: '🛡️' },
  { key: 'helpers', label: 'Helpers', icon: '🤝' },
  { key: 'ambassadors', label: 'Ambassadors', icon: '📣' },
  { key: 'testers', label: 'Testers', icon: '🧪' }
];

function teamGroups(data) {
  const out = {};
  TEAM_GROUPS.forEach(g => {
    const v = data && data[g.key];
    out[g.key] = Array.isArray(v) ? v : (v && Array.isArray(v.sections) ? v.sections : []);
  });
  if (data && Array.isArray(data.sections) && !out.staff.length) out.staff = data.sections;
  return out;
}

function segmented(items, current, onPick, opts) {
  const box = el('div', { class: 'tabs' + (opts && opts.cls ? ' ' + opts.cls : ''), role: 'tablist', 'aria-label': opts && opts.label || '' });
  const ind = el('span', { class: 'tab-ind', 'aria-hidden': 'true' });
  box.appendChild(ind);
  const buttons = items.map(it => {
    const b = el('button', { type: 'button', role: 'tab', 'aria-selected': it.key === current ? 'true' : 'false', class: it.key === current ? 'on' : '' },
      it.icon ? [el('span', { class: 'seg-ico', 'aria-hidden': 'true', text: it.icon }), it.label] : [it.label]);
    b.addEventListener('click', () => pick(it.key));
    box.appendChild(b);
    return b;
  });
  const place = () => {
    const b = buttons.find(x => x.classList.contains('on'));
    if (!b) return;
    ind.style.width = b.offsetWidth + 'px';
    ind.style.transform = 'translateX(' + (b.offsetLeft - 5) + 'px)';
    if (box.scrollWidth > box.clientWidth) box.scrollLeft = Math.max(0, b.offsetLeft - (box.clientWidth - b.offsetWidth) / 2);
  };
  function pick(key) {
    buttons.forEach((b, i) => { const on = items[i].key === key; b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); });
    place();
    onPick(key);
  }
  requestAnimationFrame(place);
  window.addEventListener('resize', place);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(place);
  return box;
}

async function initTeam() {
  const root = document.getElementById('team-root');
  if (!root) return;
  root.replaceChildren(skeleton(2));
  const [cur, old] = await Promise.all([
    loadJSON('staff.json').then(teamGroups).catch(() => null),
    loadJSON('retired.json').then(teamGroups).catch(() => null)
  ]);
  const files = { current: cur, former: old };
  const params = new URLSearchParams(location.hash.slice(1));
  const st = {
    group: TEAM_GROUPS.some(g => g.key === params.get('group')) ? params.get('group') : 'staff',
    era: params.get('era') === 'former' || location.hash === '#retired' ? 'former' : 'current'
  };
  const body = el('div', { class: 'team-body' });
  const note = el('p', { class: 'team-note' });

  function draw() {
    try { history.replaceState(null, '', '#group=' + st.group + '&era=' + st.era); } catch (e) {}
    const data = files[st.era];
    const label = TEAM_GROUPS.find(g => g.key === st.group).label;
    note.textContent = st.era === 'former' ? 'Thank you to everyone who helped build and look after Nexus.' : '';
    note.hidden = st.era !== 'former';
    const view = el('div', { class: 'team-view' });
    if (!data) view.appendChild(el('p', { class: 'empty', text: 'This list could not be loaded right now. Try again in a minute.' }));
    else {
      const sections = data[st.group] || [];
      const people = sections.reduce((n, s) => n + ((s && s.members) || []).length, 0);
      if (!people) view.appendChild(el('p', { class: 'staff-empty team-empty', text: st.era === 'former' ? 'No former ' + label.toLowerCase() + ' yet.' : 'No ' + label.toLowerCase() + ' right now.' }));
      else renderStaffSections(view, sections);
    }
    body.replaceChildren(view);
    reveal(view);
  }

  const controls = el('div', { class: 'team-controls' }, [
    segmented(TEAM_GROUPS, st.group, k => { st.group = k; draw(); }, { label: 'Team', cls: 'team-groups' }),
    segmented([{ key: 'current', label: 'Current' }, { key: 'former', label: 'Former' }], st.era, k => { st.era = k; draw(); }, { label: 'Current or former', cls: 'team-era' })
  ]);
  root.replaceChildren(controls, note, body);
  draw();
}

function renderStaffSections(root, sections) {
  (sections || []).forEach(sec => {
    const members = sec.members || [];
    const s = el('section', { class: 'staff-section', id: sec.id ? 'team-' + sec.id : '' });
    s.appendChild(el('h2', {}, [sec.title || 'Team', el('span', { class: 'count', text: String(members.length) })]));
    if (!members.length) {
      s.appendChild(el('p', { class: 'staff-empty', text: 'Nobody here yet.' }));
    } else {
      const grid = el('div', { class: 'staff-grid' });
      members.forEach(m => {
        const color = safeColor(m.color);
        const card = el('div', { class: 'member', style: '--rc:' + color });
        const avatarSrc = m.avatar && !/^https?:/.test(m.avatar) ? ROOT + 'Assets/Avatars/' + m.avatar : m.avatar;
        const name = m.displayName || m.username || 'Unknown';
        let av;
        if (m.avatar) {
          av = el('img', { class: 'avatar', src: avatarSrc, alt: '', loading: 'lazy' });
          av.addEventListener('error', () => {
            const fb = el('div', { class: 'avatar', style: 'background:' + color, text: initials(name) });
            av.replaceWith(fb);
          });
        } else {
          av = el('div', { class: 'avatar', style: 'background:' + color, text: initials(name) });
        }
        const who = el('div', { class: 'who' }, [
          el('div', { class: 'dn', text: name }),
          m.username ? el('div', { class: 'un', text: '@' + String(m.username).replace(/^@/, '') }) : '',
          m.rank ? el('span', { class: 'rank', text: m.rank }) : ''
        ].filter(Boolean));
        card.appendChild(av); card.appendChild(who);
        grid.appendChild(card);
      });
      s.appendChild(grid);
    }
    root.appendChild(s);
  });
}

async function renderStaff(root) {
  root.replaceChildren(skeleton(2));
  let data;
  try { data = await loadJSON(root.dataset.staff || 'staff.json'); }
  catch (e) { root.replaceChildren(el('p', { class: 'empty', text: 'The staff list could not be loaded right now. Try again in a minute.' })); return; }
  root.replaceChildren();
  renderStaffSections(root, teamGroups(data).staff);
  reveal(root);
}

function initStaff() {
  document.querySelectorAll('[data-staff]').forEach(root => {
    if (!root.closest('[hidden]')) renderStaff(root);
    else root._lazy = true;
  });
}

function initTabs() {
  document.querySelectorAll('.tabs').forEach(tabs => {
    const buttons = Array.from(tabs.querySelectorAll('button[data-tab]'));
    const ind = el('span', { class: 'tab-ind', 'aria-hidden': 'true' });
    tabs.prepend(ind);
    const place = b => { ind.style.width = b.offsetWidth + 'px'; ind.style.transform = 'translateX(' + (b.offsetLeft - 5) + 'px)'; };
    const select = b => {
      buttons.forEach(x => {
        const on = x === b;
        x.classList.toggle('on', on);
        x.setAttribute('aria-selected', on ? 'true' : 'false');
        const panel = document.getElementById(x.dataset.tab);
        if (panel) panel.hidden = !on;
      });
      place(b);
      const panel = document.getElementById(b.dataset.tab);
      if (panel) panel.querySelectorAll('[data-staff]').forEach(r => { if (r._lazy) { r._lazy = false; renderStaff(r); } });
    };
    buttons.forEach(b => b.addEventListener('click', () => select(b)));
    tabs._select = name => { const b = buttons.find(x => x.dataset.tab === name); if (b) select(b); };
    requestAnimationFrame(() => place(buttons.find(b => b.classList.contains('on')) || buttons[0]));
    window.addEventListener('resize', () => place(buttons.find(b => b.classList.contains('on')) || buttons[0]));
  });
  if (location.hash === '#retired') {
    const tabs = document.querySelector('.tabs');
    if (tabs && tabs._select) tabs._select('panel-retired');
  }
}

const PROJECT_STAGES = [
  { key: 'consideration', title: 'In Consideration', hint: 'Being weighed up. Nothing is promised yet.' },
  { key: 'planned', title: 'Planned', hint: 'Decided on and lined up for later.' },
  { key: 'development', title: 'In Development', hint: 'Being worked on right now.' },
  { key: 'launched', title: 'Launched', hint: 'Shipped and ready to use.' }
];
const PROJECT_ORDER = ['consideration', 'planned', 'development', 'launched'];

function projectTrack(stage) {
  const at = PROJECT_STAGES.findIndex(s => s.key === stage);
  const track = el('div', { class: 'pj-track', 'aria-hidden': 'true' });
  PROJECT_STAGES.forEach((s, i) => {
    if (i) track.appendChild(el('i', { class: 'pj-link' + (i <= at ? ' on' : '') }));
    track.appendChild(el('span', { class: 'pj-node' + (i < at ? ' done' : '') + (i === at ? ' now' : ''), title: s.title }));
  });
  return track;
}

async function initProjects() {
  const root = document.getElementById('projects-root');
  if (!root) return;
  root.replaceChildren(skeleton(3));
  let data;
  try { data = await loadJSON('projects.json'); }
  catch (e) { root.replaceChildren(el('p', { class: 'empty', text: 'Projects could not be loaded right now. Try again in a minute.' })); return; }
  const projects = (Array.isArray(data.projects) ? data.projects : []).filter(p => p && PROJECT_STAGES.some(s => s.key === p.status));
  const count = key => projects.filter(p => p.status === key).length;
  let filter = '';
  let query = '';

  const pipe = el('div', { class: 'pj-pipe', role: 'tablist', 'aria-label': 'Filter by stage' });
  const stageBtns = PROJECT_STAGES.map((s, i) => {
    const b = el('button', { type: 'button', class: 'pj-stage st-' + s.key, role: 'tab', 'aria-selected': 'false', style: '--i:' + i }, [
      el('span', { class: 'pj-step', text: String(i + 1).padStart(2, '0') }),
      el('b', { class: 'pj-num', text: String(count(s.key)) }),
      el('span', { class: 'pj-label', text: s.title }),
      el('small', { text: s.hint })
    ]);
    b.addEventListener('click', () => { filter = filter === s.key ? '' : s.key; draw(); });
    pipe.appendChild(b);
    return b;
  });

  const total = projects.length || 1;
  const bar = el('div', { class: 'pj-bar', 'aria-hidden': 'true' }, PROJECT_STAGES.map(s => {
    const seg = el('span', { class: 'st-' + s.key });
    seg.style.flexGrow = String(count(s.key) / total);
    return seg;
  }));

  const search = el('input', { type: 'search', class: 'pj-search', placeholder: 'Search projects', 'aria-label': 'Search projects' });
  search.addEventListener('input', () => { query = search.value.trim().toLowerCase(); draw(); });
  const clear = el('button', { type: 'button', class: 'pj-clear', text: 'Show everything' });
  clear.addEventListener('click', () => { filter = ''; query = ''; search.value = ''; draw(); });
  const tools = el('div', { class: 'pj-tools' }, [clear, search]);
  const list = el('div', { class: 'pj-list' });

  const row = p => {
    const main = el('div', { class: 'pj-main' }, [el('h3', { text: String(p.name || 'Untitled') })]);
    if (p.description) main.appendChild(el('p', { text: String(p.description) }));
    const tags = (Array.isArray(p.tags) ? p.tags : []).slice(0, 4);
    if (tags.length) main.appendChild(el('div', { class: 'pj-tags' }, tags.map(t => el('span', { text: String(t) }))));
    const side = el('div', { class: 'pj-side' }, [projectTrack(p.status)]);
    if (p.date) side.appendChild(el('time', { datetime: String(p.date), text: fmtDate(String(p.date)) }));
    return el('article', { class: 'pj-row reveal-me st-' + p.status }, [main, side]);
  };

  const draw = () => {
    stageBtns.forEach((b, i) => {
      const on = filter === PROJECT_STAGES[i].key;
      b.classList.toggle('on', on);
      b.classList.toggle('dim', !!filter && !on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    const words = query.split(/\s+/).filter(Boolean);
    const hits = projects.filter(p => (!filter || p.status === filter) && words.every(w => (String(p.name || '') + ' ' + String(p.description || '') + ' ' + (p.tags || []).join(' ')).toLowerCase().includes(w)));
    list.replaceChildren();
    PROJECT_ORDER.forEach(key => {
      const items = hits.filter(p => p.status === key);
      if (!items.length) return;
      const s = PROJECT_STAGES.find(x => x.key === key);
      const group = el('section', { class: 'pj-group st-' + key }, [
        el('h2', { class: 'pj-group-h' }, [el('span', { class: 'pj-dot' }), s.title, el('small', { text: String(items.length) })])
      ]);
      items.forEach(p => group.appendChild(row(p)));
      list.appendChild(group);
    });
    if (!hits.length) list.appendChild(el('p', { class: 'pj-none', text: projects.length ? 'Nothing matches that.' : 'No projects have been added yet.' }));
    clear.hidden = !filter && !query;
    reveal(list);
  };

  root.replaceChildren(el('div', { class: 'pj' }, [el('div', { class: 'pj-overview' }, [pipe, bar]), tools, list]));
  draw();
}
const INTENT_STOP = new Set(['the', 'a', 'an', 'to', 'of', 'how', 'do', 'i', 'can', 'my', 'me', 'someone', 'somebody', 'in', 'on', 'for', 'with', 'is', 'it', 'and', 'or', 'what', 'who', 'want', 'need', 'that', 'this', 'you', 'your', 'we', 'our', 'please', 'from', 'up']);

function intentWords(text) {
  return String(text).toLowerCase().split(/[^a-z0-9]+/)
    .filter(w => w.length >= 2 && !INTENT_STOP.has(w))
    .map(w => { const s = w.replace(/(ing|ed|es|s|e)$/, ''); return s.length >= 3 ? s : w; });
}

function intentWordMatch(q, w) {
  return q === w || (q.length >= 3 && w.startsWith(q)) || (w.length >= 3 && q.startsWith(w));
}

async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch (e) {}
  try {
    const ta = el('textarea', { style: 'position:fixed;opacity:0;top:0;left:0', 'aria-hidden': 'true' });
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch (e) { return false; }
}

function permList(perms) {
  if (!perms || /^none/i.test(perms)) return [];
  return perms.split('/').map(s => s.trim()).filter(s => s && !/^none/i.test(s));
}

async function initCommands() {
  const host = document.getElementById('cmd-root');
  if (!host) return;
  const catHost = document.getElementById('cmd-cats');
  host.replaceChildren(skeleton(4));
  let cats;
  try { cats = await loadJSON('commands.json'); }
  catch (e) { host.replaceChildren(el('p', { class: 'empty', text: 'The command list could not be loaded right now.' })); return; }
  host.replaceChildren();

  const catEls = [];
  const allRows = [];
  const permNames = new Set();

  cats.forEach(cat => {
    const wrap = el('div', { class: 'cmd-cat', id: 'cmd-' + cat.id });
    wrap.appendChild(el('h3', { text: cat.name }));
    if (cat.intro) wrap.appendChild(el('p', { class: 'intro', text: cat.intro }));
    const list = el('div', { class: 'cmd-list' });
    const rows = [];
    cat.commands.forEach(c => {
      const needs = permList(c.perms);
      needs.forEach(n => { if (!/support role/i.test(n)) permNames.add(n); });

      const copyBtn = el('button', { class: 'copy', type: 'button', 'aria-label': 'Copy ' + c.usage.split('[')[0].trim(), text: 'Copy' });
      const cleanUsage = c.usage.replace(/\s*\(alias:[^)]*\)/i, '').trim();
      copyBtn.addEventListener('click', async () => {
        const ok = await copyText(cleanUsage);
        copyBtn.textContent = ok ? 'Copied' : 'Press Ctrl+C';
        copyBtn.classList.toggle('done', ok);
        setTimeout(() => { copyBtn.textContent = 'Copy'; copyBtn.classList.remove('done'); }, 1400);
      });

      const row = el('div', { class: 'cmd' }, [
        el('div', { class: 'usage', text: c.usage }),
        el('div', { class: 'desc', text: c.desc }),
        el('div', { class: 'cmd-side' }, [
          el('span', { class: 'perm' + (needs.length ? ' has' : ''), text: needs.length ? c.perms : 'Everyone' }),
          copyBtn
        ])
      ]);
      row.dataset.search = (c.usage + ' ' + c.desc + ' ' + (c.perms || '') + ' ' + cat.name).toLowerCase();
      row._cmd = c.usage.split('[')[0].split('(')[0].trim().toLowerCase();
      row._needs = needs;
      list.appendChild(row); rows.push(row); allRows.push(row);
    });
    wrap.appendChild(list);
    if (cat.note) wrap.appendChild(el('p', { class: 'note', text: cat.note }));
    host.appendChild(wrap);
    catEls.push({ wrap, rows });
    if (catHost) {
      const b = el('button', { type: 'button', text: cat.name });
      b.addEventListener('click', () => wrap.scrollIntoView({ behavior: REDUCED ? 'auto' : 'smooth', block: 'start' }));
      catHost.appendChild(b);
    }
  });

  let intents = [];
  try {
    const raw = await loadJSON('intents.json');
    intents = raw.map(i => ({
      rows: allRows.filter(r => i.commands.some(c => r._cmd === c || r._cmd.startsWith(c + ' '))),
      phrases: i.phrases.map(intentWords)
    }));
  } catch (e) {}

  function intentRows(query) {
    const q = intentWords(query);
    const hit = new Set();
    if (!q.length) return hit;
    intents.forEach(i => {
      if (i.phrases.some(ph => q.every(w => ph.some(pw => intentWordMatch(w, pw))))) i.rows.forEach(r => hit.add(r));
    });
    return hit;
  }

  const none = el('p', { class: 'empty', text: 'No commands match that. Try describing what you want to do, like "stop spam" or "give someone a role".' });
  none.style.display = 'none';
  host.appendChild(none);

  const input = document.getElementById('cmd-search');
  const permSel = document.getElementById('cmd-perm');
  const countEl = document.getElementById('cmd-count');
  const noteEl = document.getElementById('cmd-intent');

  if (permSel) {
    permSel.replaceChildren();
    permSel.appendChild(el('option', { value: '', text: 'Any permission' }));
    permSel.appendChild(el('option', { value: '__everyone', text: 'Everyone (no permission needed)' }));
    Array.from(permNames).sort().forEach(n => permSel.appendChild(el('option', { value: n, text: n })));
  }

  function apply() {
    const q = input ? input.value.trim().toLowerCase() : '';
    const perm = permSel ? permSel.value : '';
    const words = q.split(/\s+/).filter(Boolean);
    const related = q ? intentRows(q) : new Set();
    let total = 0, onlyByIntent = 0;

    catEls.forEach(({ wrap, rows }) => {
      let shown = 0;
      rows.forEach(r => {
        const textOk = !words.length || words.every(w => r.dataset.search.includes(w));
        const intentOk = !textOk && related.has(r);
        let permOk = true;
        if (perm === '__everyone') permOk = r._needs.length === 0;
        else if (perm) permOk = r._needs.includes(perm);
        const show = (textOk || intentOk) && permOk;
        r.style.display = show ? '' : 'none';
        r.classList.toggle('related', show && intentOk);
        if (show) { shown++; total++; if (intentOk) onlyByIntent++; }
      });
      wrap.style.display = shown ? '' : 'none';
    });

    none.style.display = total ? 'none' : '';
    if (catHost) catHost.style.display = (words.length || perm) ? 'none' : '';
    if (countEl) {
      let msg = total + (total === 1 ? ' command' : ' commands');
      if (perm === '__everyone') msg += ' anyone can use';
      else if (perm) msg += ' that need ' + perm + '. Administrators and the server owner can use every command.';
      countEl.textContent = msg;
    }
    if (noteEl) noteEl.hidden = !onlyByIntent;
  }

  if (input) input.addEventListener('input', apply);
  if (permSel) permSel.addEventListener('change', apply);
  apply();
}

function trackVisit() {
  const page = document.body.dataset.page;
  if (page === 'analytics' || page === 'transcript') return;
  const kind = page === 'dashboard' ? 'dashboard' : 'site';
  try {
    if (window.top !== window.self || location.hostname !== 'nexusbothq.com') return;
    if (sessionStorage.getItem('nexus-visit-' + kind)) return;
    sessionStorage.setItem('nexus-visit-' + kind, '1');
  } catch (e) {
    return;
  }
  fetch(NEXUS.api + '/public/visit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ kind }),
    credentials: 'omit',
    keepalive: true
  }).catch(() => {});
}

document.addEventListener('DOMContentLoaded', () => {
  trackVisit();
  buildChrome();
  initTabs();
  initTeam();
  initStatusPill();
  initCommandsDemo();
  initHomeStats();
  initLiveNumbers();
  Live.start();
  initCompare();
  initStatus();
  initStaff();
  initCommands();
  initDocs();
  initChangelog();
  initTools();
  initFaq();
  initFilter();
  initProjects();
  initMarquee();
  initSupporters();
  initFeatures();
  reveal(document);
});
