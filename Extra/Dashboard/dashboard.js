const FRAMED = (() => { try { return window.top !== window.self; } catch (e) { return true; } })();
if (FRAMED) {
  document.documentElement.style.display = 'none';
  try { window.top.location.replace(window.location.href); } catch (e) {}
}

const DASH_API = 'https://api.nexusbothq.com';
const TOKEN_KEY = 'nexus_dash_token';
const PLACE_KEY = 'nexus_dash_place';
const DASH_WAIT = 60000;
let AT = null;

function dashRoot() { return document.getElementById('dash-root'); }
function dashClear() { const r = dashRoot(); r.replaceChildren(); return r; }

function getToken() {
  try { return sessionStorage.getItem(TOKEN_KEY); } catch (e) { return null; }
}
function setToken(t) {
  try { if (t) sessionStorage.setItem(TOKEN_KEY, t); else sessionStorage.removeItem(TOKEN_KEY); } catch (e) {}
}

function safeDiscordUrl(url) {
  return typeof url === 'string' && /^https:\/\/(discord\.com|discord\.gg|ptb\.discord\.com|canary\.discord\.com)\//.test(url) ? url : null;
}

function safeIcon(url) {
  return typeof url === 'string' && url.indexOf('https://cdn.discordapp.com/') === 0 ? url : null;
}

function guildPath(guildId, rest) {
  return '/api/guilds/' + encodeURIComponent(guildId) + rest;
}

function fmtDay(ts) {
  if (!ts) return 'Unknown';
  return new Date(ts * 1000).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

function fmtWhen(ts) {
  if (!ts) return 'Unknown';
  return new Date(ts * 1000).toLocaleString(undefined, { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

function fmtSince(ts) {
  if (!ts) return 'Unknown';
  const days = Math.max(0, Math.floor((Date.now() / 1000 - ts) / 86400));
  if (days < 1) return 'Less than a day';
  const years = Math.floor(days / 365);
  const months = Math.floor((days % 365) / 30);
  const rest = days - years * 365 - months * 30;
  const parts = [];
  if (years) parts.push(years + (years === 1 ? ' year' : ' years'));
  if (months) parts.push(months + (months === 1 ? ' month' : ' months'));
  if (!years && rest) parts.push(rest + (rest === 1 ? ' day' : ' days'));
  return parts.join(', ');
}

function fmtIn(ts) {
  const s = Math.max(0, ts - Math.floor(Date.now() / 1000));
  if (s < 3600) return 'in ' + Math.max(1, Math.round(s / 60)) + ' min';
  if (s < 86400) return 'in ' + Math.round(s / 3600) + ' h';
  return 'in ' + Math.round(s / 86400) + ' days';
}

function fmtMinutes(m) {
  if (!m) return '0 min';
  if (m < 60) return m + ' min';
  const h = Math.floor(m / 60);
  const r = m % 60;
  return h + 'h' + (r ? ' ' + r + 'm' : '');
}

async function dashFetch(path, options) {
  const opts = Object.assign({ headers: {}, credentials: 'omit', redirect: 'error', cache: 'no-store', referrerPolicy: 'no-referrer' }, options || {});
  opts.headers = Object.assign({}, opts.headers);
  const token = getToken();
  if (token) opts.headers['Authorization'] = 'Bearer ' + token;
  if (opts.body) opts.headers['Content-Type'] = 'application/json';
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), DASH_WAIT);
  opts.signal = ctrl.signal;
  let res, data = {};
  try {
    res = await fetch(DASH_API + path, opts);
    try { data = (await res.json()) || {}; } catch (e) { if (ctrl.signal.aborted) throw e; }
  } catch (e) {
    throw new Error(ctrl.signal.aborted ? 'Nexus took too long to answer. Try again in a moment.' : 'Could not reach Nexus right now. Try again in a moment.');
  } finally {
    clearTimeout(timer);
  }
  if (res.status === 401) {
    setToken(null);
    const err = new Error(data.error || 'Please log in again.');
    err.loggedOut = true;
    throw err;
  }
  if (!res.ok) {
    const err = new Error(data.error || 'Something went wrong (error ' + res.status + ').');
    err.code = data.code;
    err.status = res.status;
    throw err;
  }
  return data;
}

function againButton() {
  const again = smallBtn('Log in again');
  again.addEventListener('click', async () => {
    again.disabled = true;
    UNSAVED = null;
    try { if (AT) sessionStorage.setItem(PLACE_KEY, JSON.stringify({ guild: AT.guild, page: AT.page, at: Date.now() })); } catch (e) {}
    try { await dashFetch('/auth/logout', { method: 'POST' }); } catch (e) {}
    setToken(null);
    if (typeof startLogin === 'function') startLogin('dashboard'); else location.assign(DASH_API + '/auth/login');
  });
  return again;
}

function send(method, path, body) {
  return dashFetch(path, { method: method, body: body ? JSON.stringify(body) : undefined });
}

function setHero(show) {
  const hero = document.querySelector('.page-hero');
  if (hero) hero.hidden = !show;
  document.body.classList.toggle('dash-app', !show);
}

function showLogin(message, isError) {
  setHero(true);
  const root = dashClear();
  if (message) root.appendChild(el('div', { class: 'callout' + (isError ? ' warn' : ''), text: message }));
  const perks = [
    ['📊', 'Your dashboard', 'Your stats, games and history across every server you share with Nexus.'],
    ['🧾', 'Your record', 'Your own moderation history, reminders, giveaways and command access.'],
    ['⚙️', 'Server settings', 'Members with Administrator can manage Nexus without typing commands.']
  ];
  root.appendChild(el('div', { class: 'login-card' }, [
    el('div', { class: 'login-glow', 'aria-hidden': 'true' }),
    el('img', { class: 'login-logo', src: ROOT + 'Assets/Logo/logo.png', alt: '' }),
    el('h2', { text: 'Log in to continue' }),
    el('p', { class: 'hint', text: 'Nexus only asks for your Discord username and avatar. It never sees your password, email or server list.' }),
    typeof loginLink === 'function' ? loginLink('dashboard', { class: 'btn btn-primary btn-lg' }) : el('a', { class: 'btn btn-primary btn-lg', href: DASH_API + '/auth/login', text: 'Log in with Discord' }),
    el('div', { class: 'login-perks' }, perks.map((p, i) => el('div', { class: 'perk', style: '--i:' + i }, [
      el('span', { class: 'perk-ico', text: p[0] }),
      el('b', { text: p[1] }),
      el('small', { text: p[2] })
    ])))
  ]));
}

function guildIcon(guild) {
  const box = el('span', { class: 'gicon' });
  const pic = safeIcon(guild.icon);
  if (pic) box.appendChild(el('img', { src: pic, alt: '' }));
  else box.textContent = (guild.name || '?').charAt(0).toUpperCase();
  return box;
}

function loading(root, text) {
  const p = el('div', { class: 'dash-loading', role: 'status', 'aria-label': text }, [
    el('p', { class: 'empty', text: text }), skeleton(3)
  ]);
  root.appendChild(p);
  return p;
}

function failInto(root, e, keep) {
  if (e.loggedOut) { showLogin(e.message, true); return; }
  root.replaceChildren.apply(root, keep.concat([el('div', { class: 'callout warn', text: e.message })]));
}

function status() {
  const box = el('div', { class: 'dash-msg', role: 'status' });
  box.set = (text, kind) => { box.className = 'dash-msg' + (kind ? ' ' + kind : ''); box.textContent = text || ''; };
  box.fail = e => { box.set(e.message, 'bad'); if (e.code === 'login_again') box.append(' ', againButton()); };
  return box;
}

async function run(button, msg, work, okText) {
  if (button) button.disabled = true;
  msg.set('Saving...');
  try {
    const out = await work();
    msg.set(okText || 'Saved.', 'ok');
    return out;
  } catch (e) {
    if (e.loggedOut) { showLogin(e.message, true); return undefined; }
    msg.fail(e);
    return undefined;
  } finally {
    if (button) button.disabled = false;
  }
}

function section(id, title, hint, kids) {
  const s = el('section', { class: 'dash-panel dash-section', id: id });
  s.appendChild(el('h3', { text: title }));
  if (hint) s.appendChild(el('p', { class: 'hint', text: hint }));
  (kids || []).forEach(k => { if (k) s.appendChild(k); });
  return s;
}

const DASH_ICONS = {
  user: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 20a8 8 0 0 1 16 0"/></svg>',
  chart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 20V11M12 20V4M19 20v-6"/></svg>',
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h8M18 6h2M4 12h2M12 12h8M4 18h10M20 18h0"/><circle cx="15" cy="6" r="2.2"/><circle cx="9" cy="12" r="2.2"/><circle cx="17" cy="18" r="2.2"/></svg>',
  shield: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 4.5 6v6c0 4.4 3.1 7.6 7.5 9 4.4-1.4 7.5-4.6 7.5-9V6z"/><path d="m9 12 2.2 2.2L15.5 10"/></svg>',
  log: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h8l5 5v13H6z"/><path d="M14 3v5h5M9 13h7M9 17h7"/></svg>',
  tag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.2"/></svg>',
  lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
  menu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6h16M4 12h16M4 18h16"/></svg>',
  logout: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 4H5v16h4M16 8l4 4-4 4M20 12H9"/></svg>',
  gift: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="8" width="17" height="4" rx="1"/><path d="M5 12v8h14v-8M12 8v12M12 8c-1.5-3-5-3.5-5-1.2C7 8 9.5 8 12 8zM12 8c1.5-3 5-3.5 5-1.2C17 8 14.5 8 12 8z"/></svg>',
  starb: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/></svg>',
  card: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5.5" width="18" height="13" rx="2.5"/><path d="M3 10h18M7 15h4"/></svg>',
  server: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="7" rx="2"/><rect x="4" y="13" width="16" height="7" rx="2"/><path d="M8 7.5h.01M8 16.5h.01"/></svg>',
  grid: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/></svg>',
  game: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 8h10a4 4 0 0 1 4 4v1.5a3 3 0 0 1-5.4 1.8L14.5 14h-5l-1.1 1.3A3 3 0 0 1 3 13.5V12a4 4 0 0 1 4-4z"/><path d="M8 10.5v3M6.5 12h3"/><path d="M15.5 11h.01M17.5 13h.01"/></svg>',
  bell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/></svg>',
  key: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="14" r="4"/><path d="M11 11l8-8M16 6l2.5 2.5M14 8l2 2"/></svg>',
  bot: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4.5" y="8" width="15" height="11" rx="3"/><path d="M12 8V4.5M12 4.5h.01M9 13h.01M15 13h.01M9.5 16h5"/></svg>',
  ticket2: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8a2 2 0 0 0 2-2h12a2 2 0 0 0 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 0-2 2H6a2 2 0 0 0-2-2v-2a2 2 0 0 0 0-4z"/><path d="M14 6v12" stroke-dasharray="2 2"/></svg>',
  poll: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="3.5" width="17" height="17" rx="3.5"/><path d="M7.5 8.5h6M7.5 12h9M7.5 15.5h4"/></svg>',
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/></svg>',
  snap: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4v4h4"/><path d="M12 8v4.5l3 2"/></svg>',
  recap: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M9 3v4M15 3v4"/><path d="m12 12.6.9 1.8 2 .3-1.45 1.4.35 2-1.8-.95-1.8.95.35-2-1.45-1.4 2-.3z"/></svg>',
  react: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20.5 12A8.5 8.5 0 1 1 12 3.5"/><path d="M8.5 14.5a4 4 0 0 0 7 0M9 10h.01M15 10h.01M19 2.5v5M16.5 5h5"/></svg>',
  level: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m6 11.5 6-6 6 6"/><path d="m6 18.5 6-6 6 6"/></svg>',
  ai: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M10 4.5 11.6 9a2 2 0 0 0 1.4 1.4l4.5 1.6-4.5 1.6a2 2 0 0 0-1.4 1.4L10 19.5 8.4 15a2 2 0 0 0-1.4-1.4L2.5 12 7 10.4A2 2 0 0 0 8.4 9z"/><path d="M18 3v4M16 5h4M19 16v3M17.5 17.5h3"/></svg>'
};

function dIcon(name, cls) {
  const s = el('span', { 'aria-hidden': 'true', class: 'svg-i' + (cls ? ' ' + cls : '') });
  s.innerHTML = DASH_ICONS[name] || ICONS[name] || '';
  return s;
}

let GUILDS = null;
function loadGuilds(force) {
  if (force || !GUILDS) {
    const p = dashFetch('/api/guilds').then(d => d.guilds || []);
    p.catch(() => { if (GUILDS === p) GUILDS = null; });
    GUILDS = p;
  }
  return GUILDS;
}

function outsideGuard(wrap, close) {
  const onDoc = e => { if (!wrap.contains(e.target)) close(); };
  const onKey = e => { if (e.key === 'Escape') close(); };
  return {
    on() { document.addEventListener('click', onDoc); document.addEventListener('keydown', onKey); },
    off() { document.removeEventListener('click', onDoc); document.removeEventListener('keydown', onKey); }
  };
}

function serverSwitch(user, guild) {
  const wrap = el('div', { class: 'srv' });
  const btn = el('button', { class: 'srv-btn', type: 'button', 'aria-haspopup': 'true', 'aria-expanded': 'false' });
  if (guild) btn.appendChild(guildIcon(guild));
  btn.appendChild(el('span', { class: 'srv-name', text: guild ? guild.name : 'Choose a server' }));
  btn.appendChild(dIcon('caret', 'caret'));
  const search = textInput('', { placeholder: 'Find a server', 'aria-label': 'Find a server' });
  const list = el('div', { class: 'srv-list' });
  const all = el('button', { class: 'srv-all', type: 'button', text: 'All servers' });
  const menu = el('div', { class: 'srv-menu', hidden: '' }, [search, list, all]);
  let servers = [];
  const guard = outsideGuard(wrap, () => set(false));

  function draw() {
    const q = search.value.trim().toLowerCase();
    const shown = servers.filter(g => !q || g.name.toLowerCase().includes(q));
    list.replaceChildren();
    if (!shown.length) list.appendChild(el('p', { class: 'srv-empty', text: servers.length ? 'No server matches that.' : 'No servers found.' }));
    shown.forEach(g => {
      const kids = [guildIcon(g), el('span', { class: 'srv-item-name', text: g.name })];
      const b = el('button', { class: 'srv-item' + (guild && g.id === guild.id ? ' on' : ''), type: 'button' }, kids);
      b.addEventListener('click', () => { set(false); if (!guild || g.id !== guild.id) showChooser(user, g); });
      list.appendChild(b);
    });
  }

  function set(open) {
    menu.hidden = !open;
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    wrap.classList.toggle('open', open);
    if (!open) { guard.off(); return; }
    guard.on();
    list.replaceChildren(el('p', { class: 'srv-empty', text: 'Loading...' }));
    loadGuilds().then(g => { servers = g; draw(); if (!menu.hidden) search.focus(); })
      .catch(e => list.replaceChildren(el('p', { class: 'srv-empty', text: e.message })));
  }

  btn.addEventListener('click', e => { e.stopPropagation(); set(menu.hidden); });
  search.addEventListener('input', draw);
  all.addEventListener('click', () => { set(false); showGuilds(user); });
  wrap.append(btn, menu);
  return wrap;
}

function logoutButton() {
  const out = el('button', { class: 'app-out', type: 'button', 'aria-label': 'Log out', title: 'Log out' }, [dIcon('logout'), el('span', { text: 'Log out' })]);
  out.addEventListener('click', async () => {
    if (!leaveOk()) return;
    try { await dashFetch('/auth/logout', { method: 'POST' }); } catch (e) {}
    setToken(null);
    GUILDS = null;
    showLogin('You are logged out.');
  });
  return out;
}

function userMenu(user) {
  const pic = safeIcon(user.avatar);
  const kids = [];
  if (pic) kids.push(el('img', { src: pic, alt: '' }));
  kids.push(el('span', { class: 'app-user-name', text: user.name }), logoutButton());
  return el('div', { class: 'app-user' }, kids);
}

function sideUser(user) {
  const pic = safeIcon(user.avatar);
  return el('div', { class: 'side-user' }, [
    pic ? el('img', { class: 'side-user-pic', src: pic, alt: '' }) : el('span', { class: 'side-user-pic' }, [dIcon('user')]),
    el('span', { class: 'side-user-text' }, [el('b', { text: user.name }), el('small', { text: 'Logged in with Discord' })]),
    logoutButton()
  ]);
}

let SEARCH_BOX = null;
document.addEventListener('keydown', e => {
  if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
  const t = document.activeElement;
  if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
  if (SEARCH_BOX && SEARCH_BOX.isConnected && SEARCH_BOX.offsetParent !== null) { e.preventDefault(); SEARCH_BOX.focus(); }
});

function searchIndex(personal) {
  const out = [];
  const pages = personal ? ME_PAGES : ADMIN_PAGES;
  Object.keys(pages).forEach(k => {
    const p = pages[k];
    out.push({ label: p.title, where: personal ? 'Your dashboard' : (p.group || 'Server'), page: k, icon: p.icon, words: (p.title + ' ' + (p.lead || '') + ' ' + (p.keys || '')).toLowerCase() });
    (p.items || []).forEach(it => out.push({ label: it.label, where: p.title, page: k, focus: it.id, icon: p.icon, words: (it.label + ' ' + p.title).toLowerCase() }));
  });
  return out;
}

function featureSearch(go, personal) {
  const index = searchIndex(personal);
  const input = el('input', { class: 'app-search-input', type: 'text', placeholder: 'Search', autocomplete: 'off', spellcheck: 'false', 'aria-label': 'Search the dashboard', role: 'combobox', 'aria-expanded': 'false', 'aria-controls': 'app-search-list', 'aria-autocomplete': 'list' });
  const list = el('div', { class: 'app-search-list', id: 'app-search-list', role: 'listbox', hidden: '' });
  const wrap = el('div', { class: 'app-search' }, [dIcon('search', 'app-search-ico'), input, el('kbd', { text: '/' }), list]);
  let shown = [];
  let pick = 0;
  function close() { list.hidden = true; input.setAttribute('aria-expanded', 'false'); }
  function choose(item) { close(); input.value = ''; input.blur(); go(item.page, item.focus); }
  function mark() {
    Array.from(list.querySelectorAll('.app-search-item')).forEach((b, i) => b.classList.toggle('on', i === pick));
    input.setAttribute('aria-activedescendant', shown.length ? 'app-search-' + pick : '');
  }
  function draw() {
    const q = input.value.trim().toLowerCase();
    if (!q) { close(); return; }
    const terms = q.split(/\s+/);
    shown = index.filter(x => terms.every(t => x.words.indexOf(t) >= 0)).slice(0, 8);
    pick = 0;
    list.replaceChildren();
    if (!shown.length) list.appendChild(el('p', { class: 'srv-empty', text: 'Nothing matches that.' }));
    shown.forEach((x, i) => {
      const b = el('button', { class: 'app-search-item', type: 'button', role: 'option', id: 'app-search-' + i }, [
        dIcon(x.icon), el('span', { class: 'app-search-text' }, [el('b', { text: x.label }), el('small', { text: x.where })])
      ]);
      b.addEventListener('mousedown', e => e.preventDefault());
      b.addEventListener('click', () => choose(x));
      list.appendChild(b);
    });
    mark();
    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
  }
  input.addEventListener('input', draw);
  input.addEventListener('focus', draw);
  input.addEventListener('blur', () => setTimeout(close, 120));
  input.addEventListener('keydown', e => {
    if (e.key === 'Escape') { input.value = ''; close(); input.blur(); return; }
    if (!shown.length) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); pick = (pick + 1) % shown.length; mark(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); pick = (pick - 1 + shown.length) % shown.length; mark(); }
    else if (e.key === 'Enter') { e.preventDefault(); choose(shown[pick]); }
  });
  SEARCH_BOX = input;
  return wrap;
}

function jumpTo(id) {
  const target = id ? document.getElementById(id) : null;
  if (target) target.scrollIntoView({ behavior: REDUCED ? 'auto' : 'smooth', block: 'start' });
}

const ME_PAGES = {
  overview: { title: 'Overview', icon: 'dash', filter: true, lead:'A quick look at everything in your dashboard. Open any card for the full details.' },
  stats: { title: 'Stats', icon: 'chart', filter: true, lead: 'Your messages and voice time over the last 30 days.' },
  games: { title: 'Games', icon: 'game', filter: false, lead: 'Every game you have played with Nexus: wins, streaks and best scores.' },
  moderation: { title: 'Moderation', icon: 'shield', filter: true, lead: 'Your own warnings, timeouts, kicks and bans. Only you can see this page.' },
  reminders: { title: 'Reminders', icon: 'bell', filter: true, lead: 'Reminders you set that have not gone off yet.' },
  giveaways: { title: 'Giveaways', icon: 'gift', filter: true, lead: 'Giveaways running in your servers, the ones you have entered, and the ones you won.' },
  access: { title: 'Command access', icon: 'key', filter: true, lead: 'Which Nexus commands you can use, and in which servers.' },
  privacy: { title: 'Privacy', icon: 'lock', local: true }
};
const ME_BOTTOM = ['privacy'];
const BOTTOM_PAGES = ['subscriptions', 'privacy'];
const SIDE_SCROLL = { me: 0, admin: 0 };

function appFrame(user, ctx, active) {
  setHero(false);
  const guild = ctx && ctx.server ? ctx.server : null;
  const personal = !!(ctx && ctx.personal);
  const hasSide = !!(guild || personal);
  const pages = personal ? ME_PAGES : ADMIN_PAGES;
  const root = dashClear();
  const app = el('div', { class: 'app' + (hasSide ? '' : ' no-side') });
  const tintOf = key => (!personal && ADMIN_PAGES[key] ? ' tint-' + PAGE_TINT : '');
  const page = el('div', { class: 'app-page' + (active ? ' page-' + active : '') + tintOf(active) });
  const scroller = el('main', { class: 'app-main' }, [page]);
  const frame = { page: page, sub: null };
  const go = (key, focus) => (personal ? showMe(user, key) : showAdmin(user, guild, key, focus));

  const menuBtn = el('button', { class: 'app-icon app-menu', type: 'button', 'aria-label': 'Open the menu', 'aria-expanded': 'false' }, [dIcon('menu')]);
  const brand = el('a', { class: 'app-brand', href: siteHref('index.html'), 'aria-label': 'Nexus home' }, [
    el('img', { src: ROOT + 'Assets/Logo/logo.png', alt: '', width: '28', height: '28' }), el('span', { text: 'Nexus' })
  ]);
  const topKids = [menuBtn, brand];
  if (personal) topKids.push(el('span', { class: 'app-place' }, [dIcon('user'), el('span', { text: 'My dashboard' })]));
  else topKids.push(serverSwitch(user, guild));
  if (hasSide && active && pages[active]) {
    topKids.push(el('span', { class: 'app-crumb' }, [dIcon('right', 'app-crumb-sep'), el('span', { text: pages[active].title })]));
  }
  topKids.push(el('span', { class: 'app-grow' }));
  const closeNav = () => { app.classList.remove('nav-open'); menuBtn.setAttribute('aria-expanded', 'false'); };
  if (hasSide) {
    topKids.push(featureSearch((key, focus) => {
      closeNav();
      if (key === active) jumpTo(focus || 'top-of-page');
      else go(key, focus);
    }, personal));
  }
  const jump = el('button', { class: 'app-jump', type: 'button' }, personal
    ? [dIcon('server'), el('span', { text: 'Server dashboards' })]
    : [dIcon('user'), el('span', { text: 'My dashboard' })]);
  jump.addEventListener('click', () => (personal ? showGuilds(user) : showMe(user, 'overview')));
  topKids.push(jump);
  if (!hasSide) topKids.push(userMenu(user));
  app.appendChild(el('header', { class: 'app-top' }, topKids));

  const body = el('div', { class: 'app-body' });
  menuBtn.addEventListener('click', () => {
    const open = !app.classList.contains('nav-open');
    app.classList.toggle('nav-open', open);
    menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
  });

  const sideKey = personal ? 'me' : 'admin';
  let side = null;
  if (hasSide) {
    side = el('nav', { class: 'app-side', 'aria-label': 'Dashboard sections' });
    side.addEventListener('scroll', () => { SIDE_SCROLL[sideKey] = side.scrollTop; }, { passive: true });
    const node = item => {
      const on = item.key === active;
      const attrs = { class: 'side-item' + (on ? ' on' : '') + tintOf(item.key), type: 'button' };
      if (on) attrs['aria-current'] = 'page';
      const b = el('button', attrs, [dIcon(item.icon), el('span', { text: item.label })]);
      const sub = el('div', { class: 'side-sub' });
      if (on) frame.sub = sub;
      else b.addEventListener('click', () => go(item.key));
      return el('div', { class: 'side-node' }, [b, sub]);
    };
    const bottom = personal ? ME_BOTTOM : BOTTOM_PAGES;
    let group = null;
    Object.keys(pages).filter(k => bottom.indexOf(k) < 0).forEach(k => {
      const g = personal ? 'You' : (pages[k].group || 'Server');
      if (g !== group) { group = g; side.appendChild(el('p', { class: 'side-label', text: g })); }
      side.appendChild(node({ key: k, label: pages[k].title, icon: pages[k].icon }));
    });
    side.appendChild(el('div', { class: 'side-grow' }));
    side.appendChild(el('div', { class: 'side-bottom' }, bottom.map(k => node({ key: k, label: pages[k].title, icon: pages[k].icon }))));
    side.appendChild(sideUser(user));
    body.appendChild(side);
  }
  const scrim = el('div', { class: 'app-scrim' });
  scrim.addEventListener('click', closeNav);
  body.append(scrim, scroller);
  app.appendChild(body);
  root.appendChild(app);
  if (side) side.scrollTop = SIDE_SCROLL[sideKey];

  frame.head = (title, lead, icon) => {
    const h = el('div', { class: 'page-head' + (icon ? ' page-head-ico' : ''), id: 'top-of-page' });
    if (personal) h.appendChild(el('p', { class: 'eyebrow', text: 'Your dashboard' }));
    if (icon) {
      const text = el('div', { class: 'page-head-text' }, [el('p', { class: 'eyebrow', text: pages[active].group || 'Server' }), el('h1', { text: title })]);
      if (lead) text.appendChild(el('p', { class: 'hint', text: lead }));
      h.append(dIcon(icon, 'feat-ico page-ico'), text);
    } else {
      h.appendChild(el('h1', { text: title }));
      if (lead) h.appendChild(el('p', { class: 'hint', text: lead }));
    }
    page.appendChild(h);
    return h;
  };

  frame.sections = items => {
    if (!frame.sub || !items || items.length < 2) return;
    const links = items.map(item => {
      const a = el('a', { href: '#' + item.id, text: item.label });
      a.addEventListener('click', e => {
        e.preventDefault();
        const target = document.getElementById(item.id);
        if (target) target.scrollIntoView({ behavior: REDUCED ? 'auto' : 'smooth', block: 'start' });
        closeNav();
      });
      frame.sub.appendChild(a);
      return a;
    });
    links[0].classList.add('on');
    if (!('IntersectionObserver' in window)) return;
    const spy = new IntersectionObserver(entries => {
      entries.forEach(en => {
        if (en.isIntersecting) links.forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#' + en.target.id));
      });
    }, { root: scroller, rootMargin: '0px 0px -65% 0px' });
    items.forEach(item => { const t = document.getElementById(item.id); if (t) spy.observe(t); });
  };

  return frame;
}

function chip(text, onRemove) {
  const c = el('span', { class: 'chip' }, [el('span', { text: text })]);
  if (onRemove) {
    const x = el('button', { type: 'button', class: 'chip-x', 'aria-label': 'Remove ' + text, text: '×' });
    x.addEventListener('click', onRemove);
    c.appendChild(x);
  }
  return c;
}

function select(options, placeholder) {
  const s = el('select', { class: 'search dash-select' });
  if (placeholder) s.appendChild(el('option', { value: '', text: placeholder }));
  options.forEach(o => s.appendChild(el('option', { value: o.id, text: o.name })));
  return s;
}

function toggle(label, checked) {
  const box = el('input', { type: 'checkbox' });
  box.checked = !!checked;
  const wrap = el('label', { class: 'dash-toggle' }, [box, el('span', { text: label })]);
  wrap.input = box;
  return wrap;
}

function textInput(value, attrs) {
  const i = el('input', Object.assign({ class: 'search', type: 'text', autocomplete: 'off' }, attrs || {}));
  i.value = value || '';
  return i;
}

async function showGuilds(user) {
  if (!leaveOk()) return;
  AT = null;
  const frame = appFrame(user, null, null);
  const page = frame.page;
  const head = frame.head('Choose a server', 'Pick a server you manage, or open your own dashboard to see your stats and history across every server.');
  const pic = safeIcon(user.avatar);
  const cta = el('button', { class: 'me-cta', type: 'button' }, [
    pic ? el('img', { class: 'me-cta-pic', src: pic, alt: '' }) : el('span', { class: 'me-cta-pic' }, [dIcon('user')]),
    el('span', { class: 'me-cta-text' }, [
      el('b', { text: 'My dashboard' }),
      el('small', { text: 'Your stats, games, moderation history, reminders, giveaways and command access, across all your servers.' })
    ]),
    el('span', { class: 'me-cta-go', text: 'Open →' })
  ]);
  cta.addEventListener('click', () => showMe(user, 'overview'));
  page.appendChild(cta);
  page.appendChild(el('h2', { class: 'list-head', text: 'Servers you manage' }));
  const wait = loading(page, 'Loading your servers...');
  let guilds;
  try {
    guilds = await loadGuilds(true);
  } catch (e) {
    return failInto(page, e, [head, cta]);
  }
  wait.remove();
  if (!guilds.length) {
    page.appendChild(el('div', { class: 'callout', text: 'You are not an admin in any server with Nexus. Server dashboards are only for members with the Administrator permission. Your own dashboard above still works.' }));
    return;
  }
  const list = el('div', { class: 'guild-list' });
  guilds.forEach((g, i) => {
    const card = el('button', { class: 'guild-card', type: 'button', style: '--i:' + i }, [
      guildIcon(g),
      el('span', { class: 'gtext' }, [el('span', { class: 'gname', text: g.name }), el('span', { class: 'gmeta', text: g.members + ' members' })])
    ]);
    card.addEventListener('click', () => showChooser(user, g));
    list.appendChild(card);
  });
  page.appendChild(list);
}

function showChooser(user, guild) {
  return showAdmin(user, guild, 'overview');
}

function statTile(value, label) {
  const num = el('b', { text: String(value) });
  if (typeof value === 'number' && isFinite(value) && typeof animateNumber === 'function') {
    num.textContent = '0';
    requestAnimationFrame(() => animateNumber(num, value));
  }
  return el('div', { class: 'stat-tile' }, [num, el('span', { text: label })]);
}

function caseRow(c, detailed, showModerator) {
  const head = el('div', { class: 'case-head' }, [
    el('span', { class: 'case-type', text: c.type }),
    el('code', { text: c.case }),
    el('span', { class: 'case-when', text: fmtDay(c.time) })
  ]);
  const row = el('div', { class: 'case-row' }, [head]);
  if (detailed) {
    if (showModerator) {
      row.appendChild(el('p', { text: 'Member: ' + c.target + (c.target_id ? ' (' + c.target_id + ')' : '') }));
      row.appendChild(el('p', { text: 'Moderator: ' + c.moderator + (c.moderator_id ? ' (' + c.moderator_id + ')' : '') }));
      row.appendChild(el('p', { class: 'case-dur', text: 'When: ' + fmtWhen(c.time) }));
    }
    row.appendChild(el('p', { text: 'Reason: ' + c.reason }));
    if (c.duration) row.appendChild(el('p', { class: 'case-dur', text: 'Duration: ' + c.duration }));
  }
  return row;
}

function barChart(values, now, format) {
  const max = Math.max.apply(null, values.concat([1]));
  const chart = el('div', { class: 'bars', role: 'img' });
  values.forEach((v, i) => {
    const day = new Date((now - (29 - i) * 86400) * 1000);
    const label = day.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + ': ' + format(v);
    chart.appendChild(el('span', { class: 'bar', title: label, style: 'height:' + Math.max(2, Math.round(v / max * 100)) + '%' }));
  });
  const total = values.reduce((a, b) => a + b, 0);
  chart.setAttribute('aria-label', 'Last 30 days, ' + format(total) + ' in total');
  return el('div', {}, [chart, el('div', { class: 'bars-axis' }, [el('span', { text: '30 days ago' }), el('span', { text: 'Today' })])]);
}

function topList(items, format, emptyText) {
  if (!items.length) return el('p', { class: 'hint', text: emptyText });
  const list = el('ol', { class: 'top-list' });
  items.forEach(x => list.appendChild(el('li', {}, [el('span', { text: x.name }), el('b', { text: format(x) })])));
  return list;
}

let ME_FILTER = 'all';
let ME_SERVERS = null;
function loadMyServers(force) {
  if (force || !ME_SERVERS) {
    const p = dashFetch('/api/me/servers').then(d => d.servers || []);
    p.catch(() => { if (ME_SERVERS === p) ME_SERVERS = null; });
    ME_SERVERS = p;
  }
  return ME_SERVERS;
}

function filterBar(servers, onChange) {
  const sel = el('select', { class: 'search dash-select', 'aria-label': 'Show data from' });
  sel.appendChild(el('option', { value: 'all', text: 'All servers (' + servers.length + ')' }));
  servers.forEach(s => sel.appendChild(el('option', { value: s.id, text: s.name })));
  sel.value = ME_FILTER;
  sel.addEventListener('change', () => { ME_FILTER = sel.value; onChange(); });
  return el('div', { class: 'me-filter' }, [el('span', { class: 'field-label', text: 'Server' }), sel]);
}

const ME_BUILDERS = {
  overview: (b, u, d, s) => buildMeOverview(b, u, d, s),
  stats: (b, u, d, s) => buildMeStats(b, u, d, s),
  games: (b, u, d) => buildMeGames(b, d),
  moderation: (b, u, d) => buildMeModeration(b, d),
  reminders: (b, u, d) => buildMeReminders(b, d),
  giveaways: (b, u, d) => buildMeGiveaways(b, d),
  access: (b, u, d) => buildMeAccess(b, d),
  privacy: b => buildMePrivacy(b)
};

async function showMe(user, page) {
  if (!leaveOk()) return;
  AT = null;
  if (!ME_PAGES[page]) page = 'overview';
  const frame = appFrame(user, { personal: true }, page);
  const main = frame.page;
  const def = ME_PAGES[page];
  const head = frame.head(def.title, def.lead);
  if (def.local) return ME_BUILDERS[page](main, user);
  let servers;
  try {
    servers = await loadMyServers();
  } catch (e) {
    return failInto(main, e, [head]);
  }
  if (ME_FILTER !== 'all' && !servers.some(s => s.id === ME_FILTER)) ME_FILTER = 'all';
  if (def.filter) head.appendChild(filterBar(servers, () => showMe(user, page)));
  else head.appendChild(el('p', { class: 'hint small', text: 'Games are not tied to one server, so these count everywhere you play.' }));
  const body = el('div', { class: 'me-body' });
  main.appendChild(body);
  const wait = loading(body, 'Loading...');
  let data;
  try {
    data = await dashFetch('/api/me/' + page + (def.filter ? '?guild=' + encodeURIComponent(ME_FILTER) : ''));
  } catch (e) {
    return failInto(body, e, []);
  }
  wait.remove();
  ME_BUILDERS[page](body, user, data, servers);
}

function serverName(servers) {
  const s = servers.find(x => x.id === ME_FILTER);
  return s ? s.name : null;
}

function ovCard(user, key, big, label, lines) {
  const page = ME_PAGES[key];
  const card = el('button', { class: 'ov-card', type: 'button' }, [
    el('span', { class: 'ov-top' }, [dIcon(page.icon), el('span', { text: page.title })]),
    el('b', { class: 'ov-big', text: String(big) }),
    el('span', { class: 'ov-label', text: label }),
    el('span', { class: 'ov-lines' }, lines.filter(Boolean).map(t => el('span', { text: t }))),
    el('span', { class: 'ov-go', text: 'See all →' })
  ]);
  card.addEventListener('click', () => showMe(user, key));
  return card;
}

function buildMeOverview(main, user, d, servers) {
  const pic = safeIcon(user.avatar);
  const where = serverName(servers);
  main.appendChild(el('section', { class: 'dash-panel profile me-hello' }, [
    pic ? el('img', { class: 'profile-pic', src: pic, alt: '' }) : el('span', { class: 'profile-pic' }),
    el('div', { class: 'profile-main' }, [
      el('h2', { text: user.name }),
      el('p', { class: 'hint', text: where ? 'Showing ' + where + ' only.' : 'You share ' + plural(d.servers, 'server') + ' with Nexus.' })
    ])
  ]));
  const g = d.games;
  const c = d.cases;
  const r = d.reminders;
  const gv = d.giveaways;
  const a = d.access;
  main.appendChild(el('div', { class: 'ov-grid' }, [
    ovCard(user, 'stats', d.messages_30d, 'messages in 30 days', [
      d.messages_7d + ' this week', fmtMinutes(d.voice_minutes_30d) + ' in voice',
      d.top_server && !where ? 'Most active in ' + d.top_server : null
    ]),
    ovCard(user, 'games', g.played, g.played === 1 ? 'game played' : 'games played', [
      plural(g.wins, 'win'), g.best_streak ? 'Best streak ' + g.best_streak : null
    ]),
    ovCard(user, 'moderation', c.total, c.total === 1 ? 'case on record' : 'cases on record', [
      c.latest ? 'Latest: ' + c.latest.type + ', ' + fmtDay(c.latest.time) : 'A clean record'
    ]),
    ovCard(user, 'reminders', r.count, r.count === 1 ? 'active reminder' : 'active reminders', [
      r.next ? 'Next ' + fmtIn(r.next.time) : 'Nothing coming up'
    ]),
    ovCard(user, 'giveaways', gv.entered, 'entered right now', [
      plural(gv.active, 'giveaway') + ' running', gv.won ? 'You won ' + plural(gv.won, 'time') : null
    ]),
    ovCard(user, 'access', a.usable, 'commands you can use', [
      a.servers ? 'Counted across ' + plural(a.servers, 'server') : 'No servers yet'
    ])
  ]));
}

function buildMeStats(main, user, d, servers) {
  const one = d.single;
  const tiles = [
    statTile(d.messages_7d, 'messages this week'),
    statTile(d.messages_30d, 'messages in 30 days'),
    statTile(fmtMinutes(d.voice_minutes_7d), 'in voice this week'),
    statTile(fmtMinutes(d.voice_minutes_30d), 'in voice, 30 days')
  ];
  if (one) {
    tiles.push(statTile(one.rank ? '#' + one.rank : '-', one.rank ? 'of ' + one.ranked + ' by messages' : 'not ranked yet'));
    tiles.push(statTile(one.invites_30d, 'people joined with your invites'));
    if (one.joined_at) tiles.push(statTile(fmtSince(one.joined_at), 'in this server'));
  }
  main.appendChild(el('div', { class: 'stat-grid', style: 'margin-bottom:16px' }, tiles));
  main.appendChild(el('div', { class: 'dash-panel' }, [el('h3', { text: 'Messages per day' }), barChart(d.daily_messages, d.now, v => plural(v, 'message'))]));
  main.appendChild(el('div', { class: 'dash-panel' }, [el('h3', { text: 'Voice time per day' }), barChart(d.daily_voice_minutes, d.now, fmtMinutes)]));
  if (one) {
    main.appendChild(el('div', { class: 'dash-cols' }, [
      el('div', { class: 'dash-panel' }, [el('h3', { text: 'Where you chat most' }), topList(one.top_text, x => String(x.count), 'No messages in the last 30 days.')]),
      el('div', { class: 'dash-panel' }, [el('h3', { text: 'Where you talk most' }), topList(one.top_voice, x => fmtMinutes(x.minutes), 'No voice time in the last 30 days.')])
    ]));
  } else {
    main.appendChild(el('div', { class: 'dash-cols' }, [
      el('div', { class: 'dash-panel' }, [el('h3', { text: 'Servers you chat in most' }), topList(d.servers.filter(s => s.messages), x => String(x.messages), 'No messages in the last 30 days.')]),
      el('div', { class: 'dash-panel' }, [el('h3', { text: 'Servers you talk in most' }), topList(d.servers.filter(s => s.minutes).sort((a, b) => b.minutes - a.minutes), x => fmtMinutes(x.minutes), 'No voice time in the last 30 days.')])
    ]));
  }
  main.appendChild(el('p', { class: 'hint', text: 'Nexus counts messages, it never saves what they say. It keeps 90 days of activity, or a year in servers with Plus or Pro, and deletes anything older automatically.' }));
}

function buildMeGames(main, d) {
  const games = d.games.slice().sort((a, b) => b.played - a.played);
  if (!games.length) { main.appendChild(el('div', { class: 'empty-card', text: 'No games played yet. Try -games in any server with Nexus.' })); return; }
  const played = games.reduce((n, g) => n + g.played, 0);
  const wins = games.reduce((n, g) => n + g.wins, 0);
  const best = games.reduce((n, g) => Math.max(n, g.best_streak), 0);
  const hot = games.filter(g => g.streak > 0).sort((a, b) => b.streak - a.streak)[0];
  main.appendChild(el('div', { class: 'stat-grid', style: 'margin-bottom:16px' }, [
    statTile(played, 'games played'),
    statTile(wins, 'wins'),
    statTile(played ? Math.round(wins / played * 100) + '%' : '-', 'win rate'),
    statTile(best, 'best win streak'),
    statTile(hot ? hot.streak : 0, hot ? 'streak going in ' + hot.game : 'no streak going')
  ]));
  const table = el('table', { class: 'ref' });
  table.appendChild(el('thead', {}, [el('tr', {}, ['Game', 'Played', 'Wins', 'Losses', 'Draws', 'Win rate', 'Streak', 'Best streak', 'Best score'].map(h => el('th', { text: h })))]));
  const body = el('tbody');
  games.forEach(g => body.appendChild(el('tr', {}, [
    g.game, g.played, g.wins, g.losses, g.draws, g.played ? Math.round(g.wins / g.played * 100) + '%' : '-',
    g.streak, g.best_streak, g.best_score || '-'
  ].map(v => el('td', { text: String(v) })))));
  table.appendChild(body);
  main.appendChild(el('div', { class: 'dash-panel' }, [el('h3', { text: 'Every game' }), el('div', { class: 'table-wrap' }, [table])]));
}

function buildMeModeration(main, d) {
  const cases = d.cases;
  const strikes = d.strikes || [];
  if (strikes.length) {
    main.appendChild(el('section', { class: 'dash-panel' }, [
      el('h3', { text: 'Your strikes' }),
      el('p', { class: 'hint', text: 'AutoMod gives these for smaller things. When enough add up, it does something about it.' }),
      el('div', { class: 'case-list' }, strikes.map(s => el('div', { class: 'case-row' }, [
        el('div', { class: 'case-head' }, [el('span', { class: 'case-type', text: plural(s.total, 'strike') }), el('span', { class: 'gtag', text: s.server }), el('span', { class: 'case-when', text: s.next ? 'The next one goes away ' + fmtIn(s.next) : 'These do not go away by themselves' })])
      ])))
    ]));
  }
  if (!cases.length) { main.appendChild(el('div', { class: 'empty-card', text: strikes.length ? 'No warnings, timeouts, kicks or bans on record.' : 'Nothing on record. Nice and clean.' })); return; }
  const counts = {};
  cases.forEach(c => { counts[c.type] = (counts[c.type] || 0) + 1; });
  const types = Object.keys(counts);
  main.appendChild(el('div', { class: 'stat-grid', style: 'margin-bottom:16px' },
    [statTile(cases.length, cases.length === 1 ? 'case in total' : 'cases in total')].concat(types.map(t => statTile(counts[t], t + (counts[t] === 1 ? '' : 's'))))));
  const filter = segmented([['all', 'All']].concat(types.map(t => [t, t])), 'all', 'Filter by type');
  const list = el('div', { class: 'case-list' });
  function draw() {
    list.replaceChildren();
    cases.filter(c => filter.value === 'all' || c.type === filter.value).forEach(c => {
      const row = el('div', { class: 'case-row' }, [
        el('div', { class: 'case-head' }, [el('span', { class: 'case-type', text: c.type }), el('code', { text: c.case }), el('span', { class: 'gtag', text: c.server }), el('span', { class: 'case-when', text: fmtWhen(c.time) })]),
        el('p', { text: 'Reason: ' + c.reason })
      ]);
      if (c.duration) row.appendChild(el('p', { class: 'case-dur', text: 'Duration: ' + c.duration }));
      list.appendChild(row);
    });
  }
  filter.onpick = draw;
  draw();
  main.appendChild(el('section', { class: 'dash-panel' }, [
    el('h3', { text: 'Your record' }),
    el('p', { class: 'hint', text: 'Newest first. If you think something here is wrong, talk to that server\'s staff.' }),
    filter, list
  ]));
}

function buildMeReminders(main, d) {
  const items = d.reminders;
  if (!items.length) { main.appendChild(el('div', { class: 'empty-card', text: 'No active reminders. Set one with -reminder create.' })); return; }
  const list = el('div', { class: 'case-list' });
  items.forEach(r => list.appendChild(el('div', { class: 'case-row' }, [
    el('div', { class: 'case-head' }, [el('span', { class: 'case-type', text: fmtIn(r.time) }), r.server ? el('span', { class: 'gtag', text: r.server }) : el('span', { class: 'gtag', text: 'DM' }), el('span', { class: 'case-when', text: fmtWhen(r.time) })]),
    el('p', { text: r.text }),
    el('p', { class: 'case-dur', text: r.where })
  ])));
  main.appendChild(el('section', { class: 'dash-panel' }, [el('h3', { text: plural(items.length, 'reminder') + ' coming up' }), el('p', { class: 'hint', text: 'Soonest first.' }), list]));
}

function buildMeGiveaways(main, d) {
  const running = el('section', { class: 'dash-panel' }, [el('h3', { text: 'Running now' }), el('p', { class: 'hint', text: 'Giveaways in channels you can see. Enter or leave by reacting with 🎉 in Discord.' })]);
  if (!d.active.length) running.appendChild(el('div', { class: 'empty-card', text: 'No giveaways are running right now.' }));
  else {
    const filter = segmented([['all', 'All (' + d.active.length + ')'], ['in', 'Entered (' + d.active.filter(g => g.entered).length + ')'], ['out', 'Not entered']], 'all', 'Filter giveaways');
    const list = el('div', { class: 'gw-list' });
    const draw = () => {
      list.replaceChildren();
      const shown = d.active.filter(g => filter.value === 'all' || (filter.value === 'in' ? g.entered === true : g.entered !== true));
      if (!shown.length) list.appendChild(el('div', { class: 'empty-card', text: 'Nothing here.' }));
      shown.forEach((g, i) => {
        const state = g.entered === true ? el('span', { class: 'pill run', text: "You're in" })
          : g.entered === false ? el('span', { class: 'pill', text: 'Not entered' })
          : el('span', { class: 'pill', text: 'Could not check' });
        const link = safeDiscordUrl(g.link);
        list.appendChild(el('div', { class: 'gw-card', style: '--i:' + i }, [
          el('div', { class: 'gw-head' }, [
            el('span', { class: 'gw-ico', 'aria-hidden': 'true', text: '🎁' }),
            el('div', { class: 'gw-title' }, [el('b', { text: g.prize }), el('small', { text: g.paused ? 'Paused with ' + fmtLeft(g.paused_left) + ' left' : 'Ends ' + fmtIn(g.ends) + ' · ' + fmtWhen(g.ends) })]),
            state
          ]),
          el('p', { class: 'gw-facts', text: [g.server, g.channel, plural(g.winners, 'winner')].join(' · ') }),
          link ? el('div', { class: 'gw-actions' }, [discordLink(link, g.entered ? 'Open in Discord' : 'Open in Discord to enter')]) : el('span')
        ]));
      });
    };
    filter.onpick = draw;
    draw();
    running.append(filter, list);
  }
  main.appendChild(running);
  const won = el('section', { class: 'dash-panel' }, [el('h3', { text: 'Giveaways you won' })]);
  if (!d.won.length) won.appendChild(el('p', { class: 'hint', text: 'No wins yet. Good luck!' }));
  else {
    const list = el('div', { class: 'case-list' });
    d.won.forEach(g => list.appendChild(el('div', { class: 'case-row' }, [
      el('div', { class: 'case-head' }, [el('span', { class: 'case-type', text: '🏆 ' + g.prize }), el('span', { class: 'gtag', text: g.server }), el('span', { class: 'case-when', text: g.ended ? fmtDay(g.ended) : '' })]),
      safeDiscordUrl(g.link) ? discordLink(g.link) : el('span')
    ])));
    won.appendChild(list);
  }
  main.appendChild(won);
}

function buildMeAccess(main, d) {
  const single = d.servers.length === 1 && ME_FILTER !== 'all';
  const names = {};
  d.servers.forEach(s => { names[s.id] = s.name; });
  const search = textInput('', { placeholder: 'Search commands', 'aria-label': 'Search commands' });
  const onlyMine = toggle(single ? 'Only show what I can use' : 'Only show what I can use somewhere', false);
  const list = el('div', { class: 'access-list' });
  let openName = null;
  function tagFor(c) {
    if (single) {
      return c.yes.length ? el('span', { class: 'gtag ok', text: 'Yes' }) : c.no.length ? el('span', { class: 'gtag no', text: 'No' }) : el('span', { class: 'gtag', text: 'Depends' });
    }
    const total = c.yes.length + c.no.length + c.maybe.length;
    if (c.yes.length === total) return el('span', { class: 'gtag ok', text: 'Everywhere' });
    if (!c.yes.length) return el('span', { class: 'gtag no', text: 'Nowhere' });
    return el('span', { class: 'gtag', text: c.yes.length + ' of ' + total + ' servers' });
  }
  function draw() {
    const q = search.value.trim().toLowerCase();
    list.replaceChildren();
    let shown = 0;
    d.commands.forEach(c => {
      if (onlyMine.input.checked && !c.yes.length) return;
      if (q && (c.name + ' ' + c.desc + ' ' + c.category).toLowerCase().indexOf(q) < 0) return;
      shown++;
      if (single) {
        list.appendChild(el('div', { class: 'access-row' }, [el('code', { text: c.usage }), el('span', { class: 'access-desc', text: c.desc }), tagFor(c)]));
        return;
      }
      const open = openName === c.name;
      const head = el('button', { class: 'access-head', type: 'button', 'aria-expanded': open ? 'true' : 'false' }, [
        el('code', { text: c.usage }), el('span', { class: 'access-desc', text: c.desc }), el('span', { class: 'access-tags' }, [tagFor(c)])
      ]);
      head.addEventListener('click', () => { openName = open ? null : c.name; draw(); });
      const item = el('div', { class: 'access-item' + (open ? ' open' : '') }, [head]);
      if (open) {
        const where = (label, ids, cls) => ids.length ? el('div', { class: 'where' }, [el('b', { text: label }), el('div', { class: 'chips' }, ids.map(id => el('span', { class: 'gtag ' + cls, text: names[id] || 'A server' })))]) : null;
        item.appendChild(el('div', { class: 'access-edit' }, [
          where('You can use it in', c.yes, 'ok'), where('You can\'t use it in', c.no, 'no'), where('Depends on the channel in', c.maybe, '')
        ].filter(Boolean)));
      }
      list.appendChild(item);
    });
    if (!shown) list.appendChild(el('p', { class: 'hint', style: 'padding:12px 14px;margin:0', text: 'Nothing matches.' }));
  }
  search.addEventListener('input', draw);
  onlyMine.input.addEventListener('change', draw);
  const panel = el('section', { class: 'dash-panel' }, [
    el('h3', { text: single ? 'Commands in ' + d.servers[0].name : 'Commands across your servers' }),
    el('p', { class: 'hint', text: single ? 'Based on your roles there and any changes the admins made.' : 'Click a command to see which servers let you use it. Based on your roles and any changes each server\'s admins made.' }),
    el('div', { class: 'dash-row', style: 'margin-bottom:10px' }, [search, onlyMine]), list
  ]);
  if (d.capped) panel.appendChild(el('p', { class: 'hint small', text: 'Showing your first 25 servers. Pick a server above to check any other one.' }));
  main.appendChild(panel);
  draw();
}

function loginsSection() {
  const list = el('div', { class: 'case-list' });
  const about = el('p', { class: 'hint small' });
  const others = smallBtn('Log out everywhere else');
  const msg = status();
  const panel = section('me-logins', 'Where you are logged in', 'Every browser that is logged in to Nexus as you. If you do not recognise one, log it out and change your Discord password.', [list, about, el('div', { class: 'form-actions' }, [others]), msg]);
  function draw(d) {
    list.replaceChildren.apply(list, d.sessions.map(s => el('div', { class: 'case-row' }, [
      el('div', { class: 'case-head' }, [
        el('span', { class: 'case-type', text: s.device + (s.country ? ' · ' + s.country : '') }),
        s.here ? el('span', { class: 'gtag ok', text: 'This browser' }) : el('span'),
        el('span', { class: 'case-when', text: 'Last used ' + fmtWhen(s.seen) })
      ]),
      el('p', { class: 'case-dur', text: 'Logged in ' + fmtWhen(s.started) })
    ])));
    about.textContent = 'You are logged out by yourself after ' + plural(d.idle_hours, 'hour') + ' without using it, and always after ' + plural(d.max_hours, 'hour') + '. A login only works in the browser and country it was made in. Nexus keeps this list in memory, not in its database.';
    others.disabled = d.sessions.length < 2;
  }
  async function load() {
    try { draw(await dashFetch('/api/me/sessions')); }
    catch (e) {
      if (e.loggedOut) return showLogin(e.message, true);
      if (e.status === 404) return panel.remove();
      msg.fail(e);
    }
  }
  others.addEventListener('click', async () => {
    const out = await run(others, msg, () => send('POST', '/auth/logout-others'), 'Done. Only this browser is still logged in.');
    if (out) load();
  });
  load();
  return panel;
}

function buildMePrivacy(main) {
  main.appendChild(loginsSection());
  main.appendChild(el('section', { class: 'dash-panel soon-card' }, [
    el('span', { class: 'soon-badge', text: 'Coming soon' }),
    el('h3', { text: 'Privacy' }),
    el('p', { text: 'Soon you will be able to see and manage the data Nexus keeps about you from here.' }),
    el('div', { class: 'actions' }, [el('a', { class: 'btn btn-outline', href: siteHref('privacy.html'), text: 'Read the privacy policy' })])
  ]));
}

const ADMIN_PAGES = {
  overview: { title: 'Overview', icon: 'dash', group: 'General', keys: 'home setup stats members', items: [] },
  general: { title: 'General', icon: 'gear', group: 'General', lead: 'Your prefixes, who can open this dashboard, time zones, the error log, who can use each command and every change made from here.', keys: 'prefix prefixes errors commands access permissions time zone timezone convert dashboard log history changes audit owner admins security 2fa two-factor', items: [
    { id: 'a-prefix', label: 'Prefixes' },
    { id: 'a-who', label: 'Dashboard access' },
    { id: 'a-times', label: 'Time zones' },
    { id: 'a-errors', label: 'Error log' },
    { id: 'a-access', label: 'Command access' },
    { id: 'a-dashlog', label: 'Dashboard log' }
  ] },
  snapshots: { title: 'Snapshots', icon: 'snap', group: 'General', lead: 'Save a copy of your roles, channels, permissions and Nexus settings, and put them back if something goes wrong.', keys: 'snapshot backup restore undo nuke raid rollback copy save', items: [
    { id: 'a-snap-list', label: 'Your snapshots' },
    { id: 'a-snap-auto', label: 'Automatic' },
    { id: 'a-snap-restore', label: 'Restore' }
  ] },
  ai: { title: 'AI', icon: 'ai', group: 'General', lead: 'Pick which AI model each AI feature uses, and how many tokens your members can use.', keys: 'ai model models gpt openai chatgpt luna terra sol astra effort thinking reasoning ask summaries token tokens usage limit limits budget', items: [
    { id: 'a-ai-models', label: 'Models' },
    { id: 'a-ai-usage', label: 'Token usage' }
  ] },
  moderation: { title: 'Moderation', icon: 'shield', group: 'Moderation', lead: 'AI that reads messages and scans images, what members are told when they are punished, roles that are immune, smart slowmode, and every case and staff note.', keys: 'cases case search notes warn ban kick mute immune slowmode slow mode ai scan messages images image safety pictures nsfw gore toxic bullying harassment hate threats', items: [
    { id: 'a-modsettings', label: 'Settings' },
    { id: 'a-ai-mod', label: 'AI Moderation' },
    { id: 'a-img-safety', label: 'Image Scanner' },
    { id: 'a-immunity', label: 'Immune Roles' },
    { id: 'a-slowmode', label: 'Smart Slowmode' },
    { id: 'a-cases', label: 'Case Menu' },
    { id: 'a-notes', label: 'Note Search' }
  ] },
  automod: { title: 'AutoMod', icon: 'bot', group: 'Moderation', needs: ['automod', 'profiles'], lead: 'Rules with your own limits and your own actions, profile checks, strikes that add up, and a record of everything Nexus did.', keys: 'spam flood links invites words filter caps emojis mentions files conditions rules strikes whitelist exempt skips logs quarantine profile profiles name names username nickname avatar staff tag new account hoist scan look at everyone', items: [
    { id: 'a-am-status', label: 'Overview' },
    { id: 'a-am-rules', label: 'Rules' },
    { id: 'a-pf-checks', label: 'Profile Checks' },
    { id: 'a-am-strikes', label: 'Strikes' },
    { id: 'a-am-skip', label: 'Whitelist' },
    { id: 'a-am-logs', label: 'Logging' },
    { id: 'a-am-activity', label: 'Activity' }
  ] },
  raids: { title: 'Raid Detector', icon: 'siren', group: 'Moderation', needs: ['raids', 'automod'], lead: 'Watches for unusual joins, messages and pings, locks the server down in stages, and opens it again when it is over. The honeypot is here too.', keys: 'raid raids lockdown lock joins mass join pings bots attack antiraid invites right now past raids honeypot', items: [
    { id: 'a-rd-live', label: 'Stages' },
    { id: 'a-rd-signals', label: 'Triggers' },
    { id: 'a-rd-stages', label: 'Stage Settings' },
    { id: 'a-rd-past', label: 'History' },
    { id: 'a-honeypot', label: 'Honeypot' }
  ] },
  nuke: { title: 'Anti-Nuke', icon: 'flame', group: 'Moderation', lead: 'Tracks every channel, role and punishment your staff and bots touch, and stops anyone who starts tearing the server apart.', keys: 'nuke antinuke heat mass delete channels roles bans hacked admin bot tripwire security trusted blast radius incidents', items: [
    { id: 'a-nk-live', label: 'Current Heat' },
    { id: 'a-nk-steps', label: 'Heat Setting' },
    { id: 'a-nk-trust', label: 'Trusted' },
    { id: 'a-nk-trip', label: 'Tripwires' },
    { id: 'a-nk-check', label: 'Security Check' },
    { id: 'a-nk-past', label: 'Past Nukes' }
  ] },
  guards: { title: 'Guards', icon: 'mask', group: 'Moderation', needs: ['automod', 'profiles', 'evasion?'], lead: 'Four guards that look at people instead of rules: scammers, hacked accounts, impersonators, and banned people who come back on another account.', keys: 'scam phishing links compromised hacked account mrbeast mr beast stolen impersonation impostor protect copy fake banner status evasion evade alt alts alternate second account ban bypass', items: [
    { id: 'a-am-scam', label: 'Scam Guard' },
    { id: 'a-am-hacked', label: 'Compromised Guard' },
    { id: 'a-pf-guard', label: 'Impersonation Guard' },
    { id: 'a-ev-guard', label: 'Evasion Guard' }
  ] },
  tickets: { title: 'Tickets', icon: 'ticket', group: 'Utility', lead: 'Support tickets with panels, forms, staff roles and saved transcripts.', keys: 'support panels categories transcripts', items: [
    { id: 'a-tk-overview', label: 'Overview' },
    { id: 'a-tk-open', label: 'Open tickets' },
    { id: 'a-tk-categories', label: 'Categories' },
    { id: 'a-tk-panels', label: 'Panels' },
    { id: 'a-tk-settings', label: 'Settings' },
    { id: 'a-tk-perms', label: 'Permissions' },
    { id: 'a-tk-blacklist', label: 'Blacklist' },
    { id: 'a-tk-history', label: 'Closed tickets' }
  ] },
  logging: { title: 'Logging', icon: 'log', group: 'Utility', lead: 'Pick a channel for each kind of server event Nexus should log.', keys: 'logs audit channels ignore', items: [
    { id: 'a-log-channels', label: 'Log channels' },
    { id: 'a-log-ignore', label: 'Ignored members' }
  ] },
  roles: { title: 'AutoRoles', icon: 'tag', group: 'Utility', lead: 'Roles new members get when they join, roles that come back when they rejoin, and roles that expire.', keys: 'autoroles auto roles join roles timed persistent', items: [
    { id: 'a-join-roles', label: 'Join roles' },
    { id: 'a-persist', label: 'Persistent roles' },
    { id: 'a-timed', label: 'Timed roles' }
  ] },
  statistics: { title: 'Statistics', icon: 'chart', group: 'Community', lead: 'Messages, voice time, joins and leaves, your busiest hours and most active members, plus Wrapped recaps posted for you.', keys: 'stats statistics graphs charts activity messages voice joins leaves members busiest hours heatmap top chatters wrapped recap summary weekly monthly yearly', items: [
    { id: 'a-st-glance', label: 'At a glance' },
    { id: 'a-st-graphs', label: 'Graphs' },
    { id: 'a-st-hours', label: 'Busiest hours' },
    { id: 'a-st-top', label: 'Top members' },
    { id: 'a-st-server', label: 'Server' },
    { id: 'a-wrapped', label: 'Wrapped recaps' },
    { id: 'a-wrapped-now', label: 'Post a recap now' }
  ] },
  giveaways: { title: 'Giveaways', icon: 'gift', group: 'Community', lead: 'Run giveaways with entry rules, pauses and rerolls.', keys: 'prize winners reroll', items: [
    { id: 'a-gw-new', label: 'New giveaway' },
    { id: 'a-gw-list', label: 'All giveaways' }
  ] },
  polls: { title: 'Polls', icon: 'poll', group: 'Community', lead: 'Polls with up to 20 options, anonymous voting, hidden results, vote weights, repeats and a chart when they end.', keys: 'vote voting survey question chart anonymous repeat recurring schedule', items: [
    { id: 'a-poll-new', label: 'New poll' },
    { id: 'a-poll-repeat', label: 'Repeating polls' },
    { id: 'a-poll-list', label: 'All polls' }
  ] },
  stage: { title: 'Stage Tools', icon: 'voice', group: 'Community', needs: ['stage?'], lead: 'Run stages without the chaos: a speaker queue, a timer, rules for who can speak, questions from the audience and a report at the end.', keys: 'stage stages speaker speakers queue raise hand hands timer questions q&a host town hall audience report', items: [
    { id: 'a-sg-live', label: 'Right now' },
    { id: 'a-sg-setup', label: 'Setup' },
    { id: 'a-sg-speak', label: 'Speaking' },
    { id: 'a-sg-ask', label: 'Questions' },
    { id: 'a-sg-reports', label: 'Reports' }
  ] },
  starboard: { title: 'Starboard', icon: 'starb', group: 'Community', lead: 'Repost the messages people love most to a starboard channel, and crown the most starred members each month.', keys: 'stars highlights hall of fame leaderboard', items: [
    { id: 'a-starboard', label: 'Starboard' },
    { id: 'a-hof', label: 'Hall of Fame' }
  ] },
  reactor: { title: 'Reactor', icon: 'react', group: 'Community', lead: 'Emoji reactions on messages that match your rules, AI reactions that fit the chat, and role menus with buttons, dropdowns or reactions.', keys: 'react reactions emoji emojis auto react autoreact ai reaction roles role menu self roles buttons dropdown', items: [
    { id: 'a-rx-random', label: 'Reaction rules' },
    { id: 'a-rx-ai', label: 'AI reactions' },
    { id: 'a-rx-roles', label: 'Role menus' }
  ] },
  leveling: { title: 'Leveling', icon: 'level', group: 'Community', lead: 'XP for chatting and voice, levels, role rewards, rank cards and leaderboards.', keys: 'level levels leveling xp exp rank rank card leaderboard top rewards role rewards boost boosts double xp multiplier milestones', items: [
    { id: 'a-lv-earning', label: 'Earning XP' },
    { id: 'a-lv-boosts', label: 'Boosts and events' },
    { id: 'a-lv-messages', label: 'Level-up messages' },
    { id: 'a-lv-rewards', label: 'Role rewards' },
    { id: 'a-lv-card', label: 'Rank card' },
    { id: 'a-lv-board', label: 'Leaderboard posts' },
    { id: 'a-lv-members', label: 'Members' }
  ] },
  subscriptions: { title: 'Subscriptions', icon: 'card', local: true, lead: 'Premium for this server.', keys: 'premium billing plan', items: [] },
  privacy: { title: 'Privacy', icon: 'lock', lead: 'Keep this server off the website, or ask for its data to be deleted.', keys: 'data wipe delete listing', items: [
    { id: 'a-listing', label: 'Website listing' },
    { id: 'a-wipe', label: 'Data wipe' }
  ] }
};
const SETUP_AREAS = ['automod', 'raids', 'nuke', 'tickets', 'logging', 'roles', 'statistics', 'giveaways', 'polls', 'starboard'];
const ADMIN_BUILDERS = {
  overview: (m, g, d) => buildOverview(m, g, d),
  polls: (m, g, d) => buildPolls(m, g, d),
  general: (m, g, d) => buildGeneral(m, g, d),
  snapshots: (m, g, d) => buildSnapshots(m, g, d),
  moderation: (m, g, d) => buildModeration(m, g, d),
  automod: (m, g, d) => buildAutomod(m, g, d),
  raids: (m, g, d) => buildRaids(m, g, d),
  nuke: (m, g, d) => buildNuke(m, g, d),
  guards: (m, g, d) => buildGuards(m, g, d),
  stage: (m, g, d) => buildStage(m, g, d),
  tickets: (m, g, d) => buildTickets(m, g, d),
  logging: (m, g, d) => buildLogging(m, g, d),
  roles: (m, g, d) => buildRoles(m, g, d),
  starboard: (m, g, d) => buildStarboard(m, g, d),
  reactor: (m, g, d) => buildReactor(m, g, d),
  leveling: (m, g, d) => buildLeveling(m, g, d),
  ai: (m, g, d) => buildAI(m, g, d),
  statistics: (m, g, d) => buildStatistics(m, g, d),
  giveaways: (m, g, d) => buildGiveaways(m, g, d),
  subscriptions: (m, g, d) => buildSubscriptions(m, g, d),
  privacy: (m, g, d) => buildPrivacy(m, g, d)
};

async function showAdmin(user, guild, page, focus) {
  if (!leaveOk()) return;
  if (page === 'wrapped') { page = 'statistics'; focus = focus || 'a-wrapped'; }
  if (page === 'profiles') { page = focus === 'a-pf-guard' ? 'guards' : 'automod'; focus = focus === 'a-pf-guard' ? focus : 'a-pf-checks'; }
  if (!ADMIN_PAGES[page]) page = 'overview';
  AT = { guild: guild.id, page: page };
  const def = ADMIN_PAGES[page];
  const frame = appFrame(user, { server: guild }, page);
  const main = frame.page;
  const head = page === 'overview' ? frame.head('Hello, ' + user.name, null) : frame.head(def.title, def.lead, def.icon);
  main.reload = () => showAdmin(user, guild, page);
  main.go = (key, at) => showAdmin(user, guild, key, at);
  main.user = user;
  if (def.local) return ADMIN_BUILDERS[page](main, guild, null);
  const wait = loading(main, 'Loading settings...');
  let data;
  try {
    if (def.needs) {
      const parts = await Promise.all(def.needs.map(async name => {
        const key = name.replace('?', '');
        try { return [key, await dashFetch(guildPath(guild.id, '/' + key))]; }
        catch (e) { if (key !== name && e.status === 404) return [key, null]; throw e; }
      }));
      data = Object.fromEntries(parts);
    } else data = await dashFetch(guildPath(guild.id, '/' + page));
  } catch (e) {
    return failInto(main, e, [head]);
  }
  wait.remove();
  ADMIN_BUILDERS[page](main, guild, data);
  frame.sections(def.items);
  if (focus) requestAnimationFrame(() => jumpTo(focus));
}

function whoSection(guild, info) {
  const safety = el('p', { class: 'hint small', text: info.needs_2fa
    ? 'This server asks its moderators for two-factor authentication, so Nexus only lets people in who have it turned on in Discord.'
    : 'Want more safety? Turn on two-factor authentication for moderators in Discord, under Server Settings > Safety Setup. Nexus then asks for it here too.' });
  if (!info.is_owner) {
    const said = { admins: 'Everyone with the Administrator permission can open this dashboard.', picked: 'Only administrators the server owner picked can open this dashboard.', owner: 'Only the server owner can open this dashboard.' };
    return section('a-who', 'Who can open this dashboard', (said[info.mode] || said.admins) + ' Only the server owner can change this.', [safety]);
  }
  const mode = segmented([['admins', 'Every administrator'], ['picked', 'People I pick'], ['owner', 'Only me']], info.mode, 'Who can open this dashboard');
  const boxes = info.people.map(p => { const t = toggle(p.name + (p.user && p.user !== p.name ? ' (' + p.user + ')' : ''), p.picked); t.who = p.id; return t; });
  const picks = el('div', { class: 'who-list' }, boxes.length ? boxes : [el('p', { class: 'hint', text: 'Nobody else here has the Administrator permission.' })]);
  const save = el('button', { class: 'btn btn-primary', type: 'button', text: 'Save' });
  const msg = status();
  const draw = () => { picks.hidden = mode.value !== 'picked'; };
  mode.onpick = draw;
  draw();
  save.addEventListener('click', () => {
    const users = mode.value === 'picked' ? boxes.filter(t => t.input.checked).map(t => t.who) : [];
    run(save, msg, () => send('PUT', guildPath(guild.id, '/dashboard-access'), { mode: mode.value, users: users }), 'Saved. It works right away.');
  });
  return section('a-who', 'Who can open this dashboard', 'Administrators can open this dashboard, change every setting and read your logs. If one of their accounts gets hacked, so can the hacker. Pick who really needs it. You always keep access.', [
    mode, picks, safety, el('div', { class: 'form-actions' }, [save]), msg
  ]);
}

function buildGeneral(main, guild, data) {
  let prefixes = Array.isArray(data.prefixes) && data.prefixes.length ? data.prefixes.slice() : [data.prefix || '-'];
  const prefixLimit = data.prefix_limit || 3;
  const prefixChips = el('div', { class: 'chips' });
  const prefixCount = el('p', { class: 'hint small' });
  const input = textInput('', { maxlength: '5', 'aria-label': 'New prefix', placeholder: 'Like ! or nx-', spellcheck: 'false' });
  const add = el('button', { class: 'btn btn-primary', type: 'button', text: 'Add prefix' });
  const msg = status();
  function drawPrefixes() {
    prefixChips.replaceChildren();
    prefixes.forEach(p => {
      if (prefixes.length > 1) prefixChips.appendChild(chip(p, () => savePrefixes(prefixes.filter(x => x !== p), 'Removed ' + p + '.')));
      else prefixChips.appendChild(chip(p));
    });
    const full = prefixes.length >= prefixLimit;
    prefixCount.textContent = prefixes.length + ' of ' + prefixLimit + ' prefixes' + (full ? '. Remove one to add another.' : '');
    input.disabled = full;
    add.disabled = full;
  }
  async function savePrefixes(next, done) {
    const out = await run(null, msg, () => send('PUT', guildPath(guild.id, '/prefix'), { prefixes: next }));
    if (!out) return false;
    prefixes = Array.isArray(out.prefixes) ? out.prefixes : next;
    drawPrefixes();
    msg.set(done + ' Nexus answers to ' + prefixes.join(', ') + ' in this server.', 'ok');
    return true;
  }
  async function addPrefix() {
    const value = input.value.trim();
    if (!value) return;
    if (prefixes.includes(value)) { msg.set(value + ' is already a prefix.', 'bad'); return; }
    if (await savePrefixes(prefixes.concat([value]), 'Added ' + value + '.')) input.value = '';
  }
  add.addEventListener('click', addPrefix);
  input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); addPrefix(); } });
  drawPrefixes();
  main.appendChild(section('a-prefix', 'Prefixes', 'The characters or short words that go before commands. Nexus answers to every prefix on this list. Each one can be up to 5 characters with no spaces. Mentioning Nexus always works too.', [
    prefixChips, prefixCount, el('div', { class: 'dash-row' }, [input, add]), msg
  ]));

  if (data.dashboard_access) main.appendChild(whoSection(guild, data.dashboard_access));

  const times = toggle('Convert times automatically when someone writes one, like 8pm or 20:30', data.times_auto);
  const timesMsg = status();
  times.input.addEventListener('change', async () => {
    const want = times.input.checked;
    const out = await run(times.input, timesMsg, () => send('PUT', guildPath(guild.id, '/times'), { auto: want }),
      want ? 'On. Times from members who set a zone get converted.' : 'Off. Members can still use Apps > Convert times.');
    if (!out) times.input.checked = !want;
  });
  main.appendChild(section('a-times', 'Time zones', 'Members save their zone with /timezone set. When one of them writes a time, Nexus replies with it in everyone\'s own time, using Discord timestamps. At most once every 30 seconds per channel. Anyone can also right-click a message and pick Apps > Convert times.', [
    times, timesMsg
  ]));

  const errPanel = section('a-errors', 'Error log', 'Things Nexus tried to do in this server but could not, such as giving a role that sits above its own. The newest is at the top. Up to 200 are kept for 30 days.');
  const errList = el('div', { class: 'case-list' });
  function drawErrors(items) {
    errList.replaceChildren();
    if (!items.length) { errList.appendChild(el('p', { class: 'hint', style: 'padding:12px 14px;margin:0', text: 'No errors. Everything is working.' })); return; }
    items.forEach(x => errList.appendChild(el('div', { class: 'case-row' }, [
      el('div', { class: 'case-head' }, [el('span', { class: 'case-type', text: x.source }), el('span', { class: 'case-when', text: fmtWhen(x.time) })]),
      el('p', { text: x.message })
    ])));
  }
  drawErrors(data.errors);
  const clear = el('button', { class: 'btn btn-outline', type: 'button', text: 'Clear the log' });
  const clearMsg = status();
  clear.addEventListener('click', async () => {
    if (!confirm('Clear every error in the log for this server?')) return;
    const out = await run(clear, clearMsg, () => send('POST', guildPath(guild.id, '/errors/clear')), 'Cleared.');
    if (out) drawErrors([]);
  });
  errPanel.appendChild(errList);
  errPanel.appendChild(el('div', { style: 'margin-top:12px' }, [clear, clearMsg]));
  main.appendChild(errPanel);

  const accPanel = section('a-access', 'Command access', 'Let roles or members use a command without its usual permission, or change which permission it needs. This is the same as the -permission command. Locked commands can never be changed.');
  const search = textInput('', { placeholder: 'Search commands', 'aria-label': 'Search commands' });
  const changedOnly = toggle('Only show changed commands', false);
  const list = el('div', { class: 'access-list' });
  const byName = {};
  data.commands.forEach(c => { byName[c.name] = c; });

  function editor(c) {
    const box = el('div', { class: 'access-edit' });
    const msg = status();
    async function change(kind, value, on) {
      const out = await run(null, msg, () => send('PUT', guildPath(guild.id, '/access'), { command: c.name, kind: kind, value: value, on: on }));
      if (out) { byName[c.name] = out.command; draw(c.name); }
    }
    const permSel = select(data.permissions, c.permission ? 'Use its usual permission (' + c.default + ')' : 'Usual permission: ' + c.default);
    if (c.permission) permSel.value = c.permission;
    permSel.addEventListener('change', () => change('permission', permSel.value, !!permSel.value));
    box.appendChild(el('label', { class: 'field-label', text: 'Permission it needs' }));
    box.appendChild(permSel);

    box.appendChild(el('label', { class: 'field-label', text: 'Roles that can always use it' }));
    const roleChips = el('div', { class: 'chips' });
    c.roles.forEach(r => roleChips.appendChild(chip(r.name, () => change('role', r.id, false))));
    if (!c.roles.length) roleChips.appendChild(el('span', { class: 'hint', text: 'None' }));
    const roleSel = select(data.roles.filter(r => !c.roles.some(x => x.id === r.id)), 'Add a role...');
    roleSel.addEventListener('change', () => { if (roleSel.value) change('role', roleSel.value, true); });
    box.appendChild(roleChips);
    box.appendChild(roleSel);

    box.appendChild(el('label', { class: 'field-label', text: 'Members who can always use it' }));
    const userChips = el('div', { class: 'chips' });
    c.users.forEach(u => userChips.appendChild(chip(u.name, () => change('user', u.id, false))));
    if (!c.users.length) userChips.appendChild(el('span', { class: 'hint', text: 'None' }));
    const userId = textInput('', { placeholder: 'Member user ID', inputmode: 'numeric' });
    const addUser = el('button', { class: 'btn btn-outline', type: 'button', text: 'Add' });
    addUser.addEventListener('click', () => { if (userId.value.trim()) change('user', userId.value.trim(), true); });
    box.appendChild(userChips);
    box.appendChild(el('div', { class: 'dash-row' }, [userId, addUser]));
    box.appendChild(msg);
    return box;
  }

  let openName = null;
  function draw(keepOpen) {
    if (keepOpen !== undefined) openName = keepOpen;
    const q = search.value.trim().toLowerCase();
    list.replaceChildren();
    let shown = 0;
    data.commands.forEach(base => {
      const c = byName[base.name];
      const changed = c.permission || c.roles.length || c.users.length;
      if (changedOnly.input.checked && !changed) return;
      if (q && (c.name + ' ' + c.desc + ' ' + c.category).toLowerCase().indexOf(q) < 0) return;
      shown++;
      const tags = el('span', { class: 'access-tags' });
      if (c.locked) tags.appendChild(el('span', { class: 'gtag', text: '🔒 Locked' }));
      else if (changed) tags.appendChild(el('span', { class: 'gtag ok', text: 'Changed' }));
      tags.appendChild(el('span', { class: 'gtag', text: c.permission_label || c.default }));
      const head = el('button', { class: 'access-head', type: 'button', 'aria-expanded': openName === c.name ? 'true' : 'false' }, [
        el('code', { text: c.usage }), el('span', { class: 'access-desc', text: c.desc }), tags
      ]);
      const row = el('div', { class: 'access-item' + (openName === c.name ? ' open' : '') }, [head]);
      if (c.locked) head.disabled = true;
      else head.addEventListener('click', () => draw(openName === c.name ? null : c.name));
      if (openName === c.name && !c.locked) row.appendChild(editor(c));
      list.appendChild(row);
    });
    if (!shown) list.appendChild(el('p', { class: 'hint', style: 'padding:12px 14px;margin:0', text: 'Nothing matches.' }));
  }
  search.addEventListener('input', () => draw());
  changedOnly.input.addEventListener('change', () => draw());
  accPanel.appendChild(el('div', { class: 'dash-row', style: 'margin-bottom:10px' }, [search, changedOnly]));
  accPanel.appendChild(list);
  main.appendChild(accPanel);
  draw();

  main.appendChild(dashLogSection(guild));
}

function planLock(title, plan, what) {
  const need = (plan && plan.need_name) || 'Plus';
  return el('div', { class: 'plan-lock' }, [
    dIcon('lock', 'plan-lock-ico'),
    el('div', { class: 'plan-lock-text' }, [
      el('b', { text: title + ' needs ' + need + ' or Pro' }),
      el('p', { class: 'hint', text: what + ' This server is on the ' + ((plan && plan.tier_name) || 'Free') + ' plan.' })
    ]),
    el('a', { class: 'btn btn-primary btn-small', href: siteHref('premium.html'), text: 'See the plans' })
  ]);
}

function dashLogSection(guild) {
  const panel = section('a-dashlog', 'Dashboard log', 'Every change made to Nexus from this dashboard, who made it and when. The newest is at the top.');
  const body = el('div', {}, [el('p', { class: 'hint', text: 'Loading...' })]);
  panel.appendChild(body);
  const q = textInput('', { placeholder: 'Search the changes', 'aria-label': 'Search the dashboard log', maxlength: '60' });
  const areaSel = select([], 'Every area');
  areaSel.setAttribute('aria-label', 'Area');
  const list = el('div', { class: 'case-list' });
  const pager = el('div', { class: 'dash-row', style: 'margin-top:10px' });
  const keep = el('p', { class: 'hint small', style: 'margin:10px 0 0' });
  const msg = status();
  let built = false;
  let page = 0;
  let timer = null;
  async function load(p) {
    page = p;
    let out;
    try {
      out = await dashFetch(guildPath(guild.id, '/dashlog?page=' + page + '&area=' + encodeURIComponent(areaSel.value) + '&q=' + encodeURIComponent(q.value.trim())));
    } catch (e) {
      if (e.loggedOut) return showLogin(e.message, true);
      if (!built) body.replaceChildren(msg);
      msg.set(e.message, 'bad');
      return;
    }
    if (out.locked) {
      body.replaceChildren(planLock('The dashboard log', out.plan, 'See every change made from the dashboard, who made it and when, for up to 90 days.'));
      return;
    }
    if (!built) {
      built = true;
      body.replaceChildren(el('div', { class: 'dash-row', style: 'margin-bottom:10px' }, [q, areaSel]), msg, list, pager, keep);
    }
    if (areaSel.options.length === 1) out.areas.forEach(a => areaSel.appendChild(el('option', { value: a.id, text: a.name })));
    keep.textContent = 'Your plan keeps ' + out.days + ' days of changes.';
    msg.set('');
    list.replaceChildren();
    if (!out.entries.length) list.appendChild(el('p', { class: 'hint', text: page ? 'No older changes.' : (q.value.trim() || areaSel.value ? 'Nothing matches.' : 'No changes yet. They show up here as soon as someone saves something.') }));
    out.entries.forEach(x => list.appendChild(el('div', { class: 'case-row' }, [
      el('div', { class: 'case-head' }, [el('span', { class: 'case-type', text: x.area_name }), el('b', { class: 'log-who', text: x.user }), el('span', { class: 'case-when', text: fmtWhen(x.time) })]),
      el('p', { text: x.detail })
    ])));
    pager.replaceChildren();
    if (page > 0) { const prev = smallBtn('← Newer'); prev.addEventListener('click', () => load(page - 1)); pager.appendChild(prev); }
    if (out.more) { const next = smallBtn('Older →'); next.addEventListener('click', () => load(page + 1)); pager.appendChild(next); }
  }
  q.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => load(0), 300); });
  areaSel.addEventListener('change', () => load(0));
  load(0);
  return panel;
}

function fmtSize(bytes) {
  if (!bytes) return '0 KB';
  return bytes < 1024 * 1024 ? Math.max(1, Math.round(bytes / 1024)) + ' KB' : (bytes / 1024 / 1024).toFixed(1) + ' MB';
}

const SNAP_PARTS = [
  ['missing_roles', 'Deleted roles'], ['missing_channels', 'Deleted channels'],
  ['changed_roles', 'Changed roles'], ['changed_channels', 'Changed channels'],
  ['new_roles', 'New roles since'], ['new_channels', 'New channels since']
];

function buildSnapshots(main, guild, data) {
  if (data.locked) {
    main.appendChild(section('a-snap-list', 'Snapshots', null, [
      planLock('Server snapshots', data.plan, 'Save your roles, channels, permissions and Nexus settings, and put them back after a raid, a bad edit or a rogue admin.'),
      data.snapshots.length ? el('p', { class: 'hint small', style: 'margin:12px 0 0', text: 'The ' + plural(data.snapshots.length, 'snapshot') + ' you already took are kept, and you can use them again when you upgrade.' }) : el('span')
    ]));
    return;
  }
  let state = data;
  let selected = null;
  let polling = false;

  const meter = el('div', { class: 'meter-card' });
  const name = textInput('', { maxlength: '60', placeholder: 'Name it, like Before the rework', 'aria-label': 'Snapshot name' });
  const take = el('button', { class: 'btn btn-primary', type: 'button', text: 'Take a snapshot' });
  const takeMsg = status();
  const list = el('div', { class: 'case-list' });
  const listPanel = section('a-snap-list', 'Your snapshots', 'A snapshot saves your roles, channels, categories, permissions, server settings and Nexus settings. It does not save members, messages, emojis or webhooks.', [
    meter, el('div', { class: 'dash-row' }, [name, take]), takeMsg, el('div', { style: 'margin-top:14px' }, [list])
  ]);
  main.appendChild(listPanel);

  function manualCount() { return state.snapshots.filter(s => s.kind === 'manual').length; }

  function drawList() {
    const used = manualCount();
    meter.replaceChildren(
      el('div', { class: 'meter-top' }, [
        el('span', {}, [el('b', { text: String(used) }), ' of ' + state.limit + ' snapshots']),
        el('span', { class: 'hint', text: 'Automatic snapshots do not count toward this.' })
      ]),
      el('div', { class: 'meter' }, [el('i', { style: 'width:' + Math.min(100, Math.round(used / Math.max(1, state.limit) * 100)) + '%' })])
    );
    take.disabled = used >= state.limit;
    name.disabled = take.disabled;
    list.replaceChildren();
    if (!state.snapshots.length) { list.appendChild(el('p', { class: 'hint', text: 'No snapshots yet. Take one now so you have something to go back to.' })); return; }
    state.snapshots.forEach(s => {
      const rowMsg = status();
      const use = smallBtn('Restore from this');
      const ren = smallBtn('Rename');
      const del = smallBtn('Delete', 'danger');
      const title = el('b', { class: 'snap-name', text: s.name });
      const row = el('div', { class: 'case-row snap-row' + (selected === s.id ? ' on' : '') }, [
        el('div', { class: 'case-head' }, [
          el('span', { class: 'gtag' + (s.kind === 'auto' ? ' off' : ''), text: s.kind === 'auto' ? 'Automatic' : 'Saved' }),
          title, el('span', { class: 'case-when', text: fmtWhen(s.time) })
        ]),
        el('p', { class: 'case-dur', text: plural(s.roles, 'role') + ', ' + plural(s.channels, 'channel') + ', ' + fmtSize(s.size) + (s.kind === 'manual' ? '. Taken by ' + s.by + '.' : '.') }),
        el('div', { class: 'dash-row', style: 'margin-top:8px' }, s.can_delete === false ? [use, ren] : [use, ren, del]), rowMsg
      ]);
      use.addEventListener('click', () => { pick(s.id); jumpTo('a-snap-restore'); });
      ren.addEventListener('click', () => {
        const box = textInput(s.name, { maxlength: '60', 'aria-label': 'New name' });
        const ok = smallBtn('Save');
        ok.addEventListener('click', async () => {
          const out = await run(ok, rowMsg, () => send('PUT', guildPath(guild.id, '/snapshots/' + s.id), { name: box.value }), 'Renamed.');
          if (out) { state = out; drawAll(); }
        });
        title.replaceWith(el('span', { class: 'dash-row' }, [box, ok]));
        ren.remove();
        box.focus();
      });
      del.addEventListener('click', async () => {
        if (!confirm('Delete the snapshot "' + s.name + '"? This cannot be undone.')) return;
        const out = await run(del, rowMsg, () => send('DELETE', guildPath(guild.id, '/snapshots/' + s.id)), 'Deleted.');
        if (out) { if (selected === s.id) selected = null; state = out; drawAll(); }
      });
      list.appendChild(row);
    });
  }

  take.addEventListener('click', async () => {
    const out = await run(take, takeMsg, () => send('POST', guildPath(guild.id, '/snapshots'), { name: name.value.trim() }), 'Snapshot saved.');
    if (out) { name.value = ''; state = out; drawAll(); }
  });
  name.addEventListener('keydown', e => { if (e.key === 'Enter' && !take.disabled) take.click(); });

  const every = state.auto.every_hours === 24 ? 'every day' : 'every week';
  const auto = toggle('Take a snapshot automatically ' + every, state.auto.on);
  const autoMsg = status();
  const autoLast = el('p', { class: 'hint small' });
  auto.input.addEventListener('change', async () => {
    const want = auto.input.checked;
    const out = await run(auto.input, autoMsg, () => send('PUT', guildPath(guild.id, '/snapshots/auto'), { on: want }), want ? 'On. The first one is taken within half an hour.' : 'Off.');
    if (out) { state = out; drawAll(); } else auto.input.checked = !want;
  });
  main.appendChild(section('a-snap-auto', 'Automatic snapshots', 'Nexus keeps the latest 2 automatic snapshots and replaces the oldest each time. Pro takes one every day, Plus every week.', [auto, autoMsg, autoLast]));

  const restorePanel = section('a-snap-restore', 'Restore', 'Pick a snapshot to see what changed since, then choose what to put back.');
  const snapSel = select([], 'Pick a snapshot...');
  snapSel.setAttribute('aria-label', 'Snapshot to restore');
  const compareBox = el('div', { class: 'snap-compare' });
  const progress = el('div', { class: 'snap-progress', hidden: '' });
  restorePanel.appendChild(snapSel);
  restorePanel.appendChild(compareBox);
  restorePanel.appendChild(progress);
  main.appendChild(restorePanel);

  function drawSelect() {
    snapSel.replaceChildren(el('option', { value: '', text: 'Pick a snapshot...' }));
    state.snapshots.forEach(s => snapSel.appendChild(el('option', { value: s.id, text: s.name + ' (' + fmtWhen(s.time) + ')' })));
    snapSel.value = selected && state.snapshots.some(s => s.id === selected) ? selected : '';
  }

  function drawAll() {
    drawList();
    autoLast.textContent = state.auto.on ? (state.auto.last ? 'Last automatic snapshot: ' + fmtWhen(state.auto.last) + '.' : 'Waiting for the first automatic snapshot.') : '';
    drawSelect();
    if (selected && !state.snapshots.some(s => s.id === selected)) { selected = null; compareBox.replaceChildren(); }
  }

  function pick(id) {
    selected = id;
    snapSel.value = id;
    drawList();
    compare();
  }
  snapSel.addEventListener('change', () => { if (snapSel.value) pick(snapSel.value); else { selected = null; compareBox.replaceChildren(); drawList(); } });

  async function compare() {
    const id = selected;
    compareBox.replaceChildren(el('p', { class: 'hint', text: 'Checking what changed...' }));
    let out;
    try {
      out = await dashFetch(guildPath(guild.id, '/snapshots/' + id + '/compare'));
    } catch (e) {
      if (e.loggedOut) return showLogin(e.message, true);
      compareBox.replaceChildren(el('div', { class: 'callout warn', text: e.message }));
      return;
    }
    if (id !== selected) return;
    drawCompare(out);
  }

  function drawCompare(out) {
    const c = out.changes;
    const kids = [];
    if (c.same) kids.push(el('div', { class: 'callout', text: 'Nothing has changed since this snapshot. Your roles, channels and server settings match it.' }));
    const grid = el('div', { class: 'snap-grid' });
    SNAP_PARTS.forEach(p => {
      const part = c[p[0]];
      const box = el('div', { class: 'snap-part' + (part.count ? ' has' : '') }, [
        el('span', { class: 'snap-count', text: String(part.count) }), el('b', { text: p[1] })
      ]);
      if (part.names.length) box.appendChild(el('p', { class: 'hint small', text: part.names.join(', ') + (part.count > part.names.length ? ' and ' + (part.count - part.names.length) + ' more' : '') }));
      grid.appendChild(box);
    });
    kids.push(grid);
    if (c.server) kids.push(el('p', { class: 'hint', text: 'The server name or settings changed too.' }));
    if (out.missing_permissions.length) kids.push(el('div', { class: 'callout warn', text: 'Nexus is missing ' + out.missing_permissions.join(', ') + '. Give it those permissions so the restore can work.' }));

    const opts = {
      missing: toggle('Bring back deleted roles and channels (' + (c.missing_roles.count + c.missing_channels.count) + ')', c.missing_roles.count + c.missing_channels.count > 0),
      revert: toggle('Put back roles and channels that were changed (' + (c.changed_roles.count + c.changed_channels.count) + ')', c.changed_roles.count + c.changed_channels.count > 0),
      settings: toggle('Put back Nexus settings, like prefixes, AutoMod, logging, tickets and autoroles', false),
      server: toggle('Put back the server name and settings', false),
      remove_new: toggle('Delete roles and channels made after the snapshot (' + (c.new_roles.count + c.new_channels.count) + ')', false)
    };
    opts.remove_new.classList.add('danger-toggle');
    const held = state.is_owner === false ? state.owner_options || [] : [];
    held.forEach(k => { delete opts[k]; });
    const typed = textInput('', { placeholder: 'Type RESTORE', 'aria-label': 'Type RESTORE to confirm', maxlength: '7', spellcheck: 'false' });
    const go = el('button', { class: 'btn btn-danger', type: 'button', text: 'Restore', disabled: '' });
    const msg = status();
    function ready() {
      const any = Object.keys(opts).some(k => opts[k].input.checked);
      go.disabled = !(any && typed.value === 'RESTORE');
    }
    Object.keys(opts).forEach(k => opts[k].input.addEventListener('change', ready));
    typed.addEventListener('input', ready);
    go.addEventListener('click', async () => {
      const options = {};
      Object.keys(opts).forEach(k => { options[k] = opts[k].input.checked; });
      if (options.remove_new && !confirm('Nexus will delete every role and channel made after this snapshot, with all their messages. This cannot be undone. Go ahead?')) return;
      const res = await run(go, msg, () => send('POST', guildPath(guild.id, '/snapshots/' + selected + '/restore'), { confirm: typed.value, options: options }), 'Restore started.');
      if (res) { typed.value = ''; ready(); showJob(res.job); }
    });
    kids.push(el('div', { class: 'snap-opts' }, Object.keys(opts).map(k => opts[k])));
    kids.push(el('ul', { class: 'danger-list' }, [
      el('li', { text: 'Restored channels come back empty. Messages, members and bans are not in snapshots.' }),
      el('li', { text: 'Nexus can only change roles below its own role, and only give permissions it has itself.' }),
      el('li', { text: 'Big servers can take a few minutes. You can leave this page while it runs.' })
    ].concat(held.length ? [el('li', { text: 'Only the server owner can put back the server name and settings, put back anti-nuke settings, or delete newer roles and channels.' })] : [])));
    kids.push(el('div', { class: 'dash-row' }, [typed, go]));
    kids.push(msg);
    compareBox.replaceChildren.apply(compareBox, kids);
    ready();
  }

  function showJob(job) {
    if (!job) return;
    progress.hidden = false;
    const pct = job.total ? Math.min(100, Math.round(job.done / job.total * 100)) : (job.running ? 0 : 100);
    const head = el('div', { class: 'meter-top' }, [
      el('span', {}, [el('b', { text: pct + '%' }), ' ' + job.stage]),
      el('span', { class: 'hint', text: (job.running ? 'Restoring "' : 'Restore of "') + job.name + '". Step ' + Math.min(job.done, job.total) + ' of ' + job.total })
    ]);
    const kids = [head, el('div', { class: 'meter' }, [el('i', { style: 'width:' + pct + '%' })])];
    if (job.running) {
      const stop = smallBtn('Stop', 'danger');
      const stopMsg = status();
      stop.addEventListener('click', async () => {
        const out = await run(stop, stopMsg, () => send('POST', guildPath(guild.id, '/snapshots/job/stop')), 'Stopping after the current step.');
        if (out) showJob(out.job);
      });
      kids.push(el('div', { class: 'dash-row', style: 'margin-top:10px' }, [stop]), stopMsg);
    } else {
      const done = { done: 'The restore finished.', stopped: 'The restore was stopped. Anything already done stays done.', failed: 'The restore stopped early because something went wrong.' };
      kids.push(el('p', { class: 'snap-result ' + (job.result === 'done' ? 'ok' : 'bad'), text: done[job.result] || 'The restore ended.' }));
    }
    if (job.problems.length) {
      kids.push(el('b', { class: 'field-label', text: 'Things Nexus could not do' }));
      kids.push(el('ul', { class: 'danger-list' }, job.problems.map(p => el('li', { text: p }))));
    }
    progress.replaceChildren(el('div', { class: 'meter-card' }, kids));
    if (job.running) poll();
  }

  async function poll() {
    if (polling) return;
    polling = true;
    while (document.body.contains(progress)) {
      await new Promise(r => setTimeout(r, 1500));
      if (!document.body.contains(progress)) break;
      let out;
      try {
        out = await dashFetch(guildPath(guild.id, '/snapshots/job'));
      } catch (e) {
        if (e.loggedOut) { polling = false; return showLogin(e.message, true); }
        continue;
      }
      polling = false;
      showJob(out.job);
      if (!out.job || !out.job.running) {
        if (selected) compare();
        return;
      }
      polling = true;
    }
    polling = false;
  }

  drawAll();
  if (state.job) showJob(state.job);
}

function listPicker(items, max, placeholder, noun, initial) {
  let picked = (initial || []).slice();
  const chips = el('div', { class: 'chips' });
  const sel = select([], placeholder);
  const box = el('div', { class: 'picker' }, [chips, sel]);
  const byId = {};
  items.forEach(x => { byId[x.id] = x.name; });
  function draw() {
    chips.replaceChildren();
    picked.forEach(id => chips.appendChild(chip(byId[id] || 'Deleted ' + noun, () => { picked = picked.filter(x => x !== id); draw(); })));
    if (!picked.length) chips.appendChild(el('span', { class: 'chip-none', text: 'None' }));
    sel.replaceChildren(el('option', { value: '', text: picked.length >= max ? 'Up to ' + plural(max, noun) : placeholder }));
    sel.disabled = picked.length >= max;
    items.filter(x => picked.indexOf(x.id) < 0).forEach(x => sel.appendChild(el('option', { value: x.id, text: x.name })));
  }
  sel.addEventListener('change', () => {
    if (sel.value && picked.length < max && picked.indexOf(sel.value) < 0) { picked.push(sel.value); draw(); }
  });
  draw();
  box.get = () => picked.slice();
  return box;
}

function fmtDelay(s) {
  if (!s) return 'Off';
  return s < 60 ? s + ' seconds' : (s === 60 ? '1 minute' : (s / 60) + ' minutes');
}

function slowmodeSection(guild, data) {
  const sm = data.slowmode;
  const panel = section('a-slowmode', 'Smart Slowmode', 'Nexus learns how busy each channel usually is from its last 14 days. When chat gets much faster than usual, it turns slowmode up. Once things calm down, it turns it back down one step at a time.');
  if (!sm || sm.locked) {
    panel.appendChild(planLock('Smart slowmode', sm && sm.plan, 'Let Nexus raise and lower slowmode by itself when a channel gets busier or quieter than usual.'));
    return panel;
  }
  const on = toggle('Turn on smart slowmode', sm.enabled);
  const picker = listPicker(chanOptions(data.channels), sm.limit, 'Add a channel...', 'channel', sm.channels);
  const sens = segmented([['low', 'Relaxed'], ['normal', 'Normal'], ['high', 'Strict']], sm.sensitivity, 'How quickly it reacts');
  const cap = select(sm.max_choices.map(s => ({ id: String(s), name: fmtDelay(s) })));
  cap.value = String(sm.max_delay);
  cap.setAttribute('aria-label', 'Highest slowmode');
  const log = toggle('Post a note in the AutoMod log channel when Nexus changes slowmode', sm.log);
  const save = el('button', { class: 'btn btn-primary', type: 'button', text: 'Save smart slowmode' });
  const msg = status();
  const live = el('div', { class: 'case-list' });
  const refresh = smallBtn('Refresh');
  const refreshMsg = status();

  function drawLive(rows) {
    live.replaceChildren();
    if (!rows.length) { live.appendChild(el('p', { class: 'hint', text: 'Pick channels and save to see them here.' })); return; }
    rows.forEach(r => {
      const tags = [el('span', { class: 'gtag' + (r.current > r.base ? ' ok' : ' off'), text: r.current > r.base ? 'Slowed to ' + fmtDelay(r.current) : (r.current ? 'Normal, ' + fmtDelay(r.current) : 'Normal, no slowmode') })];
      if (r.paused_until) tags.push(el('span', { class: 'gtag no', text: 'Paused until ' + fmtWhen(r.paused_until) }));
      const usual = r.usual ? r.usual + ' a minute when busy' : 'still learning this channel';
      live.appendChild(el('div', { class: 'case-row' }, [
        el('div', { class: 'case-head' }, [el('b', { text: '#' + r.name })].concat(tags)),
        el('p', { class: 'case-dur', text: 'Now: ' + r.rate + ' messages a minute. Usual: ' + usual + '.' })
      ]));
    });
  }

  save.addEventListener('click', async () => {
    const out = await run(save, msg, () => send('PUT', guildPath(guild.id, '/moderation/slowmode'), {
      enabled: on.input.checked, channels: picker.get(), sensitivity: sens.value, max_delay: Number(cap.value), log: log.input.checked
    }), on.input.checked ? 'Saved. Nexus is watching these channels.' : 'Saved. Smart slowmode is off.');
    if (out) drawLive(out.slowmode.status);
  });
  refresh.addEventListener('click', async () => {
    const out = await run(refresh, refreshMsg, () => dashFetch(guildPath(guild.id, '/moderation')), 'Updated.');
    if (out && out.slowmode) drawLive(out.slowmode.status || []);
  });

  if (!sm.can_edit) panel.appendChild(el('div', { class: 'callout warn', text: 'Nexus needs the Manage Channels permission to change slowmode.' }));
  panel.appendChild(on);
  panel.appendChild(field('Channels to watch (up to ' + sm.limit + ')', picker));
  panel.appendChild(field('How quickly it reacts', sens));
  panel.appendChild(el('p', { class: 'hint small', text: 'Strict reacts to smaller bursts. Relaxed waits for bigger ones.' }));
  panel.appendChild(field('Highest slowmode it can set', cap));
  panel.appendChild(log);
  panel.appendChild(el('p', { class: 'hint small', text: 'Nexus never goes below the slowmode you set yourself. If staff change slowmode by hand, Nexus leaves that channel alone for 30 minutes.' }));
  panel.appendChild(el('div', { style: 'margin-top:14px' }, [save]));
  panel.appendChild(msg);
  panel.appendChild(el('div', { class: 'dash-row', style: 'margin:18px 0 10px;justify-content:space-between' }, [el('b', { text: 'Right now' }), refresh]));
  panel.appendChild(live);
  panel.appendChild(refreshMsg);
  drawLive(sm.status || []);
  return panel;
}

const ACTION_NAMES = { warn: 'Warns', mute: 'Mutes', kick: 'Kicks', ban: 'Bans' };

function buildModeration(main, guild, data) {
  const st = data.settings;
  const dm = toggle('Send members a DM when they are warned, muted, kicked or banned', st.dm_members);
  const showCase = toggle('Include the case number in that DM', st.dm_show_case);
  const needReason = toggle('Require a reason for every warn, mute, kick and ban', st.require_reason);
  const unusual = toggle('Double-check unusual actions, like banning a long-time member, a booster or someone with staff permissions', st.unusual_check !== false);
  const footer = el('textarea', { class: 'search', rows: '3', maxlength: '500', placeholder: 'For example: You can appeal in our support server.' });
  footer.value = st.dm_footer;
  const reason = textInput(st.default_reason, { maxlength: '200' });
  const save = el('button', { class: 'btn btn-primary', type: 'button', text: 'Save settings' });
  const msg = status();
  save.addEventListener('click', () => run(save, msg, () => send('PUT', guildPath(guild.id, '/moderation/settings'), {
    dm_members: dm.input.checked, dm_show_case: showCase.input.checked, require_reason: needReason.input.checked,
    unusual_check: unusual.input.checked, dm_footer: footer.value, default_reason: reason.value
  })));
  main.appendChild(section('a-modsettings', 'Settings', 'How warns, mutes, kicks and bans behave in this server.', [
    dm, showCase, needReason, unusual,
    el('label', { class: 'field-label', text: 'Extra note at the bottom of the DM (optional)' }), footer,
    el('label', { class: 'field-label', text: 'Reason used when a moderator leaves it blank' }), reason,
    el('div', { style: 'margin-top:14px' }, [save]), msg
  ]));

  buildEyes(main, guild, data);

  const imm = section('a-immunity', 'Immune Roles', 'Members with these roles cannot be given that kind of action, even by moderators who are allowed to use it. Role hierarchy still applies on top of this.');
  const grid = el('div', { class: 'immune-grid' });
  Object.keys(ACTION_NAMES).forEach(action => {
    const box = el('div', { class: 'immune-box' });
    const msg = status();
    function draw(roles) {
      box.replaceChildren(el('b', { text: ACTION_NAMES[action] }));
      const chips = el('div', { class: 'chips' });
      roles.forEach(r => chips.appendChild(chip(r.name, () => change(r.id, false))));
      if (!roles.length) chips.appendChild(el('span', { class: 'hint', text: 'No immune roles' }));
      const sel = select(data.roles.filter(r => !roles.some(x => x.id === r.id)), 'Add a role...');
      sel.addEventListener('change', () => { if (sel.value) change(sel.value, true); });
      box.appendChild(chips);
      box.appendChild(sel);
      box.appendChild(msg);
    }
    async function change(role, on) {
      const out = await run(null, msg, () => send('PUT', guildPath(guild.id, '/moderation/immunity'), { action: action, role: role, on: on }));
      if (out) draw(out.roles);
    }
    draw(data.immunity[action] || []);
    grid.appendChild(box);
  });
  imm.appendChild(grid);
  main.appendChild(imm);

  main.appendChild(slowmodeSection(guild, data));

  const casePanel = section('a-cases', 'Case Menu', 'Search by case number, member name or ID, moderator, or words in the reason.');
  const q = textInput('', { placeholder: 'Case number, name, ID or reason' });
  const typeSel = select([], 'Any type');
  const go = el('button', { class: 'btn btn-primary', type: 'button', text: 'Search' });
  const caseMsg = status();
  const results = el('div', { class: 'case-list' });
  const pager = el('div', { class: 'dash-row', style: 'margin-top:10px' });
  let page = 0;
  async function search(p) {
    page = p;
    const params = '?q=' + encodeURIComponent(q.value.trim()) + '&type=' + encodeURIComponent(typeSel.value) + '&page=' + page;
    const out = await run(go, caseMsg, () => dashFetch(guildPath(guild.id, '/cases' + params)), ' ');
    if (!out) return;
    caseMsg.set(out.total + (out.total === 1 ? ' case found.' : ' cases found.'));
    if (typeSel.options.length === 1) out.types.forEach(t => typeSel.appendChild(el('option', { value: t, text: t })));
    results.replaceChildren();
    out.cases.forEach(c => {
      const row = caseRow(c, false);
      row.classList.add('clickable');
      row.addEventListener('click', () => row.replaceWith(caseRow(c, true, true)));
      results.appendChild(row);
    });
    pager.replaceChildren();
    if (page > 0) { const prev = el('button', { class: 'btn btn-outline', type: 'button', text: '← Newer' }); prev.addEventListener('click', () => search(page - 1)); pager.appendChild(prev); }
    if ((page + 1) * 25 < out.total) { const next = el('button', { class: 'btn btn-outline', type: 'button', text: 'Older →' }); next.addEventListener('click', () => search(page + 1)); pager.appendChild(next); }
  }
  go.addEventListener('click', () => search(0));
  q.addEventListener('keydown', e => { if (e.key === 'Enter') search(0); });
  typeSel.addEventListener('change', () => search(0));
  casePanel.appendChild(el('div', { class: 'dash-row' }, [q, typeSel, go]));
  casePanel.appendChild(caseMsg);
  casePanel.appendChild(results);
  casePanel.appendChild(pager);
  casePanel.appendChild(el('p', { class: 'hint', style: 'margin:10px 0 0', text: 'Click a case to see every detail.' }));
  main.appendChild(casePanel);
  search(0);

  const notesPanel = section('a-notes', 'Note Search', 'Private staff notes about members. Members never see these.');
  const addId = textInput('', { placeholder: 'Member user ID', inputmode: 'numeric' });
  const addText = el('textarea', { class: 'search', rows: '2', maxlength: '1000', placeholder: 'What should staff know?' });
  const addBtn = el('button', { class: 'btn btn-primary', type: 'button', text: 'Add note' });
  const noteMsg = status();
  const nq = textInput('', { placeholder: 'Search notes by user ID, author or text' });
  const notesList = el('div', { class: 'case-list' });
  async function loadNotes() {
    try {
      const out = await dashFetch(guildPath(guild.id, '/notes?q=' + encodeURIComponent(nq.value.trim())));
      drawNotes(out.notes);
    } catch (e) {
      if (e.loggedOut) return showLogin(e.message, true);
      noteMsg.set(e.message, 'bad');
    }
  }
  function drawNotes(notes) {
    notesList.replaceChildren();
    if (!notes.length) { notesList.appendChild(el('p', { class: 'hint', style: 'padding:12px 14px;margin:0', text: 'No notes found.' })); return; }
    notes.forEach(n => {
      const text = el('p', { text: n.text });
      const edit = el('button', { class: 'btn btn-outline btn-small', type: 'button', text: 'Edit' });
      const del = el('button', { class: 'btn btn-outline btn-small danger', type: 'button', text: 'Delete' });
      const rowMsg = status();
      const row = el('div', { class: 'case-row' }, [
        el('div', { class: 'case-head' }, [el('span', { class: 'case-type', text: n.target }), el('code', { text: n.target_id }), el('span', { class: 'case-when', text: fmtDay(n.time) })]),
        text,
        el('p', { class: 'case-dur', text: 'Written by ' + n.author }),
        el('div', { class: 'dash-row', style: 'margin-top:6px' }, [edit, del]), rowMsg
      ]);
      edit.addEventListener('click', () => {
        const area = el('textarea', { class: 'search', rows: '3', maxlength: '1000' });
        area.value = n.text;
        const saveEdit = el('button', { class: 'btn btn-primary btn-small', type: 'button', text: 'Save' });
        saveEdit.addEventListener('click', async () => {
          const out = await run(saveEdit, rowMsg, () => send('PUT', guildPath(guild.id, '/notes/' + n.id), { text: area.value }));
          if (out) loadNotes();
        });
        text.replaceWith(el('div', {}, [area, saveEdit]));
        edit.remove();
      });
      del.addEventListener('click', async () => {
        if (!confirm('Delete this note? This cannot be undone.')) return;
        const out = await run(del, rowMsg, () => send('DELETE', guildPath(guild.id, '/notes/' + n.id)), 'Deleted.');
        if (out) loadNotes();
      });
      notesList.appendChild(row);
    });
  }
  addBtn.addEventListener('click', async () => {
    const out = await run(addBtn, noteMsg, () => send('POST', guildPath(guild.id, '/notes'), { user: addId.value.trim(), text: addText.value }), 'Note added.');
    if (out) { addText.value = ''; loadNotes(); }
  });
  let timer = null;
  nq.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(loadNotes, 300); });
  notesPanel.appendChild(el('div', { class: 'note-add' }, [addId, addText, el('div', {}, [addBtn]), noteMsg]));
  notesPanel.appendChild(el('div', { style: 'margin:14px 0 10px' }, [nq]));
  notesPanel.appendChild(notesList);
  main.appendChild(notesPanel);
  loadNotes();

}

const HP_ACTIONS = [['ban', 'Ban'], ['timeout', 'Timeout'], ['kick', 'Kick'], ['warn', 'Warn']];
const HP_DONE = { ban: 'banned', timeout: 'timed out', kick: 'kicked', warn: 'warned' };

function minutesLabel(m) {
  if (m % 1440 === 0) return plural(m / 1440, 'day');
  if (m % 60 === 0) return plural(m / 60, 'hour');
  return m + ' minutes';
}

Object.assign(DASH_ICONS, Object.fromEntries(Object.entries({
  bolt: '<path d="M13 3 5 13.5h6L11 21l8-10.5h-6z"/>',
  hop: '<path d="M3 18c2-7 5-7 7 0M10 18c1.6-5 4-5 5.6 0M15.6 18c1-3 2.8-3 4.4 0"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  at: '<circle cx="12" cy="12" r="3.6"/><path d="M15.6 8.4v4.8a2.4 2.4 0 0 0 4.8 0V12a8.4 8.4 0 1 0-3.3 6.7"/>',
  megaphone: '<path d="M4 10v4h3l8 4.5v-13L7 10zM18.5 9.5a4 4 0 0 1 0 5M7 14l1.5 5"/>',
  ghost: '<path d="M5 20V11a7 7 0 0 1 14 0v9l-2.4-1.8L14.3 20 12 18.2 9.7 20l-2.3-1.8z"/><path d="M9.5 11h.01M14.5 11h.01"/>',
  clip: '<path d="m19 11-7.6 7.6a4.5 4.5 0 0 1-6.4-6.4l8-8a3 3 0 0 1 4.3 4.3l-7.7 7.6a1.5 1.5 0 0 1-2.1-2.1L14.5 7"/>',
  sticker: '<path d="M20 12.5V7a3 3 0 0 0-3-3H7a3 3 0 0 0-3 3v10a3 3 0 0 0 3 3h5.5z"/><path d="M20 12.5h-4.5a3 3 0 0 0-3 3V20M8.5 10h.01M14 10h.01"/>',
  smile: '<circle cx="12" cy="12" r="8.5"/><path d="M8.5 14a4 4 0 0 0 7 0M9 9.8h.01M15 9.8h.01"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3A4 4 0 0 0 13 5.3l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1"/>',
  lines: '<path d="M5 6h14M5 10h14M5 14h14M5 18h8"/>',
  voice: '<path d="M5 10v4h3l5 4V6L8 10zM16.5 9a4 4 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11"/>',
  ruler: '<rect x="3" y="8" width="18" height="8" rx="2"/><path d="M7 8v3M11 8v4M15 8v3M19 8v4"/>',
  caps: '<path d="M4 18 8.5 6 13 18M5.6 14h5.8M15 18l2.8-7.5L20.6 18M16 15.5h3.6"/>',
  stretch: '<path d="M3 12h18M6.5 8.5 3 12l3.5 3.5M17.5 8.5 21 12l-3.5 3.5"/>',
  glitch: '<path d="M4 7h9M16 7h4M4 12h4M11 12h9M4 17h11M18 17h2"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
  heading: '<path d="M6 5v14M18 5v14M6 12h12"/>',
  words: '<path d="M4 6h16v9a3 3 0 0 1-3 3h-6l-4 3v-3a3 3 0 0 1-3-3z"/><path d="M8 11h5M15.5 11h.01"/>',
  door: '<path d="M6 21V4.5L15 3v18M3 21h18M15 6h3v15M11.5 12h.01"/>',
  file: '<path d="M6 3h8l5 5v13H6z"/><path d="M14 3v5h5M12 11.5v3.5M12 18h.01"/>',
  mask: '<path d="M4 6c5-2 11-2 16 0 0 8-3 13-8 13S4 14 4 6z"/><path d="M8 10.5h2M14 10.5h2M9.5 15a4 4 0 0 0 5 0"/>',
  image: '<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><circle cx="9" cy="10" r="1.6"/><path d="m5 18 5-5 3 3 3-3 4 4"/>',
  up: '<path d="M12 19V6M6.5 11 12 5.5 17.5 11"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  siren: '<path d="M7 18v-5a5 5 0 0 1 10 0v5M5 21h14M5 18h14M12 5V3M5 8 3.5 6.5M19 8l1.5-1.5"/>',
  flame: '<path d="M12 21a6 6 0 0 0 6-6c0-4-3-5.5-4-9-2 1-3.5 3-3.5 5C9 10 8.5 9 8.5 8 7 9.6 6 12 6 15a6 6 0 0 0 6 6z"/>',
  idcard: '<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><circle cx="9" cy="11" r="2"/><path d="M5.8 16a3.4 3.4 0 0 1 6.4 0M14.5 10h3.5M14.5 14h3.5"/>',
  trash: '<path d="M5 7h14M9 7V4.5h6V7M7 7l1 13h8l1-13M10.5 11v5M13.5 11v5"/>',
  chat: '<path d="M4 5h16v11H10l-5 4v-4H4z"/>',
  hand: '<path d="M8 12V6.5a1.5 1.5 0 0 1 3 0V11M11 10.5V5a1.5 1.5 0 0 1 3 0v5.5M14 11V6.5a1.5 1.5 0 0 1 3 0V14a6 6 0 0 1-6 6c-3 0-4.3-1.5-6-5l-1-2a1.4 1.4 0 0 1 2.4-1.3L8 14"/>'
}).map(e => [e[0], '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + e[1] + '</svg>'])));

const AM_UNITS = [[1, 'seconds'], [60, 'minutes'], [3600, 'hours'], [86400, 'days']];
const AM_ACTION_ICONS = { delete: 'trash', hide: 'eye', reply: 'chat', dm: 'chat', report: 'megaphone', strike: 'bolt', warn: 'bell', timeout: 'clock', hold: 'hand', quarantine: 'lock', addrole: 'tag', removerole: 'tag', rename: 'idcard', slowmode: 'clock', lock: 'lock', kick: 'logout', softban: 'logout', ban: 'shield' };
const AM_LADDER_HIDE = ['strike'];
let UNSAVED = null;
let OPEN_POP = null;
const AM_SAY = {
  flood: ['someone sends'], hopping: ['someone posts in'], repeat: ['someone sends the same thing', 'time', 'times'], mentions: ['someone sends'],
  everyone: ['someone tries to ping everyone', 'time', 'times'], ghost: ['someone deletes', 'ping', 'pings'], uploads: ['someone sends'], stickers: ['someone sends'],
  emojis: ['someone uses'], linkflood: ['someone posts'], lines: ['someone sends'], reactions: ['someone adds'], voice: ['someone switches voice channels', 'time', 'times'],
  length: ['a message has'], stretch: ['a message repeats one letter', 'time in a row', 'times in a row'], glitch: ['a message has'], spoilers: ['a message has'], bigtext: ['a message has'],
  words: ['someone uses', 'word from this list', 'words from this list'], links: ['someone posts', 'blocked link', 'blocked links'],
  invites: ['someone posts', 'blocked invite', 'blocked invites'], filetypes: ['someone sends', 'blocked file', 'blocked files']
};

window.addEventListener('beforeunload', e => { if (UNSAVED && UNSAVED()) { e.preventDefault(); e.returnValue = ''; } });

function leaveOk() {
  if (UNSAVED && UNSAVED() && !confirm('You have changes that are not saved. Leave without saving them?')) return false;
  UNSAVED = null;
  return true;
}

function copyOf(value) { return JSON.parse(JSON.stringify(value)); }
function newId() { return Array.from(crypto.getRandomValues(new Uint8Array(4))).map(b => b.toString(16).padStart(2, '0')).join(''); }
function textChannels(channels) { return channels.filter(c => !c.kind || c.kind === 'text'); }
function placeName(c) { return (c.kind === 'category' ? '📁 ' : c.kind === 'voice' ? '🔊 ' : '#') + c.name; }

function saveBar(main) {
  const text = el('span', { class: 'am-bar-text' });
  const save = el('button', { class: 'btn btn-primary btn-small', type: 'button', text: 'Save changes' });
  const drop = smallBtn('Discard');
  const msg = el('span', { class: 'am-bar-msg', role: 'status' });
  const bar = el('div', { class: 'am-bar', role: 'region', 'aria-label': 'Unsaved changes' }, [el('i', { class: 'am-bar-dot', 'aria-hidden': 'true' }), text, msg, drop, save]);
  const dirty = new Map();
  function draw() {
    const names = Array.from(dirty.values()).map(x => x.label);
    bar.classList.toggle('show', names.length > 0);
    text.textContent = names.length ? 'Not saved yet: ' + (names.length > 3 ? names.slice(0, 3).join(', ') + ' and ' + (names.length - 3) + ' more' : names.join(', ')) : '';
  }
  bar.mark = (key, label, saver) => { msg.textContent = ''; dirty.set(key, { label: label, saver: saver }); draw(); };
  main.classList.add('has-bar');
  bar.clear = key => { dirty.delete(key); draw(); };
  bar.dirty = () => dirty.size > 0;
  save.addEventListener('click', async () => {
    save.disabled = true;
    msg.className = 'am-bar-msg';
    msg.textContent = 'Saving...';
    const jobs = new Map();
    const before = new Map(dirty);
    dirty.forEach((x, key) => { if (!jobs.has(x.saver)) jobs.set(x.saver, []); jobs.get(x.saver).push(key); });
    try {
      for (const [saver, keys] of jobs) {
        await saver(keys);
        keys.forEach(k => { if (dirty.get(k) === before.get(k)) dirty.delete(k); });
      }
      msg.textContent = '';
      draw();
      flashSaved(main);
    } catch (e) {
      if (e.loggedOut) { UNSAVED = null; return showLogin(e.message, true); }
      msg.className = 'am-bar-msg bad';
      msg.textContent = e.message;
      if (e.code === 'login_again') msg.append(' ', againButton());
      draw();
    } finally {
      save.disabled = false;
    }
  });
  drop.addEventListener('click', () => { if (confirm('Throw away every change you have not saved?')) { UNSAVED = null; main.reload(); } });
  main.appendChild(bar);
  UNSAVED = () => bar.isConnected && dirty.size > 0;
  return bar;
}

function flashSaved(main) {
  const note = el('div', { class: 'am-saved', role: 'status', text: '✓ Saved. It works from the next message on.' });
  main.appendChild(note);
  setTimeout(() => note.classList.add('go'), 2200);
  setTimeout(() => note.remove(), 2700);
}

function popMenu(button, build, cls) {
  const box = el('div', { class: 'am-pop' + (cls ? ' ' + cls : ''), hidden: '' });
  const wrap = el('span', { class: 'am-pop-wrap' }, [button, box]);
  const guard = outsideGuard(wrap, () => set(false));
  button.setAttribute('aria-expanded', 'false');
  function set(open) {
    if (open === !box.hidden) return;
    if (open && OPEN_POP) OPEN_POP.close();
    OPEN_POP = open ? wrap : null;
    box.hidden = !open;
    button.setAttribute('aria-expanded', open ? 'true' : 'false');
    const panel = wrap.closest('.dash-panel');
    if (panel) panel.classList.toggle('am-top', open);
    guard.off();
    if (!open) return;
    box.replaceChildren();
    build(box, () => { set(false); button.focus(); });
    guard.on();
    const at = wrap.getBoundingClientRect();
    box.style.marginLeft = Math.round(Math.max(12, Math.min(at.left, window.innerWidth - 12 - box.offsetWidth)) - at.left) + 'px';
    box.classList.toggle('up', at.bottom + box.offsetHeight + 20 > window.innerHeight && at.top > box.offsetHeight + 80);
    const first = box.querySelector('input, button, select');
    if (first) first.focus({ preventScroll: true });
  }
  button.addEventListener('click', e => { e.stopPropagation(); set(box.hidden); });
  box.addEventListener('click', e => e.stopPropagation());
  wrap.close = () => set(false);
  return wrap;
}

function amNumber(value, min, max, label, onChange) {
  const input = el('input', { class: 'am-num', type: 'number', min: String(min), max: String(max), step: '1', inputmode: 'numeric', 'aria-label': label });
  input.value = String(value);
  const fit = () => { input.style.width = Math.max(2, input.value.length) + 1.6 + 'ch'; };
  input.addEventListener('input', () => {
    fit();
    const n = parseInt(input.value, 10);
    const ok = isFinite(n) && n >= min && n <= max;
    input.classList.toggle('bad', !ok);
    if (ok) onChange(n);
  });
  input.addEventListener('blur', () => {
    let n = parseInt(input.value, 10);
    if (!isFinite(n)) n = min;
    n = Math.max(min, Math.min(max, n));
    if (String(n) !== input.value) { input.value = String(n); onChange(n); }
    input.classList.remove('bad');
    fit();
  });
  fit();
  return input;
}

function amSpan(seconds, opts, onChange) {
  const units = AM_UNITS.filter(u => u[0] <= opts.max && u[0] >= (opts.least || 1));
  let unit = units.slice().reverse().find(u => seconds && seconds % u[0] === 0) || units[0];
  const wrap = el('span', { class: 'am-span' });
  const pick = el('select', { class: 'am-unit', 'aria-label': opts.label + ' unit' });
  if (opts.zero) pick.appendChild(el('option', { value: '0', text: opts.zero }));
  units.forEach(u => pick.appendChild(el('option', { value: String(u[0]), text: u[1] })));
  const names = n => Array.from(pick.options).forEach(o => { const u = units.find(x => String(x[0]) === o.value); if (u) o.textContent = n === 1 ? u[1].slice(0, -1) : u[1]; });
  let number = null;
  function draw() {
    wrap.replaceChildren();
    if (opts.zero && !seconds) { pick.value = '0'; wrap.append(pick); return; }
    if (opts.lead) wrap.append(opts.lead + ' ');
    const now = Math.max(1, Math.round(seconds / unit[0]));
    number = amNumber(now, 1, Math.floor(opts.max / unit[0]), opts.label, n => { seconds = Math.max(opts.min || 1, n * unit[0]); names(n); onChange(seconds); });
    names(now);
    pick.value = String(unit[0]);
    wrap.append(number, ' ', pick);
  }
  pick.addEventListener('change', () => {
    const next = Number(pick.value);
    if (!next) seconds = 0;
    else {
      const count = seconds ? Math.max(1, Math.round(seconds / unit[0])) : (opts.first || 5);
      unit = units.find(u => u[0] === next);
      seconds = Math.max(opts.min || 1, Math.min(opts.max, count * next));
    }
    onChange(seconds);
    draw();
    pick.focus();
  });
  draw();
  return wrap;
}

function amMinutes(minutes, min, max, zero, label, onChange) {
  return amSpan(minutes * 60, { min: Math.max(1, min) * 60, max: max * 60, least: 60, zero: zero, label: label, first: 10 }, s => onChange(Math.round(s / 60)));
}

function amState(value, onChange, label) {
  const names = { off: 'Off', on: 'On' };
  if (value !== 'on') value = 'off';
  const wrap = el('div', { class: 'am-state', role: 'radiogroup', 'aria-label': label });
  function draw() {
    wrap.dataset.mode = value;
    wrap.replaceChildren.apply(wrap, Object.keys(names).map(k => {
      const b = el('button', { type: 'button', role: 'radio', 'aria-checked': k === value ? 'true' : 'false', class: k === value ? 'on' : '', text: names[k], title: { off: 'Nexus ignores this', on: 'Nexus acts on it' }[k] });
      b.addEventListener('click', e => { e.stopPropagation(); if (k !== value) { value = k; draw(); onChange(k); wrap.querySelector('.on').focus(); } });
      return b;
    }));
  }
  wrap.set = v => { value = v; draw(); };
  draw();
  return wrap;
}

function amLevel(levels, value, onChange, label) {
  const names = [['off', 'Off']].concat(levels.map(l => [l.id, l.name]));
  const wrap = el('div', { class: 'am-state am-level', role: 'radiogroup', 'aria-label': label });
  function draw() {
    wrap.dataset.mode = value === 'off' ? 'off' : 'on';
    wrap.replaceChildren.apply(wrap, names.map(n => {
      const b = el('button', { type: 'button', role: 'radio', 'aria-checked': n[0] === value ? 'true' : 'false', class: n[0] === value ? 'on' : '', text: n[1], title: { off: 'Nexus ignores this', min: 'Only the most extreme cases', low: 'Only clear cases', medium: 'A good start for most servers', high: 'Milder cases too', max: 'Anything that comes close. Expect mistakes.' }[n[0]] });
      b.addEventListener('click', e => { e.stopPropagation(); if (n[0] !== value) { value = n[0]; draw(); onChange(value); wrap.querySelector('.on').focus(); } });
      return b;
    }));
  }
  draw();
  return wrap;
}

function amPicker(items, ids, onChange, placeholder, max, prefix) {
  const names = {};
  items.forEach(x => { names[x.id] = x.name; });
  const chips = el('div', { class: 'chips' });
  const sel = el('select', { class: 'search dash-select', 'aria-label': placeholder });
  function draw() {
    chips.replaceChildren.apply(chips, ids.map(id => chip((names[id] ? (prefix || '') + names[id] : 'Deleted'), () => { ids.splice(ids.indexOf(id), 1); draw(); onChange(); })));
    if (!ids.length) chips.appendChild(el('span', { class: 'chip-none', text: 'None picked' }));
    sel.replaceChildren(el('option', { value: '', text: ids.length >= max ? 'Up to ' + max : placeholder }));
    items.filter(x => ids.indexOf(x.id) < 0).forEach(x => sel.appendChild(el('option', { value: x.id, text: (prefix || '') + x.name })));
    sel.disabled = ids.length >= max;
  }
  sel.addEventListener('change', () => { if (sel.value) { ids.push(sel.value); draw(); onChange(); } });
  draw();
  return el('div', { class: 'picker' }, [chips, sel]);
}

function scopeText(scope, items, all, prefix) {
  if (!scope.ids.length) return all;
  const names = scope.ids.map(id => { const x = items.find(i => i.id === id); return x ? prefix + x.name : 'deleted'; });
  const shown = names.slice(0, 2).join(', ') + (names.length > 2 ? ' +' + (names.length - 2) : '');
  return (scope.mode === 'only' ? 'only ' : all + ' but ') + shown;
}

function amScope(scope, items, all, prefix, onChange, title) {
  const button = el('button', { type: 'button', class: 'am-pill' });
  const draw = () => { button.textContent = scopeText(scope, items, all, prefix); button.classList.toggle('set', scope.ids.length > 0); };
  const wrap = popMenu(button, (box, close) => {
    const mode = segmented([['except', 'Everywhere except'], ['only', 'Only in these']], scope.mode, title);
    if (prefix === '@') mode.querySelectorAll('.seg-opt').forEach((b, i) => { b.textContent = ['Everyone except', 'Only these'][i]; });
    mode.onpick = v => { scope.mode = v; draw(); onChange(); };
    const done = smallBtn('Done');
    done.addEventListener('click', close);
    box.append(el('b', { class: 'am-pop-title', text: title }), mode, amPicker(items, scope.ids, () => { draw(); onChange(); }, prefix === '@' ? 'Add a role...' : 'Add a channel or category...', 50, prefix), done);
  }, 'wide');
  draw();
  return wrap;
}

const AM_WHO = { all: 'for everyone', joined: 'people who joined in the last', account: 'accounts made in the last', roleless: 'people with no roles' };

function amWho(who, onChange) {
  const button = el('button', { type: 'button', class: 'am-pill' });
  const draw = () => {
    button.textContent = who.kind === 'joined' || who.kind === 'account' ? (who.kind === 'joined' ? 'joined in the last ' : 'account under ') + plural(who.days, 'day') : AM_WHO[who.kind];
    button.classList.toggle('set', who.kind !== 'all');
  };
  const wrap = popMenu(button, (box, close) => {
    const days = el('div', { class: 'am-row' });
    const pick = select([{ id: 'all', name: 'Everyone' }, { id: 'joined', name: 'Newer members' }, { id: 'account', name: 'New Discord accounts' }, { id: 'roleless', name: 'People with no roles' }]);
    pick.value = who.kind;
    const show = () => {
      days.replaceChildren();
      if (who.kind === 'joined' || who.kind === 'account') {
        if (!who.days) who.days = 7;
        days.append(who.kind === 'joined' ? 'Joined in the last ' : 'Account made in the last ', amNumber(who.days, 1, 3650, 'Days', n => { who.days = n; draw(); onChange(); }), ' days');
      }
    };
    pick.addEventListener('change', () => { who.kind = pick.value; show(); draw(); onChange(); });
    show();
    const done = smallBtn('Done');
    done.addEventListener('click', close);
    box.append(el('b', { class: 'am-pop-title', text: 'Who this is for' }), pick, days, done);
  }, 'wide');
  draw();
  return wrap;
}

function amActionFields(action, info, ctx, onChange) {
  const out = [];
  info.fields.forEach(f => {
    if (f.id === 'minutes') {
      const zero = f.min === 0 ? { ban: 'for good', quarantine: 'until staff release them', addrole: 'for good', removerole: 'for good' }[action.do] || 'for good' : null;
      out.push(el('span', { class: 'am-field' }, [zero && !action.minutes ? '' : 'for ', amMinutes(action.minutes, f.min, f.max, zero, info.name, n => { action.minutes = n; onChange(); })]));
    } else if (f.id === 'days') {
      out.push(el('span', { class: 'am-field' }, ['and delete ', amNumber(action.days, f.min, f.max, 'Days of messages', n => { action.days = n; onChange(); }), ' days of messages']));
    } else if (f.id === 'points') {
      const word = el('span', { text: action.points === 1 ? ' strike' : ' strikes' });
      out.push(el('span', { class: 'am-field' }, [amNumber(action.points, f.min, f.max, 'Strikes', n => { action.points = n; word.textContent = n === 1 ? ' strike' : ' strikes'; onChange(); }), word]));
    } else if (f.id === 'seconds') {
      const reply = action.do === 'reply';
      out.push(el('span', { class: 'am-field' }, [reply ? 'gone after ' : 'to ', amNumber(action.seconds, f.min, f.max, 'Seconds', n => { action.seconds = n; onChange(); }), ' seconds', reply ? el('small', { class: 'am-dim', text: ' (0 keeps it)' }) : '']));
    } else if (f.kind === 'role') {
      const sel = select(ctx.roles.filter(r => !r.managed).map(r => ({ id: r.id, name: '@' + r.name })), 'Pick a role...');
      sel.classList.add('am-role');
      sel.setAttribute('aria-label', info.name);
      sel.value = action.role || '';
      sel.addEventListener('change', () => { action.role = sel.value; onChange(); });
      out.push(sel);
    } else if (f.kind === 'channel') {
      const sel = select(chanOptions(textChannels(ctx.channels || [])), 'your report channel');
      sel.classList.add('am-role');
      sel.setAttribute('aria-label', 'Channel to send the report to');
      if (action.channel && !Array.from(sel.options).some(o => o.value === action.channel)) action.channel = '';
      sel.value = action.channel || '';
      sel.addEventListener('change', () => { action.channel = sel.value; onChange(); });
      out.push(el('span', { class: 'am-field' }, ['in ', sel]));
    } else if (f.kind === 'text') {
      const input = f.max > 100 ? el('textarea', { class: 'search am-text', rows: '1', maxlength: String(f.max) }) : el('input', { class: 'search am-text', type: 'text', maxlength: String(f.max) });
      input.value = action.text || '';
      input.setAttribute('aria-label', info.name + ' text');
      input.placeholder = action.do === 'dm' ? 'Leave empty for the normal message, or write your own' : action.do === 'warn' ? 'Reason (optional)' : 'What should Nexus say?';
      const grow = () => { if (f.max > 100) { input.style.height = 'auto'; input.style.height = Math.min(160, input.scrollHeight + 2) + 'px'; } };
      input.addEventListener('input', () => { action.text = input.value; grow(); onChange(); });
      requestAnimationFrame(grow);
      out.push(input);
    }
  });
  return out;
}

function amActions(list, ctx, onChange) {
  const wrap = el('div', { class: 'am-wire' });
  const known = {};
  ctx.actions.forEach(a => { known[a.id] = a; });
  function add(id) {
    const info = known[id];
    const action = { do: id };
    info.fields.forEach(f => { action[f.id] = f.kind === 'role' || f.kind === 'channel' ? '' : f.value; });
    list.push(action);
    draw();
    onChange();
  }
  function draw() {
    wrap.replaceChildren();
    list.forEach((action, i) => {
      const info = known[action.do];
      if (!info) return;
      const x = el('button', { type: 'button', class: 'am-x', 'aria-label': 'Remove ' + info.name, title: 'Remove', text: '×' });
      x.addEventListener('click', () => { list.splice(i, 1); draw(); onChange(); });
      const long = info.fields.some(f => f.kind === 'text');
      wrap.appendChild(el('div', { class: 'am-node tone-' + info.tone + (long ? ' long' : '') }, [
        el('span', { class: 'am-dot' }, [dIcon(AM_ACTION_ICONS[action.do] || 'bolt')]),
        el('div', { class: 'am-node-body' }, [el('b', { text: action.do === 'strike' ? 'Give' : info.name, title: info.about })].concat(amActionFields(action, info, ctx, onChange))), x
      ]));
    });
    const free = ctx.actions.filter(a => !list.some(x => x.do === a.id && !a.fields.some(f => f.kind === 'role')) && (ctx.ladder ? AM_LADDER_HIDE.indexOf(a.id) < 0 && !a.message : true) && (ctx.member ? !a.message : true));
    const button = el('button', { type: 'button', class: 'am-add' + (list.length ? '' : ' need') }, [el('span', { class: 'am-dot plus', text: '+' }), el('span', { text: list.length ? 'And then...' : 'Pick what happens' })]);
    button.disabled = list.length >= 8;
    wrap.appendChild(popMenu(button, (box, close) => {
      const find = textInput('', { placeholder: 'Find an action', 'aria-label': 'Find an action' });
      const items = el('div', { class: 'am-menu' });
      const show = () => {
        const q = find.value.trim().toLowerCase();
        items.replaceChildren.apply(items, free.filter(a => !q || (a.name + ' ' + a.about).toLowerCase().includes(q)).map(a => {
          const b = el('button', { type: 'button', class: 'am-item tone-' + a.tone }, [el('span', { class: 'am-dot' }, [dIcon(AM_ACTION_ICONS[a.id] || 'bolt')]), el('span', {}, [el('b', { text: a.name }), el('small', { text: a.about })])]);
          b.addEventListener('click', () => { close(); add(a.id); });
          return b;
        }));
        if (!items.firstChild) items.appendChild(el('p', { class: 'srv-empty', text: 'Nothing matches that.' }));
      };
      find.addEventListener('input', show);
      find.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); const b = items.querySelector('button'); if (b) b.click(); } });
      show();
      box.append(find, items);
    }, 'menu'));
  }
  draw();
  return wrap;
}

function amUnitWord(spec, n) { return n === 1 ? spec.one || spec.unit : spec.unit; }
function amSayWord(spec, n) { const say = AM_SAY[spec.id] || []; return say[1] ? (n === 1 ? say[1] : say[2]) : amUnitWord(spec, n); }

function amSentence(cond, spec, onChange, ctx, moved) {
  if (spec.fixed) return [spec.sentence || 'someone does this'];
  const word = el('span', { text: '' });
  const number = amNumber(cond.n, spec.n[0], spec.n[1], spec.name + ' limit', n => { cond.n = n; word.textContent = amSayWord(spec, n); onChange(); });
  word.textContent = amSayWord(spec, cond.n);
  if (spec.level) {
    const move = spec.level();
    const low = Math.max(spec.least, spec.n[0] + move);
    const high = Math.min(100, spec.n[1] + move);
    return [spec.percent + ' ', amNumber(Math.max(low, Math.min(high, cond.n + move)), low, high, spec.name + ' limit', n => { cond.n = n - move; onChange(); }), '% sure or more'];
  }
  if (spec.percent) return [spec.percent + ' ', number, spec.tail || '% sure or more'];
  if (spec.under) return ['the account is under ', number, ' days old'];
  const out = spec.id === 'caps' ? ['a message is ', number, '% capitals or more'] : [(spec.lead || (AM_SAY[spec.id] || ['someone reaches'])[0]) + ' ', number, ' ', word];
  if (spec.s) {
    out.push(' ', amSpan(cond.s, { min: spec.s[0], max: spec.s[1], zero: spec.s[0] === 0 ? 'in one message' : null, lead: 'in', label: spec.name + ' time', first: 10 }, s => { cond.s = s; onChange(); }));
  }
  if (spec.per) {
    const per = el('select', { class: 'am-unit', 'aria-label': 'Where to count' }, [el('option', { value: 'server', text: 'across the server' }), el('option', { value: 'channel', text: 'in one channel' })]);
    per.value = cond.per || 'server';
    const where = select(chanOptions(textChannels((ctx && ctx.channels) || [])), 'any channel');
    where.className = 'am-unit';
    where.setAttribute('aria-label', 'Which channel to watch');
    const only = () => cond.channels.mode === 'only' && cond.channels.ids.length === 1;
    where.value = only() ? cond.channels.ids[0] : '';
    where.hidden = cond.per !== 'channel';
    where.addEventListener('change', () => { cond.channels.mode = where.value ? 'only' : 'except'; cond.channels.ids = where.value ? [where.value] : []; onChange(); if (moved) moved(); });
    per.addEventListener('change', () => {
      cond.per = per.value;
      if (cond.per !== 'channel' && only()) { cond.channels.mode = 'except'; cond.channels.ids = []; where.value = ''; }
      where.hidden = cond.per !== 'channel';
      onChange();
      if (moved) moved();
    });
    out.push(' ', per, ' ', where);
  }
  return out;
}

function amCondition(cond, spec, ctx, onChange, onRemove, onCopy) {
  const kids = [el('span', { class: 'am-when', text: 'When' }), el('span', { class: 'am-say' }, amSentence(cond, spec, onChange, ctx, () => drawScope()))];
  const extras = el('span', { class: 'am-extras' });
  if (!ctx.simple) extras.append(amWho(cond.who, onChange));
  const place = el('span', {});
  function drawScope() {
    const picked = cond.channels.ids.length;
    const inMenu = spec.per && cond.per === 'channel' && (!picked || (cond.channels.mode === 'only' && picked === 1));
    place.replaceChildren();
    if (!ctx.simple && ctx.places && !inMenu) place.append(amScope(cond.channels, ctx.places, 'in every channel', '', onChange, 'Where this counts'));
  }
  drawScope();
  extras.append(place);
  const tools = el('span', { class: 'am-tools' });
  if (onCopy) { const copy = el('button', { type: 'button', class: 'am-x', title: 'Copy this condition', 'aria-label': 'Copy this condition' }, [dIcon('copy')]); copy.addEventListener('click', onCopy); tools.append(copy); }
  if (onRemove) { const x = el('button', { type: 'button', class: 'am-x', title: 'Remove this condition', 'aria-label': 'Remove this condition' }, [dIcon('trash')]); x.addEventListener('click', onRemove); tools.append(x); }
  return el('div', { class: 'am-cond', 'data-cond': cond.id || '' }, [el('div', { class: 'am-head' }, kids.concat([extras, tools])), amActions(cond.actions, ctx, onChange)]);
}

function blankCondition(spec) {
  const cond = { id: newId(), n: spec.start ? spec.start[0] : spec.n[0], s: spec.start && spec.s ? spec.start[1] : 0, who: { kind: 'all' }, channels: { mode: 'except', ids: [] }, actions: [] };
  if (spec.per) cond.per = 'server';
  return cond;
}

function amConditions(list, spec, ctx, cap, onChange) {
  const wrap = el('div', { class: 'am-conds' });
  function draw() {
    wrap.replaceChildren();
    list.forEach((cond, i) => {
      const alone = spec.fixed && list.length === 1;
      wrap.appendChild(amCondition(cond, spec, ctx, onChange, alone && ctx.keep ? null : () => { list.splice(i, 1); draw(); onChange(); },
        spec.fixed ? null : () => { if (list.length < cap) { list.splice(i + 1, 0, Object.assign(copyOf(cond), { id: newId() })); draw(); onChange(); } }));
    });
    if (spec.fixed && list.length) return;
    const add = el('button', { type: 'button', class: 'am-new' }, [el('span', { text: '+' }), el('span', { text: list.length ? 'Another condition' : 'Add a condition' }), el('small', { text: list.length + ' of ' + cap })]);
    add.disabled = list.length >= cap;
    add.addEventListener('click', () => {
      const cond = blankCondition(spec);
      const last = list[list.length - 1];
      if (last && !spec.fixed) { cond.n = Math.min(spec.n[1], last.n * 2); cond.s = last.s; }
      list.push(cond);
      draw();
      onChange();
      const made = wrap.querySelector('[data-cond="' + cond.id + '"] .am-add');
      if (made) made.focus({ preventScroll: true });
    });
    wrap.appendChild(add);
  }
  draw();
  wrap.redraw = draw;
  return wrap;
}

function healthNotes(notes) {
  const box = el('div', { class: 'am-health' });
  box.set = list => box.replaceChildren.apply(box, (list || []).map(t => el('div', { class: 'callout warn', text: t })));
  box.set(notes);
  return box;
}

function amChannelSelect(channels, value, placeholder, onChange, label) {
  const sel = select(chanOptions(textChannels(channels)), placeholder);
  sel.setAttribute('aria-label', label);
  sel.value = value || '';
  sel.addEventListener('change', () => onChange(sel.value || null));
  return sel;
}

function amRoleSelect(roles, value, placeholder, onChange, label, plain) {
  const sel = select(roles.filter(r => !plain || !r.managed).map(r => ({ id: r.id, name: '@' + r.name })), placeholder);
  sel.setAttribute('aria-label', label);
  sel.value = value || '';
  sel.addEventListener('change', () => onChange(sel.value || null));
  return sel;
}

function amSwitch(text, about, value, onChange) {
  const t = toggle(text, value);
  t.input.addEventListener('change', () => onChange(t.input.checked));
  return el('div', { class: 'am-switch' }, [t, about ? el('p', { class: 'hint small', text: about }) : null].filter(Boolean));
}

function amLasted(s) { return s < 60 ? 'less than a minute' : fmtLeft(s); }

function amTimeline(events) {
  if (!events.length) return el('p', { class: 'hint small', text: 'Nothing was written down.' });
  const start = events[0][0];
  return el('ol', { class: 'am-time' }, events.map(e => {
    const mine = /^Nexus: /.test(e[1]);
    const gap = Math.max(0, e[0] - start);
    return el('li', { class: mine ? 'by-nexus' : '' }, [el('time', { text: new Date(e[0] * 1000).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', second: '2-digit' }) }), el('span', { text: e[1].replace(/^Nexus: /, '') }), el('small', { text: '+' + (gap < 60 ? gap + 's' : Math.floor(gap / 60) + 'm ' + gap % 60 + 's') })]);
  }));
}

const AM_FILTERS = [['all', 'All'], ['on', 'In use'], ['speed', 'Speed and floods'], ['message', 'Message shape'], ['list', 'Your lists']];
const AM_PRESETS = [['relaxed', 'Relaxed', 'Only steps in when it gets really bad. Good for small groups of friends.'], ['balanced', 'Balanced', 'Stops floods, mass pings and risky files without getting in the way.'], ['strict', 'Strict', 'Low limits, no other server invites, no shouting. Good for big public servers.']];

function amBase(main, guild, data) {
  const bar = saveBar(main);
  const S = data.sections;
  const ctx = { actions: data.actions, roles: data.roles, places: data.channels.map(c => ({ id: c.id, name: placeName(c) })), channels: data.channels, data: data, guild: guild, bar: bar };
  async function saveSection(keys) {
    for (const key of keys) {
      const out = await send('PUT', guildPath(guild.id, '/automod/section/' + key), { rev: S[key].rev, data: S[key].data });
      S[key].rev = out.rev;
    }
  }
  return { bar: bar, ctx: ctx, put: (name, label) => bar.mark(name, label, saveSection) };
}

function buildAutomod(main, guild, all) {
  const data = all.automod;
  const S = data.sections;
  const base = amBase(main, guild, data);
  const bar = base.bar, ctx = base.ctx, put = base.put;
  const lanes = {};
  async function saveRules(keys) {
    const rules = {};
    keys.forEach(k => { rules[k.slice(5)] = S.rules.data[k.slice(5)]; });
    const out = await send('PUT', guildPath(guild.id, '/automod/rules'), { rev: S.rules.rev, rules: rules });
    S.rules.rev = out.rev;
  }

  amTop(main, guild, data, ctx, lanes);
  amRules(main, guild, data, ctx, lanes, id => bar.mark('rule:' + id, data.rules.find(r => r.id === id).name, saveRules));
  amProfiles(main, guild, all.profiles, bar);
  amStrikes(main, guild, data, ctx, () => put('strikes', 'Strikes'));
  amWhitelist(main, guild, data, ctx, () => put('general', 'Whitelist and logging'));
  amLogs(main, guild, data, ctx, () => put('general', 'Whitelist and logging'));
  amActivity(main, guild, data);
}

function buildGuards(main, guild, all) {
  const base = amBase(main, guild, all.automod);
  amScam(main, all.automod, base.ctx, () => base.put('scam', 'Scam Guard'));
  amHacked(main, all.automod, base.ctx, () => base.put('hacked', 'Compromised Guard'));
  amGuard(main, guild, all.profiles, base.bar);
  amEvasion(main, guild, all.profiles, all.evasion, base.bar);
}

function amTop(main, guild, data, ctx, lanes) {
  const S = data.sections;
  const rules = Object.values(S.rules.data);
  const on = rules.filter(r => r.mode === 'on').length;
  const word = m => (m === 'on' ? 'On' : 'Off');
  const guards = [
    ['Rules', on ? plural(on, 'rule') + ' on' : 'None on yet', on ? 'on' : 'off', 'bolt', () => jumpTo('a-am-rules')],
    ['Scam Guard', word(S.scam.data.mode), S.scam.data.mode, 'link', () => main.go('guards', 'a-am-scam')],
    ['Compromised Guard', word(S.hacked.data.mode), S.hacked.data.mode, 'key', () => main.go('guards', 'a-am-hacked')],
    ['Impersonation Guard', data.guards.guard === 'off' ? 'Off' : plural(data.guards.guarded, 'person', 'people') + ' protected', data.guards.guard, 'mask', () => main.go('guards', 'a-pf-guard')],
    ['Evasion Guard', word(data.guards.evasion), data.guards.evasion || 'off', 'hop', () => main.go('guards', 'a-ev-guard')],
    ['Honeypot', data.honeypot.channel ? 'On' : 'Off', data.honeypot.channel ? 'on' : 'off', 'ghost', () => main.go('raids', 'a-honeypot')],
    ['Raid Detector', word(data.guards.raids), data.guards.raids, 'siren', () => main.go('raids')],
    ['Anti-Nuke', word(data.guards.nuke), data.guards.nuke, 'flame', () => main.go('nuke')],
    ['AI Moderation', data.guards.ai ? 'On' : 'Off', data.guards.ai ? 'on' : 'off', 'ai', () => main.go('moderation', 'a-ai-mod')],
    ['Image Scanner', data.guards.images ? 'On' : 'Off', data.guards.images ? 'on' : 'off', 'image', () => main.go('moderation', 'a-img-safety')],
    ['Profile Checks', data.guards.profiles ? plural(data.guards.profiles, 'check') + ' on' : 'Off', data.guards.profiles ? 'on' : 'off', 'idcard', () => jumpTo('a-pf-checks')]
  ];
  const line = el('div', { class: 'am-guards' }, guards.map(g => {
    const b = el('button', { type: 'button', class: 'am-guard ' + g[2] }, [el('span', { class: 'am-orb' }, [dIcon(g[3])]), el('b', { text: g[0] }), el('small', { text: g[1] })]);
    b.addEventListener('click', g[4]);
    return b;
  }));
  const msg = status();
  const cards = el('div', { class: 'am-presets' }, AM_PRESETS.map(p => {
    const b = el('button', { type: 'button', class: 'am-preset' }, [el('b', { text: p[1] }), el('small', { text: p[2] })]);
    b.addEventListener('click', async () => {
      if (!leaveOk()) return;
      const used = rules.some(r => r.mode !== 'off');
      if (!confirm('Add the ' + p[1] + ' rules? ' + (used ? 'Rules you already set up stay exactly as they are.' : 'You can change every limit and action afterwards.'))) return;
      const out = await run(b, msg, () => send('POST', guildPath(guild.id, '/automod/preset'), { preset: p[0] }), 'Added.');
      if (out) main.reload();
    });
    return b;
  }));
  const fold = el('details', { class: 'fold' }, [el('summary', {}, [el('span', { text: 'Start from ready-made rules' }), el('small', { text: 'Fills in rules you have not touched. Yours stay as they are.' })]), el('div', { class: 'fold-body' }, [cards, msg])]);
  if (!on) fold.open = true;
  main.appendChild(section('a-am-status', 'Overview', 'Everything that guards this server, and whether it is on. Pick one to set it up.', [healthNotes(data.health), line, fold]));
}

function ruleSummary(rule, spec) {
  if (spec.group === 'list') {
    if (!rule.groups.length) return spec.about;
    return rule.groups.map(g => g.name + ' (' + (g.kind === 'allow' ? 'only ' : '') + plural(g.entries.length, spec.noun) + ')').slice(0, 3).join(', ') + (rule.groups.length > 3 ? ' and more' : '');
  }
  if (!rule.conditions.length) return spec.about;
  if (spec.fixed) return spec.about;
  return rule.conditions.slice(0, 3).map(c => (spec.id === 'caps' ? c.n + '% capitals' : c.n + ' ' + amUnitWord(spec, c.n)) + (c.s ? ' in ' + spanWords(c.s) : '')).join('  ·  ');
}

function spanWords(s) {
  const u = AM_UNITS.slice().reverse().find(x => s % x[0] === 0);
  const n = s / u[0];
  return n + ' ' + (n === 1 ? u[1].slice(0, -1) : u[1]);
}

function amRules(main, guild, data, ctx, lanes, mark) {
  const panel = section('a-am-rules', 'Rules', 'Set your own limits and wire them to what should happen. A rule can have several conditions, so a small flood gets a notice and a big one gets a timeout.');
  const filter = segmented(AM_FILTERS, 'all', 'Which rules to show');
  const list = el('div', { class: 'am-lanes' });
  data.rules.forEach(spec => {
    const rule = data.sections.rules.data[spec.id];
    const lane = amLane(guild, rule, spec, ctx, data, () => mark(spec.id));
    lanes[spec.id] = lane;
    list.appendChild(lane);
  });
  const none = emptyRow('No rules here yet.');
  function show() {
    let seen = 0;
    data.rules.forEach(spec => {
      const rule = data.sections.rules.data[spec.id];
      const ok = filter.value === 'all' || (filter.value === 'on' ? rule.mode !== 'off' : spec.group === filter.value);
      lanes[spec.id].hidden = !ok;
      if (ok) seen++;
    });
    none.hidden = seen > 0;
  }
  filter.onpick = show;
  show();
  panel.append(filter, list, none);
  main.appendChild(panel);
}

function amLane(guild, rule, spec, ctx, data, onChange) {
  const sum = el('small', { class: 'am-lane-sum' });
  const count = el('span', { class: 'am-count' });
  const state = amState(rule.mode, v => { rule.mode = v; draw(); if (v !== 'off' && !size()) open(true); onChange(); }, spec.name);
  const head = el('div', { class: 'am-lane-head' });
  const button = el('button', { type: 'button', class: 'am-lane-open', 'aria-expanded': 'false' }, [el('span', { class: 'am-orb' }, [dIcon(spec.icon)]), el('span', { class: 'am-lane-text' }, [el('b', { text: spec.name }), sum]), count, dIcon('caret', 'am-caret')]);
  head.append(button, state);
  const body = el('div', { class: 'am-lane-body', hidden: '' });
  const lane = el('div', { class: 'am-lane', 'data-rule': spec.id }, [head, body]);
  lane.turnOn = () => { if (rule.mode === 'off') { rule.mode = 'on'; state.set('on'); } };
  let built = false;
  const size = () => (spec.group === 'list' ? rule.groups.length : rule.conditions.length);
  function changed() { draw(); onChange(); }
  function draw() {
    lane.dataset.mode = rule.mode;
    sum.textContent = ruleSummary(rule, spec);
    const n = size();
    count.textContent = n ? n + (spec.group === 'list' ? (n === 1 ? ' list' : ' lists') : (n === 1 ? ' condition' : ' conditions')) : '';
    lane.classList.toggle('idle', rule.mode !== 'off' && !n);
    lane.classList.toggle('fresh', sum.textContent === spec.about);
  }
  function build() {
    built = true;
    body.appendChild(el('p', { class: 'hint', text: spec.about }));
    if (spec.group === 'list') { body.appendChild(amGroups(guild, rule, spec, ctx, data, changed)); return; }
    const top = el('div', { class: 'am-row am-scope' }, ['Counts for ', amScope(rule.roles, data.roles, 'everyone', '@', changed, 'Who this rule is for'), ' in ', amScope(rule.channels, ctx.places, 'every channel', '', changed, 'Where this rule works')]);
    body.appendChild(top);
    spec.options.forEach(o => {
      if (o.kind === 'flag') body.appendChild(amSwitch(o.label, null, rule.options[o.id], v => { rule.options[o.id] = v; changed(); }));
      else body.appendChild(el('p', { class: 'am-row' }, [o.label + ' ', amNumber(rule.options[o.id], o.min, o.max, o.label, n => { rule.options[o.id] = n; changed(); })]));
    });
    if (spec.fixed) spec.sentence = 'someone posts one by accident';
    body.appendChild(amConditions(rule.conditions, spec, Object.assign({}, ctx, { member: spec.event === 'member' }), data.limits.conditions, changed));
  }
  function open(want) {
    if (!built) build();
    body.hidden = !want;
    lane.classList.toggle('open', want);
    button.setAttribute('aria-expanded', want ? 'true' : 'false');
  }
  button.addEventListener('click', () => open(body.hidden));
  lane.openUp = () => open(true);
  lane.pulse = kind => { lane.classList.remove('hit', 'miss'); void lane.offsetWidth; if (kind) lane.classList.add(kind); };
  draw();
  return lane;
}

function amGroups(guild, rule, spec, ctx, data, onChange) {
  const wrap = el('div', { class: 'am-groups' });
  const cap = data.limits.groups;
  function draw() {
    wrap.replaceChildren();
    rule.groups.forEach((g, i) => wrap.appendChild(amGroup(guild, g, spec, ctx, data, onChange, () => {
      if (g.entries.length && !confirm('Delete the list "' + g.name + '"?')) return;
      rule.groups.splice(i, 1);
      draw();
      onChange();
    })));
    const add = el('button', { type: 'button', class: 'am-new' }, [el('span', { text: '+' }), el('span', { text: rule.groups.length ? 'Another list' : 'Make a list' }), el('small', { text: rule.groups.length + ' of ' + cap })]);
    add.disabled = rule.groups.length >= cap;
    add.addEventListener('click', () => {
      const g = { id: newId(), name: { words: 'Blocked words', links: 'Blocked sites', invites: 'Other servers', filetypes: 'Risky files' }[spec.id] + (rule.groups.length ? ' ' + (rule.groups.length + 1) : ''), on: true, kind: spec.id === 'invites' ? 'allow' : 'block', roles: { mode: 'except', ids: [] }, channels: { mode: 'except', ids: [] }, conditions: [Object.assign(blankCondition(spec), { actions: [{ do: 'delete' }] })], entries: spec.id === 'filetypes' ? ['exe', 'scr', 'bat', 'cmd', 'msi', 'vbs', 'js', 'jar', 'ps1', 'lnk', 'apk'] : [] };
      if (spec.id === 'words') Object.assign(g, { match: 'whole', tricks: true, names: false });
      if (spec.id === 'invites') g.own = true;
      rule.groups.push(g);
      wrap.closest('.am-lane').turnOn();
      draw();
      onChange();
    });
    wrap.appendChild(add);
  }
  draw();
  return wrap;
}

function amGroup(guild, g, spec, ctx, data, onChange, onDelete) {
  const name = textInput(g.name, { maxlength: '40', 'aria-label': 'List name' });
  name.classList.add('am-title');
  name.addEventListener('input', () => { g.name = name.value; onChange(); });
  const on = toggle('On', g.on);
  on.input.addEventListener('change', () => { g.on = on.input.checked; box.classList.toggle('off', !g.on); onChange(); });
  const del = el('button', { type: 'button', class: 'am-x', title: 'Delete this list', 'aria-label': 'Delete this list' }, [dIcon('trash')]);
  del.addEventListener('click', onDelete);
  const kids = [el('div', { class: 'am-group-head' }, [name, on, del])];
  if (spec.id !== 'words') {
    const words = { links: [['block', 'Block these sites'], ['allow', 'Block every link except these']], invites: [['allow', 'Block every server except these'], ['block', 'Only block these servers']], filetypes: [['block', 'Block these types'], ['allow', 'Block everything except these']] }[spec.id];
    const kind = segmented(words, g.kind, 'What the list does');
    kind.onpick = v => { g.kind = v; onChange(); };
    kids.push(kind);
  }
  kids.push(spec.id === 'invites' ? amInvites(guild, g, onChange) : amEntries(g, spec, data, onChange));
  if (spec.id === 'invites') kids.push(amSwitch("Always allow this server's own invites", null, g.own, v => { g.own = v; onChange(); }));
  if (spec.id === 'links') kids.push(el('p', { class: 'hint small', text: 'A site covers its subdomains and every page. Use example.* for every ending, or example.com/page for one page.' }));
  if (spec.id === 'words') {
    const match = select(data.matches.map(m => ({ id: m.id, name: m.name + (m.id === 'regex' && data.tier !== 'pro' ? ' (Pro)' : '') })));
    match.value = g.match;
    match.setAttribute('aria-label', 'How words match');
    match.addEventListener('change', () => { if (match.value === 'regex' && data.tier !== 'pro') { match.value = g.match; alert('Regex needs the Pro plan.'); return; } g.match = match.value; onChange(); });
    kids.push(el('div', { class: 'am-group-opts' }, [field('How words match', match),
      amSwitch('See through tricks', 'Catches fr33, f r e e, freeeee and letters from other alphabets.', g.tricks, v => { g.tricks = v; onChange(); }),
      amSwitch('Check names too', 'Profile checks use this list for usernames and server tags.', g.names, v => { g.names = v; onChange(); })]));
  }
  kids.push(el('div', { class: 'am-row am-scope' }, ['Counts for ', amScope(g.roles, data.roles, 'everyone', '@', onChange, 'Who this list is for'), ' in ', amScope(g.channels, ctx.places, 'every channel', '', onChange, 'Where this list works')]));
  kids.push(amConditions(g.conditions, spec, ctx, data.limits.conditions, onChange));
  const box = el('div', { class: 'am-group' + (g.on ? '' : ' off') }, kids);
  return box;
}

function amEntries(g, spec, data, onChange) {
  const wrap = el('div', { class: 'am-entries' });
  const cap = { words: data.limits.words, links: data.limits.links, tags: 100 }[spec.id] || 200;
  const tidy = { links: t => t.toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/+$/, ''), filetypes: t => t.toLowerCase().replace(/^[.*]+/, '') }[spec.id] || (t => t);
  const input = textInput('', { maxlength: '4000', placeholder: { words: 'Type words or phrases, split with commas', links: 'example.com, example.*', filetypes: 'exe, zip', tags: 'The tag, like WOLF' }[spec.id], 'aria-label': 'Add to the list' });
  const add = smallBtn('Add');
  const asText = smallBtn('Edit as text');
  const chips = el('div', { class: 'chips am-chips' });
  const count = el('span', { class: 'count-hint' });
  const area = el('textarea', { class: 'search', rows: '8', 'aria-label': 'The whole list, one per line', hidden: '' });
  let all = false;
  const clean = text => Array.from(new Set(text.split(/[\n,]+/).map(s => tidy(s.trim())).filter(Boolean)));
  function draw() {
    count.textContent = g.entries.length.toLocaleString() + ' in this list, ' + cap.toLocaleString() + ' allowed in total';
    const shown = all ? g.entries : g.entries.slice(0, 60);
    chips.replaceChildren.apply(chips, shown.map(e => chip(e, () => { g.entries = g.entries.filter(x => x !== e); draw(); onChange(); })));
    if (!g.entries.length) chips.appendChild(el('span', { class: 'chip-none', text: 'Nothing in this list yet' }));
    if (g.entries.length > shown.length) {
      const more = smallBtn('Show all ' + g.entries.length);
      more.addEventListener('click', () => { all = true; draw(); });
      chips.appendChild(more);
    }
  }
  function push() {
    const fresh = clean(input.value).filter(x => g.entries.indexOf(x) < 0);
    if (!fresh.length) { input.value = ''; return; }
    g.entries = g.entries.concat(fresh);
    input.value = '';
    draw();
    onChange();
  }
  add.addEventListener('click', push);
  input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); push(); } });
  asText.addEventListener('click', () => {
    const opening = area.hidden;
    if (opening) area.value = g.entries.join('\n');
    else { g.entries = Array.from(new Set(area.value.split('\n').map(s => tidy(s.trim())).filter(Boolean))); draw(); onChange(); }
    area.hidden = !opening;
    chips.hidden = opening;
    input.disabled = opening;
    add.disabled = opening;
    asText.textContent = opening ? 'Done' : 'Edit as text';
  });
  draw();
  wrap.append(el('div', { class: 'dash-row' }, [input, add, asText]), chips, area, count);
  return wrap;
}

function amInvites(guild, g, onChange) {
  const chips = el('div', { class: 'chips am-chips' });
  const input = textInput('', { maxlength: '200', placeholder: 'discord.gg/...', 'aria-label': 'Invite to a server' });
  const add = smallBtn('Add server');
  const msg = status();
  function draw() {
    chips.replaceChildren.apply(chips, g.entries.map(e => chip(e.name, () => { g.entries = g.entries.filter(x => x.id !== e.id); draw(); onChange(); })));
    if (!g.entries.length) chips.appendChild(el('span', { class: 'chip-none', text: 'No servers picked' }));
  }
  async function push() {
    if (!input.value.trim()) return;
    const out = await run(add, msg, () => send('POST', guildPath(guild.id, '/automod/invite'), { invite: input.value.trim() }), ' ');
    if (!out) return;
    msg.set('');
    input.value = '';
    if (!g.entries.some(e => e.id === out.id)) { g.entries.push(out); draw(); onChange(); }
  }
  add.addEventListener('click', push);
  input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); push(); } });
  draw();
  return el('div', { class: 'am-entries' }, [el('div', { class: 'dash-row' }, [input, add]), msg, chips]);
}

function amScam(main, data, ctx, mark) {
  const d = data.sections.scam.data;
  const state = amState(d.mode, v => { d.mode = v; mark(); }, 'Scam Guard');
  const spec = { id: 'scam', name: 'Scam Guard', unit: 'out of 100 or more', n: [10, 100], start: [50, 0], lead: 'the scam risk is' };
  const layers = el('div', { class: 'am-layers' }, data.layers.map(l => amSwitch(l.name, l.about, d.layers[l.id], v => { d.layers[l.id] = v; mark(); })));
  const sites = amEntries({ get entries() { return d.trusted; }, set entries(v) { d.trusted = v; } }, { id: 'links' }, { limits: { links: 200 } }, mark);
  const feed = data.feed.count ? data.feed.count.toLocaleString() + ' known scam sites, updated ' + fmtWhen(data.feed.updated) + '.' : 'The scam list is still downloading.';
  main.appendChild(section('a-am-scam', 'Scam Guard', 'Gives every link and message a risk from 0 to 100 and tells you why. Staff and skipped roles are checked too, because hacked accounts are often trusted ones.', [
    el('div', { class: 'am-row' }, [state, el('span', { class: 'hint small', text: feed })]), layers,
    el('h4', { class: 'tk-sub', text: 'What happens' }), el('p', { class: 'hint small', text: 'The highest condition that fits is the one Nexus uses.' }),
    amConditions(d.conditions, spec, ctx, data.limits.conditions, mark),
    el('p', { class: 'am-row' }, ["Also delete the same link from their last ", amNumber(d.sweep, 0, 60, 'Minutes to look back', n => { d.sweep = n; mark(); }), ' minutes, in every channel']),
    amSwitch('Skip the people and channels your rules skip', 'Best left off. A hacked moderator can do the most damage.', d.skip_exempt, v => { d.skip_exempt = v; mark(); }),
    el('h4', { class: 'tk-sub', text: 'Sites you trust' }), sites
  ]));
}

function amAiLine(main, info, name) {
  if (info.plan.locked) return el('span');
  if (!info.ready) return el('div', { class: 'callout warn', text: 'AI is not set up on Nexus right now, so this part is paused.' });
  const change = smallBtn('Change model');
  change.addEventListener('click', () => main.go('ai'));
  return el('div', { class: 'am-model' }, [el('span', { class: 'ai-chip', text: info.model }), info.effort ? el('small', { text: 'Effort: ' + info.effort }) : el('span'), change, el('span', { class: 'am-model-use', text: aiTokens(info.used) + ' tokens used today by ' + name + ', ' + aiTokens(info.usage.left) + ' left for everything' })]);
}

function amHacked(main, data, ctx, mark) {
  const d = data.sections.hacked.data;
  const info = data.hacked_ai;
  const spec = { id: 'hacked', name: 'Compromised Guard', unit: 'out of 100 or more', n: [30, 100], start: [60, 0], lead: 'the risk that an account was hacked is' };
  const signs = el('div', { class: 'am-layers' }, data.signs.map(l => amSwitch(l.name, l.about, d.signs[l.id], v => { d.signs[l.id] = v; mark(); })));
  main.appendChild(section('a-am-hacked', 'Compromised Guard', 'Spots members whose account was hacked, like someone who suddenly posts a MrBeast giveaway everywhere. It adds up the signs, removes the posts, and keeps the account quiet until staff let it back in.', [
    el('div', { class: 'am-row' }, [amState(d.mode, v => { d.mode = v; mark(); }, 'Compromised Guard'), el('span', { class: 'hint small', text: 'If Scam Guard catches the same message, you get one log entry, not two.' })]), signs,
    amAiLine(main, info, 'this guard'),
    info.plan.locked ? el('p', { class: 'hint small', text: 'On Plus and Pro, AI also reads new scam pictures. Everything else here is free.' }) : el('p', { class: 'am-row' }, ['AI may use up to ', amNumber(d.budget, 5, 100, 'Share of tokens', n => { d.budget = n; mark(); }), "% of this server's daily tokens to read suspicious pictures"]),
    el('h4', { class: 'tk-sub', text: 'What happens' }), el('p', { class: 'hint small', text: 'The highest condition that fits is used. If only the AI is sure, Nexus holds the account instead of kicking or banning it.' }),
    amConditions(d.conditions, spec, ctx, data.limits.conditions, mark),
    el('p', { class: 'am-row' }, ['Also delete the same thing from their last ', amNumber(d.sweep, 0, 60, 'Minutes to look back', n => { d.sweep = n; mark(); }), ' minutes, in every channel']),
    el('p', { class: 'am-row' }, ['Only check people who have been here for at least ', amNumber(d.days, 0, 365, 'Days in the server', n => { d.days = n; mark(); }), ' days. Brand new members are more likely spammers, and Scam Guard handles those']),
    amSwitch('Skip the people and channels your rules skip', 'Best left off. A hacked moderator can do the most damage.', d.skip_exempt, v => { d.skip_exempt = v; mark(); })
  ]));
}

function amPeople(guild, ids, known, cap, empty, suggest, mark) {
  const list = el('div', { class: 'am-people' });
  const tips = el('div', { class: 'am-suggest' });
  const input = textInput('', { maxlength: '100', placeholder: 'Username or user ID', 'aria-label': 'Add a person' });
  const add = smallBtn('Add');
  const msg = status();
  function put(p) {
    known[p.id] = p;
    if (ids.indexOf(p.id) < 0 && ids.length < cap) { ids.push(p.id); mark(); }
    draw();
  }
  function draw() {
    list.replaceChildren.apply(list, ids.map(id => {
      const p = known[id] || { name: 'Not in this server' };
      const x = el('button', { type: 'button', class: 'am-x', 'aria-label': 'Remove ' + p.name, text: '×' });
      x.addEventListener('click', () => { ids.splice(ids.indexOf(id), 1); draw(); mark(); });
      return el('span', { class: 'am-person' + (p.user ? '' : ' gone') }, [el('i', { 'aria-hidden': 'true', text: (Array.from(p.name)[0] || '?').toUpperCase() }), el('span', {}, [el('b', { text: p.name }), el('small', { text: p.user || id })]), x]);
    }));
    if (!ids.length) list.appendChild(el('span', { class: 'chip-none', text: empty }));
    const free = (suggest || []).filter(p => ids.indexOf(p.id) < 0);
    tips.replaceChildren.apply(tips, free.length ? [el('span', { text: 'Your staff:' })].concat(free.map(p => { const b = smallBtn('+ ' + p.name); b.addEventListener('click', () => put(p)); return b; })) : []);
    input.disabled = add.disabled = ids.length >= cap;
  }
  async function find() {
    if (!input.value.trim()) return;
    const p = await run(add, msg, () => send('POST', guildPath(guild.id, '/profiles/find'), { user: input.value.trim() }), ' ');
    if (!p) return;
    msg.set('');
    input.value = '';
    put(p);
  }
  add.addEventListener('click', find);
  input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); find(); } });
  draw();
  return el('div', {}, [list, el('div', { class: 'dash-row' }, [input, add]), msg, tips]);
}

function amGuard(main, guild, data, bar) {
  const G = data.guard;
  const d = G.data;
  const mark = () => bar.mark('guard', 'Impersonation Guard', async () => { const out = await send('PUT', guildPath(guild.id, '/profiles/guard'), { rev: G.rev, data: d }); G.rev = out.rev; });
  const known = {};
  G.people.concat(G.suggest).forEach(p => { known[p.id] = p; });
  const locked = G.ai.plan.locked;
  const parts = el('div', { class: 'am-layers' }, G.parts.map(p => {
    const row = amSwitch(p.name, p.about, d.parts[p.id], v => { d.parts[p.id] = v; mark(); });
    if (p.paid && locked) {
      row.classList.add('locked');
      row.querySelector('input').disabled = true;
      row.querySelector('.dash-toggle').appendChild(el('span', { class: 'gtag am-paid', text: 'Plus' }));
    }
    return row;
  }));
  const spec = { id: 'guard', name: 'Impersonation Guard', n: G.n, start: [70, 0], percent: 'someone looks', tail: '% like a protected person or more' };
  const ctx = { actions: data.actions, roles: data.roles, channels: data.channels, member: true };
  main.appendChild(section('a-pf-guard', 'Impersonation Guard', 'Pick the people others like to copy, such as you and your staff. Nexus compares everyone else with them and scores how alike they are.', [
    el('div', { class: 'am-row' }, [amState(d.mode, v => { d.mode = v; mark(); }, 'Impersonation Guard')]),
    el('h4', { class: 'tk-sub', text: 'People to protect' }), amPeople(guild, d.people, known, G.most, 'Nobody yet. Add someone to start.', G.suggest, mark),
    el('h4', { class: 'tk-sub', text: 'What it compares' }), parts,
    el('p', { class: 'hint small', text: 'Discord does not let any bot read bios, so Nexus can not compare those.' }),
    G.status_ready ? el('span') : el('div', { class: 'callout', text: 'Status text is not compared yet. Nexus still needs Presence Intent from Discord, and starts by itself once it has it.' }),
    amAiLine(main, G.ai, 'this guard'),
    locked ? planLock('Comparing pictures', G.ai.plan, 'Finds copied profile pictures and banners, even edited ones, with the help of AI. Names and status text are free.') : el('p', { class: 'am-row' }, ['AI may use up to ', amNumber(d.budget, 5, 100, 'Share of tokens', n => { d.budget = n; mark(); }), "% of this server's daily tokens. Exact copies are found without it"]),
    el('h4', { class: 'tk-sub', text: 'What happens' }), el('p', { class: 'hint small', text: 'The same name alone is 75%, because two people can share a name. Swapped letters, a new account or a copied picture push it higher.' }),
    amConditions(d.conditions, spec, ctx, data.conditions, mark),
    el('div', { class: 'am-row' }, [amSwitch('When someone joins', null, d.join, v => { d.join = v; mark(); }), amSwitch('When someone changes their profile', null, d.change, v => { d.change = v; mark(); })]),
    el('h4', { class: 'tk-sub', text: 'People who may look alike' }), el('p', { class: 'hint small', text: 'For second accounts and people who really share a name. If staff undo or release someone, or press Looks fine, Nexus adds them here.' }),
    amPeople(guild, d.allowed, known, G.most_allowed, 'Nobody', null, mark)
  ]));
}

function amEvasion(main, guild, P, E, bar) {
  if (!E) {
    main.appendChild(section('a-ev-guard', 'Evasion Guard', 'Spots banned people who come back on another account. It shows up here as soon as Nexus is updated.'));
    return;
  }
  const d = E.data;
  const mark = () => bar.mark('evasion', 'Evasion Guard', async () => { const out = await send('PUT', guildPath(guild.id, '/evasion'), { rev: E.rev, data: d }); E.rev = out.rev; });
  const known = {};
  E.people.forEach(p => { known[p.id] = p; });
  const switches = (items, on) => el('div', { class: 'am-layers' }, items.map(s => amSwitch(s.name, s.about, on[s.id], v => { on[s.id] = v; mark(); })));
  const kinds = el('div', { class: 'am-row' }, E.kinds.map(k => amSwitch(k.name, null, d.kinds[k.id], v => { d.kinds[k.id] = v; mark(); })));
  const spec = { id: 'evasion', name: 'Evasion Guard', n: E.n, start: [70, 0], percent: 'someone is', tail: '% likely to be a punished person or more' };
  const ctx = { actions: P.actions, roles: P.roles, channels: P.channels, member: true };
  const count = el('p', { class: 'am-big' });
  const msg = status();
  const learn = smallBtn('Learn from the ban list');
  const clear = smallBtn('Forget everyone', 'danger');
  const show = n => { count.replaceChildren('Nexus remembers ', el('b', { text: plural(n, 'person', 'people') }), '.'); clear.disabled = !n; };
  learn.addEventListener('click', async () => {
    if (bar.dirty()) { msg.set('Save your changes first.', 'bad'); return; }
    const out = await run(learn, msg, () => send('POST', guildPath(guild.id, '/evasion/learn')), ' ');
    if (out) { show(out.known); msg.set(out.added ? 'Added ' + plural(out.added, 'person', 'people') + ' from your ban list.' : 'Nobody new on your ban list.', 'ok'); }
  });
  clear.addEventListener('click', async () => {
    if (!confirm('Forget everyone Evasion Guard remembers? It starts fresh with the next punishment.')) return;
    const out = await run(clear, msg, () => send('POST', guildPath(guild.id, '/evasion/clear')), 'Done.');
    if (out) show(out.known);
  });
  show(E.known);
  const missing = [E.can_bans ? null : 'Ban Members, to see bans', E.can_audit ? null : 'View Audit Log, to see kicks and timeouts', E.can_invites ? null : 'Manage Server, to see which invite someone used'].filter(Boolean);
  main.appendChild(section('a-ev-guard', 'Evasion Guard', 'Spots people who come back on another account after they were punished. It compares everyone who joins with the people you removed, adds up the signs, and tells you how likely it is that they are the same person.', [
    el('div', { class: 'am-row' }, [amState(d.mode, v => { d.mode = v; mark(); }, 'Evasion Guard')]),
    missing.length ? el('div', { class: 'callout warn', text: 'Nexus needs ' + missing.join('; ') + '.' }) : el('span'),
    el('div', { class: 'callout', text: 'No bot can see IP addresses or devices, so this is a well-founded guess and never proof. One sign alone can never kick or ban anyone.' }),
    el('h4', { class: 'tk-sub', text: 'Who it watches for' }), kinds,
    el('p', { class: 'am-row' }, ['Remember them for ', amNumber(d.days, 7, 365, 'Days to remember', n => { d.days = n; mark(); }), ' days. Timeouts are forgotten a few days after they end, and an unban forgets someone right away']),
    el('h4', { class: 'tk-sub', text: 'What it looks at' }), switches(E.signs, d.signs),
    el('h4', { class: 'tk-sub', text: 'What happens' }), el('p', { class: 'hint small', text: 'The same name alone is about 45%, and the same picture alone about 62%. An account made right after a ban, with the same name and picture, passes 90%.' }),
    amConditions(d.conditions, spec, ctx, P.conditions, mark),
    el('div', { class: 'am-row' }, [amSwitch('When someone joins', null, d.join, v => { d.join = v; mark(); }), amSwitch('When a newer member changes their profile', null, d.change, v => { d.change = v; mark(); })]),
    el('p', { class: 'am-row' }, ['Someone counts as newer for ', amNumber(d.watch, 1, 90, 'Days to keep watching', n => { d.watch = n; mark(); }), ' days after joining']),
    el('h4', { class: 'tk-sub', text: 'What it knows' }), count, el('p', { class: 'hint small', text: 'For each person: their names, when the account was made, the invite they used, and a fingerprint of their picture. Never the picture, their messages or their IP address.' }),
    el('div', { class: 'form-actions' }, [learn, clear]), msg,
    el('h4', { class: 'tk-sub', text: 'People who are fine' }), el('p', { class: 'hint small', text: 'If staff undo or release someone, or press Looks fine, Nexus adds them here.' }),
    amPeople(guild, d.allowed, known, E.most_allowed, 'Nobody', null, mark)
  ]));
}

function amStrikes(main, guild, data, ctx, mark) {
  const d = data.sections.strikes.data;
  const track = el('div', { class: 'am-ladder' });
  const inner = Object.assign({}, ctx, { ladder: true });
  function draw() {
    track.replaceChildren();
    d.steps.sort((a, b) => a.n - b.n).forEach((step, i) => {
      const x = el('button', { type: 'button', class: 'am-x', title: 'Remove this step', 'aria-label': 'Remove this step' }, [dIcon('trash')]);
      x.addEventListener('click', () => { d.steps.splice(i, 1); draw(); mark(); });
      const num = amNumber(step.n, 1, 500, 'Strikes for this step', n => { step.n = n; mark(); });
      num.addEventListener('blur', () => { const at = d.steps.map(s => s.n).join(); if (at !== d.steps.map(s => s.n).slice().sort((a, b) => a - b).join()) draw(); });
      track.appendChild(el('div', { class: 'am-step', style: '--i:' + i }, [el('div', { class: 'am-step-top' }, [el('span', { class: 'am-orb' }, [num]), el('b', { text: step.n === 1 ? 'strike' : 'strikes' }), x]), amActions(step.actions, inner, mark)]));
    });
    if (d.steps.length < 12) {
      const add = el('button', { type: 'button', class: 'am-new tall' }, [el('span', { text: '+' }), el('span', { text: 'Add a step' })]);
      add.addEventListener('click', () => { const last = d.steps[d.steps.length - 1]; d.steps.push({ id: newId(), n: last ? last.n + 5 : 3, actions: [] }); draw(); mark(); });
      track.appendChild(add);
    }
  }
  draw();
  const board = el('div', {});
  function people(rows) {
    if (!rows.length) { board.replaceChildren(emptyRow('Nobody has strikes right now.')); return; }
    board.replaceChildren(el('div', { class: 'tk-table-wrap' }, [el('table', { class: 'tk-table' }, [el('thead', {}, [el('tr', {}, ['Member', 'Strikes', 'Last one', ''].map(t => el('th', { text: t })))]), el('tbody', {}, rows.map(p => {
      const clear = smallBtn('Clear');
      clear.setAttribute('aria-label', 'Clear the strikes of ' + p.name);
      clear.addEventListener('click', async () => { const out = await run(clear, msg, () => send('POST', guildPath(guild.id, '/automod/strikes/clear'), { user: p.id }), 'Cleared.'); if (out) people(out.strikes); });
      return el('tr', {}, [el('td', { text: p.name }), el('td', { text: String(p.total) }), el('td', { text: fmtDay(p.last) }), el('td', {}, [clear])]);
    }))])]));
  }
  const msg = status();
  people(data.strikes);
  const days = amSpan(d.days * 86400, { min: 86400, max: 3650 * 86400, least: 86400, zero: 'never', label: 'How long strikes last', lead: 'after', first: 30 }, s => { d.days = Math.round(s / 86400); mark(); });
  main.appendChild(section('a-am-strikes', 'Strikes', 'Small things add up. Give strikes in any rule, and this ladder decides what happens when someone reaches a step.', [
    el('p', { class: 'am-row' }, ['Strikes go away ', days]), track, el('h4', { class: 'tk-sub', text: 'Who has strikes' }), board, msg
  ]));
}

function amBars(rows) {
  const max = Math.max.apply(null, rows.map(r => r[1]).concat([1]));
  return el('div', { class: 'am-bars' }, rows.map(r => el('div', { class: 'am-barrow', title: r[0] + ': ' + r[1].toLocaleString() + (r[2] ? ', ' + r[2] + ' undone' : '') }, [el('span', { text: r[0] }), el('span', { class: 'am-track' }, [el('i', { style: 'width:' + Math.max(1.5, r[1] / max * 100) + '%' })]), el('b', { text: r[1].toLocaleString() })])));
}

function amWhitelist(main, guild, data, ctx, mark) {
  const d = data.sections.general.data;
  const chips = el('div', { class: 'chips' });
  const skipMsg = status();
  let skip = data.exempt.slice();
  async function change(id, kind, on) {
    const out = await run(null, skipMsg, () => send('PUT', guildPath(guild.id, '/automod/exempt'), { id: id, kind: kind, on: on }));
    if (out) { skip = out.exempt; draw(); }
  }
  const role = select([], 'Add a role...');
  const chan = select([], 'Add a channel or category...');
  const who = textInput('', { placeholder: 'Member user ID', inputmode: 'numeric', 'aria-label': 'Member user ID' });
  const addWho = smallBtn('Add member');
  function draw() {
    chips.replaceChildren.apply(chips, skip.map(x => chip((x.kind === 'role' ? '@' : x.kind === 'channel' ? '#' : '') + x.name, () => change(x.id, x.kind, false))));
    if (!skip.length) chips.appendChild(el('span', { class: 'chip-none', text: 'Nobody extra is skipped' }));
    role.replaceChildren(el('option', { value: '', text: 'Add a role...' }));
    data.roles.filter(r => !skip.some(x => x.id === r.id)).forEach(r => role.appendChild(el('option', { value: r.id, text: '@' + r.name })));
    chan.replaceChildren(el('option', { value: '', text: 'Add a channel or category...' }));
    ctx.places.filter(c => !skip.some(x => x.id === c.id)).forEach(c => chan.appendChild(el('option', { value: c.id, text: c.name })));
  }
  role.addEventListener('change', () => { if (role.value) change(role.value, 'role', true); });
  chan.addEventListener('change', () => { if (chan.value) change(chan.value, 'channel', true); });
  addWho.addEventListener('click', () => { if (who.value.trim()) { change(who.value.trim(), 'member', true); who.value = ''; } });
  draw();

  main.appendChild(section('a-am-skip', 'Whitelist', 'People, roles and channels your rules leave alone.', [
    amSwitch('Skip staff', 'People who can manage messages, manage the server, or time members out. Scam Guard still checks them.', d.skip_staff, v => { d.skip_staff = v; mark(); }),
    el('p', { class: 'field-label', text: 'Also skip' }), chips, el('div', { class: 'dash-row' }, [role, chan, who, addWho]), skipMsg
  ]));
}

function amLogs(main, guild, data, ctx, mark) {
  const d = data.sections.general.data;
  const msg = status();
  const log = amChannelSelect(data.channels, data.log_channel, 'No log channel', async v => { const out = await run(null, msg, () => send('PUT', guildPath(guild.id, '/automod/log'), { channel: v })); if (out) data.log_channel = v; }, 'Log channel');
  const report = amChannelSelect(data.channels, d.report_channel, 'Same as the log channel', v => { d.report_channel = v; mark(); }, 'Report channel');
  const ping = amRoleSelect(data.roles, d.report_role, 'Nobody', v => { d.report_role = v; mark(); }, 'Role to ping for reports');
  const jail = amRoleSelect(data.roles, d.quarantine_role, 'Not set', v => { d.quarantine_role = v; make.hidden = !!v; mark(); }, 'Quarantine role', true);
  const make = smallBtn('Make one for me');
  make.hidden = !!d.quarantine_role;
  make.addEventListener('click', async () => {
    if (!confirm('Nexus makes a Quarantine role and a #quarantine channel, then hides every other channel from that role. Go ahead?')) return;
    const out = await run(make, msg, () => send('POST', guildPath(guild.id, '/automod/quarantine')), 'Done. Nexus is hiding your channels from the new role now.');
    if (!out) return;
    data.roles.push({ id: out.role.id, name: out.role.name, managed: false });
    jail.appendChild(el('option', { value: out.role.id, text: '@' + out.role.name }));
    jail.value = out.role.id;
    d.quarantine_role = out.role.id;
    data.sections.general.rev = out.rev;
    make.hidden = true;
  });

  main.appendChild(section('a-am-logs', 'Logging', 'Where Nexus writes down what AutoMod does, and where it asks staff for help.', [
    el('div', { class: 'dash-grid' }, [field('Log: everything AutoMod does', log), field('Reports: what staff should look at', report), field('Ping this role for reports', ping)]),
    amSwitch('Show the message in the log', 'Turn this off if your log channel should not repeat what people said.', d.show_text, v => { d.show_text = v; mark(); }),
    el('h4', { class: 'tk-sub', text: 'Quarantine and safety' }),
    el('div', { class: 'dash-grid' }, [el('div', { class: 'dash-field' }, [el('label', { class: 'field-label', text: 'Quarantine role' }), el('div', { class: 'dash-row' }, [jail, make])])]),
    el('p', { class: 'am-row' }, ['Never punish more than ', amNumber(d.max_actions, 1, 200, 'Safety limit', n => { d.max_actions = n; mark(); }), ' people a minute. After that Nexus only deletes messages and tells staff.']), msg
  ]));
}

function amActivity(main, guild, data) {
  const seg = segmented([['7', '7 days'], ['30', '30 days'], ['90', '90 days']], '30', 'How far back');
  const body = el('div', {}, [el('p', { class: 'hint', text: 'Loading...' })]);
  const msg = status();
  const held = el('div', {});
  function drawHeld(rows) {
    if (!rows.length) { held.replaceChildren(); return; }
    held.replaceChildren(el('h4', { class: 'tk-sub', text: 'In quarantine' }), el('div', { class: 'case-list' }, rows.map(p => {
      const free = smallBtn('Release');
      free.addEventListener('click', async () => { const out = await run(free, msg, () => send('POST', guildPath(guild.id, '/automod/release'), { user: p.id }), 'Released.'); if (out) drawHeld(out.held); });
      return el('div', { class: 'case-row' }, [el('div', { class: 'case-head' }, [el('b', { text: p.name }), el('span', { class: 'gtag', text: p.why }), el('span', { class: 'case-when', text: fmtWhen(p.at) }), free])]);
    })));
  }
  drawHeld(data.held);
  async function load() {
    let d;
    try { d = await dashFetch(guildPath(guild.id, '/automod/activity?days=' + seg.value)); } catch (e) { if (e.loggedOut) return showLogin(e.message, true); body.replaceChildren(el('p', { class: 'dash-msg bad', text: e.message })); return; }
    const total = d.rules.reduce((n, r) => n + r.hits, 0);
    if (!total && !d.recent.length) { body.replaceChildren(el('div', { class: 'empty-card', text: 'AutoMod has not had to do anything yet.' })); return; }
    const max = Math.max.apply(null, d.series.concat([1]));
    const chart = el('div', { class: 'bars', role: 'img', 'aria-label': total + ' in the last ' + d.days + ' days' }, d.series.map((v, i) => el('span', { class: 'bar', title: fmtDay(d.now - (d.series.length - 1 - i) * 86400) + ': ' + v, style: 'height:' + Math.max(2, Math.round(v / max * 100)) + '%' })));
    const names = {};
    data.actions.forEach(a => { names[a.id] = a.short; });
    const kids = d.advice.map(a => el('div', { class: 'callout', text: a.text }));
    kids.push(el('p', { class: 'am-big' }, ['Nexus stepped in ', el('b', { text: total.toLocaleString() }), total === 1 ? ' time.' : ' times.']), chart, el('div', { class: 'bars-axis' }, [el('span', { text: d.days + ' days ago' }), el('span', { text: 'Today' })]), amBars(d.rules.map(r => [r.name, r.hits, r.undone])), el('h4', { class: 'tk-sub', text: 'Latest' }));
    kids.push(el('div', { class: 'case-list' }, d.recent.map(r => el('div', { class: 'case-row' + (r.undone ? ' undone' : '') }, [
      el('div', { class: 'case-head' }, [el('span', { class: 'case-type', text: r.rule }), el('b', { class: 'log-who', text: r.name }), r.undone ? el('span', { class: 'gtag ok', text: 'Undone' }) : el('span'), el('span', { class: 'case-when', text: fmtWhen(r.at) })]),
      el('p', { text: r.detail }), r.did.length ? el('p', { class: 'case-dur', text: r.did.map(x => names[x] || x).join(', ') + (r.case ? ' · Case ' + r.case : '') }) : el('span')
    ]))));
    body.replaceChildren.apply(body, kids);
  }
  seg.onpick = load;
  main.appendChild(section('a-am-activity', 'Activity', 'What AutoMod did, and how often staff undid it. Messages themselves are never kept.', [seg, msg, held, body]));
  load();
}

const RD_TEXT = { calm: 'Nothing unusual.', watch: 'Something looks odd. Nexus is watching closely.', guard: 'This looks like a raid starting.', lockdown: 'Under attack. The server is locked down.' };

function buildRaids(main, guild, all) {
  const data = all.raids;
  const bar = saveBar(main);
  const d = data.data;
  const health = healthNotes(data.health);
  const mark = () => bar.mark('raids', 'Raid Detector', async () => {
    const out = await send('PUT', guildPath(guild.id, '/raids/settings'), { rev: data.rev, data: d });
    data.rev = out.rev;
    health.set(out.health);
  });
  const names = {};
  data.stages.forEach(s => { names[s.id] = s.name; });
  const track = el('div', { class: 'am-track4' });
  const info = el('div', { class: 'am-live', 'aria-live': 'polite' });
  const act = el('button', { class: 'btn btn-primary', type: 'button' });
  const msg = status();
  const past = el('div', {});
  let live = data.live;
  function drawLive() {
    const at = data.stages.findIndex(s => s.id === live.stage);
    track.replaceChildren.apply(track, data.stages.map((s, i) => el('div', { class: 'am-stage ' + s.id + (i === at ? ' now' : i < at ? ' done' : '') }, [el('span', { class: 'am-orb' }, [dIcon(['shield', 'eye', 'siren', 'lock'][i])]), el('b', { text: s.name })])));
    const kids = [el('p', { class: 'am-big' }, [el('b', { text: names[live.stage] }), '. ' + RD_TEXT[live.stage]]),
      el('div', { class: 'am-risk' + (live.score >= d.levels.lockdown ? ' high' : live.score >= d.levels.guard ? ' mid' : '') }, [el('span', { class: 'am-risk-top' }, [el('b', { text: 'Raid score' }), el('span', { text: live.score + ' out of 100' })]), el('span', { class: 'meter', role: 'img', 'aria-label': 'Raid score ' + live.score }, [el('i', { style: 'width:' + live.score + '%' })])].concat(live.why.map(w => el('small', { text: w }))))];
    if (live.stage !== 'calm') {
      kids.push(el('p', { class: 'hint small', text: [plural(live.joins, 'person', 'people') + ' joined since it started', live.raiders + ' suspected', live.turned + ' turned away', live.removed + ' removed'].join(' · ') + (live.calm_at ? '. Calms down ' + fmtIn(live.calm_at) + ' if it stays quiet.' : '. Stays on until someone ends it.') }));
      if (live.applied && live.applied.length) kids.push(el('div', { class: 'chips' }, live.applied.map(a => el('span', { class: 'gtag', text: a }))));
      kids.push(amTimeline(live.timeline || []));
    } else kids.push(el('p', { class: 'hint small', text: plural(live.joins_hour, 'person', 'people') + ' joined in the last hour.' }));
    info.replaceChildren.apply(info, kids);
    act.textContent = live.stage === 'calm' ? 'Lock the server down now' : 'End raid mode';
    act.className = 'btn ' + (live.stage === 'calm' ? 'btn-outline danger' : 'btn-primary');
  }
  act.addEventListener('click', async () => {
    const start = live.stage === 'calm';
    if (start && !confirm('Lock the server down? Nexus runs everything in your Lockdown stage, and it stays on until someone ends it.')) return;
    const out = await run(act, msg, () => send('POST', guildPath(guild.id, '/raids/mode'), { on: start }), start ? 'Locked down.' : 'Raid mode is off.');
    if (out) { live = out.live; drawLive(); drawPast(out.past); }
  });
  (async () => {
    while (true) {
      await new Promise(done => setTimeout(done, live.stage === 'calm' ? 10000 : 4000));
      if (!info.isConnected) return;
      if (document.hidden) continue;
      try { live = (await dashFetch(guildPath(guild.id, '/raids/live'))).live; drawLive(); } catch (e) { if (e.loggedOut) return; }
    }
  })();
  function drawPast(rows) {
    if (!rows.length) { past.replaceChildren(el('div', { class: 'empty-card', text: 'No raids so far. Let us hope it stays that way.' })); return; }
    past.replaceChildren.apply(past, rows.map(r => el('details', { class: 'fold' }, [
      el('summary', {}, [el('span', { text: r.title.replace('Raid: ', 'Reached ') }), el('small', { text: fmtWhen(r.started) + (r.ended ? ', lasted ' + amLasted(r.ended - r.started) : ', still going') + ' · ' + plural(r.joins, 'join') + ', ' + r.raiders + ' suspected' })]),
      el('div', { class: 'fold-body' }, [el('div', { class: 'chips' }, r.reasons.map(x => el('span', { class: 'gtag', text: x }))), amTimeline(r.timeline)])
    ])));
  }
  drawLive();
  drawPast(data.past);
  main.appendChild(section('a-rd-live', 'Stages', 'Which stage your server is in right now.', [health, el('div', { class: 'am-row' }, [amState(d.mode, v => { d.mode = v; mark(); }, 'Raid Detector')]), track, info, el('div', { class: 'form-actions' }, [act]), msg]));

  const list = el('div', { class: 'am-signals' });
  function drawSignals() {
    list.replaceChildren();
    d.signals.forEach((s, i) => {
      const spec = data.signals.find(x => x.id === s.kind);
      const kind = el('select', { class: 'am-unit', 'aria-label': 'What to count' }, data.signals.map(x => el('option', { value: x.id, text: x.text })));
      kind.value = s.kind;
      kind.addEventListener('change', () => { s.kind = kind.value; const n = data.signals.find(x => x.id === s.kind); s.n = Math.max(n.n[0], Math.min(n.n[1], s.n)); s.s = Math.max(n.s[0], Math.min(n.s[1], s.s)); drawSignals(); mark(); });
      const stage = el('select', { class: 'am-unit stage ' + s.stage, 'aria-label': 'Stage' }, data.stages.slice(1).map(x => el('option', { value: x.id, text: x.name })));
      stage.value = s.stage;
      stage.addEventListener('change', () => { s.stage = stage.value; stage.className = 'am-unit stage ' + s.stage; mark(); });
      const kids = [el('span', { class: 'am-when', text: 'When' }), amNumber(s.n, spec.n[0], spec.n[1], 'How many', n => { s.n = n; mark(); }), kind];
      if (s.kind !== 'joins' && s.kind !== 'newjoins') {
        const from = el('select', { class: 'am-unit', 'aria-label': 'From who' }, [el('option', { value: '', text: 'by new members' }), el('option', { value: '1', text: 'by anyone' })]);
        from.value = s.all ? '1' : '';
        from.addEventListener('change', () => { s.all = !!from.value; mark(); });
        kids.push(from);
      }
      kids.push(amSpan(s.s, { min: spec.s[0], max: spec.s[1], label: 'Time', lead: 'in' }, n => { s.s = n; mark(); }), el('span', { class: 'am-arrow', text: '→ go to' }), stage);
      const x = el('button', { type: 'button', class: 'am-x', title: 'Remove', 'aria-label': 'Remove this condition' }, [dIcon('trash')]);
      x.addEventListener('click', () => { d.signals.splice(i, 1); drawSignals(); mark(); });
      list.appendChild(el('div', { class: 'am-signal' }, kids.concat([el('span', { class: 'am-tools' }, [x])])));
    });
    const add = el('button', { type: 'button', class: 'am-new' }, [el('span', { text: '+' }), el('span', { text: 'Add a condition' }), el('small', { text: d.signals.length + ' of 20' })]);
    add.disabled = d.signals.length >= 20;
    add.addEventListener('click', () => { d.signals.push({ id: newId(), kind: 'joins', n: 10, s: 30, stage: 'guard', all: false }); drawSignals(); mark(); });
    list.appendChild(add);
  }
  drawSignals();
  const levels = el('p', { class: 'am-row' });
  const drawLevels = () => { levels.replaceChildren('Go to Watch at ', amNumber(d.levels.watch, 10, 100, 'Watch score', n => { d.levels.watch = n; mark(); }), ', Guard at ', amNumber(d.levels.guard, 10, 100, 'Guard score', n => { d.levels.guard = n; mark(); }), ' and Lockdown at ', amNumber(d.levels.lockdown, 10, 100, 'Lockdown score', n => { d.levels.lockdown = n; mark(); }), ' out of 100'); levels.classList.toggle('dim', !d.smart); };
  drawLevels();
  main.appendChild(section('a-rd-signals', 'Triggers', 'Use the smart score, your own conditions, or both. The highest stage that fits wins.', [
    amSwitch('Smart raid score', 'Looks at how fast people join compared to normal, how new their accounts are, missing avatars, matching names, copied messages, pings and honeypot hits. A shoutout from a big creator brings joins but not the rest, so it stays low.', d.smart, v => { d.smart = v; drawLevels(); mark(); }), levels, el('h4', { class: 'tk-sub', text: 'Your own conditions' }), list
  ]));

  const known = {};
  data.actions.forEach(a => { known[a.id] = a; });
  const cols = el('div', { class: 'am-stagecols' }, data.stages.slice(1).map((s, i) => {
    const acts = d.stages[s.id];
    const nodes = el('div', { class: 'am-wire' });
    function draw() {
      nodes.replaceChildren();
      acts.forEach((a, k) => {
        const info2 = known[a.do];
        const x = el('button', { type: 'button', class: 'am-x', 'aria-label': 'Remove ' + info2.name, text: '×' });
        x.addEventListener('click', () => { acts.splice(k, 1); draw(); mark(); });
        const f = info2.fields.map(q => (q.id === 'minutes' ? el('span', { class: 'am-field' }, ['for ', amMinutes(a.minutes, q.min, q.max, null, info2.name, n => { a.minutes = n; mark(); })]) : el('span', { class: 'am-field' }, ['to ', amNumber(a.seconds, q.min, q.max, info2.name, n => { a.seconds = n; mark(); }), ' seconds'])));
        nodes.appendChild(el('div', { class: 'am-node tone-' + (/ban|kick/.test(a.do) ? 'hard' : 'firm') }, [el('span', { class: 'am-dot' }), el('div', { class: 'am-node-body' }, [el('b', { text: info2.name, title: info2.about })].concat(f)), x]));
      });
      const button = el('button', { type: 'button', class: 'am-add' }, [el('span', { class: 'am-dot plus', text: '+' }), el('span', { text: acts.length ? 'And then...' : 'Only tell staff' })]);
      nodes.appendChild(popMenu(button, (box, close) => {
        const items = data.actions.filter(a => !acts.some(x => x.do === a.id)).map(a => {
          const b = el('button', { type: 'button', class: 'am-item' }, [el('span', {}, [el('b', { text: a.name }), el('small', { text: a.about })])]);
          b.addEventListener('click', () => { close(); const made = { do: a.id }; a.fields.forEach(f => { made[f.id] = f.value; }); acts.push(made); draw(); mark(); });
          return b;
        });
        box.append(el('div', { class: 'am-menu' }, items));
      }, 'menu'));
    }
    draw();
    return el('div', { class: 'am-stagecol ' + s.id }, [el('div', { class: 'am-stagecol-top' }, [el('span', { class: 'am-orb' }, [dIcon(['eye', 'siren', 'lock'][i])]), el('b', { text: s.name })]), nodes]);
  }));
  const places = data.channels.map(c => ({ id: c.id, name: placeName(c) }));
  main.appendChild(section('a-rd-stages', 'Stage Settings', 'What happens at each stage. Staff are told every time. Each stage also does everything from the stages before it, and Nexus puts it all back when things calm down.', [
    cols, el('h4', { class: 'tk-sub', text: 'Settings' }),
    el('p', { class: 'am-row' }, ['Step down one stage after ', amNumber(d.calm, 1, 1440, 'Quiet minutes', n => { d.calm = n; mark(); }), ' quiet minutes']),
    el('p', { class: 'am-row' }, ['An account is new for its first ', amNumber(d.new_days, 1, 365, 'New account days', n => { d.new_days = n; mark(); }), ' days, and someone is a new member for ', amNumber(d.newcomer, 5, 10080, 'New member minutes', n => { d.newcomer = n; mark(); }), ' minutes after joining']),
    el('div', { class: 'am-row' }, ['Lockdown closes ', amScope(d.lock, places, 'every channel', '', mark, 'Which channels to lock')]),
    el('div', { class: 'dash-grid' }, [field('Post raid alerts in', amChannelSelect(data.channels, d.channel, 'The AutoMod report channel', v => { d.channel = v; mark(); }, 'Raid alert channel')), field('Ping this role', amRoleSelect(data.roles, d.role, 'The AutoMod report role', v => { d.role = v; mark(); }, 'Role to ping'))]),
    amSwitch('Tell members why chat is locked', 'Posts a short message in your system channel.', d.notice, v => { d.notice = v; mark(); }), amSwitch('DM the server owner', null, d.dm_owner, v => { d.dm_owner = v; mark(); })
  ]));
  main.appendChild(section('a-rd-past', 'History', 'Every raid so far. Open one to see it second by second.', [past]));
  buildHoneypot(main, guild, all.automod);
}

function buildNuke(main, guild, data) {
  const bar = saveBar(main);
  const d = data.data;
  const mine = data.owner;
  const health = healthNotes(data.health);
  const check = el('div', {});
  const mark = () => bar.mark('nuke', 'Anti-Nuke', async () => {
    const out = await send('PUT', guildPath(guild.id, '/nuke/settings'), { rev: data.rev, data: d });
    data.rev = out.rev;
    data.trusted = out.trusted;
    health.set(out.health);
    drawCheck(out.security);
  });
  const lockable = s => { if (!mine) s.querySelectorAll('input, select, textarea, button:not([data-free])').forEach(x => { x.disabled = true; }); return s; };

  const gauges = el('div', { class: 'am-gauges', 'aria-live': 'polite' });
  const top = () => Math.max.apply(null, d.steps.map(s => s.n).concat([100]));
  function drawGauges(rows) {
    if (!rows.length) { gauges.replaceChildren(el('div', { class: 'empty-card', text: 'Everyone is cool. Staff and bots show up here when they delete, ban or change things quickly.' })); return; }
    gauges.replaceChildren.apply(gauges, rows.map(g => el('div', { class: 'am-gauge' + (g.heat >= top() ? ' high' : d.steps.some(s => g.heat >= s.n) ? ' mid' : '') }, [el('span', { class: 'am-risk-top' }, [el('b', { text: g.name }), g.bot ? el('span', { class: 'gtag', text: 'Bot' }) : el('span'), el('span', { text: g.heat + ' heat' })]), el('span', { class: 'meter', role: 'img', 'aria-label': g.heat + ' heat' }, [el('i', { style: 'width:' + Math.min(100, g.heat / top() * 100) + '%' })]), el('small', { text: 'Last: ' + g.last })])));
  }
  drawGauges(data.gauges);
  (async () => { while (true) { await new Promise(done => setTimeout(done, 6000)); if (!gauges.isConnected) return; if (document.hidden) continue; try { drawGauges((await dashFetch(guildPath(guild.id, '/nuke/live'))).gauges); } catch (e) { if (e.loggedOut) return; } } })();
  main.appendChild(section('a-nk-live', 'Current Heat', 'Every risky action adds heat to whoever did it, and it cools down over time. Bots count too, because hacked bots are a common way to nuke a server.', [
    health, mine ? el('span') : el('div', { class: 'callout', text: 'Only ' + data.owner_name + ', the server owner, can change this page. That way a hacked admin can not turn it off.' }),
    lockable(el('div', { class: 'am-row' }, [amState(d.mode, v => { d.mode = v; mark(); }, 'Anti-Nuke')])), gauges
  ]));

  const known = {};
  data.actions.forEach(a => { known[a.id] = a; });
  const steps = el('div', { class: 'am-steps' });
  function drawSteps() {
    steps.replaceChildren();
    d.steps.forEach((s, i) => {
      const x = el('button', { type: 'button', class: 'am-x', title: 'Remove', 'aria-label': 'Remove this step' }, [dIcon('trash')]);
      x.addEventListener('click', () => { d.steps.splice(i, 1); drawSteps(); mark(); });
      const picks = el('div', { class: 'am-picks' }, data.actions.map(a => {
        const b = el('button', { type: 'button', class: 'am-choice' + (s.actions.indexOf(a.id) >= 0 ? ' on' : ''), 'aria-pressed': s.actions.indexOf(a.id) >= 0 ? 'true' : 'false', title: a.about }, [el('b', { text: a.name }), !a.free && data.plan.locked ? el('small', { text: 'Plus' }) : el('span')]);
        b.addEventListener('click', () => { const at = s.actions.indexOf(a.id); if (at >= 0) s.actions.splice(at, 1); else s.actions.push(a.id); b.classList.toggle('on', at < 0); b.setAttribute('aria-pressed', at < 0 ? 'true' : 'false'); mark(); });
        return b;
      }));
      steps.appendChild(el('div', { class: 'am-heatstep', style: '--h:' + Math.min(1, s.n / top()) }, [el('div', { class: 'am-head' }, [el('span', { class: 'am-when', text: 'At' }), amNumber(s.n, 10, 1000, 'Heat', n => { s.n = n; mark(); }), ' heat', el('span', { class: 'am-tools' }, [x])]), picks]));
    });
    if (d.steps.length < 6) {
      const add = el('button', { type: 'button', class: 'am-new' }, [el('span', { text: '+' }), el('span', { text: 'Add a step' })]);
      add.addEventListener('click', () => { const last = d.steps[d.steps.length - 1]; d.steps.push({ id: newId(), n: last ? last.n + 50 : 50, actions: ['alert'] }); drawSteps(); mark(); });
      steps.appendChild(add);
    }
  }
  drawSteps();
  const plans = [el('h4', { class: 'tk-sub', text: 'What happens' }), steps, el('dl', { class: 'am-key' }, data.actions.map(a => el('div', {}, [el('dt', { text: a.name }), el('dd', { text: a.about })]))), data.plan.locked ? planLock('Stopping a nuke by itself', data.plan, 'Take roles away, kick, ban and rebuild everything without waiting for you. Alerts and the buttons on them are free.') : el('span')];

  const heat = el('div', { class: 'am-heat' }, data.heat.map(g => el('div', { class: 'am-heatgroup' }, [el('b', { text: g.name })].concat(g.items.map(it => {
    const fill = el('i', { style: 'width:' + Math.min(100, d.heat[it.id]) + '%' });
    return el('label', { class: 'am-heatrow' }, [el('span', { text: it.name }), el('span', { class: 'am-track' }, [fill]), el('span', { class: 'am-plus' }, ['+', amNumber(d.heat[it.id], 0, 1000, it.name, n => { d.heat[it.id] = n; fill.style.width = Math.min(100, n) + '%'; mark(); })])]);
  })))));
  main.appendChild(lockable(section('a-nk-steps', 'Heat Setting', 'Pick what Nexus does as someone heats up, and how much heat each thing adds.', plans.concat([
    el('h4', { class: 'tk-sub', text: 'Heat per action' }), el('p', { class: 'hint small', text: 'Set anything to 0 to ignore it. With 30 for deleting a channel, the fourth one in a row passes 100.' }), heat, el('p', { class: 'am-row' }, ['Everyone cools down by ', amNumber(d.cool, 1, 1000, 'Cooling', n => { d.cool = n; mark(); }), ' heat a minute'])]))));

  const trust = el('div', { class: 'case-list' });
  function drawTrust() {
    trust.replaceChildren();
    if (!d.trusted.length) trust.appendChild(emptyRow(data.hidden ? 'Only ' + data.owner_name + ' can see who is trusted.' : 'Nobody. Everyone builds up full heat, which is the safest.'));
    d.trusted.forEach((t, i) => {
      const who = data.trusted.find(x => x.id === t.id) || data.people.find(x => x.id === t.id) || { name: t.id };
      const x = el('button', { type: 'button', class: 'am-x', 'aria-label': 'Remove ' + who.name, text: '×' });
      x.addEventListener('click', () => { d.trusted.splice(i, 1); drawTrust(); mark(); });
      trust.appendChild(el('div', { class: 'case-row' }, [el('div', { class: 'am-head' }, [el('b', { text: who.name }), who.bot ? el('span', { class: 'gtag', text: 'Bot' }) : el('span'), el('span', { class: 'am-row' }, ['builds up ', amNumber(t.share, 0, 100, 'Heat share', n => { t.share = n; mark(); }), '% of the usual heat']), el('span', { class: 'am-tools' }, [x])])]));
    });
  }
  drawTrust();
  const add = select(data.people.map(p => ({ id: p.id, name: p.name + (p.bot ? ' (bot)' : '') })), 'Trust someone...');
  add.setAttribute('aria-label', 'Trust someone');
  add.addEventListener('change', () => { if (add.value && !d.trusted.some(t => t.id === add.value)) { d.trusted.push({ id: add.value, share: 50 }); drawTrust(); mark(); } add.value = ''; });
  main.appendChild(lockable(section('a-nk-trust', 'Trusted', 'Give a mod bot or a co-owner more room. 0% means Nexus never acts on them, so use it carefully.', [trust, el('div', { class: 'dash-row', style: 'margin-top:12px' }, [add])])));

  const msg = status();
  const chan = select(data.channels.map(c => ({ id: c.id, name: placeName(c) })), 'No tripwire channel');
  chan.setAttribute('aria-label', 'Tripwire channel');
  chan.value = d.trip_channel || '';
  chan.addEventListener('change', () => { d.trip_channel = chan.value || null; mark(); });
  const role = amRoleSelect(data.roles, d.trip_role, 'No tripwire role', v => { d.trip_role = v; mark(); }, 'Tripwire role', true);
  const make = smallBtn('Make both for me');
  make.addEventListener('click', async () => {
    const out = await run(make, msg, () => send('POST', guildPath(guild.id, '/nuke/tripwire')), 'Done. Leave them alone, and tell your admins not to touch them.');
    if (!out) return;
    data.rev = out.rev;
    d.trip_channel = out.trip_channel;
    d.trip_role = out.trip_role;
    if (!Array.from(chan.options).some(o => o.value === out.trip_channel)) chan.appendChild(el('option', { value: out.trip_channel, text: '#server-backup' }));
    if (!Array.from(role.options).some(o => o.value === out.trip_role)) role.appendChild(el('option', { value: out.trip_role, text: '@Server Backup' }));
    chan.value = out.trip_channel;
    role.value = out.trip_role;
  });
  main.appendChild(lockable(section('a-nk-trip', 'Tripwires', 'A hidden channel and an unused role that nobody has a reason to touch. Anyone who changes or deletes one gets the tripwire heat at once.', [data.hidden ? el('div', { class: 'callout', text: 'Only ' + data.owner_name + ' can see where the tripwires are. If one is set, it stays a secret here, so a hacked admin does not know what to avoid.' }) : el('span'), el('div', { class: 'dash-grid' }, [field('Channel', chan), field('Role', role)]), el('div', { class: 'form-actions' }, [make]), msg,
    el('h4', { class: 'tk-sub', text: 'Alerts' }), el('div', { class: 'dash-grid' }, [field('Post alerts in', amChannelSelect(data.channels, d.channel, 'The AutoMod report channel', v => { d.channel = v; mark(); }, 'Alert channel')), field('Ping this role', amRoleSelect(data.roles, d.role, 'The AutoMod report role', v => { d.role = v; mark(); }, 'Role to ping'))]), amSwitch('DM the server owner', 'If the alert channel gets deleted, the owner is told anyway.', d.dm_owner, v => { d.dm_owner = v; mark(); })])));

  function drawCheck(s) {
    const bad = s.items.filter(i => !i.ok);
    const good = s.items.filter(i => i.ok);
    check.replaceChildren(el('div', { class: 'am-score' }, [ringMeter(s.score, ''), el('div', {}, [el('p', { class: 'am-big' }, [el('b', { text: s.score >= 85 ? 'Well protected' : s.score >= 60 ? 'Decent, with a few gaps' : 'Easy to attack' })]), el('p', { class: 'hint', text: bad.length ? 'Fix these first, the biggest is at the top.' : 'Nothing left to fix. Nice work.' })])]),
      el('ul', { class: 'am-checks' }, bad.sort((a, b) => b.points - a.points).map(i => el('li', {}, [el('b', { text: i.title }), el('small', { text: i.fix })]))),
      el('ul', { class: 'am-goods' }, good.map(i => el('li', { text: '✓ ' + i.title }))));
  }
  drawCheck(data.security);
  main.appendChild(section('a-nk-check', 'Security Check', 'How hard this server is to attack, and what to fix.', [
    check, el('h4', { class: 'tk-sub', text: 'Blast radius' }), el('p', { class: 'hint small', text: 'If one of these accounts were hacked, this is what it could reach. Take away what they do not need.' }),
    data.staff.length ? el('div', { class: 'am-reach' }, data.staff.map(p => el('details', { class: 'fold' }, [
      el('summary', {}, [el('span', {}, [p.name + ' ', p.bot ? el('span', { class: 'gtag', text: 'Bot' }) : '', p.above ? el('span', { class: 'gtag no', text: 'Above Nexus' }) : '']), el('small', { text: 'Could delete ' + plural(p.channels, 'channel') + ' and ' + plural(p.roles, 'role') + ', and remove ' + plural(p.members, 'member') }), el('span', { class: 'meter', role: 'img', 'aria-label': 'Reach ' + p.score + ' out of 100' }, [el('i', { style: 'width:' + p.score + '%' })])]),
      el('div', { class: 'fold-body' }, [el('div', { class: 'chips' }, p.powers.map(x => el('span', { class: 'gtag' + (x === 'Administrator' ? ' no' : ''), text: x }))), el('p', { class: 'hint small', text: p.above ? 'Nexus can not stop them, because their highest role is above the Nexus role.' : p.admin && p.bot ? 'Most bots do not need Administrator. Check what it uses, then give it only that.' : p.admin ? 'Administrator skips every channel permission. Consider giving only what they need.' : 'Review these permissions now and then.' })])
    ]))) : el('div', { class: 'empty-card', text: 'Nobody but the owner has dangerous permissions.' }), data.staff_total > data.staff.length ? el('p', { class: 'hint small', text: 'Showing the ' + data.staff.length + ' with the most reach, out of ' + data.staff_total + '.' }) : el('span')
  ]));
  main.appendChild(section('a-nk-past', 'Past Nukes', 'Open one to see every step.', [data.past.length ? el('div', {}, data.past.map(r => el('details', { class: 'fold' }, [el('summary', {}, [el('span', { text: r.title }), el('small', { text: fmtWhen(r.started) })]), el('div', { class: 'fold-body' }, [amTimeline(r.timeline)])]))) : el('div', { class: 'empty-card', text: 'Nothing yet.' })]));
}

function amProfiles(main, guild, data, bar) {
  const d = data.data;
  const mark = () => bar.mark('profiles', 'Profile Checks', async () => { const out = await send('PUT', guildPath(guild.id, '/profiles/settings'), { rev: data.rev, data: d }); data.rev = out.rev; });
  const ctx = { actions: data.actions, roles: data.roles, channels: data.channels, member: true, simple: true, keep: true };
  const lanes = el('div', { class: 'am-lanes' }, data.checks.map(c => {
    const item = d.checks[c.id];
    const spec = { id: c.id, name: c.name, n: c.n, start: [c.start, 0], fixed: c.fixed, unit: c.unit, under: c.under, percent: c.unit === '% sure' ? 'the safety model is' : null, sentence: { words: 'a name has a blocked word', links: 'a name has an ad in it', staff: 'a name copies staff', unreadable: 'a name can not be read', hoist: 'a name starts with symbols', tag: 'someone wears a blocked tag', blank: 'someone has no avatar' }[c.id] };
    const lane = el('div', { class: 'am-lane', 'data-mode': item.mode });
    const body = el('div', { class: 'am-lane-body', hidden: '' });
    const state = amState(item.mode, v => { item.mode = v; lane.dataset.mode = v; mark(); }, c.name);
    const button = el('button', { type: 'button', class: 'am-lane-open', 'aria-expanded': 'false' }, [el('span', { class: 'am-orb' }, [dIcon(c.icon)]), el('span', { class: 'am-lane-text' }, [el('b', { text: c.name }), el('small', { class: 'am-lane-sum', text: c.about })]), dIcon('caret', 'am-caret')]);
    let built = false;
    button.addEventListener('click', () => {
      if (!built) {
        built = true;
        if (c.id === 'words' && !data.word_lists) body.appendChild(el('div', { class: 'callout', text: 'Turn on "Check names too" on one of your Words lists in Rules first.' }));
        if ((c.id === 'ai' || c.id === 'avatar') && !data.ready) body.appendChild(el('div', { class: 'callout warn', text: 'AI is not set up on Nexus right now, so this check is paused.' }));
        if (c.id === 'tag') body.appendChild(amEntries({ get entries() { return d.tags; }, set entries(v) { d.tags = v; } }, { id: 'tags' }, { limits: {} }, mark));
        body.appendChild(amConditions(item.conditions, spec, ctx, c.fixed ? 1 : 5, mark));
      }
      body.hidden = !body.hidden;
      lane.classList.toggle('open', !body.hidden);
      button.setAttribute('aria-expanded', body.hidden ? 'false' : 'true');
    });
    lane.append(el('div', { class: 'am-lane-head' }, [button, state]), body);
    return lane;
  }));
  const parts = [
    el('p', { class: 'hint', text: 'Nexus looks at names, avatars, server tags and account age. Pictures are checked by ' + data.model + ', and people your AutoMod rules skip are skipped here too.' }),
    data.can_rename ? el('span') : el('div', { class: 'callout warn', text: 'Nexus needs Manage Nicknames to change names.' }),
    el('div', { class: 'am-row' }, [amSwitch('When someone joins', null, d.join, v => { d.join = v; mark(); }), amSwitch('When someone changes their profile', null, d.change, v => { d.change = v; mark(); })]), lanes
  ];

  const box = el('div', { 'aria-live': 'polite' });
  const msg = status();
  const look = el('button', { class: 'btn btn-primary', type: 'button', text: 'Look at everyone' });
  const act = el('button', { class: 'btn btn-outline danger', type: 'button', text: 'Look and run the actions' });
  const stop = smallBtn('Stop');
  function draw(job) {
    const busy = job && !job.finished;
    look.disabled = act.disabled = !!busy;
    stop.hidden = !busy;
    if (!job) { box.replaceChildren(); return; }
    const pct = Math.round(job.done / Math.max(1, job.total) * 100);
    box.replaceChildren(el('div', { class: 'meter', role: 'img', 'aria-label': pct + '% done' }, [el('i', { style: 'width:' + pct + '%' })]), el('p', { class: 'am-big' }, [el('b', { text: plural(job.count, 'profile') }), ' stood out, from ' + job.done.toLocaleString() + ' of ' + job.total.toLocaleString() + ' members.' + (job.act ? ' Nexus acted on ' + job.acted + '.' : '')]),
      el('div', { class: 'case-list' }, job.found.map(f => el('div', { class: 'case-row' }, [el('div', { class: 'case-head' }, [el('b', { text: f.name }), el('code', { text: f.id })])].concat(f.why.map(w => el('p', { text: w })))))));
  }
  async function follow() {
    while (box.isConnected) {
      let r;
      try { r = await dashFetch(guildPath(guild.id, '/profiles/scan')); } catch (e) { msg.set(e.message, 'bad'); return; }
      draw(r.scan);
      if (!r.scan || r.scan.finished) { msg.set(''); return; }
      await new Promise(done => setTimeout(done, 1500));
    }
  }
  async function begin(button, doIt) {
    if (bar.dirty()) { msg.set('Save your changes first.', 'bad'); return; }
    if (doIt && !confirm('Run the actions on everyone who stands out? This can rename, time out or remove people, so look without acting first.')) return;
    const out = await run(button, msg, () => send('POST', guildPath(guild.id, '/profiles/scan'), { act: doIt }), 'Looking...');
    if (out) { draw(out.scan); follow(); }
  }
  look.addEventListener('click', () => begin(look, false));
  act.addEventListener('click', () => begin(act, true));
  stop.addEventListener('click', () => run(stop, msg, () => send('POST', guildPath(guild.id, '/profiles/scan'), { stop: true }), 'Stopping...'));
  draw(data.scan);
  if (data.scan && !data.scan.finished) follow();
  parts.push(el('h4', { class: 'tk-sub', text: 'Scan' }), el('p', { class: 'hint small', text: 'Look at the ' + data.members.toLocaleString() + ' people already in the server. It includes the Impersonation Guard and Evasion Guard, and skips the two safety model checks so it stays fast.' }), el('div', { class: 'form-actions' }, [look, act, stop]), msg, box);

  const who = textInput('', { maxlength: '100', placeholder: 'Username or user ID', 'aria-label': 'Member to check' });
  const go = smallBtn('Check');
  const out = el('div', { 'aria-live': 'polite' });
  const oneMsg = status();
  async function one() {
    if (!who.value.trim()) return;
    const r = await run(go, oneMsg, () => send('POST', guildPath(guild.id, '/profiles/check'), { user: who.value.trim() }), ' ');
    if (!r) return;
    oneMsg.set('');
    out.replaceChildren(el('div', { class: 'case-row' }, [el('div', { class: 'case-head' }, [el('b', { text: r.name }), el('code', { text: r.user })]), el('p', { text: 'Account made ' + fmtDay(r.made) + (r.joined ? ', joined ' + fmtDay(r.joined) : '') })].concat(r.found.length ? r.found.map(f => el('p', { text: f.name + ': ' + f.detail.replace(/<t:(\d+):R>/g, (m, t) => fmtDay(+t)) })) : [el('p', { text: 'Nothing stands out.' })])));
  }
  go.addEventListener('click', one);
  who.addEventListener('keydown', e => { if (e.key === 'Enter') one(); });
  parts.push(el('p', { class: 'field-label', text: 'Or check one person, with every check and guard that is on' }), el('div', { class: 'dash-row' }, [who, go]), oneMsg, el('div', { class: 'am-gap' }, [out]));
  main.appendChild(section('a-pf-checks', 'Profile Checks', null, parts));
}

function sgSpan(s) {
  const m = Math.floor(s / 60), h = Math.floor(m / 60);
  return h ? h + 'h ' + m % 60 + 'm' : m ? m + 'm ' + s % 60 + 's' : s + 's';
}

function buildStage(main, guild, all) {
  const data = all.stage;
  if (!data) {
    main.appendChild(section('a-sg-live', 'Stage Tools', 'This page starts working with the next Nexus update.'));
    return;
  }
  if (data.locked) {
    main.appendChild(section('a-sg-live', 'Stage Tools', null, [planLock('Stage Tools', data.plan, 'A speaker queue with buttons for your staff, a timer for every speaker, rules for who can speak, checked questions from the audience, and a report when the stage ends.')]));
    return;
  }
  const bar = saveBar(main);
  const d = data.data;
  const live = el('div', { class: 'case-list', 'aria-live': 'polite' });
  function drawLive(rows) {
    live.replaceChildren.apply(live, rows.length ? rows.map(s => el('div', { class: 'case-row' }, [
      el('div', { class: 'case-head' }, [el('b', { text: s.topic }), el('span', { class: 'gtag ok', text: s.channel }), el('span', { class: 'case-when', text: 'Started ' + fmtWhen(s.started) })]),
      el('p', { text: s.current ? s.current + ' is speaking.' : 'Nobody from the queue is speaking.' }),
      el('p', { class: 'case-dur', text: s.waiting + ' waiting to speak · ' + s.speaking + ' on stage · ' + s.questions + ' questions to check · ' + s.peak + ' listeners at most' })
    ])) : [emptyRow(d.enabled ? 'No stage is running. Start one in Discord and Nexus joins in by itself.' : 'Stage Tools is off.')]);
  }
  const mark = () => bar.mark('stage', 'Stage Tools', async () => { const out = await send('PUT', guildPath(guild.id, '/stage'), d); drawLive(out.live); });
  drawLive(data.live);
  (async () => { while (true) { await new Promise(r => setTimeout(r, 6000)); if (!live.isConnected) return; if (document.hidden) continue; try { drawLive((await dashFetch(guildPath(guild.id, '/stage'))).live || []); } catch (e) { if (e.loggedOut) return; } } })();
  const chan = (key, empty, label) => amChannelSelect(data.channels, d[key], empty, v => { d[key] = v; mark(); }, label);
  const stages = data.stages.map(s => ({ id: s.id, name: s.name }));
  const roles = data.roles.map(r => ({ id: r.id, name: r.name }));
  const picker = (items, key, all, prefix, title) => amPicker(items, d[key], mark, title, key === 'channels' ? data.limits.channels : data.limits.roles, prefix);
  main.appendChild(section('a-sg-live', 'Right now', null, [
    amSwitch('Turn on Stage Tools', 'When a stage starts, your staff get a control panel with buttons in Discord. It goes away when the stage ends.', d.enabled, v => { d.enabled = v; mark(); }),
    data.stages.length ? el('span') : el('div', { class: 'callout', text: 'This server has no stage channel yet. Make one in Discord first.' }),
    data.missing.length ? el('div', { class: 'callout warn', text: 'Nexus needs View Channel and Mute Members in ' + data.missing.join(', ') + ' to move speakers.' }) : el('span'), live
  ]));
  main.appendChild(section('a-sg-setup', 'Setup', 'Who runs the stage, and where they do it.', [
    el('div', { class: 'dash-grid' }, [field('Control panel channel', chan('control', 'Pick a channel...', 'Control panel channel')), field('Host role', amRoleSelect(data.roles, d.host_role, 'Nobody extra', v => { d.host_role = v; mark(); }, 'Host role'))]),
    el('p', { class: 'hint small', text: 'Pick a channel only staff can see. People who can mute members in the stage or manage the server can always use the panel. The host role adds more people.' }),
    el('p', { class: 'field-label', text: 'Stage channels to use. Leave it empty for all of them' }), picker(stages, 'channels', 'every stage', '', 'Add a stage...')
  ]));
  const warn = el('p', { class: 'am-row' }, ['Warn them ', amNumber(d.warn, 0, 600, 'Warning seconds', n => { d.warn = n; mark(); }), ' seconds before their time is up']);
  const timed = el('p', { class: 'am-row' }, ['Each speaker gets ', amSpan(d.seconds, { min: 15, max: 7200, zero: 'as long as they want', label: 'Speaking time', lead: '', first: 5 }, s => { d.seconds = s; warn.hidden = !s; mark(); })]);
  warn.hidden = !d.seconds;
  main.appendChild(section('a-sg-speak', 'Speaking', 'People raise their hand in Discord as usual. Nexus lines them up in order, and staff press Next, Skip or Remove.', [
    timed, warn,
    amSwitch('Bring up the next person automatically', 'As soon as a turn ends, the first person in the queue is up.', d.auto_next, v => { d.auto_next = v; mark(); }),
    el('h4', { class: 'tk-sub', text: 'Who can speak' }), el('p', { class: 'hint small', text: 'Hosts can always speak. Staff can still invite anyone by hand in Discord.' }),
    el('p', { class: 'field-label', text: 'They need one of these roles' }), picker(roles, 'need_roles', 'anyone', '@', 'Add a role...'),
    el('p', { class: 'field-label', text: 'These roles can never speak or ask questions' }), picker(roles, 'block_roles', 'nobody', '@', 'Add a role...'),
    el('p', { class: 'am-row' }, ['They have to be in the server for at least ', amNumber(d.days, 0, 365, 'Days in the server', n => { d.days = n; mark(); }), ' days']),
    el('p', { class: 'am-row' }, ['Up to ', amNumber(d.turns, 0, 50, 'Turns', n => { d.turns = n; mark(); }), ' turns each per stage. 0 means no limit'])
  ]));
  main.appendChild(section('a-sg-ask', 'Questions', 'Nexus posts an Ask a question button in the stage chat. Staff approve or reject every question before the host sees it.', [
    amSwitch('Take questions from the audience', null, d.questions, v => { d.questions = v; mark(); }),
    el('div', { class: 'dash-grid' }, [field('Post approved questions in', chan('answers', 'The stage chat', 'Approved questions channel'))])
  ]));
  const list = el('div', {}, data.reports.length ? data.reports.map(r => el('details', { class: 'fold' }, [
    el('summary', {}, [el('span', { text: r.topic || r.channel }), el('small', { text: fmtWhen(r.started) + ' · ' + sgSpan(r.ended - r.started) + ' · ' + plural(r.peak, 'listener') + ' at most' })]),
    el('div', { class: 'fold-body' }, [el('p', { text: plural(r.people, 'person', 'people') + ' came. ' + plural(r.asked, 'question') + ' asked, ' + r.approved + ' approved.' }),
      r.speakers.length ? el('div', { class: 'tk-table-wrap' }, [el('table', { class: 'tk-table' }, [el('thead', {}, [el('tr', {}, ['Speaker', 'Time on stage'].map(t => el('th', { text: t })))]), el('tbody', {}, r.speakers.map(s => el('tr', {}, [el('td', { text: s.name }), el('td', { text: sgSpan(s.seconds) })])))])]) : el('p', { class: 'hint small', text: 'Nobody spoke.' })])
  ])) : [el('div', { class: 'empty-card', text: 'No reports yet.' })]);
  main.appendChild(section('a-sg-reports', 'Reports', 'After each stage: how long it was, the most listeners, and how long everyone spoke. Nexus keeps the last 20 for 90 days, and never records or listens to audio.', [
    amSwitch('Make a report when a stage ends', null, d.report, v => { d.report = v; mark(); }),
    el('div', { class: 'dash-grid' }, [field('Post it in', chan('report_channel', 'The control panel channel', 'Report channel'))]), list
  ]));
}

function eyesTopics(list, topics, ctx, n, mark) {
  return el('div', { class: 'am-lanes' }, topics.map(t => {
    const item = list[t.id];
    if (item.mode !== 'on') item.mode = 'off';
    if (!item.level) item.level = 'medium';
    const spec = { id: t.id, name: t.name, n: n, start: [80, 0], percent: 'it is', least: ctx.least, level: () => ctx.levels.find(l => l.id === item.level).shift };
    const lane = el('div', { class: 'am-lane', 'data-mode': item.mode });
    const body = el('div', { class: 'am-lane-body', hidden: '' });
    const button = el('button', { type: 'button', class: 'am-lane-open', 'aria-expanded': 'false' }, [el('span', { class: 'am-lane-text' }, [el('b', { text: t.name }), el('small', { class: 'am-lane-sum', text: t.about })]), dIcon('caret', 'am-caret')]);
    let built = false;
    const fill = () => body.replaceChildren(amConditions(item.conditions, spec, ctx, 5, mark));
    button.addEventListener('click', () => {
      if (!built) { built = true; fill(); }
      body.hidden = !body.hidden;
      lane.classList.toggle('open', !body.hidden);
      button.setAttribute('aria-expanded', body.hidden ? 'false' : 'true');
    });
    lane.append(el('div', { class: 'am-lane-head' }, [button, amLevel(ctx.levels, item.mode === 'on' ? item.level : 'off', v => { item.mode = v === 'off' ? 'off' : 'on'; if (v !== 'off') item.level = v; lane.dataset.mode = item.mode; if (built) fill(); mark(); }, t.name)]), body);
    return lane;
  }));
}

function buildEyes(main, guild, data) {
  const E = data.eyes;
  if (!E) return;
  if (!E.levels) { E.levels = [{ id: 'medium', name: 'On', shift: 0 }]; E.least = 20; }
  E.topics = E.topics.filter(t => t.id !== 'custom');
  const bar = saveBar(main);
  const places = E.places.map(c => ({ id: c.id, name: placeName(c) }));
  const ctx = { actions: E.actions, roles: data.roles, channels: E.places, places: places, levels: E.levels, least: E.least };
  const saver = (part, path) => async () => { const out = await send('PUT', guildPath(guild.id, '/moderation/' + path), { rev: E[part].rev, data: E[part].data }); E[part].rev = out.rev; };
  const saveText = saver('ai', 'ai');
  const saveImages = saver('images', 'images');
  const markText = () => bar.mark('ai', 'AI moderation', saveText);
  const markImages = () => bar.mark('images', 'Image Scanner', saveImages);
  const a = E.ai.data;
  const kids = [];
  if (E.plan.locked) {
    kids.push(planLock('AI moderation', E.plan, 'An AI that reads messages with the chat around them, so it can tell a joke between friends from someone being bullied.'));
  } else {
    const on = toggle('Turn on AI moderation', a.enabled);
    on.input.addEventListener('change', () => { a.enabled = on.input.checked; rest.hidden = !a.enabled; markText(); });
    const change = smallBtn('Change model');
    change.addEventListener('click', () => main.go('ai'));
    const share = E.usage.limit ? Math.min(100, Math.round(E.used / E.usage.limit * 100)) : 0;
    const scan = el('div', { class: 'am-scans', role: 'radiogroup', 'aria-label': 'What it reads' }, E.scans.map(s => {
      const b = el('button', { type: 'button', class: 'am-preset' + (s.id === a.scan ? ' on' : ''), role: 'radio', 'aria-checked': s.id === a.scan ? 'true' : 'false' }, [el('b', { text: s.name }), el('small', { text: s.about })]);
      b.addEventListener('click', () => { a.scan = s.id; scan.querySelectorAll('.am-preset').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', x === b ? 'true' : 'false'); }); joined.hidden = s.id !== 'new'; markText(); });
      return b;
    }));
    const joined = el('p', { class: 'am-row' }, ['Someone is new for ', amNumber(a.joined, 1, 365, 'Days', n => { a.joined = n; markText(); }), ' days after joining']);
    joined.hidden = a.scan !== 'new';
    const rest = el('div', {}, [
      el('p', { class: 'field-label', text: 'What it reads' }), scan, joined,
      el('div', { class: 'am-row' }, ['It checks ', amScope(a.roles, data.roles, 'everyone', '@', markText, 'Who it checks'), ' in ', amScope(a.channels, places, 'every channel', '', markText, 'Where it works')]),
      el('p', { class: 'am-row' }, ['Before it decides, it also reads the ', amNumber(a.context, 0, 20, 'Messages of context', n => { a.context = n; markText(); }), ' messages before, so it knows what the chat was about']),
      amSwitch('Skip staff', null, a.skip_staff, v => { a.skip_staff = v; markText(); }),
      el('h4', { class: 'tk-sub', text: 'What it looks for' }), el('p', { class: 'hint small', text: 'Min only catches the most extreme cases, and Max catches anything that comes close. Open one to change what happens. AI can be wrong, so it can never kick or ban by itself. Hold keeps someone quiet until a person decides.' }),
      eyesTopics(a.topics, E.topics, ctx, E.topic_n, markText),
      el('p', { class: 'am-row' }, ['It may use up to ', amNumber(a.budget, 5, 100, 'Share of tokens', n => { a.budget = n; markText(); }), "% of this server's daily tokens"]),
      amSwitch('Use the free safety model when tokens run out', 'It has no context, so it only catches the obvious things.', a.fallback, v => { a.fallback = v; markText(); })
    ]);
    rest.hidden = !a.enabled;
    kids.push(E.ready ? el('span') : el('div', { class: 'callout warn', text: 'AI is not set up on Nexus right now, so this is paused. Your settings are still saved.' }),
      el('div', { class: 'am-model' }, [el('span', { class: 'ai-chip', text: E.model }), E.effort ? el('small', { text: 'Effort: ' + E.effort }) : el('span'), change, el('span', { class: 'am-model-use', text: aiTokens(E.used) + ' tokens used today by AI moderation (' + share + '%), ' + aiTokens(E.usage.left) + ' left for everything' })]), on, rest);
  }
  main.appendChild(section('a-ai-mod', 'AI Moderation', 'Your messages go to the AI with a note that this is Discord, and with the messages around them. Names, IDs, links, emails and phone numbers are taken out first. OpenAI does not train on them, and deletes its safety logs within 30 days.', kids));

  const im = E.images.data;
  const on2 = toggle('Turn on the Image Scanner', im.enabled);
  on2.input.addEventListener('change', () => { im.enabled = on2.input.checked; rest2.hidden = !im.enabled; markImages(); });
  const rest2 = el('div', {}, [
    el('div', { class: 'am-row' }, ['It checks ', amScope(im.roles, data.roles, 'everyone', '@', markImages, 'Whose images'), ' in ', amScope(im.channels, places, 'every channel', '', markImages, 'Where it works')]),
    amSwitch('Skip age-restricted channels', null, im.skip_nsfw, v => { im.skip_nsfw = v; markImages(); }), amSwitch('Check pictures inside links', null, im.links, v => { im.links = v; markImages(); }), amSwitch('Skip staff', null, im.skip_staff, v => { im.skip_staff = v; markImages(); }),
    el('h4', { class: 'tk-sub', text: 'What it looks for' }), el('p', { class: 'hint small', text: 'Min only catches the most obvious pictures. Max is the most careful, and will sometimes be wrong.' }), eyesTopics(im.topics, E.image_topics, ctx, E.image_n, markImages)
  ]);
  rest2.hidden = !im.enabled;
  main.appendChild(section('a-img-safety', 'Image Scanner', 'Checks images, GIFs, stickers and video thumbnails. Nexus never saves the picture or shows it in your log, only what it was flagged for.', [
    el('div', { class: 'am-model' }, [el('span', { class: 'ai-chip', text: E.image_model }), el('small', { text: 'This model is made for safety checks, so it can not be changed. It is free and uses no tokens.' }), el('span', { class: 'am-model-use', text: aiTokens(E.images_used) + ' of ' + aiTokens(E.images_limit) + ' checks used today' })]), on2, rest2
  ]));
}

function buildHoneypot(main, guild, data) {
  let hp = data.honeypot;
  const L = data.honeypot_limits;
  const roles = data.roles.filter(r => !r.managed);
  const panel = section('a-honeypot', 'Honeypot', 'A channel real members are told to stay out of. Spam bots and hacked accounts post everywhere, so anyone who posts here is almost always one of them. Nexus deletes the message and deals with them straight away.');
  const state = el('span', { class: 'pill' });
  const warn = el('div', { class: 'callout warn', hidden: '' });
  panel.appendChild(el('div', { class: 'hp-state' }, [state]));
  panel.appendChild(warn);

  const chan = select(chanOptions(textChannels(data.channels)), 'Off (no honeypot)');
  chan.value = hp.channel || '';
  const action = segmented(HP_ACTIONS, hp.action, 'What happens to them');
  const length = select(L.timeouts.map(m => ({ id: String(m), name: minutesLabel(m) })));
  length.value = String(hp.timeout_minutes);
  const lengthField = field('Timeout length', length);
  const cleanup = select([{ id: '0', name: 'Only the honeypot message' }, { id: '1', name: 'The last 24 hours' }]
    .concat([2, 3, 4, 5, 6, 7].map(d => ({ id: String(d), name: 'The last ' + d + ' days' }))));
  cleanup.value = String(hp.delete_days);
  const cleanupField = field('When they are banned, also delete their messages from', cleanup);
  const notice = toggle('Post a pinned warning in the channel telling people not to type there', hp.notice);
  const bots = toggle('Ignore other bots', hp.ignore_bots);
  const exempt = rolePicker(roles, L.max_roles, 'Add a role to skip...', null, hp.exempt_roles);
  const log = select(chanOptions(textChannels(data.channels)), 'Use the AutoMod log channel');
  log.value = hp.log_channel || '';
  const save = el('button', { class: 'btn btn-primary', type: 'button', text: 'Save honeypot' });
  const msg = status();

  const preview = el('div', { class: 'preview-box', 'aria-live': 'polite' });
  function chanName(id) { const c = data.channels.find(x => x.id === id); return c ? '#' + c.name : null; }
  function refresh() {
    const a = action.value;
    lengthField.hidden = a !== 'timeout';
    cleanupField.hidden = a !== 'ban';
    const word = HP_DONE[a] + (a === 'timeout' ? ' for ' + minutesLabel(+length.value) : '');
    const steps = ['Their message is deleted.', 'They get ' + word + (a === 'ban' && +cleanup.value ? ', and their messages from ' + (cleanup.value === '1' ? 'the last day' : 'the last ' + cleanup.value + ' days') + ' are removed' : '') + '.'];
    if (a === 'warn') steps.push('Nexus tells them the channel is off limits.');
    const logTo = chanName(log.value) || chanName(data.log_channel);
    steps.push(logTo ? 'It is logged in ' + logTo + '.' : 'Pick a log channel to keep a record.');
    const kids = [el('p', { class: 'preview-label', text: 'Preview' })];
    if (notice.input.checked) {
      kids.push(el('div', { class: 'pv-embed pin' }, [
        el('small', { class: 'pv-pinned', text: '📌 Pinned message' }),
        el('p', {}, [el('strong', { text: "⚠️ Please don't post in this channel." })]),
        el('p', { text: "It's here to catch spam bots. Anyone who sends a message here gets " + HP_DONE[a] + ' automatically.' })
      ]));
    }
    kids.push(el('p', { class: 'pv-sub', text: 'When someone posts there' }));
    kids.push(el('ol', { class: 'hp-steps' }, steps.map(t => el('li', { text: t }))));
    preview.replaceChildren.apply(preview, kids);
  }
  function drawState() {
    const on = !!hp.channel && !hp.channel_gone;
    state.className = 'pill' + (on ? ' run' : '');
    state.textContent = on ? 'On in ' + (chanName(hp.channel) || 'a channel') : 'Off';
    const notes = [];
    if (hp.channel_gone) notes.push('The honeypot channel was deleted, so the honeypot is off. Pick a new channel.');
    if (hp.missing && hp.missing.length) notes.push('Nexus is missing ' + hp.missing.join(', ') + ' for the honeypot. Until that is fixed it may not work.');
    warn.hidden = !notes.length;
    warn.textContent = notes.join(' ');
  }
  action.onpick = refresh;
  [length, cleanup, log, chan].forEach(i => i.addEventListener('change', refresh));
  notice.input.addEventListener('change', refresh);
  refresh();
  drawState();

  save.addEventListener('click', async () => {
    if (chan.value && chan.value === log.value) return msg.set('Pick a different channel for the log.', 'bad');
    const out = await run(save, msg, () => send('PUT', guildPath(guild.id, '/automod/honeypot'), {
      channel: chan.value || null, action: action.value, timeout_minutes: +length.value, delete_days: +cleanup.value,
      notice: notice.input.checked, ignore_bots: bots.input.checked, exempt_roles: exempt.get(), log_channel: log.value || null
    }), chan.value ? 'Saved. The honeypot is on.' : 'Saved. The honeypot is off.');
    if (!out) return;
    hp = out.honeypot;
    drawState();
    if (out.note) msg.set('Saved, but ' + out.note.charAt(0).toLowerCase() + out.note.slice(1), 'bad');
  });

  panel.appendChild(el('div', { class: 'split' }, [
    el('div', { class: 'form-col' }, [
      el('div', { class: 'dash-grid' }, [field('Honeypot channel', chan), field('Log channel', log)]),
      el('div', { class: 'dash-field' }, [el('span', { class: 'field-label', text: 'What happens to them' }), action]),
      el('div', { class: 'dash-grid' }, [lengthField, cleanupField]),
      el('div', { class: 'hp-toggles' }, [notice, bots]),
      field('Roles to skip, like staff and moderators', exempt),
      el('p', { class: 'hint small', text: 'The server owner and members with Administrator are always skipped. Pick a channel nobody needs, ideally a new one near the top of the list.' }),
      el('div', { class: 'form-actions' }, [save]), msg
    ]),
    preview
  ]));
  main.appendChild(panel);
}

function emptyRow(text) {
  return el('p', { class: 'hint', style: 'padding:12px 14px;margin:0', text: text });
}
function chanOptions(channels) { return channels.map(c => ({ id: c.id, name: '#' + c.name })); }
function field(label, input) { return el('div', { class: 'dash-field' }, [el('label', { class: 'field-label', text: label }), input]); }
function smallBtn(text, cls) { return el('button', { class: 'btn btn-outline btn-small' + (cls ? ' ' + cls : ''), type: 'button', text: text }); }
function discordLink(href, text) {
  const url = safeDiscordUrl(href);
  if (!url) return el('span', { text: text || '' });
  return el('a', { class: 'inline', href: url, target: '_blank', rel: 'noopener noreferrer', text: text || 'Open in Discord' });
}

const TK_PRIORITY = { low: ['Low', '🟢'], normal: ['Normal', ''], high: ['High', '🟠'], urgent: ['Urgent', '🔴'] };
const TK_FLAG_NAMES = {
  send: 'Send messages', attach: 'Attach files', embed: 'Embed links', react: 'Add reactions',
  history: 'Read message history', external: 'Use external emojis', manage: 'Delete other people\'s messages',
  close: 'Close the ticket', claim: 'Claim tickets', add: 'Add people', remove: 'Remove people',
  rename: 'Rename the ticket', priority: 'Change priority', transfer: 'Transfer or assign',
  reopen: 'Reopen closed tickets', delete: 'Delete closed tickets'
};
const TK_ROLE_NAMES = { opener: 'Ticket opener', added: 'Added members', support: 'Support team' };
const TK_STYLES = [{ id: 'blurple', name: 'Blurple' }, { id: 'green', name: 'Green' }, { id: 'grey', name: 'Grey' }, { id: 'red', name: 'Red' }];
const TK_STYLE_COLORS = { blurple: '#5865F2', green: '#248046', grey: '#4E5058', red: '#DA373C' };

function tkRoles(data, ids) {
  return (ids || []).map(id => data.roles.find(r => r.id === id)).filter(Boolean);
}

function tkPicker(data, ids, placeholder, onChange, max) {
  return rolePicker(data.roles.filter(r => !r.managed), max || data.limits.roles, placeholder, onChange || null, tkRoles(data, ids));
}

function tkDur(s) {
  return s === null || s === undefined ? '—' : fmtLeft(s);
}

function tkSafeLink(url) {
  return typeof url === 'string' && url.indexOf('https://') === 0 ? url : null;
}

function tkPriorityTag(p) {
  const v = TK_PRIORITY[p] || TK_PRIORITY.normal;
  return el('span', { class: 'gtag' + (p === 'urgent' ? ' no' : p === 'low' ? ' ok' : ''), text: (v[1] ? v[1] + ' ' : '') + v[0] });
}

function tkFill(text, cat) {
  return String(text || '').replace(/\{user\}/g, '@member').replace(/\{username\}/g, 'member')
    .replace(/\{number\}/g, '0042').replace(/\{category\}/g, cat.name || 'Support').replace(/\{server\}/g, 'your server');
}

function tkColor(input, value) {
  input.value = /^#[0-9a-fA-F]{6}$/.test(value || '') ? value : '#5865F2';
  return input;
}

function buildTickets(main, guild, data) {
  const S = JSON.parse(JSON.stringify(data.settings));
  buildTkOverview(main, data);
  buildTkOpen(main, guild, data);
  buildTkCategories(main, guild, data);
  buildTkPanels(main, guild, data);
  buildTkSettings(main, guild, data, S);
  buildTkPerms(main, guild, data, S);
  buildTkBlacklist(main, guild, data);
  buildTkHistory(main, guild, data);
}

function buildTkOverview(main, data) {
  const st = data.stats;
  const panel = section('a-tk-overview', 'Overview', 'How the team is doing over the last 90 days.');
  if (!data.categories.length) {
    panel.appendChild(el('div', { class: 'callout', text: 'Tickets are not set up yet. Add a category below, then send a panel so members can open tickets.' }));
  }
  panel.appendChild(el('div', { class: 'stat-grid' }, [
    statTile(st.total, 'Tickets opened'), statTile(st.open, 'Open right now'),
    statTile(tkDur(st.avg_response), 'Average first reply'), statTile(tkDur(st.avg_duration), 'Average time open')
  ]));
  const rows = st.staff.map(p => el('tr', {}, [
    el('td', { text: p.name }), el('td', { text: String(p.claimed) }), el('td', { text: String(p.closed) }),
    el('td', { text: String(p.messages) }), el('td', { text: tkDur(p.avg_response) })
  ]));
  panel.appendChild(el('h4', { class: 'tk-sub', text: 'Staff' }));
  panel.appendChild(rows.length ? el('div', { class: 'tk-table-wrap' }, [el('table', { class: 'tk-table' }, [
    el('thead', {}, [el('tr', {}, ['Member', 'Claimed', 'Closed', 'Messages', 'Avg first reply'].map(t => el('th', { text: t })))]),
    el('tbody', {}, rows)
  ])]) : emptyRow('Nobody has handled a ticket yet.'));
  main.appendChild(panel);
}

function tkRow(guild, t, closedList) {
  const rowMsg = status();
  const head = el('div', { class: 'case-head' }, [
    el('span', { class: 'case-type', text: '#' + (t.channel || ('ticket-' + String(t.number).padStart(4, '0'))) }),
    el('span', { class: 'gtag', text: t.category }),
    tkPriorityTag(t.priority),
    t.thread ? el('span', { class: 'gtag', text: 'Thread' }) : null,
    el('span', { class: 'case-when', text: closedList ? 'Closed ' + fmtWhen(t.closed) : 'Opened ' + fmtWhen(t.opened) })
  ].filter(Boolean));
  const lines = [el('p', { text: 'Opened by ' + t.opener + (t.claimed_by ? ' · Claimed by ' + t.claimed_by : ' · Not claimed') })];
  if (closedList) {
    lines.push(el('p', { class: 'case-dur', text: 'Closed by ' + (t.closed_by || 'Nexus') + (t.reason ? ' · ' + t.reason : '') + (t.messages ? ' · ' + plural(t.messages, 'message') : '') }));
  } else if (t.last_activity) {
    lines.push(el('p', { class: 'case-dur', text: 'Last message ' + fmtWhen(t.last_activity) }));
  }
  const actions = el('div', { class: 'dash-row', style: 'margin-top:6px' });
  if (t.link) actions.appendChild(discordLink(t.link));
  const tr = tkSafeLink(t.transcript);
  if (tr) actions.appendChild(el('a', { class: 'inline', href: tr, target: '_blank', rel: 'noopener noreferrer', text: 'View transcript' }));
  const row = el('div', { class: 'case-row' }, [head].concat(lines, [actions, rowMsg]));
  if (!closedList || (t.status === 'closed' && t.link)) {
    const btn = smallBtn(closedList ? 'Delete channel' : 'Close ticket', 'danger');
    btn.addEventListener('click', async () => {
      const ask = closedList ? 'Delete the channel for this closed ticket? This cannot be undone.' : 'Close this ticket now? A transcript is saved first.';
      if (!confirm(ask)) return;
      const out = await run(btn, rowMsg, () => send('POST', guildPath(guild.id, '/tickets/records/' + t.id + '/close')), closedList ? 'Deleted.' : 'Closing. It can take a few seconds.');
      if (out) { btn.remove(); row.classList.add('row-out'); setTimeout(() => row.remove(), 1200); }
    });
    actions.appendChild(btn);
  }
  return row;
}

function buildTkOpen(main, guild, data) {
  const panel = section('a-tk-open', 'Open tickets', 'Every ticket that is open right now, newest first. Closing one here saves a transcript and follows your close settings.');
  const list = el('div', { class: 'case-list' });
  if (!data.open.length) list.appendChild(emptyRow('No open tickets.'));
  data.open.forEach(t => list.appendChild(tkRow(guild, t, false)));
  panel.appendChild(list);
  main.appendChild(panel);
}

function buildTkHistory(main, guild, data) {
  const panel = section('a-tk-history', 'Closed tickets', 'The last 50 closed tickets. Transcripts need a Discord login. Only the person who opened the ticket, people added to it, its support team and members with Manage Server can open one. Records are kept for 90 days.');
  const list = el('div', { class: 'case-list' });
  if (!data.recent.length) list.appendChild(emptyRow('No closed tickets yet.'));
  data.recent.forEach(t => list.appendChild(tkRow(guild, t, true)));
  panel.appendChild(list);
  main.appendChild(panel);
}

function tkQuestions(list, max) {
  const box = el('div', { class: 'tk-questions' });
  let items = (list || []).map(q => Object.assign({}, q));
  const add = el('button', { class: 'btn btn-outline btn-small', type: 'button', text: '+ Add a question' });
  add.addEventListener('click', () => { if (items.length < max) { items.push({ label: '', placeholder: '', required: true, long: false }); draw(); } });
  function draw() {
    box.replaceChildren();
    items.forEach((q, i) => {
      const label = textInput(q.label, { maxlength: '45', placeholder: 'Question, like What do you need help with?' });
      const ph = textInput(q.placeholder, { maxlength: '100', placeholder: 'Hint inside the box (optional)' });
      const req = toggle('Required', q.required !== false);
      const long = toggle('Long answer', !!q.long);
      const rm = smallBtn('Remove', 'danger');
      label.addEventListener('input', () => { q.label = label.value; box.onchange && box.onchange(); });
      ph.addEventListener('input', () => { q.placeholder = ph.value; });
      req.input.addEventListener('change', () => { q.required = req.input.checked; });
      long.input.addEventListener('change', () => { q.long = long.input.checked; });
      rm.addEventListener('click', () => { items.splice(i, 1); draw(); box.onchange && box.onchange(); });
      box.appendChild(el('div', { class: 'tk-q' }, [el('b', { class: 'tk-q-num', text: String(i + 1) }), el('div', { class: 'tk-q-body' }, [label, ph, el('div', { class: 'dash-row' }, [req, long, rm])])]));
    });
    if (!items.length) box.appendChild(el('p', { class: 'hint', text: 'No questions. Members go straight to their ticket.' }));
    add.disabled = items.length >= max;
    box.appendChild(add);
  }
  draw();
  box.get = () => items.filter(q => (q.label || '').trim());
  return box;
}

function tkCategoryEditor(guild, data, cat, onSaved, onDeleted) {
  const isNew = !cat.id;
  const name = textInput(cat.name, { maxlength: '40', placeholder: 'Support' });
  const emoji = textInput(cat.emoji || '', { maxlength: '64', placeholder: '🎫' });
  const desc = textInput(cat.description, { maxlength: '100', placeholder: 'Shown under the option in a dropdown menu' });
  const style = segmented([['channel', 'Private channel'], ['thread', 'Private thread']], cat.style || 'channel', 'Ticket style');
  const parent = select([], '');
  const parentField = field('', parent);
  const support = tkPicker(data, cat.support_roles, 'Add a support role...');
  const pings = tkPicker(data, cat.ping_roles, 'Add a role to ping...', () => drawPreview());
  const nameFmt = textInput(cat.name_format || 'ticket-{number}', { maxlength: '60' });
  const maxOpen = numInput(cat.max_open || 0, 0, 10, 'Open tickets per member in this category');
  const questions = tkQuestions(cat.questions, data.limits.questions);
  const w = cat.welcome || {};
  const wTitle = textInput(w.title || 'Ticket #{number}', { maxlength: '256' });
  const wMsg = el('textarea', { class: 'search', rows: '4', maxlength: '2000' });
  wMsg.value = w.message || '';
  const wColor = tkColor(el('input', { type: 'color', class: 'tk-color', 'aria-label': 'Embed color' }), w.color);
  const wAnswers = toggle('Show the answers in the welcome message', w.show_answers !== false);
  const b = cat.button || {};
  const bLabel = textInput(b.label || cat.name || '', { maxlength: '80', placeholder: 'Button text on the panel' });
  const bStyle = select(TK_STYLES);
  bStyle.value = b.style || 'blurple';
  const claimBtn = toggle('Show a Claim button', cat.claim_button !== false);
  const closeBtn = toggle('Show a Close button', cat.close_button !== false);
  const enabled = toggle('Members can open this kind of ticket', cat.enabled !== false);
  const sums = toggle('Allow AI summaries of these tickets', cat.summaries !== false);
  const save = el('button', { class: 'btn btn-primary', type: 'button', text: isNew ? 'Add category' : 'Save category' });
  const msg = status();
  const preview = el('div', { class: 'preview-box', 'aria-live': 'polite' });

  function fillParent() {
    const thread = style.value === 'thread';
    parentField.querySelector('label').textContent = thread ? 'Channel the threads go in' : 'Discord category for the channels';
    const keep = parent.value || cat.parent || '';
    parent.replaceChildren();
    if (thread) {
      parent.appendChild(el('option', { value: '', text: 'Pick a channel...' }));
      chanOptions(data.channels).forEach(c => parent.appendChild(el('option', { value: c.id, text: c.name })));
    } else {
      parent.appendChild(el('option', { value: '', text: 'No category (top of the list)' }));
      data.discord_categories.forEach(c => parent.appendChild(el('option', { value: c.id, text: c.name + ' (' + c.count + '/50)' })));
    }
    parent.value = keep;
    if (parent.value !== keep) parent.value = '';
  }
  function drawPreview() {
    const c = { name: name.value.trim() || 'Support' };
    const qs = questions.get();
    const kids = [el('p', { class: 'preview-label', text: 'Preview' })];
    kids.push(el('span', { class: 'pv-ping', text: '@member' + (pings.names().length ? ' ' + pings.names().map(n => '@' + n).join(' ') : '') }));
    const emb = el('div', { class: 'pv-embed', style: 'border-left-color:' + wColor.value }, [
      el('b', { text: tkFill(wTitle.value, c) }),
      el('p', { class: 'tk-pre', text: tkFill(wMsg.value || 'Hey @member, thanks for reaching out. Tell us what you need and someone from the team will be with you soon.', c) })
    ]);
    if (wAnswers.input.checked) qs.forEach(q => emb.appendChild(el('div', { class: 'pv-field' }, [el('strong', { text: q.label }), el('p', { text: 'Their answer' })])));
    emb.appendChild(el('small', { class: 'pv-footer', text: 'Ticket #0042 · ' + c.name }));
    kids.push(emb);
    const btns = el('div', { class: 'pv-btns' });
    if (closeBtn.input.checked) btns.appendChild(el('span', { class: 'pv-btn red', text: '🔒 Close' }));
    if (claimBtn.input.checked) btns.appendChild(el('span', { class: 'pv-btn grey', text: '🙋 Claim' }));
    if (btns.children.length) kids.push(btns);
    if (qs.length) kids.push(el('p', { class: 'hint small', text: 'Members answer ' + plural(qs.length, 'question') + ' before the ticket opens.' }));
    preview.replaceChildren.apply(preview, kids);
  }
  style.onpick = () => { fillParent(); drawPreview(); };
  [name, wTitle, wMsg, wColor].forEach(i => i.addEventListener('input', drawPreview));
  [wAnswers, claimBtn, closeBtn].forEach(t => t.input.addEventListener('change', drawPreview));
  questions.onchange = drawPreview;
  fillParent();
  drawPreview();

  save.addEventListener('click', async () => {
    const body = {
      name: name.value, emoji: emoji.value, description: desc.value, style: style.value, parent: parent.value || null,
      support_roles: support.get(), ping_roles: pings.get(), name_format: nameFmt.value, max_open: wholeOf(maxOpen, 0),
      questions: questions.get(), welcome: { title: wTitle.value, message: wMsg.value, color: wColor.value, show_answers: wAnswers.input.checked },
      button: { label: bLabel.value, style: bStyle.value }, claim_button: claimBtn.input.checked, close_button: closeBtn.input.checked,
      enabled: enabled.input.checked, summaries: sums.input.checked
    };
    const path = isNew ? '/tickets/categories' : '/tickets/categories/' + cat.id;
    const out = await run(save, msg, () => send(isNew ? 'POST' : 'PUT', guildPath(guild.id, path), body), isNew ? 'Added.' : 'Saved.');
    if (!out) return;
    if (out.note) msg.set('Saved, but ' + out.note.charAt(0).toLowerCase() + out.note.slice(1), 'bad');
    onSaved(out.category, isNew);
  });

  const actions = [save];
  if (!isNew) {
    const del = el('button', { class: 'btn btn-outline danger', type: 'button', text: 'Delete category' });
    del.addEventListener('click', async () => {
      if (!confirm('Delete ' + (cat.name || 'this category') + '? Panels stop showing it. Open tickets stay open.')) return;
      const out = await run(del, msg, () => send('DELETE', guildPath(guild.id, '/tickets/categories/' + cat.id)), 'Deleted.');
      if (out) onDeleted(cat.id);
    });
    actions.push(del);
  }
  const box = el('div', { class: 'access-edit tk-edit' }, [el('div', { class: 'split' }, [
    el('div', { class: 'form-col' }, [
      cat.parent_missing ? el('div', { class: 'callout warn', text: 'The channel or category this used was deleted. Pick a new one.' }) : null,
      el('div', { class: 'dash-grid' }, [field('Name', name), field('Emoji', emoji)]),
      field('Short description', desc),
      el('div', { class: 'dash-field' }, [el('span', { class: 'field-label', text: 'Ticket style' }), style]),
      el('p', { class: 'hint small', text: 'Private channels can have their own permissions. Private threads live inside one channel, need no category space and use that channel\'s permissions.' }),
      parentField,
      field('Support roles (leave empty to use the default ones from Settings)', support),
      field('Roles to ping when a ticket opens', pings),
      el('div', { class: 'dash-grid' }, [field('Ticket name', nameFmt), field('Open per member (0 = server limit)', maxOpen)]),
      el('p', { class: 'hint small', text: 'You can use {number}, {user} and {category} in the name.' }),
      el('h4', { class: 'tk-sub', text: 'Questions' }),
      el('p', { class: 'hint small', text: 'Up to ' + data.limits.questions + '. Members fill these in before their ticket opens.' }),
      questions,
      el('h4', { class: 'tk-sub', text: 'Welcome message' }),
      el('div', { class: 'dash-grid' }, [field('Title', wTitle), field('Color', wColor)]),
      field('Message', wMsg),
      el('p', { class: 'hint small', text: 'You can use {user}, {username}, {number}, {category} and {server}.' }),
      wAnswers,
      el('h4', { class: 'tk-sub', text: 'Buttons' }),
      el('div', { class: 'dash-grid' }, [field('Panel button text', bLabel), field('Panel button color', bStyle)]),
      el('div', { class: 'hp-toggles' }, [closeBtn, claimBtn, enabled, sums]),
      el('div', { class: 'form-actions dash-row' }, actions), msg
    ].filter(Boolean)),
    preview
  ])]);
  return box;
}

function buildTkCategories(main, guild, data) {
  const panel = section('a-tk-categories', 'Categories', 'Each category is a kind of ticket, like Support, Reports or Billing. It has its own support roles, questions, welcome message and where its tickets go.');
  const list = el('div', { class: 'access-list' });
  const msg = status();
  let openId = null;
  const addBtn = el('button', { class: 'btn btn-primary', type: 'button', text: '+ Add category' });
  function draw() {
    list.replaceChildren();
    data.categories.forEach((c, i) => {
      const open = openId === c.id;
      const tags = el('span', { class: 'access-tags' }, [
        el('span', { class: 'gtag', text: c.style === 'thread' ? 'Thread' : 'Channel' }),
        c.questions.length ? el('span', { class: 'gtag', text: plural(c.questions.length, 'question') }) : null,
        c.enabled === false ? el('span', { class: 'gtag no', text: 'Off' }) : null,
        c.parent_missing ? el('span', { class: 'gtag no', text: 'Needs a channel' }) : null
      ].filter(Boolean));
      const head = el('button', { class: 'access-head', type: 'button', 'aria-expanded': open ? 'true' : 'false' }, [
        el('b', { text: (c.emoji ? c.emoji + ' ' : '') + c.name }), el('span', { class: 'access-desc', text: c.description || '' }), tags
      ]);
      head.addEventListener('click', () => { openId = open ? null : c.id; draw(); });
      const up = smallBtn('↑'), down = smallBtn('↓');
      up.disabled = i === 0;
      down.disabled = i === data.categories.length - 1;
      up.setAttribute('aria-label', 'Move ' + c.name + ' up');
      down.setAttribute('aria-label', 'Move ' + c.name + ' down');
      up.addEventListener('click', () => move(i, -1));
      down.addEventListener('click', () => move(i, 1));
      const item = el('div', { class: 'access-item tk-cat' + (open ? ' open' : '') }, [el('div', { class: 'tk-cat-row' }, [head, el('div', { class: 'tk-move' }, [up, down])])]);
      if (open) item.appendChild(tkCategoryEditor(guild, data, c, saved => {
        data.categories[data.categories.findIndex(x => x.id === c.id)] = saved; openId = saved.id; draw();
        refreshPanels();
      }, id => { data.categories = data.categories.filter(x => x.id !== id); openId = null; draw(); refreshPanels(); }));
      list.appendChild(item);
    });
    if (openId === 'new') {
      const blank = { name: '', emoji: '🎫', style: 'channel', questions: [], welcome: {}, button: { style: 'blurple' }, enabled: true };
      list.appendChild(el('div', { class: 'access-item open' }, [el('div', { class: 'access-head tk-new-head' }, [el('b', { text: 'New category' })]),
        tkCategoryEditor(guild, data, blank, saved => { data.categories.push(saved); openId = saved.id; draw(); refreshPanels(); }, () => {})]));
    }
    if (!data.categories.length && openId !== 'new') list.appendChild(emptyRow('No categories yet. Add one to get started.'));
    addBtn.disabled = data.categories.length >= data.limits.categories || openId === 'new';
  }
  async function move(i, dir) {
    const j = i + dir;
    if (j < 0 || j >= data.categories.length) return;
    const copy = data.categories.slice();
    const t = copy[i]; copy[i] = copy[j]; copy[j] = t;
    const out = await run(null, msg, () => send('PUT', guildPath(guild.id, '/tickets/categories/order'), { order: copy.map(c => c.id) }), 'Order saved. Resend a panel to update its button order.');
    if (out) { data.categories = copy; draw(); }
  }
  function refreshPanels() { if (main.tkPanelsRedraw) main.tkPanelsRedraw(); }
  addBtn.addEventListener('click', () => { openId = 'new'; draw(); });
  panel.appendChild(list);
  panel.appendChild(el('div', { class: 'dash-row', style: 'margin-top:12px' }, [addBtn, msg]));
  main.appendChild(panel);
  draw();
}

function tkPanelPreview(p, data) {
  const cats = (p.categories || []).map(id => data.categories.find(c => c.id === id)).filter(Boolean);
  const emb = el('div', { class: 'pv-embed', style: 'border-left-color:' + (p.color || '#5865F2') }, [
    el('b', { text: p.title || 'Need a hand?' }),
    el('p', { class: 'tk-pre', text: p.description || 'Pick an option below to open a private ticket with the team.' })
  ]);
  const img = tkSafeLink(p.image);
  if (img) emb.appendChild(el('div', { class: 'pv-imgph', text: '🖼️ Your image shows here' }));
  if (p.footer) emb.appendChild(el('small', { class: 'pv-footer', text: p.footer }));
  const kids = [el('p', { class: 'preview-label', text: 'Preview' }), emb];
  if (!cats.length) kids.push(el('p', { class: 'hint small', text: 'Pick at least one category.' }));
  else if (p.mode === 'menu') kids.push(el('div', { class: 'pv-select' }, [el('span', { text: p.placeholder || 'Pick a topic' }), el('span', { text: '⌄' })]));
  else kids.push(el('div', { class: 'pv-btns' }, cats.map(c => el('span', { class: 'pv-btn', style: 'background:' + (TK_STYLE_COLORS[(c.button || {}).style] || TK_STYLE_COLORS.blurple), text: (c.emoji ? c.emoji + ' ' : '') + ((c.button || {}).label || c.name) }))));
  return kids;
}

function tkPanelEditor(guild, data, p, onSaved, onDeleted) {
  const isNew = !p.id;
  const chan = select(chanOptions(data.channels), 'Pick a channel...');
  chan.value = p.channel || '';
  const title = textInput(p.title || 'Need a hand?', { maxlength: '256' });
  const desc = el('textarea', { class: 'search', rows: '4', maxlength: '4000' });
  desc.value = p.description || 'Pick an option below to open a private ticket with the team.';
  const color = tkColor(el('input', { type: 'color', class: 'tk-color', 'aria-label': 'Embed color' }), p.color);
  const image = textInput(p.image || '', { maxlength: '500', placeholder: 'https://… (optional)' });
  const thumb = textInput(p.thumbnail || '', { maxlength: '500', placeholder: 'https://… (optional)' });
  const footer = textInput(p.footer || '', { maxlength: '200', placeholder: 'Optional' });
  const mode = segmented([['buttons', 'Buttons'], ['menu', 'Dropdown menu']], p.mode || 'buttons', 'Panel style');
  const ph = textInput(p.placeholder || 'Pick a topic', { maxlength: '100' });
  const phField = field('Menu placeholder', ph);
  let picked = (p.categories || []).slice();
  const catBox = el('div', { class: 'tk-checks' });
  const preview = el('div', { class: 'preview-box', 'aria-live': 'polite' });
  const save = el('button', { class: 'btn btn-primary', type: 'button', text: isNew ? 'Send panel' : 'Save and update' });
  const msg = status();
  function current() {
    return { channel: chan.value, title: title.value, description: desc.value, color: color.value, image: image.value.trim(),
      thumbnail: thumb.value.trim(), footer: footer.value, mode: mode.value, placeholder: ph.value, categories: picked };
  }
  function drawCats() {
    catBox.replaceChildren();
    if (!data.categories.length) catBox.appendChild(el('p', { class: 'hint', text: 'Add a category first.' }));
    data.categories.forEach(c => {
      const t = toggle((c.emoji ? c.emoji + ' ' : '') + c.name + (c.enabled === false ? ' (off)' : ''), picked.indexOf(c.id) >= 0);
      t.input.addEventListener('change', () => {
        picked = t.input.checked ? picked.concat([c.id]) : picked.filter(x => x !== c.id);
        draw();
      });
      catBox.appendChild(t);
    });
  }
  function draw() {
    phField.hidden = mode.value !== 'menu';
    preview.replaceChildren.apply(preview, tkPanelPreview(current(), data));
  }
  mode.onpick = draw;
  [title, desc, color, image, footer, ph].forEach(i => i.addEventListener('input', draw));
  drawCats();
  draw();
  save.addEventListener('click', async () => {
    if (!chan.value) return msg.set('Pick a channel for the panel.', 'bad');
    if (!picked.length) return msg.set('Pick at least one category.', 'bad');
    const out = await run(save, msg, () => send(isNew ? 'POST' : 'PUT', guildPath(guild.id, isNew ? '/tickets/panels' : '/tickets/panels/' + p.id), current()), isNew ? 'Panel sent.' : 'Panel updated.');
    if (!out) return;
    if (out.note) msg.set('Saved, but ' + out.note.charAt(0).toLowerCase() + out.note.slice(1), 'bad');
    onSaved(out.panel, isNew);
  });
  const actions = [save];
  if (!isNew) {
    const del = el('button', { class: 'btn btn-outline danger', type: 'button', text: 'Delete panel' });
    del.addEventListener('click', async () => {
      if (!confirm('Delete this panel? Its message in Discord is removed too.')) return;
      const out = await run(del, msg, () => send('DELETE', guildPath(guild.id, '/tickets/panels/' + p.id)), 'Deleted.');
      if (out) onDeleted(p.id);
    });
    actions.push(del);
    if (p.link) actions.push(discordLink(p.link, 'Open in Discord'));
  }
  return el('div', { class: 'access-edit tk-edit' }, [el('div', { class: 'split' }, [
    el('div', { class: 'form-col' }, [
      field('Channel', chan),
      el('div', { class: 'dash-grid' }, [field('Title', title), field('Color', color)]),
      field('Message', desc),
      el('div', { class: 'dash-grid' }, [field('Big image link', image), field('Small image link', thumb)]),
      field('Footer', footer),
      el('div', { class: 'dash-field' }, [el('span', { class: 'field-label', text: 'How members pick' }), mode]),
      phField,
      el('h4', { class: 'tk-sub', text: 'Categories on this panel' }),
      catBox,
      el('div', { class: 'form-actions dash-row' }, actions), msg
    ]),
    preview
  ])]);
}

function buildTkPanels(main, guild, data) {
  const panel = section('a-tk-panels', 'Panels', 'The message members use to open tickets. Saving a panel posts it, or updates the one already in Discord.');
  const list = el('div', { class: 'access-list' });
  let openId = null;
  const addBtn = el('button', { class: 'btn btn-primary', type: 'button', text: '+ New panel' });
  function chanName(id) { const c = data.channels.find(x => x.id === id); return c ? '#' + c.name : 'A deleted channel'; }
  function draw() {
    list.replaceChildren();
    data.panels.forEach(p => {
      const open = openId === p.id;
      const head = el('button', { class: 'access-head', type: 'button', 'aria-expanded': open ? 'true' : 'false' }, [
        el('b', { text: p.title || 'Panel' }), el('span', { class: 'access-desc', text: chanName(p.channel) }),
        el('span', { class: 'access-tags' }, [el('span', { class: 'gtag', text: p.mode === 'menu' ? 'Dropdown' : 'Buttons' }), el('span', { class: 'gtag' + (p.posted ? ' ok' : ' no'), text: p.posted ? 'Posted' : 'Not posted' })])
      ]);
      head.addEventListener('click', () => { openId = open ? null : p.id; draw(); });
      const item = el('div', { class: 'access-item' + (open ? ' open' : '') }, [head]);
      if (open) item.appendChild(tkPanelEditor(guild, data, p, saved => {
        data.panels[data.panels.findIndex(x => x.id === p.id)] = saved; openId = saved.id; draw();
      }, id => { data.panels = data.panels.filter(x => x.id !== id); openId = null; draw(); }));
      list.appendChild(item);
    });
    if (openId === 'new') {
      list.appendChild(el('div', { class: 'access-item open' }, [el('div', { class: 'access-head tk-new-head' }, [el('b', { text: 'New panel' })]),
        tkPanelEditor(guild, data, { categories: data.categories.filter(c => c.enabled !== false).map(c => c.id) }, saved => { data.panels.push(saved); openId = saved.id; draw(); }, () => {})]));
    }
    if (!data.panels.length && openId !== 'new') list.appendChild(emptyRow(data.categories.length ? 'No panels yet.' : 'Add a category first, then make a panel for it.'));
    addBtn.disabled = !data.categories.length || data.panels.length >= data.limits.panels || openId === 'new';
  }
  main.tkPanelsRedraw = draw;
  addBtn.addEventListener('click', () => { openId = 'new'; draw(); });
  panel.appendChild(list);
  panel.appendChild(el('div', { style: 'margin-top:12px' }, [addBtn]));
  main.appendChild(panel);
  draw();
}

function tkSaveSettings(guild, S, button, msg) {
  return run(button, msg, () => send('PUT', guildPath(guild.id, '/tickets/settings'), S));
}

function buildTkSettings(main, guild, data, S) {
  const on = toggle('Members can open tickets', S.enabled);
  const log = select(chanOptions(data.channels), 'No log channel');
  log.value = S.log_channel || '';
  const trChan = select(chanOptions(data.channels), 'Same as the log channel');
  trChan.value = S.transcript_channel || '';
  const transcriptsOn = toggle('Save a transcript when a ticket closes', S.transcripts);
  const dm = toggle('DM the opener a link to it when their ticket closes', S.dm_transcript);
  const plan = data.summary_plan || { locked: true };
  const sums = toggle('Show a Summarise button on the transcript page', S.summaries);
  const confirmClose = toggle('Ask "Close this ticket?" before closing', S.confirm_close);
  const claimLock = toggle('When someone claims a ticket, only they can reply (other staff can still read it)', S.claim_lock);
  const prio = toggle('Show high and urgent priority at the start of the ticket name', S.priority_prefix);
  const action = segmented([['close', 'Close and keep'], ['delete', 'Close and delete']], S.close_action, 'When a ticket closes');
  const actionHint = el('p', { class: 'hint small' });
  const maxOpen = numInput(S.max_open, 1, 10, 'Open tickets per member');
  const cooldown = numInput(S.cooldown, 0, 1440, 'Minutes between new tickets');
  const hours = numInput(S.autoclose_hours, 0, 720, 'Auto-close after hours');
  const warn = numInput(S.autoclose_warn, 0, 719, 'Warn hours before');
  const support = tkPicker(data, S.support_roles, 'Add a support role...');
  const blocked = tkPicker(data, S.blacklist_roles, 'Add a role...', null, data.limits.blacklist_roles || 25);
  const save = el('button', { class: 'btn btn-primary', type: 'button', text: 'Save settings' });
  const msg = status();
  function hint() {
    actionHint.textContent = action.value === 'delete'
      ? 'The channel is deleted a few seconds after closing. The transcript is the only copy left.'
      : 'The opener loses access, and staff get Reopen and Delete buttons.';
  }
  action.onpick = hint;
  hint();
  save.addEventListener('click', () => {
    Object.assign(S, {
      enabled: on.input.checked, log_channel: log.value || null, transcript_channel: trChan.value || null,
      summaries: plan.locked ? S.summaries : sums.input.checked, transcripts: transcriptsOn.input.checked, dm_transcript: dm.input.checked, confirm_close: confirmClose.input.checked,
      claim_lock: claimLock.input.checked, priority_prefix: prio.input.checked, close_action: action.value,
      max_open: wholeOf(maxOpen, 1), cooldown: wholeOf(cooldown, 0), autoclose_hours: wholeOf(hours, 0), autoclose_warn: wholeOf(warn, 0),
      support_roles: support.get(), blacklist_roles: blocked.get()
    });
    tkSaveSettings(guild, S, save, msg);
  });
  main.appendChild(section('a-tk-settings', 'Settings', 'Rules for every ticket in this server.', [
    data.transcripts_ready ? null : el('div', { class: 'callout', text: 'Transcript links are not available on Nexus yet, so closed tickets get a plain text copy in the log channel instead.' }),
    on,
    el('div', { class: 'dash-grid' }, [field('Log channel', log), field('Transcript channel', trChan)]),
    el('div', { class: 'hp-toggles' }, [transcriptsOn, dm, confirmClose, claimLock, prio]),
    el('div', { class: 'dash-field' }, [el('span', { class: 'field-label', text: 'When a ticket closes' }), action]), actionHint,
    el('h4', { class: 'tk-sub', text: 'AI summaries' }),
    plan.locked ? planLock('Ticket summaries', plan, 'Let people press a button on a transcript to get a short summary of the ticket.') : sums,
    el('p', { class: 'hint small', text: 'A ticket is only sent to OpenAI when someone presses the button, with names, IDs, links and emails taken out. OpenAI does not use it to train its models. Pick the model on the AI page. You can turn summaries off for a category in its own settings.' }),
    el('h4', { class: 'tk-sub', text: 'Limits' }),
    el('div', { class: 'dash-grid four' }, [
      field('Open tickets per member', maxOpen), field('Minutes between new tickets', cooldown),
      field('Auto-close after (hours quiet, 0 = off)', hours), field('Warn this many hours before', warn)
    ]),
    el('h4', { class: 'tk-sub', text: 'Roles' }),
    field('Default support roles', support),
    el('p', { class: 'hint small', text: 'Used by every category that has no support roles of its own. Members with Manage Server can always handle tickets.' }),
    field('Roles that can\'t open tickets', blocked),
    el('div', { class: 'form-actions' }, [save]), msg
  ].filter(Boolean)));
}

function buildTkPerms(main, guild, data, S) {
  const flags = data.perm_flags;
  const rows = flags.channel.concat(flags.actions);
  const boxes = {};
  const table = el('table', { class: 'tk-table tk-perms' });
  table.appendChild(el('thead', {}, [el('tr', {}, [el('th', { text: 'Permission' })].concat(Object.keys(TK_ROLE_NAMES).map(r => el('th', { text: TK_ROLE_NAMES[r] }))))]));
  const body = el('tbody');
  body.appendChild(el('tr', { class: 'tk-perm-sep' }, [el('td', { colspan: '4', text: 'In the ticket' })]));
  rows.forEach((flag, i) => {
    if (i === flags.channel.length) body.appendChild(el('tr', { class: 'tk-perm-sep' }, [el('td', { colspan: '4', text: 'Ticket actions' })]));
    const tr = el('tr', {}, [el('td', { text: TK_FLAG_NAMES[flag] || flag })]);
    Object.keys(TK_ROLE_NAMES).forEach(role => {
      if (flags.allowed[role].indexOf(flag) < 0) { tr.appendChild(el('td', { class: 'tk-na', text: '—' })); return; }
      const box = el('input', { type: 'checkbox', 'aria-label': TK_ROLE_NAMES[role] + ': ' + (TK_FLAG_NAMES[flag] || flag) });
      box.checked = !!(S.perms[role] || {})[flag];
      if (flag === 'history' && role !== 'added') { box.checked = true; box.disabled = true; }
      boxes[role + ':' + flag] = box;
      tr.appendChild(el('td', {}, [box]));
    });
    body.appendChild(tr);
  });
  table.appendChild(body);
  const save = el('button', { class: 'btn btn-primary', type: 'button', text: 'Save permissions' });
  const reset = el('button', { class: 'btn btn-outline', type: 'button', text: 'Reset to default' });
  const msg = status();
  const DEFAULTS = {
    opener: { send: true, attach: true, embed: true, react: true, history: true, external: true, close: true, add: false, remove: false, rename: false, priority: false },
    added: { send: true, attach: true, embed: true, react: true, history: true, external: true, close: false },
    support: {}
  };
  rows.forEach(f => { DEFAULTS.support[f] = true; });
  reset.addEventListener('click', () => {
    Object.keys(boxes).forEach(k => { const [role, flag] = k.split(':'); boxes[k].checked = !!DEFAULTS[role][flag]; });
    msg.set('Reset. Press Save to keep it.');
  });
  save.addEventListener('click', () => {
    const perms = { opener: {}, added: {}, support: {} };
    Object.keys(boxes).forEach(k => { const [role, flag] = k.split(':'); perms[role][flag] = boxes[k].checked; });
    S.perms = perms;
    tkSaveSettings(guild, S, save, msg);
  });
  main.appendChild(section('a-tk-perms', 'Permissions', 'Exactly what each group can do inside a ticket. Members with Manage Server or Administrator can always do everything.', [
    el('div', { class: 'tk-table-wrap' }, [table]),
    el('p', { class: 'hint small', text: 'Changes apply to new tickets, and to people added or reopened after you save. Thread tickets use the parent channel\'s message permissions, so only the ticket actions apply to them.' }),
    el('div', { class: 'form-actions dash-row' }, [save, reset]), msg
  ]));
}

function buildTkBlacklist(main, guild, data) {
  const panel = section('a-tk-blacklist', 'Blacklist', 'People on this list can\'t open tickets in this server. Staff with Manage Server can also use -ticket blacklist.');
  const list = el('div', { class: 'case-list' });
  const msg = status();
  let items = data.blacklist.slice();
  function draw() {
    list.replaceChildren();
    if (!items.length) list.appendChild(emptyRow('Nobody is blacklisted.'));
    items.forEach(u => {
      const rm = smallBtn('Remove');
      rm.addEventListener('click', async () => {
        const out = await run(rm, msg, () => send('PUT', guildPath(guild.id, '/tickets/blacklist'), { user: u.id, on: false }), 'Removed.');
        if (out) { items = items.filter(x => x.id !== u.id); draw(); }
      });
      list.appendChild(el('div', { class: 'case-row' }, [
        el('div', { class: 'case-head' }, [el('span', { class: 'case-type', text: u.name }), el('code', { text: u.id }), el('span', { class: 'case-when', text: u.at ? fmtDay(u.at) : '' })]),
        u.reason ? el('p', { text: u.reason }) : null,
        el('p', { class: 'case-dur', text: u.by ? 'Added by ' + u.by : '' }),
        el('div', { class: 'dash-row', style: 'margin-top:6px' }, [rm])
      ].filter(Boolean)));
    });
  }
  const uid = textInput('', { placeholder: 'User ID', inputmode: 'numeric' });
  const reason = textInput('', { placeholder: 'Reason (optional)', maxlength: '300' });
  const add = el('button', { class: 'btn btn-outline', type: 'button', text: 'Blacklist' });
  add.addEventListener('click', async () => {
    if (!uid.value.trim()) return msg.set('Enter a user ID.', 'bad');
    const out = await run(add, msg, () => send('PUT', guildPath(guild.id, '/tickets/blacklist'), { user: uid.value.trim(), reason: reason.value, on: true }), 'Added.');
    if (out) { items = [out.user].concat(items.filter(x => x.id !== out.user.id)); uid.value = ''; reason.value = ''; draw(); }
  });
  panel.appendChild(el('div', { class: 'dash-row', style: 'margin-bottom:12px' }, [uid, reason, add]));
  panel.appendChild(msg);
  panel.appendChild(list);
  main.appendChild(panel);
  draw();
}

function buildLogging(main, guild, data) {
  const panel = section('a-log-channels', 'Log channels', 'Pick a channel for each kind of event. Leave one on "Off" to not log it. Changes take effect within a few seconds. This is the same as -log.');
  const grid = el('div', { class: 'log-grid' });
  data.types.forEach((t, i) => {
    const sel = select(chanOptions(data.channels), 'Off');
    sel.value = t.channel || '';
    const msg = status();
    const dot = el('span', { class: 'log-dot' + (t.channel && !t.missing ? ' on' : '') });
    sel.addEventListener('change', async () => {
      const out = await run(sel, msg, () => send('PUT', guildPath(guild.id, '/logging'), { type: t.id, channel: sel.value || null }), sel.value ? 'Saved.' : 'Turned off.');
      if (out) dot.classList.toggle('on', !!sel.value);
    });
    const card = el('div', { class: 'log-card', style: '--i:' + i }, [el('div', { class: 'log-name' }, [dot, el('b', { text: t.name })]), sel, msg]);
    if (t.missing) card.appendChild(el('p', { class: 'hint warn-text', text: 'The saved channel was deleted. Pick a new one.' }));
    grid.appendChild(card);
  });
  panel.appendChild(grid);
  main.appendChild(panel);

  const ign = section('a-log-ignore', 'Ignored members', 'Nothing these members do is logged. Useful for bots or staff who make a lot of changes.');
  const chips = el('div', { class: 'chips' });
  const msg = status();
  let ignored = data.ignored.slice();
  async function change(id, on) {
    const out = await run(null, msg, () => send('PUT', guildPath(guild.id, '/logging/ignore'), { user: id, on: on }));
    if (!out) return;
    ignored = on ? ignored.concat([out.user]) : ignored.filter(x => x.id !== id);
    draw();
  }
  function draw() {
    chips.replaceChildren();
    ignored.forEach(u => chips.appendChild(chip(u.name, () => change(u.id, false))));
    if (!ignored.length) chips.appendChild(el('span', { class: 'hint', text: 'Nobody is ignored.' }));
  }
  const uid = textInput('', { placeholder: 'Member user ID', inputmode: 'numeric' });
  const add = el('button', { class: 'btn btn-outline', type: 'button', text: 'Ignore member' });
  add.addEventListener('click', () => { const v = uid.value.trim(); if (v) { change(v, true); uid.value = ''; } });
  draw();
  ign.appendChild(chips);
  ign.appendChild(el('div', { class: 'dash-row', style: 'margin-top:10px' }, [uid, add]));
  ign.appendChild(msg);
  main.appendChild(ign);
}

function buildRoles(main, guild, data) {
  const usable = data.roles.filter(r => r.assignable);
  let join = data.join.slice();
  const joinPanel = section('a-join-roles', 'Join roles', 'Given to every new member the moment they join. Only roles below Nexus\'s highest role (and yours) can be picked. This is the same as -joinroles set.');
  const chips = el('div', { class: 'chips' });
  const addSel = select([], 'Add a role...');
  const save = el('button', { class: 'btn btn-primary', type: 'button', text: 'Save join roles' });
  const msg = status();
  function draw() {
    chips.replaceChildren();
    join.forEach(r => chips.appendChild(chip(r.name, () => { join = join.filter(x => x.id !== r.id); draw(); msg.set('Not saved yet.'); })));
    if (!join.length) chips.appendChild(el('span', { class: 'hint', text: 'No join roles.' }));
    addSel.replaceChildren(el('option', { value: '', text: 'Add a role...' }));
    usable.filter(r => !join.some(x => x.id === r.id)).forEach(r => addSel.appendChild(el('option', { value: r.id, text: r.name })));
  }
  addSel.addEventListener('change', () => {
    const r = usable.find(x => x.id === addSel.value);
    if (r && join.length < 20) { join.push({ id: r.id, name: r.name }); draw(); msg.set('Not saved yet.'); }
  });
  save.addEventListener('click', () => run(save, msg, () => send('PUT', guildPath(guild.id, '/roles/join'), { roles: join.map(r => r.id) })));
  draw();
  joinPanel.append(chips, el('div', { class: 'dash-row', style: 'margin-top:10px' }, [addSel, save]), msg);
  main.appendChild(joinPanel);

  function rowList(items, emptyText, render) {
    const list = el('div', { class: 'case-list' });
    if (!items.length) list.appendChild(emptyRow(emptyText));
    items.forEach(it => list.appendChild(render(it, list)));
    return list;
  }
  const persistPanel = section('a-persist', 'Persistent roles', 'These members get these roles back automatically if they leave and rejoin. Add new ones in Discord with -role persist add.');
  persistPanel.appendChild(rowList(data.persists, 'No persistent roles.', p => {
    const rm = smallBtn('Stop persisting', 'danger');
    const m = status();
    const row = el('div', { class: 'case-row' }, [
      el('div', { class: 'case-head' }, [el('span', { class: 'case-type', text: p.role }), el('span', { text: p.user }), el('code', { text: p.user_id })]),
      el('div', { class: 'dash-row', style: 'margin-top:6px' }, [rm]), m
    ]);
    rm.addEventListener('click', async () => {
      const out = await run(rm, m, () => send('POST', guildPath(guild.id, '/roles/persist/remove'), { user: p.user_id, role: p.role_id }), 'Removed.');
      if (out) { row.classList.add('row-out'); setTimeout(() => row.remove(), 350); }
    });
    return row;
  }));
  main.appendChild(persistPanel);

  const timedPanel = section('a-timed', 'Timed roles', 'Roles that are taken away automatically when their time runs out. Removing one here takes the role off now. Give new ones in Discord with -timed role add.');
  timedPanel.appendChild(rowList(data.timed, 'No timed roles running.', t => {
    const rm = smallBtn('Remove role now', 'danger');
    const m = status();
    const row = el('div', { class: 'case-row' }, [
      el('div', { class: 'case-head' }, [el('span', { class: 'case-type', text: t.role }), el('span', { text: t.user }), el('span', { class: 'case-when', text: 'Ends ' + fmtIn(t.expires) })]),
      el('div', { class: 'dash-row', style: 'margin-top:6px' }, [rm]), m
    ]);
    rm.addEventListener('click', async () => {
      if (!confirm('Take ' + t.role + ' away from ' + t.user + ' now?')) return;
      const out = await run(rm, m, () => send('POST', guildPath(guild.id, '/roles/timed/remove'), { user: t.user_id, role: t.role_id }), 'Removed.');
      if (out) { row.classList.add('row-out'); setTimeout(() => row.remove(), 350); }
    });
    return row;
  }));
  main.appendChild(timedPanel);
}

function buildStarboard(main, guild, data) {
  const sb = data.starboard;
  const emoji = textInput(sb.emoji, { maxlength: '100', 'aria-label': 'Starboard emoji' });
  const chan = select(chanOptions(data.channels), 'Pick a channel...');
  chan.value = sb.channel || '';
  const save = el('button', { class: 'btn btn-primary', type: 'button', text: 'Save starboard' });
  const msg = status();
  const sample = el('span', { class: 'star-count', text: (sb.emoji || '⭐') + ' 5' });
  emoji.addEventListener('input', () => { sample.textContent = (emoji.value.trim() || '⭐') + ' 5'; });
  save.addEventListener('click', async () => {
    const out = await run(save, msg, () => send('PUT', guildPath(guild.id, '/starboard'), { emoji: emoji.value, channel: chan.value }));
    if (out) { emoji.value = out.emoji; sample.textContent = out.emoji + ' 5'; }
  });
  main.appendChild(section('a-starboard', 'Starboard', 'When a message gets this reaction, Nexus reposts it to the starboard channel. Use a normal emoji like ⭐, or a server emoji written as <:name:id>. This is the same as -starboard setup.', [
    sb.set_up ? null : el('div', { class: 'callout', text: 'The starboard is not set up yet.' }),
    el('div', { class: 'split' }, [
      el('div', {}, [
        el('div', { class: 'dash-grid' }, [field('Emoji', emoji), field('Starboard channel', chan)]),
        el('div', { class: 'form-actions' }, [save]), msg
      ]),
      el('div', { class: 'preview-box', 'aria-hidden': 'true' }, [
        el('p', { class: 'preview-label', text: 'Preview' }),
        el('div', { class: 'pv-embed star' }, [
          el('b', { text: 'A member' }),
          el('p', { text: 'A message people loved enough to star.' }),
          el('small', { text: 'Jump to message' })
        ]),
        el('div', { class: 'pv-reacts' }, [sample])
      ])
    ])
  ].filter(Boolean)));
  buildHallOfFame(main, guild, data);
}

function buildHallOfFame(main, guild, data) {
  let hof = data.hof || { enabled: false, channel: '', recent: [], all_time: [] };
  const on = toggle('Post a Hall of Fame on the 1st of every month', hof.enabled);
  const chan = select(chanOptions(data.channels), 'Same as the starboard channel');
  chan.value = hof.channel || '';
  const save = el('button', { class: 'btn btn-primary', type: 'button', text: 'Save Hall of Fame' });
  const msg = status();
  const boards = el('div', { class: 'hof-boards' });
  const stars = x => x.stars.toLocaleString() + (x.stars === 1 ? ' star' : ' stars');
  function draw() {
    boards.replaceChildren(
      el('div', { class: 'hof-board' }, [el('b', { text: 'Last 30 days' }), topList(hof.recent || [], stars, 'Nobody has been starred in the last 30 days.')]),
      el('div', { class: 'hof-board' }, [el('b', { text: 'All time' }), topList(hof.all_time || [], stars, 'Nobody has made the starboard yet.')])
    );
  }
  save.addEventListener('click', async () => {
    const out = await run(save, msg, () => send('PUT', guildPath(guild.id, '/starboard/hof'), { enabled: on.input.checked, channel: chan.value }));
    if (out && out.hof) { hof = out.hof; draw(); }
  });
  draw();
  main.appendChild(section('a-hof', 'Hall of Fame', 'Nexus counts the stars on every message that makes the starboard. On the 1st of each month it posts the top 3 messages and top 5 members of the month before. Members can check the board any time with -starboard top.', [
    on,
    el('div', { class: 'dash-grid' }, [field('Hall of Fame channel', chan)]),
    el('div', { class: 'form-actions' }, [save]), msg,
    boards
  ]));
}

function numInput(value, min, max, label) {
  const i = el('input', { class: 'search num', type: 'number', min: String(min), max: String(max), step: '1', inputmode: 'numeric', 'aria-label': label || '' });
  i.value = String(value);
  return i;
}

function wholeOf(input, fallback) {
  const n = parseInt(input.value, 10);
  return isFinite(n) ? n : fallback;
}

function localInput(d) {
  const p = n => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + 'T' + p(d.getHours()) + ':' + p(d.getMinutes());
}

function fmtLeft(s) {
  s = Math.max(0, Math.round(s || 0));
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  const parts = [];
  if (d) parts.push(d + 'd');
  if (h) parts.push(h + 'h');
  if (m || !parts.length) parts.push(m + 'm');
  return parts.join(' ');
}

function segmented(options, value, label) {
  const wrap = el('div', { class: 'seg', role: 'radiogroup', 'aria-label': label || '' });
  const btns = options.map(o => {
    const b = el('button', { type: 'button', class: 'seg-opt', role: 'radio', text: o[1] });
    b.addEventListener('click', () => set(o[0], true));
    wrap.appendChild(b);
    return [o[0], b];
  });
  function set(v, fire) {
    wrap.value = v;
    btns.forEach(x => { x[1].classList.toggle('on', x[0] === v); x[1].setAttribute('aria-checked', x[0] === v ? 'true' : 'false'); });
    if (fire && wrap.onpick) wrap.onpick(v);
  }
  set(value, false);
  wrap.set = set;
  return wrap;
}

function rolePicker(roles, max, placeholder, onChange, initial) {
  let picked = (initial || []).map(r => ({ id: r.id, name: r.name }));
  const chips = el('div', { class: 'chips' });
  const sel = select([], placeholder);
  const box = el('div', { class: 'picker' }, [chips, sel]);
  function draw() {
    chips.replaceChildren();
    picked.forEach(r => chips.appendChild(chip('@' + r.name, () => { picked = picked.filter(x => x.id !== r.id); draw(); if (onChange) onChange(); })));
    if (!picked.length) chips.appendChild(el('span', { class: 'chip-none', text: 'None' }));
    sel.replaceChildren(el('option', { value: '', text: picked.length >= max ? 'Up to ' + max + ' roles' : placeholder }));
    sel.disabled = picked.length >= max;
    roles.filter(r => !picked.some(x => x.id === r.id)).forEach(r => sel.appendChild(el('option', { value: r.id, text: r.name })));
  }
  sel.addEventListener('change', () => {
    const r = roles.find(x => x.id === sel.value);
    if (r && picked.length < max) { picked.push({ id: r.id, name: r.name }); draw(); if (onChange) onChange(); }
  });
  draw();
  box.get = () => picked.map(r => r.id);
  box.names = () => picked.map(r => r.name);
  return box;
}

function plural(n, one, many) { return n + ' ' + (n === 1 ? one : (many || one + 's')); }

function requirementText(g) {
  const out = [];
  const names = list => list.map(r => '@' + (r.name || r)).join(', ');
  if (g.req_roles && g.req_roles.length) out.push((g.req_roles.length === 1 ? 'Needs ' : 'Needs all of ') + names(g.req_roles));
  if (g.block_roles && g.block_roles.length) out.push('No ' + names(g.block_roles));
  if (g.min_account_days) out.push('Account ' + plural(g.min_account_days, 'day') + '+ old');
  if (g.min_server_days) out.push('In the server ' + plural(g.min_server_days, 'day') + '+');
  if (g.min_messages) out.push(plural(g.min_messages, 'message') + ' in ' + plural(g.message_days || 7, 'day'));
  return out;
}

const GW_STATUS = {
  running: ['Running', 'run'],
  paused: ['Paused', 'pause'],
  scheduled: ['Scheduled', 'sched'],
  ended: ['Ended', 'end']
};

function buildGiveaways(main, guild, data) {
  const L = data.limits;
  const full = data.active >= L.max_active;
  const roles = data.roles.filter(r => !r.managed);

  const meter = el('div', { class: 'meter-card' }, [
    el('div', { class: 'meter-top' }, [
      el('span', {}, [el('b', { text: String(data.active) }), ' of ' + L.max_active + ' active']),
      el('span', { class: 'hint', text: 'Running, paused and scheduled giveaways all count.' })
    ]),
    el('div', { class: 'meter' }, [el('i', { style: 'width:' + Math.min(100, Math.round(data.active / L.max_active * 100)) + '%' })])
  ]);
  main.appendChild(meter);

  const prize = textInput('', { maxlength: String(L.max_prize), placeholder: 'For example: Discord Nitro', 'aria-label': 'Prize' });
  const chan = select(chanOptions(data.channels), 'Pick a channel...');
  const dur = textInput('1d', { maxlength: '30', placeholder: '1h, 2d, 1h30m', 'aria-label': 'Length' });
  const winners = numInput(1, 1, L.max_winners, 'Winners');
  const ping = select(roles, 'Do not ping anyone');
  const when = segmented([['now', 'Start now'], ['later', 'Schedule for later']], 'now', 'When to start');
  const startAt = el('input', { class: 'search', type: 'datetime-local', 'aria-label': 'Start time' });
  startAt.min = localInput(new Date(Date.now() + 2 * 60000));
  startAt.max = localInput(new Date(Date.now() + L.max_schedule_days * 86400000));
  startAt.value = localInput(new Date(Date.now() + 3600000));
  const startField = field('Start time (your time zone)', startAt);
  startField.hidden = true;

  const req = rolePicker(roles, L.max_roles, 'Add a required role...', refresh);
  const block = rolePicker(roles, L.max_roles, 'Add a blocked role...', refresh);
  const acc = numInput(0, 0, L.max_account_days, 'Minimum account age in days');
  const srv = numInput(0, 0, L.max_server_days, 'Minimum days in the server');
  const msgs = numInput(0, 0, L.max_messages, 'Minimum messages');
  const mdays = numInput(7, 1, L.max_message_days, 'Count messages over this many days');

  const go = el('button', { class: 'btn btn-primary', type: 'button', text: '🎉 Start giveaway' });
  const msg = status();
  if (full) { go.disabled = true; msg.set('This server already has ' + L.max_active + ' active giveaways. End or cancel one to start another.', 'bad'); }

  const preview = el('div', { class: 'preview-box', 'aria-live': 'polite' });
  function current() {
    return {
      prize: prize.value.trim(), winners: wholeOf(winners, 1),
      req_roles: req.names(), block_roles: block.names(),
      min_account_days: wholeOf(acc, 0), min_server_days: wholeOf(srv, 0),
      min_messages: wholeOf(msgs, 0), message_days: wholeOf(mdays, 7)
    };
  }
  function refresh() {
    const c = current();
    const pingRole = roles.find(r => r.id === ping.value);
    const reqs = requirementText(c);
    const lines = [
      el('b', { text: '🎉 Giveaway!' }),
      el('p', {}, [el('strong', { text: 'Prize: ' }), c.prize || 'Your prize']),
      el('p', {}, [el('strong', { text: 'Winners: ' }), String(c.winners)]),
      el('p', {}, [el('strong', { text: when.value === 'later' ? 'Starts: ' : 'Ends: ' }), when.value === 'later' ? (startAt.value ? new Date(startAt.value).toLocaleString() : 'Pick a time') : 'in ' + (dur.value.trim() || '?')])
    ];
    if (reqs.length) {
      lines.push(el('p', { class: 'pv-sub', text: 'To enter, you need to:' }));
      lines.push(el('ul', {}, reqs.map(r => el('li', { text: r }))));
    }
    lines.push(el('p', { class: 'pv-foot', text: 'React with 🎉 to enter. Remove your reaction to leave.' }));
    preview.replaceChildren(
      el('p', { class: 'preview-label', text: 'Preview' }),
      pingRole ? el('p', { class: 'pv-ping', text: '@' + pingRole.name }) : el('span'),
      el('div', { class: 'pv-embed' }, lines),
      el('div', { class: 'pv-reacts' }, [el('span', { class: 'star-count', text: '🎉 1' })])
    );
  }
  [prize, dur, winners, acc, srv, msgs, mdays, startAt].forEach(i => i.addEventListener('input', refresh));
  ping.addEventListener('change', refresh);
  when.onpick = v => {
    startField.hidden = v !== 'later';
    go.textContent = v === 'later' ? '🗓️ Schedule giveaway' : '🎉 Start giveaway';
    refresh();
  };
  refresh();

  go.addEventListener('click', async () => {
    if (!prize.value.trim()) return msg.set('Give the prize a name first.', 'bad');
    if (!chan.value) return msg.set('Pick a channel first.', 'bad');
    let start = null;
    if (when.value === 'later') {
      if (!startAt.value) return msg.set('Pick a start time.', 'bad');
      start = Math.floor(new Date(startAt.value).getTime() / 1000);
      if (!isFinite(start)) return msg.set('That start time does not look right.', 'bad');
    }
    const overlap = req.get().filter(id => block.get().indexOf(id) >= 0);
    if (overlap.length) return msg.set('A role cannot be both required and blocked.', 'bad');
    const out = await run(go, msg, () => send('POST', guildPath(guild.id, '/giveaways'), {
      prize: prize.value, channel: chan.value, duration: dur.value, winners: wholeOf(winners, 0),
      ping_role: ping.value || null, start_at: start,
      req_roles: req.get(), block_roles: block.get(),
      min_account_days: wholeOf(acc, 0), min_server_days: wholeOf(srv, 0),
      min_messages: wholeOf(msgs, 0), message_days: wholeOf(mdays, 7)
    }), start ? 'Scheduled. Nexus will post it at that time.' : 'Giveaway started.');
    if (out) setTimeout(() => main.reload(), 900);
  });

  const who = el('details', { class: 'fold' }, [
    el('summary', {}, [el('span', { text: 'Who can join' }), el('small', { text: 'Optional. Members who do not qualify have their 🎉 removed and get a short note telling them why.' })]),
    el('div', { class: 'fold-body' }, [
      el('div', { class: 'dash-grid' }, [
        field('Required roles (they need all of them)', req),
        field('Blocked roles (any of them stops entry)', block)
      ]),
      el('div', { class: 'dash-grid four' }, [
        field('Account age, at least (days)', acc),
        field('Time in this server, at least (days)', srv),
        field('Messages sent, at least', msgs),
        field('Counted over the last (days)', mdays)
      ]),
      el('p', { class: 'hint small', text: 'Messages are counted from Nexus stats, which keep up to ' + L.max_message_days + ' days. 0 means no limit.' })
    ])
  ]);

  main.appendChild(section('a-gw-new', 'New giveaway', 'Members enter by reacting with 🎉 and leave by removing it. Winners are picked at random from people who still qualify when it ends. Up to ' + L.max_days + ' days long.', [
    el('div', { class: 'split' }, [
      el('div', { class: 'form-col' }, [
        el('div', { class: 'dash-grid' }, [field('Prize', prize), field('Channel', chan), field('Length', dur), field('Winners (1 to ' + L.max_winners + ')', winners)]),
        el('div', { class: 'dash-grid' }, [field('Ping a role when it starts', ping), el('div', { class: 'dash-field' }, [el('span', { class: 'field-label', text: 'When' }), when])]),
        startField,
        who,
        el('div', { class: 'form-actions' }, [go]), msg
      ]),
      preview
    ])
  ]));

  const listPanel = section('a-gw-list', 'All giveaways', 'Pause a running giveaway to stop new entries and freeze its timer. Ended giveaways can be rerolled to pick new winners.');
  const counts = { active: 0, scheduled: 0, ended: 0, all: data.giveaways.length };
  data.giveaways.forEach(g => { if (g.status === 'running' || g.status === 'paused') counts.active++; else if (g.status === 'scheduled') counts.scheduled++; else counts.ended++; });
  const filter = segmented([
    ['active', 'Active (' + counts.active + ')'], ['scheduled', 'Scheduled (' + counts.scheduled + ')'],
    ['ended', 'Ended (' + counts.ended + ')'], ['all', 'All']
  ], counts.active ? 'active' : (counts.scheduled ? 'scheduled' : 'all'), 'Filter giveaways');
  const list = el('div', { class: 'gw-list' });
  function drawList() {
    list.replaceChildren();
    const f = filter.value;
    const shown = data.giveaways.filter(g => f === 'all' || (f === 'active' ? (g.status === 'running' || g.status === 'paused') : g.status === f));
    if (!shown.length) list.appendChild(el('div', { class: 'empty-card', text: f === 'all' ? 'No giveaways yet. Start one above.' : 'Nothing here.' }));
    shown.forEach((g, i) => list.appendChild(giveawayCard(main, guild, g, i)));
  }
  filter.onpick = drawList;
  drawList();
  listPanel.append(filter, list);
  main.appendChild(listPanel);
}

function giveawayCard(main, guild, g, i) {
  const st = GW_STATUS[g.status] || [g.status, 'end'];
  let when;
  if (g.status === 'running') when = 'Ends ' + fmtIn(g.ends) + ' · ' + fmtWhen(g.ends);
  else if (g.status === 'paused') when = 'Paused with ' + fmtLeft(g.paused_left) + ' left';
  else if (g.status === 'scheduled') when = 'Starts ' + fmtWhen(g.start_at) + ' · runs ' + fmtLeft(g.duration);
  else when = 'Ended ' + fmtDay(g.ends || g.created);
  const msg = status();
  const actions = el('div', { class: 'gw-actions' });
  if (g.link) actions.appendChild(discordLink(g.link));
  function action(label, path, cls, ask, ok) {
    const b = smallBtn(label, cls);
    b.addEventListener('click', async () => {
      if (ask && !confirm(ask)) return;
      const out = await run(b, msg, () => send('POST', guildPath(guild.id, '/giveaways/' + g.id + '/' + path)), ok);
      if (out) setTimeout(() => main.reload(), 700);
    });
    actions.appendChild(b);
  }
  if (g.status === 'running') action('Pause', 'pause', '', null, 'Paused. New entries are closed.');
  if (g.status === 'paused') action('Resume', 'resume', 'go', null, 'Resumed. The timer is running again.');
  if (g.status === 'running' || g.status === 'paused') action('End now', 'end', 'danger', 'End "' + g.prize + '" now and pick the winners?', 'Ended. Winners were announced in Discord.');
  if (g.status === 'ended') action('Reroll', 'reroll', '', 'Pick new winners for "' + g.prize + '"?', 'Rerolled. New winners were announced in Discord.');
  if (g.status === 'scheduled') action('Cancel', 'cancel', 'danger', 'Cancel "' + g.prize + '"? It has not been posted yet.', 'Cancelled.');

  const facts = [plural(g.winners, 'winner'), '#' + g.channel, 'Hosted by ' + g.host];
  if (g.ping_role) facts.push('Pings @' + g.ping_role.name);
  const reqs = requirementText(g);
  const kids = [
    el('div', { class: 'gw-head' }, [
      el('span', { class: 'gw-ico', 'aria-hidden': 'true', text: '🎁' }),
      el('div', { class: 'gw-title' }, [el('b', { text: g.prize }), el('small', { text: when })]),
      el('span', { class: 'pill ' + st[1], text: st[0] })
    ]),
    el('p', { class: 'gw-facts', text: facts.join(' · ') })
  ];
  if (reqs.length) kids.push(el('div', { class: 'chips' }, reqs.map(r => el('span', { class: 'gtag', text: r }))));
  if (g.status === 'ended') kids.push(el('p', { class: 'gw-win', text: g.winner_names.length ? '🏆 ' + g.winner_names.join(', ') : 'No winners' }));
  kids.push(actions, msg);
  return el('div', { class: 'gw-card', style: '--i:' + i }, kids);
}

const PAGE_TINT = 'blurple';
const POLL_COLORS = ['#5865F2', '#57F287', '#FEE75C', '#EB459E', '#ED4245', '#4FC3E0', '#F0B232', '#9B59B6', '#1ABC9C', '#E67E22', '#95A5A6', '#3498DB', '#2ECC71', '#E91E63', '#F1C40F', '#00BCD4', '#8BC34A', '#FF7043', '#7E57C2', '#BDBDBD'];

function ringMeter(pct, unit) {
  const r = 26;
  const c = 2 * Math.PI * r;
  const off = c * (1 - Math.max(0, Math.min(100, pct)) / 100);
  const box = el('span', { class: 'ring', 'aria-hidden': 'true' });
  box.innerHTML = '<svg viewBox="0 0 64 64"><circle class="ring-bg" cx="32" cy="32" r="26"/><circle class="ring-fg" cx="32" cy="32" r="26" stroke-dasharray="' + c.toFixed(1) + '" stroke-dashoffset="' + off.toFixed(1) + '"/></svg>';
  box.appendChild(el('b', {}, [String(pct), el('small', { text: unit === undefined ? '%' : unit })]));
  return box;
}

function deltaTag(now, before) {
  if (!now && !before) return null;
  if (!before) return el('span', { class: 'delta new', text: 'new' });
  const pct = Math.round((now - before) / before * 100);
  if (!pct) return el('span', { class: 'delta', text: 'same' });
  return el('span', { class: 'delta ' + (pct > 0 ? 'up' : 'down'), text: (pct > 0 ? '↑ ' : '↓ ') + Math.abs(pct) + '%' });
}

function ovTile(label, value, color, foot) {
  const num = el('b', { class: 'ov-tile-num', text: String(value) });
  if (typeof value === 'number' && isFinite(value) && typeof animateNumber === 'function') {
    num.textContent = '0';
    requestAnimationFrame(() => animateNumber(num, value));
  }
  const kids = [el('span', { class: 'ov-tile-label' }, [el('i', { class: 'dot', style: 'background:' + color }), label]), num];
  if (foot) kids.push(el('span', { class: 'ov-tile-foot' }, foot));
  return el('div', { class: 'ov-tile' }, kids);
}

function buildOverview(main, guild, d) {
  const done = SETUP_AREAS.filter(k => d.areas[k]);
  const todo = SETUP_AREAS.filter(k => !d.areas[k]);
  const pct = Math.round(done.length / SETUP_AREAS.length * 100);
  const chips = el('div', { class: 'setup-chips' }, todo.map(k => {
    const b = el('button', { class: 'setup-chip', type: 'button' }, [el('span', { text: ADMIN_PAGES[k].title }), dIcon('right')]);
    b.addEventListener('click', () => main.go(k));
    return b;
  }));
  main.appendChild(el('section', { class: 'dash-panel setup-card' }, [
    ringMeter(pct),
    el('div', { class: 'setup-text' }, [
      el('h3', { text: done.length + ' of ' + SETUP_AREAS.length + ' areas set up' }),
      el('p', { class: 'hint', text: todo.length ? 'Still to set up' : 'Everything is set up. Nice work.' }),
      todo.length ? chips : el('span')
    ])
  ]));

  const c = d.counts;
  const extra = {
    moderation: plural(c.cases, 'case') + ' on record',
    tickets: c.ticket_categories ? plural(c.tickets_open, 'open ticket') : null,
    giveaways: c.giveaways_active ? c.giveaways_active + ' active' : null,
    polls: c.polls_active ? c.polls_active + ' running' : null,
    logging: c.log_channels ? plural(c.log_channels, 'log type') + ' on' : null
  };
  const grid = el('div', { class: 'feat-grid' });
  Object.keys(ADMIN_PAGES).filter(k => k !== 'overview').forEach((k, i) => {
    const p = ADMIN_PAGES[k];
    const area = SETUP_AREAS.indexOf(k) >= 0;
    const top = [dIcon(p.icon, 'feat-ico'), el('b', { text: p.title })];
    if (area) top.push(el('span', { class: 'gtag ' + (d.areas[k] ? 'ok' : 'off'), text: d.areas[k] ? 'On' : 'Not set up' }));
    const kids = [el('span', { class: 'feat-top' }, top), el('span', { class: 'feat-desc', text: p.lead || '' })];
    if (extra[k]) kids.push(el('span', { class: 'feat-extra', text: extra[k] }));
    const card = el('button', { class: 'feat-card tint-' + PAGE_TINT, type: 'button', style: '--i:' + i }, kids);
    card.addEventListener('click', () => main.go(k));
    grid.appendChild(card);
  });
  main.appendChild(grid);

  const s = d.server;
  main.appendChild(el('h2', { class: 'list-head ov-head', text: 'Your server' }));
  main.appendChild(el('div', { class: 'ov-tiles six' }, [
    ovTile('Members', s.members, '#8fd3ea'), ovTile('Channels', s.channels, '#8fe0aa'), ovTile('Roles', s.roles, '#c9a7f5'),
    ovTile('Emojis', s.emojis, '#f5c76a'), ovTile('Boosts', s.boosts, '#f0a8e0'), ovTile('Boost level', s.boost_level, '#f3a3a4')
  ]));
  main.appendChild(el('p', { class: 'hint small ov-sub', text: [plural(s.text_channels, 'text channel'), plural(s.voice_channels, 'voice channel'), plural(s.categories, 'category', 'categories'), 'created ' + fmtDay(s.created)].join(' · ') }));

  const a = d.activity;
  const vs = (now, before) => { const t = deltaTag(now, before); return t ? [t, el('span', { text: 'vs the week before' })] : null; };
  main.appendChild(el('h2', { class: 'list-head ov-head', text: 'Last 7 days' }));
  main.appendChild(el('div', { class: 'ov-tiles four' }, [
    ovTile('Messages', a.messages_7d, '#b8bdf8', vs(a.messages_7d, a.messages_before)),
    ovTile('Voice time', fmtMinutes(a.voice_minutes_7d), '#8fd3ea', vs(a.voice_minutes_7d, a.voice_minutes_before)),
    ovTile('Members who chatted', a.active_members, '#8fe0aa'),
    ovTile('Active channels', a.active_channels, '#c9a7f5')
  ]));
  main.appendChild(el('p', { class: 'hint small ov-sub', text: 'Nexus counts messages and voice time, never what people say. Activity is deleted automatically after 90 days, or after a year with Plus or Pro.' }));
}

function emojiBit(text, emojis) {
  if (!text) return null;
  const custom = /^<a?:(\w+):(\d+)>$/.exec(text);
  const named = /^:(\w+):$/.exec(text);
  if (custom || named) {
    const found = (emojis || []).find(e => (custom ? e.text === text : e.name === named[1]));
    const url = found ? safeIcon(found.url) : null;
    const name = ':' + (custom ? custom[1] : named[1]) + ':';
    return url ? el('img', { class: 'emo', src: url, alt: name, title: name }) : el('span', { text: name });
  }
  return el('span', { text: text });
}

function optionNodes(o, i, emojis) {
  const bit = emojiBit((o.emoji || '').trim(), emojis);
  const label = (o.text || '').trim() || 'Option ' + (i + 1);
  return bit ? [bit, ' ' + label] : [label];
}

function hostOf(url) {
  try { return new URL(url).hostname; } catch (e) { return 'a link'; }
}

function pollOptionsEditor(L, initial, onChange) {
  const rows = (initial || []).map(o => ({ id: o.id || null, text: o.text || '', emoji: o.emoji || '' }));
  while (rows.length < L.min_options) rows.push({ id: null, text: '', emoji: '' });
  const list = el('div', { class: 'poll-opts' });
  const add = smallBtn('+ Add option');
  function draw(focusLast) {
    list.replaceChildren();
    let last = null;
    rows.forEach((r, i) => {
      const emoji = textInput(r.emoji, { class: 'search poll-emoji', maxlength: '64', placeholder: '🙂', list: 'poll-emoji-list', 'aria-label': 'Emoji for option ' + (i + 1) });
      const text = textInput(r.text, { maxlength: String(L.max_option), placeholder: 'Option ' + (i + 1), 'aria-label': 'Option ' + (i + 1) });
      emoji.addEventListener('input', () => { r.emoji = emoji.value; onChange(); });
      text.addEventListener('input', () => { r.text = text.value; onChange(); });
      text.addEventListener('keydown', e => {
        if (e.key === 'Enter' && i === rows.length - 1 && rows.length < L.max_options && text.value.trim()) { e.preventDefault(); add.click(); }
      });
      const del = el('button', { class: 'poll-x', type: 'button', 'aria-label': 'Remove option ' + (i + 1), title: 'Remove', text: '×' });
      del.disabled = rows.length <= L.min_options;
      del.addEventListener('click', () => { rows.splice(i, 1); draw(); onChange(); });
      list.appendChild(el('div', { class: 'poll-opt' + (focusLast && i === rows.length - 1 ? ' fresh' : '') }, [el('span', { class: 'poll-opt-num', text: String(i + 1) }), emoji, text, del]));
      last = text;
    });
    if (focusLast && last) last.focus();
    add.disabled = rows.length >= L.max_options;
    add.textContent = rows.length >= L.max_options ? 'Up to ' + L.max_options + ' options' : '+ Add option';
  }
  add.addEventListener('click', () => {
    if (rows.length >= L.max_options) return;
    rows.push({ id: null, text: '', emoji: '' });
    draw(true);
    onChange();
  });
  draw();
  const box = el('div', { class: 'poll-opts-box' }, [list, add]);
  box.get = () => rows.map(r => {
    const o = { text: r.text.trim(), emoji: r.emoji.trim() };
    if (r.id) o.id = r.id;
    return o;
  });
  return box;
}

function weightEditor(roles, L, onChange) {
  const rows = [];
  const list = el('div', { class: 'poll-weights' });
  const add = smallBtn('+ Add a role');
  function draw() {
    list.replaceChildren();
    if (!rows.length) list.appendChild(el('span', { class: 'chip-none', text: 'Everyone counts as 1 vote.' }));
    rows.forEach((r, i) => {
      const sel = select(roles, 'Pick a role...');
      sel.value = r.role || '';
      sel.addEventListener('change', () => { r.role = sel.value; onChange(); });
      const num = numInput(r.weight, L.min_weight, L.max_weight, 'Votes this role counts as');
      num.addEventListener('input', () => { r.weight = wholeOf(num, L.min_weight); onChange(); });
      const del = el('button', { class: 'poll-x', type: 'button', 'aria-label': 'Remove this role', title: 'Remove', text: '×' });
      del.addEventListener('click', () => { rows.splice(i, 1); draw(); onChange(); });
      list.appendChild(el('div', { class: 'poll-weight' }, [sel, el('span', { class: 'poll-weight-word', text: 'counts as' }), num, el('span', { class: 'poll-weight-word', text: 'votes' }), del]));
    });
    add.disabled = rows.length >= L.max_weights;
  }
  add.addEventListener('click', () => { if (rows.length < L.max_weights) { rows.push({ role: '', weight: L.min_weight }); draw(); onChange(); } });
  draw();
  const box = el('div', { class: 'poll-weights-box' }, [list, add]);
  box.get = () => rows.filter(r => r.role).map(r => ({ role: r.role, weight: r.weight }));
  box.names = () => rows.filter(r => r.role).map(r => {
    const role = roles.find(x => x.id === r.role);
    return { name: role ? role.name : 'a role', weight: r.weight };
  });
  return box;
}

function flagRow(t, text) {
  return el('div', { class: 'poll-flag' }, [t, el('small', { text: text })]);
}

function endPicker(L, start) {
  const mode = segmented(start ? [['keep', 'Keep it'], ['length', 'New length'], ['at', 'New end time']] : [['length', 'After a length'], ['at', 'At a set time']], start ? 'keep' : 'length', 'When it ends');
  const dur = textInput('1d', { maxlength: '30', placeholder: '30m, 2h, 3d, 2w', 'aria-label': 'Length' });
  const at = el('input', { class: 'search', type: 'datetime-local', 'aria-label': 'End time' });
  at.min = localInput(new Date(Date.now() + 2 * 60000));
  at.max = localInput(new Date(Date.now() + L.max_days * 86400000));
  at.value = localInput(new Date(start ? start * 1000 : Date.now() + 86400000));
  const durField = field(start ? 'New length, counted from now' : 'Length (up to ' + L.max_days + ' days)', dur);
  const atField = field('Ends at (your time zone)', at);
  function sync() { durField.hidden = mode.value !== 'length'; atField.hidden = mode.value !== 'at'; }
  sync();
  const box = el('div', { class: 'dash-grid' }, [el('div', { class: 'dash-field' }, [el('span', { class: 'field-label', text: start ? 'End time' : 'When it ends' }), mode]), durField, atField]);
  box.onedit = null;
  box.useLength = () => { if (mode.value === 'at') { mode.set('length', false); sync(); if (box.onedit) box.onedit(); } };
  box.isAt = () => mode.value === 'at';
  mode.onpick = () => { sync(); if (box.onpickmode) box.onpickmode(mode.value); if (box.onedit) box.onedit(); };
  [dur, at].forEach(i => i.addEventListener('input', () => { if (box.onedit) box.onedit(); }));
  box.text = () => {
    if (mode.value === 'keep') return fmtWhen(start);
    if (mode.value === 'at') { const t = new Date(at.value); return isNaN(t) ? 'Pick a time' : t.toLocaleString(); }
    return 'in ' + (dur.value.trim() || '?');
  };
  box.apply = body => {
    if (mode.value === 'length') { body.duration = dur.value; return null; }
    if (mode.value === 'at') {
      const t = Math.floor(new Date(at.value).getTime() / 1000);
      if (!isFinite(t)) return 'Pick an end time.';
      body.end_at = t;
    }
    return null;
  };
  return box;
}

function pollBars(p, emojis) {
  const wrap = el('div', { class: 'poll-results' });
  p.options.forEach((o, i) => {
    const win = p.winners.indexOf(o.id) >= 0;
    const share = Math.max(0, Math.min(100, Number(o.share) || 0));
    const num = share + '% · ' + plural(o.votes, 'vote') + (o.people !== o.votes ? ' from ' + plural(o.people, 'person', 'people') : '');
    wrap.appendChild(el('div', { class: 'poll-row' + (win ? ' win' : '') }, [
      el('div', { class: 'poll-row-top' }, [
        el('span', { class: 'poll-row-name' }, (win ? ['🏆 '] : []).concat(optionNodes(o, i, emojis))),
        el('span', { class: 'poll-row-num', text: num })
      ]),
      el('div', { class: 'poll-track' }, [el('i', { style: 'width:' + share + '%;background:' + POLL_COLORS[i % POLL_COLORS.length] })])
    ]));
  });
  return wrap;
}

function voterList(v, emojis) {
  const box = el('div', { class: 'poll-voters' });
  v.options.forEach((o, i) => {
    const kids = [el('b', {}, optionNodes(o, i, emojis).concat([' (' + o.count + ')']))];
    if (o.names.length) kids.push(el('div', { class: 'chips' }, o.names.map(n => el('span', { class: 'gtag', text: n }))));
    else kids.push(el('p', { class: 'hint small', text: 'Nobody picked this.' }));
    if (o.count > o.names.length) kids.push(el('p', { class: 'hint small', text: 'And ' + (o.count - o.names.length) + ' more.' }));
    box.appendChild(el('div', { class: 'poll-voter-group' }, kids));
  });
  return box;
}

function pollEmbedPreview(c, emojis) {
  const lines = [el('b', { text: c.question || 'Your question' })];
  if (c.description) lines.push(el('p', { class: 'tk-pre', text: c.description }));
  lines.push(el('p', { class: 'pv-meta' }, [el('strong', { text: 'Ends ' }), c.ends]));
  lines.push(el('p', { class: 'pv-meta', text: 'Nobody has voted yet.' + (c.hidden ? ' Results show when the poll ends.' : '') }));
  c.options.forEach((o, i) => {
    const kids = [el('strong', {}, optionNodes(o, i, emojis))];
    if (!c.hidden) kids.push(el('span', { class: 'pv-bar', text: '░░░░░░░░░░░░ 0% · 0 votes' }));
    lines.push(el('div', { class: 'pv-field' }, kids));
  });
  if (c.reqs.length) { lines.push(el('p', { class: 'pv-sub', text: 'Who can vote' })); lines.push(el('ul', {}, c.reqs.map(r => el('li', { text: r })))); }
  if (c.weights.length) { lines.push(el('p', { class: 'pv-sub', text: 'Vote weight' })); lines.push(el('ul', {}, c.weights.map(w => el('li', { text: '@' + w.name + ' counts as ' + plural(w.weight, 'vote') })))); }
  if (safeLink(c.image)) lines.push(el('div', { class: 'pv-imgph', text: 'Image from ' + hostOf(c.image) }));
  const foot = ['Poll by you'];
  if (c.anonymous) foot.push('Anonymous');
  foot.push(c.locked ? 'Votes are final' : 'You can change your vote');
  lines.push(el('p', { class: 'pv-foot', text: foot.join(' · ') }));
  const btns = c.options.map((o, i) => el('span', { class: 'pv-btn grey' }, optionNodes(o, i, emojis)));
  btns.push(el('span', { class: 'pv-btn', text: '🗳️ My vote' }));
  if (!c.anonymous) btns.push(el('span', { class: 'pv-btn grey', text: '👥 Voters' }));
  return [el('div', { class: 'pv-embed', style: 'border-left-color:' + safeColor(c.color) }, lines), el('div', { class: 'pv-btns' }, btns)];
}

function buildPolls(main, guild, data) {
  const L = data.limits;
  const full = data.active >= L.max_active;
  const pingRoles = data.roles.filter(r => !r.managed);
  const roles = data.roles;
  main.appendChild(el('datalist', { id: 'poll-emoji-list' }, data.emojis.map(e => el('option', { value: ':' + e.name + ':' }))));

  main.appendChild(el('div', { class: 'meter-card' }, [
    el('div', { class: 'meter-top' }, [
      el('span', {}, [el('b', { text: String(data.active) }), ' of ' + L.max_active + ' running']),
      el('span', { class: 'hint', text: 'Ended polls do not count. They are kept for ' + L.keep_days + ' days.' })
    ]),
    el('div', { class: 'meter' }, [el('i', { style: 'width:' + Math.min(100, Math.round(data.active / L.max_active * 100)) + '%' })])
  ]));

  const question = textInput('', { maxlength: String(L.max_question), placeholder: 'For example: What should we play on game night?', 'aria-label': 'Question' });
  const desc = el('textarea', { class: 'search', rows: '3', maxlength: String(L.max_description), placeholder: 'Optional. Add details, rules or links.', 'aria-label': 'Description' });
  const descCount = el('span', { class: 'count-hint', text: '0 / ' + L.max_description });
  const options = pollOptionsEditor(L, [], refresh);
  const chan = select(chanOptions(data.channels), 'Pick a channel...');
  const ping = select(pingRoles, 'Do not ping anyone');
  const color = el('input', { class: 'tk-color', type: 'color', 'aria-label': 'Embed color' });
  color.value = '#5865f2';
  const image = textInput('', { maxlength: String(L.max_image), placeholder: 'https://...', inputmode: 'url', 'aria-label': 'Image link' });
  const ends = endPicker(L, null);
  const schedules = data.schedules || [];
  const repeatFull = schedules.length >= (L.max_schedules || 5);
  const repeat = segmented([['0', 'Once'], ['1', 'Every day'], ['7', 'Every week'], ['14', 'Every 2 weeks'], ['30', 'Every 30 days']], '0', 'Repeat');
  const repeatHint = el('p', { class: 'hint small', text: repeatFull
    ? 'This server already has ' + schedules.length + ' repeating polls, the most it can have. Stop one to repeat another.'
    : 'Nexus posts a fresh copy on a schedule, with new votes each time. Each one has to end before the next one is posted.' });
  repeat.onpick = v => {
    if (v !== '0' && repeatFull) { repeat.set('0', false); msg.set('Stop one of your repeating polls first.', 'bad'); return; }
    if (v !== '0') ends.useLength();
    refresh();
  };
  ends.onpickmode = m => { if (m === 'at' && repeat.value !== '0') { repeat.set('0', false); msg.set('Repeating polls end after a length, so this one will post once.', ''); refresh(); } };
  const chart = segmented([['bar', 'Bar chart'], ['pie', 'Pie chart'], ['none', 'No chart']], 'bar', 'Chart when it ends');
  const anon = toggle('Anonymous voting', false);
  const hidden = toggle('Hide results until it ends', false);
  const locked = toggle('Votes are final', false);
  const req = rolePicker(roles, L.max_roles, 'Add a required role...', refresh);
  const block = rolePicker(roles, L.max_roles, 'Add a blocked role...', refresh);
  const acc = numInput(0, 0, L.max_account_days, 'Minimum account age in days');
  const srv = numInput(0, 0, L.max_server_days, 'Minimum days in the server');
  const weights = weightEditor(roles, L, refresh);
  const go = el('button', { class: 'btn btn-primary', type: 'button', text: '📊 Post poll' });
  const msg = status();
  if (full) { go.disabled = true; msg.set('This server already has ' + L.max_active + ' polls running. End one to post another.', 'bad'); }

  const preview = el('div', { class: 'preview-box', 'aria-live': 'polite' });
  function refresh() {
    descCount.textContent = desc.value.length + ' / ' + L.max_description;
    const pingRole = pingRoles.find(r => r.id === ping.value);
    const c = {
      question: question.value.trim(), description: desc.value.trim(), options: options.get(), ends: ends.text(),
      hidden: hidden.input.checked, anonymous: anon.input.checked, locked: locked.input.checked, color: color.value, image: image.value.trim(),
      reqs: requirementText({ req_roles: req.names(), block_roles: block.names(), min_account_days: wholeOf(acc, 0), min_server_days: wholeOf(srv, 0) }),
      weights: weights.names()
    };
    preview.replaceChildren.apply(preview, [el('p', { class: 'preview-label', text: 'Preview' }), pingRole ? el('p', { class: 'pv-ping', text: '@' + pingRole.name }) : el('span')].concat(pollEmbedPreview(c, data.emojis)));
  }
  [question, desc, image, acc, srv, color].forEach(i => i.addEventListener('input', refresh));
  [ping].forEach(i => i.addEventListener('change', refresh));
  [anon, hidden, locked].forEach(t => t.input.addEventListener('change', refresh));
  ends.onedit = refresh;
  refresh();

  go.addEventListener('click', async () => {
    const opts = options.get();
    if (!question.value.trim()) return msg.set('Write a question first.', 'bad');
    if (opts.some(o => !o.text)) return msg.set('Fill in every option, or remove the empty ones.', 'bad');
    if (!chan.value) return msg.set('Pick a channel first.', 'bad');
    if (req.get().some(id => block.get().indexOf(id) >= 0)) return msg.set('A role can not be both required and blocked.', 'bad');
    const w = weights.get();
    if (new Set(w.map(x => x.role)).size !== w.length) return msg.set('A role is in the weighted list twice.', 'bad');
    const body = {
      question: question.value, description: desc.value, options: opts, channel: chan.value, ping_role: ping.value || null,
      color: color.value, image: image.value, chart: chart.value, anonymous: anon.input.checked, hidden: hidden.input.checked,
      locked: locked.input.checked, req_roles: req.get(), block_roles: block.get(),
      min_account_days: wholeOf(acc, 0), min_server_days: wholeOf(srv, 0), weights: w
    };
    const bad = ends.apply(body);
    if (bad) return msg.set(bad, 'bad');
    const every = parseInt(repeat.value, 10) || 0;
    if (every) {
      body.repeat = every;
      const secs = durationSeconds(body.duration);
      if (secs && secs > every * 86400) return msg.set('A repeating poll has to end before the next one is posted. Make it shorter or repeat less often.', 'bad');
    }
    const out = await run(go, msg, () => send('POST', guildPath(guild.id, '/polls'), body), every ? 'Poll posted. It will repeat ' + REPEAT_TEXT[every] + '.' : 'Poll posted.');
    if (out && out.warning) msg.set('Poll posted, but it will not repeat: ' + out.warning, 'bad');
    if (out) setTimeout(() => main.go('polls', every ? 'a-poll-repeat' : 'a-poll-list'), out.warning ? 2600 : 900);
  });

  const who = el('details', { class: 'fold' }, [
    el('summary', {}, [el('span', { text: 'Who can vote' }), el('small', { text: 'Optional. Members who do not qualify get a short private note telling them why.' })]),
    el('div', { class: 'fold-body' }, [
      el('div', { class: 'dash-grid' }, [field('Required roles (they need all of them)', req), field('Blocked roles (any of them stops voting)', block)]),
      el('div', { class: 'dash-grid' }, [field('Account age, at least (days)', acc), field('Time in this server, at least (days)', srv)]),
      el('p', { class: 'hint small', text: '0 means no limit. These are checked every time someone votes.' })
    ])
  ]);
  const weigh = el('details', { class: 'fold' }, [
    el('summary', {}, [el('span', { text: 'Weighted votes' }), el('small', { text: 'Optional. Let some roles count as more than one vote, like boosters or staff.' })]),
    el('div', { class: 'fold-body' }, [
      weights,
      el('p', { class: 'hint small', text: 'If someone has more than one of these roles, the biggest number counts. Charts and percentages use the weighted totals.' })
    ])
  ]);

  main.appendChild(section('a-poll-new', 'New poll', 'Polls are made here, then Nexus posts them. Members vote with the buttons under the poll, and can check or take back their vote with My vote.', [
    el('div', { class: 'split poll-split' }, [
      el('div', { class: 'form-col' }, [
        field('Question', question),
        el('div', { class: 'dash-field' }, [el('label', { class: 'field-label', text: 'Description' }), desc, descCount]),
        el('div', { class: 'dash-field' }, [
          el('span', { class: 'field-label', text: 'Options (' + L.min_options + ' to ' + L.max_options + ')' }), options,
          el('p', { class: 'hint small', text: 'Emojis are optional. Use a normal emoji, or one of this server\'s emojis like :name:.' })
        ]),
        el('div', { class: 'dash-grid' }, [field('Channel', chan), field('Ping a role when it posts', ping)]),
        ends,
        el('div', { class: 'dash-field' }, [el('span', { class: 'field-label', text: 'Repeat' }), repeat, repeatHint]),
        el('div', { class: 'dash-grid' }, [
          el('div', { class: 'dash-field' }, [el('span', { class: 'field-label', text: 'Chart when it ends' }), chart]),
          field('Color', color), field('Image link (optional)', image)
        ]),
        el('div', { class: 'poll-flags' }, [
          flagRow(anon, 'Nobody can see who voted for what, not even admins.'),
          flagRow(hidden, 'Hides the numbers until the end, so people do not just pick whatever is winning.'),
          flagRow(locked, 'Once someone votes, they can not change or take back their vote.')
        ]),
        who, weigh,
        el('div', { class: 'form-actions' }, [go]), msg
      ]),
      preview
    ])
  ]));

  const repeatPanel = section('a-poll-repeat', 'Repeating polls', 'Polls Nexus posts again on a schedule. Pausing keeps the poll for later. If a repeat fails 3 times in a row, for example because the channel was deleted, it pauses itself.');
  const repeatList = el('div', { class: 'gw-list' });
  if (!schedules.length) repeatList.appendChild(el('div', { class: 'empty-card', text: 'No repeating polls. Pick a Repeat option above when you post one.' }));
  schedules.forEach((s, i) => repeatList.appendChild(scheduleCard(guild, s, i)));
  repeatPanel.appendChild(repeatList);
  main.appendChild(repeatPanel);

  const listPanel = section('a-poll-list', 'All polls', 'Running polls update as people vote. Results stay hidden here too when a poll hides them until the end.');
  const counts = { running: data.polls.filter(p => p.status === 'running').length };
  counts.ended = data.polls.length - counts.running;
  const filter = segmented([['running', 'Running (' + counts.running + ')'], ['ended', 'Ended (' + counts.ended + ')'], ['all', 'All']], counts.running ? 'running' : 'all', 'Filter polls');
  const reload = smallBtn('↻ Refresh');
  reload.addEventListener('click', () => main.go('polls', 'a-poll-list'));
  const list = el('div', { class: 'gw-list poll-list' });
  function drawList() {
    list.replaceChildren();
    const f = filter.value;
    const shown = data.polls.filter(p => f === 'all' || p.status === f);
    if (!shown.length) list.appendChild(el('div', { class: 'empty-card', text: f === 'all' ? 'No polls yet. Make one above.' : 'Nothing here.' }));
    shown.forEach((p, i) => list.appendChild(pollCard(main, guild, data, p, i)));
  }
  filter.onpick = drawList;
  drawList();
  listPanel.append(el('div', { class: 'poll-list-bar' }, [filter, reload]), list);
  main.appendChild(listPanel);
}

const REPEAT_TEXT = { 1: 'every day', 7: 'every week', 14: 'every 2 weeks', 30: 'every 30 days' };
const DURATION_UNITS = { s: 1, sec: 1, second: 1, seconds: 1, m: 60, min: 60, mins: 60, minute: 60, minutes: 60, h: 3600, hr: 3600, hrs: 3600, hour: 3600, hours: 3600, d: 86400, day: 86400, days: 86400, w: 604800, wk: 604800, week: 604800, weeks: 604800 };

function durationSeconds(text) {
  let total = 0;
  String(text || '').toLowerCase().replace(/(\d+)\s*([a-z]+)/g, (m, n, unit) => { total += (DURATION_UNITS[unit] || 0) * parseInt(n, 10); return m; });
  return total;
}

function scheduleCard(guild, s, i) {
  const msg = status();
  let paused = s.paused;
  const pill = el('span', { class: 'pill' });
  const when = el('small');
  const pause = smallBtn('');
  const stop = smallBtn('Stop repeating', 'danger');
  const error = el('p', { class: 'sched-err' });
  function draw() {
    pill.className = 'pill ' + (paused ? 'pause' : 'run');
    pill.textContent = paused ? 'Paused' : 'Repeating';
    when.textContent = paused ? 'Paused · repeats ' + s.every : 'Next one ' + fmtIn(s.next_run) + ' · ' + fmtWhen(s.next_run);
    pause.textContent = paused ? 'Resume' : 'Pause';
    error.hidden = !s.last_error;
    error.textContent = s.last_error ? 'The last repeat could not be posted: ' + s.last_error : '';
  }
  pause.addEventListener('click', async () => {
    const out = await run(pause, msg, () => send('PUT', guildPath(guild.id, '/polls/schedules/' + s.id), { paused: !paused }), paused ? 'Resumed.' : 'Paused.');
    if (out && out.schedule) { s = out.schedule; paused = s.paused; draw(); }
  });
  const card = el('div', { class: 'gw-card poll-card', style: '--i:' + i }, [
    el('div', { class: 'gw-head' }, [
      el('span', { class: 'gw-ico', 'aria-hidden': 'true', text: '🔁' }),
      el('div', { class: 'gw-title' }, [el('b', { text: s.question }), when]),
      pill
    ]),
    el('p', { class: 'gw-facts', text: ['#' + s.channel, 'Repeats ' + s.every, 'Posted ' + plural(s.runs, 'time'), 'Set up by ' + s.host].join(' · ') }),
    error,
    el('div', { class: 'gw-actions' }, [pause, stop]), msg
  ]);
  stop.addEventListener('click', async () => {
    if (!confirm('Stop repeating "' + s.question + '"? Polls that were already posted stay as they are.')) return;
    const out = await run(stop, msg, () => send('DELETE', guildPath(guild.id, '/polls/schedules/' + s.id)), 'Stopped.');
    if (out) { card.classList.add('row-out'); setTimeout(() => card.remove(), 350); }
  });
  draw();
  return card;
}

function pollCard(main, guild, data, p, i) {
  const running = p.status === 'running';
  const when = running ? 'Ends ' + fmtIn(p.ends) + ' · ' + fmtWhen(p.ends) : 'Ended ' + fmtWhen(p.ended || p.ends);
  const msg = status();
  const actions = el('div', { class: 'gw-actions' });
  const extra = el('div', { class: 'poll-extra' });
  let open = '';
  function show(kind, node) {
    if (open === kind) { extra.replaceChildren(); open = ''; return false; }
    open = kind;
    extra.replaceChildren(node);
    return true;
  }
  if (p.link) actions.appendChild(discordLink(p.link));
  if (running) {
    const edit = smallBtn('Edit');
    edit.addEventListener('click', () => show('edit', pollEditor(main, guild, data, p, () => { extra.replaceChildren(); open = ''; })));
    actions.appendChild(edit);
    const end = smallBtn('End now', 'danger');
    end.addEventListener('click', async () => {
      if (!confirm('End "' + p.question + '" now and post the results?')) return;
      const out = await run(end, msg, () => send('POST', guildPath(guild.id, '/polls/' + p.id + '/end')), 'Ended. The results were posted in Discord.');
      if (out) setTimeout(() => main.go('polls', 'a-poll-list'), 800);
    });
    actions.appendChild(end);
  }
  if (!p.anonymous && p.show_results && p.people) {
    const who = smallBtn('Voters');
    who.addEventListener('click', async () => {
      if (!show('who', el('p', { class: 'hint', text: 'Loading voters...' }))) return;
      try {
        const v = await dashFetch(guildPath(guild.id, '/polls/' + p.id + '/voters'));
        if (open === 'who') extra.replaceChildren(voterList(v, data.emojis));
      } catch (e) {
        if (e.loggedOut) return showLogin(e.message, true);
        extra.replaceChildren(el('div', { class: 'callout warn', text: e.message }));
      }
    });
    actions.appendChild(who);
  }
  const del = smallBtn('Delete', 'danger');
  actions.appendChild(del);

  const flags = [];
  if (p.anonymous) flags.push('Anonymous');
  if (p.hidden) flags.push('Results hidden until the end');
  if (p.locked) flags.push('Votes are final');
  if (p.chart !== 'none') flags.push(p.chart === 'pie' ? 'Pie chart' : 'Bar chart');
  const facts = ['#' + p.channel, 'By ' + p.host, plural(p.people, 'voter')];
  if (p.ping_role) facts.push('Pinged @' + p.ping_role.name);
  const rules = requirementText(p).concat(p.weights.map(w => '@' + w.name + ' counts as ' + plural(w.weight, 'vote')));
  const kids = [
    el('div', { class: 'gw-head' }, [
      el('span', { class: 'gw-ico', 'aria-hidden': 'true', text: '📊' }),
      el('div', { class: 'gw-title' }, [el('b', { text: p.question }), el('small', { text: when })]),
      el('span', { class: 'pill ' + (running ? 'run' : 'end'), text: running ? 'Running' : 'Ended' })
    ]),
    el('p', { class: 'gw-facts', text: facts.join(' · ') })
  ];
  if (flags.length || rules.length) kids.push(el('div', { class: 'chips' }, flags.map(f => el('span', { class: 'gtag', text: f })).concat(rules.map(r => el('span', { class: 'gtag ok', text: r })))));
  if (p.show_results) kids.push(pollBars(p, data.emojis));
  else kids.push(el('div', { class: 'poll-hidden', text: 'Results are hidden until the poll ends. ' + (p.people ? plural(p.people, 'person has', 'people have') + ' voted so far.' : 'Nobody has voted yet.') }));
  kids.push(actions, msg, extra);
  const card = el('div', { class: 'gw-card poll-card', style: '--i:' + i }, kids);
  del.addEventListener('click', async () => {
    if (!confirm('Delete "' + p.question + '"? This removes the poll from Discord along with all of its votes. It can not be undone.')) return;
    const out = await run(del, msg, () => send('DELETE', guildPath(guild.id, '/polls/' + p.id)), 'Deleted.');
    if (out) { card.classList.add('row-out'); setTimeout(() => card.remove(), 350); }
  });
  return card;
}

function pollEditor(main, guild, data, p, onClose) {
  const L = data.limits;
  const question = textInput(p.question, { maxlength: String(L.max_question), 'aria-label': 'Question' });
  const desc = el('textarea', { class: 'search', rows: '3', maxlength: String(L.max_description), 'aria-label': 'Description' });
  desc.value = p.description || '';
  const image = textInput(p.image || '', { maxlength: String(L.max_image), placeholder: 'https://...', inputmode: 'url', 'aria-label': 'Image link' });
  const color = el('input', { class: 'tk-color', type: 'color', 'aria-label': 'Embed color' });
  color.value = safeColor(p.color);
  const options = pollOptionsEditor(L, p.options, () => {});
  const chart = segmented([['bar', 'Bar chart'], ['pie', 'Pie chart'], ['none', 'No chart']], p.chart, 'Chart when it ends');
  const ends = endPicker(L, p.ends);
  const save = el('button', { class: 'btn btn-primary', type: 'button', text: 'Save changes' });
  const cancel = smallBtn('Cancel');
  const msg = status();
  cancel.addEventListener('click', onClose);
  save.addEventListener('click', async () => {
    const opts = options.get();
    if (!question.value.trim()) return msg.set('The question can not be empty.', 'bad');
    if (opts.some(o => !o.text)) return msg.set('Fill in every option, or remove the empty ones.', 'bad');
    const body = { question: question.value, description: desc.value, image: image.value, color: color.value, chart: chart.value, options: opts };
    const bad = ends.apply(body);
    if (bad) return msg.set(bad, 'bad');
    const out = await run(save, msg, () => send('PUT', guildPath(guild.id, '/polls/' + p.id), body), 'Saved. The poll in Discord was updated.');
    if (out) setTimeout(() => main.go('polls', 'a-poll-list'), 800);
  });
  return el('div', { class: 'poll-edit' }, [
    el('h4', { class: 'sub-head', text: 'Edit this poll' }),
    el('p', { class: 'hint small', text: 'Anonymous voting, hidden results, final votes, who can vote and vote weights stay as they were posted. Options that already have votes can be renamed but not removed.' }),
    field('Question', question),
    field('Description', desc),
    el('div', { class: 'dash-field' }, [el('span', { class: 'field-label', text: 'Options' }), options]),
    ends,
    el('div', { class: 'dash-grid' }, [
      el('div', { class: 'dash-field' }, [el('span', { class: 'field-label', text: 'Chart when it ends' }), chart]),
      field('Color', color), field('Image link (optional)', image)
    ]),
    el('div', { class: 'form-actions' }, [save, cancel]), msg
  ]);
}

const RX_MODES = {
  normal: ['Normal', 'Members can pick and unpick any of the roles.'],
  unique: ['One at a time', 'Picking a role takes the other roles from this menu away.'],
  verify: ['Give only', 'Members can get roles from the menu but can not take them off.'],
  drop: ['Remove only', 'Members can only take roles off with this menu.'],
  reversed: ['Reversed', 'Reacting takes the role away. Removing the reaction gives it back.'],
  limit: ['Limit', 'Members can only have a set number of roles from this menu.'],
  binding: ['Final pick', 'Members pick one role, once, and can not change it later.']
};
const RX_KINDS = { buttons: 'Buttons', dropdown: 'Dropdown', reactions: 'Reactions' };
const RX_KIND_ICONS = { buttons: '🔘', dropdown: '📋', reactions: '😀' };
const RX_TRIGGERS = [['any', 'Every message'], ['word', 'Certain words'], ['link', 'Links'], ['starts', 'Starts with'], ['member', 'Certain members']];
const RX_PICKS = [['one', 'One from my list'], ['some', 'A few from my list'], ['set', 'All of them'], ['server', 'A random server emoji']];
const RX_PICK_HINTS = {
  one: 'Nexus adds one emoji from your list, picked at random.',
  some: 'Nexus adds a few different emojis from your list, picked at random.',
  set: 'Nexus adds every emoji in your set, in order.',
  server: 'Nexus adds one random emoji from this server.'
};
const RX_FREQ = { sometimes: 'about 1 in 10 messages', often: 'about 1 in 4 messages', always: 'every message' };
const RX_POOLS = [['any', 'Normal emojis'], ['server', 'Server emojis'], ['mix', 'Both'], ['list', 'My own list']];
const RX_POOL_HINTS = {
  any: 'Any normal emoji, like 😂 or 🔥.',
  server: 'Only this server\'s own emojis.',
  mix: 'Normal emojis and this server\'s emojis.',
  list: 'Only the emojis you add below.'
};
const RX_STYLE_ICONS = { funny: '😂', wholesome: '🥰', chaotic: '🤪', hype: '🔥', sarcastic: '🙄', dramatic: '😱' };

function rxSplitEmojis(text) {
  const out = [];
  String(text || '').trim().split(/\s+/).filter(Boolean).forEach(p => {
    if (/[A-Za-z0-9:<>_]/.test(p) || typeof Intl === 'undefined' || !Intl.Segmenter) { out.push(p); return; }
    for (const s of new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(p)) out.push(s.segment);
  });
  return out;
}

function rxWords(text) { return String(text || '').split(',').map(s => s.trim()).filter(Boolean); }
function rxIds(text) { return String(text || '').split(/[\s,]+/).map(s => s.replace(/[<@!>]/g, '')).filter(s => /^\d{15,20}$/.test(s)); }

function rxEmoji(text, emojis) { return emojiBit(text, emojis) || el('span', { text: text || '' }); }

function rxOptionNodes(o, emojis) {
  const label = (o.label || '').trim() || '@' + (o.role_name || 'role');
  return o.emoji ? [rxEmoji(o.emoji, emojis), ' ' + label] : [label];
}

function rxButtonNodes(o, emojis) {
  const label = (o.label || '').trim() || (o.emoji ? '' : (o.role_name || 'Role'));
  if (!o.emoji) return [label];
  return label ? [rxEmoji(o.emoji, emojis), ' ' + label] : [rxEmoji(o.emoji, emojis)];
}

function rxMeter(count, max, noun, note) {
  return el('div', { class: 'meter-card' }, [
    el('div', { class: 'meter-top' }, [el('span', {}, [el('b', { text: String(count) }), ' of ' + max + ' ' + noun]), el('span', { class: 'hint', text: note })]),
    el('div', { class: 'meter' }, [el('i', { style: 'width:' + Math.min(100, Math.round(count / Math.max(1, max) * 100)) + '%' })])
  ]);
}

function rxEmojiPicker(initial, max, emojis) {
  const picked = (initial || []).slice();
  const chips = el('div', { class: 'chips' });
  const input = textInput('', { maxlength: '100', placeholder: '😂 or :name:', list: 'rx-emoji-list', 'aria-label': 'Add an emoji' });
  const add = smallBtn('Add');
  const count = el('span', { class: 'count-hint' });
  function draw() {
    chips.replaceChildren();
    picked.forEach((e, i) => {
      const x = el('button', { type: 'button', class: 'chip-x', 'aria-label': 'Remove ' + e, text: '×' });
      x.addEventListener('click', () => { picked.splice(i, 1); draw(); });
      chips.appendChild(el('span', { class: 'chip' }, [rxEmoji(e, emojis), x]));
    });
    if (!picked.length) chips.appendChild(el('span', { class: 'chip-none', text: 'No emojis yet' }));
    const full = picked.length >= max;
    input.disabled = full;
    add.disabled = full;
    count.textContent = picked.length + ' / ' + max;
    count.classList.toggle('bad', picked.length > max);
  }
  function push() {
    rxSplitEmojis(input.value).forEach(p => { if (picked.length < max && picked.indexOf(p) < 0) picked.push(p.slice(0, 100)); });
    input.value = '';
    draw();
  }
  add.addEventListener('click', push);
  input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); push(); } });
  draw();
  const box = el('div', { class: 'rx-emoji-box' }, [chips, el('div', { class: 'dash-row' }, [input, add, count])]);
  box.get = () => picked.slice();
  box.setMax = m => { max = m; draw(); };
  box.max = () => max;
  return box;
}

function rxStylePicker(styles, value) {
  const wrap = el('div', { class: 'rx-styles', role: 'radiogroup', 'aria-label': 'Style' });
  const btns = styles.map(s => {
    const b = el('button', { type: 'button', class: 'rx-style', role: 'radio' }, [
      el('b', { text: (RX_STYLE_ICONS[s.id] ? RX_STYLE_ICONS[s.id] + ' ' : '') + s.name }), el('small', { text: s.hint })
    ]);
    b.addEventListener('click', () => set(s.id));
    wrap.appendChild(b);
    return [s.id, b];
  });
  function set(v) {
    wrap.value = v;
    btns.forEach(x => { x[1].classList.toggle('on', x[0] === v); x[1].setAttribute('aria-checked', x[0] === v ? 'true' : 'false'); });
  }
  set(value);
  return wrap;
}

function buildReactor(main, guild, data) {
  main.appendChild(el('datalist', { id: 'rx-emoji-list' }, data.emojis.map(e => el('option', { value: ':' + e.name + ':' }))));
  rxRulesSection(main, guild, data);
  rxAiSection(main, guild, data);
  rxMenusSection(main, guild, data);
}

function rxRuleBody(r) {
  return {
    name: r.name, enabled: r.enabled, scope: r.scope, channels: r.channels.map(c => c.id), chance: r.chance, mode: r.mode,
    pick: r.pick, emojis: r.emojis, trigger: r.trigger, words: r.words, whole: r.whole, starts: r.starts,
    members: r.members.map(m => m.id), req_roles: r.req_roles.map(x => x.id), block_roles: r.block_roles.map(x => x.id),
    skip_bots: r.skip_bots, skip_staff: r.skip_staff, cooldown: r.cooldown, min_length: r.min_length
  };
}

function rxRulesSection(main, guild, data) {
  const L = data.limits;
  const panel = section('a-rx-random', 'Reaction rules', 'Nexus adds emoji reactions to messages that match a rule. Each rule picks where it works, what it reacts to, how often, and which emojis it uses. Nexus never reacts to its own messages.');
  const full = data.rules.length >= L.rules;
  panel.appendChild(rxMeter(data.rules.length, L.rules, 'rules', full ? 'Delete a rule to add another.' : 'A message gets up to ' + L.max_reactions + ' reactions from rules.'));
  const over = data.rules.filter(r => !r.active).length;
  if (over) panel.appendChild(el('div', { class: 'callout warn', text: plural(over, 'rule is', 'rules are') + ' paused because this server\'s plan allows ' + L.rules + '. Delete some, or upgrade to turn them back on.' }));
  const add = el('button', { class: 'btn btn-primary', type: 'button', text: '+ New rule' });
  add.disabled = full;
  const holder = el('div');
  add.addEventListener('click', () => {
    if (holder.firstChild) { holder.replaceChildren(); return; }
    holder.appendChild(rxRuleEditor(main, guild, data, null, () => holder.replaceChildren()));
  });
  const list = el('div', { class: 'gw-list' });
  if (!data.rules.length) list.appendChild(el('div', { class: 'empty-card', text: 'No rules yet. Make one to start reacting.' }));
  data.rules.forEach((r, i) => list.appendChild(rxRuleCard(main, guild, data, r, i)));
  panel.append(el('div', { class: 'form-actions rx-new' }, [add]), holder, list);
  main.appendChild(panel);
}

function rxRuleCard(main, guild, data, r, i) {
  const msg = status();
  const extra = el('div', { class: 'poll-extra' });
  const quote = list => list.map(w => '"' + w + '"').join(', ');
  const where = r.scope === 'all' ? 'Every channel' : (r.scope === 'only' ? 'Only in ' : 'Everywhere but ') + r.channels.map(c => '#' + c.name).join(', ');
  const what = { any: 'Every message', word: 'Messages with ' + quote(r.words), link: 'Messages with a link', starts: 'Messages that start with ' + quote(r.starts), member: 'Messages from ' + r.members.map(m => m.name).join(', ') }[r.trigger] || '';
  const how = { one: 'one emoji from the list', some: r.pick + ' emojis from the list', set: 'every emoji in the set', server: 'a random server emoji' }[r.mode] || '';
  const state = !r.active ? ['pause', 'Over the limit'] : (r.enabled ? ['run', 'On'] : ['end', 'Off']);
  const kids = [
    el('div', { class: 'gw-head' }, [
      el('span', { class: 'gw-ico', 'aria-hidden': 'true' }, [r.emojis.length ? rxEmoji(r.emojis[0], data.emojis) : '🎲']),
      el('div', { class: 'gw-title' }, [el('b', { text: r.name }), el('small', { text: what + ' · ' + r.chance + '% of the time' })]),
      el('span', { class: 'pill ' + state[0], text: state[1] })
    ]),
    el('p', { class: 'gw-facts', text: where + ' · Reacts with ' + how })
  ];
  if (r.emojis.length) kids.push(el('div', { class: 'rx-reacts' }, r.emojis.map(e => el('span', { class: 'star-count' }, [rxEmoji(e, data.emojis)]))));
  const tags = [];
  if (r.skip_bots) tags.push('Skips bots');
  if (r.skip_staff) tags.push('Skips staff');
  if (r.cooldown) tags.push('Waits ' + r.cooldown + 's per channel');
  if (r.min_length) tags.push(r.min_length + '+ characters');
  if (r.req_roles.length) tags.push('Needs ' + r.req_roles.map(x => '@' + x.name).join(' or '));
  if (r.block_roles.length) tags.push('Not for ' + r.block_roles.map(x => '@' + x.name).join(', '));
  if (tags.length) kids.push(el('div', { class: 'chips' }, tags.map(t => el('span', { class: 'gtag', text: t }))));
  const edit = smallBtn('Edit');
  const flip = smallBtn(r.enabled ? 'Turn off' : 'Turn on');
  const del = smallBtn('Delete', 'danger');
  kids.push(el('div', { class: 'gw-actions' }, [edit, flip, del]), msg, extra);
  const card = el('div', { class: 'gw-card', style: '--i:' + i }, kids);
  edit.addEventListener('click', () => {
    if (extra.firstChild) { extra.replaceChildren(); return; }
    extra.appendChild(rxRuleEditor(main, guild, data, r, () => extra.replaceChildren()));
  });
  flip.addEventListener('click', async () => {
    const body = Object.assign(rxRuleBody(r), { enabled: !r.enabled });
    const out = await run(flip, msg, () => send('PUT', guildPath(guild.id, '/reactor/rules/' + r.id), body), body.enabled ? 'Turned on.' : 'Turned off.');
    if (out) setTimeout(() => main.go('reactor', 'a-rx-random'), 600);
  });
  del.addEventListener('click', async () => {
    if (!confirm('Delete the rule "' + r.name + '"? This can not be undone.')) return;
    const out = await run(del, msg, () => send('DELETE', guildPath(guild.id, '/reactor/rules/' + r.id)), 'Deleted.');
    if (out) { card.classList.add('row-out'); setTimeout(() => main.go('reactor', 'a-rx-random'), 400); }
  });
  return card;
}

function rxRuleEditor(main, guild, data, r, onClose) {
  const L = data.limits;
  const v = r || { name: '', enabled: true, scope: 'all', channels: [], chance: 10, mode: 'one', pick: 2, emojis: [], trigger: 'any', words: [], whole: true, starts: [], members: [], req_roles: [], block_roles: [], skip_bots: false, skip_staff: false, cooldown: 0, min_length: 0 };
  const name = textInput(v.name, { maxlength: String(L.max_name), placeholder: 'For example: Hype for memes', 'aria-label': 'Rule name' });
  const on = toggle('This rule is on', v.enabled);
  const scope = segmented([['all', 'Every channel'], ['only', 'Only these channels'], ['except', 'Every channel but these']], v.scope, 'Where it works');
  const chans = listPicker(chanOptions(data.channels), L.max_channels, 'Add a channel...', 'channel', v.channels.map(c => c.id));
  const chanField = field('Channels', chans);
  const trigger = segmented(RX_TRIGGERS, v.trigger, 'What it reacts to');
  const words = textInput(v.words.join(', '), { maxlength: '1100', placeholder: 'gg, nice one, lets go', 'aria-label': 'Words or phrases' });
  const whole = toggle('Whole words only, so "art" does not match "party"', v.whole);
  const wordsField = el('div', { class: 'dash-field' }, [el('label', { class: 'field-label', text: 'Words or phrases, split with commas (up to ' + L.max_words + ')' }), words, whole]);
  const starts = textInput(v.starts.join(', '), { maxlength: '600', placeholder: 'good morning, gm', 'aria-label': 'Message starts' });
  const startsField = field('Messages that start with, split with commas (up to ' + L.max_starts + ')', starts);
  const members = textInput(v.members.map(m => m.id).join(', '), { maxlength: '600', placeholder: 'Member IDs, split with commas', inputmode: 'numeric', 'aria-label': 'Member IDs' });
  const membersField = field('Member IDs (up to ' + L.max_members + ')', members);
  const chance = el('input', { class: 'search num', type: 'number', min: '0.1', max: '100', step: '0.1', inputmode: 'decimal', 'aria-label': 'Chance to react' });
  chance.value = String(v.chance);
  const pickMode = segmented(RX_PICKS, v.mode, 'Which emojis');
  const pickHint = el('p', { class: 'hint small' });
  const emojis = rxEmojiPicker(v.emojis, v.mode === 'set' ? L.max_set : L.max_pool, data.emojis);
  const emojiField = el('div', { class: 'dash-field' }, [
    el('span', { class: 'field-label', text: 'Emojis' }), emojis,
    el('p', { class: 'hint small', text: 'Use normal emojis like 😂, or this server\'s emojis like :name:. You can paste a few at once.' })
  ]);
  const pick = numInput(v.pick > 1 ? v.pick : 2, 1, L.max_pick, 'How many emojis');
  const pickField = field('How many to add each time (1 to ' + L.max_pick + ')', pick);
  const skipBots = toggle('Skip messages from bots', v.skip_bots);
  const skipStaff = toggle('Skip messages from staff', v.skip_staff);
  const cooldown = numInput(v.cooldown, 0, L.max_cooldown, 'Cooldown in seconds');
  const minLen = numInput(v.min_length, 0, L.max_min_length, 'Shortest message');
  const req = rolePicker(data.roles, L.max_roles, 'Add a role...', null, v.req_roles);
  const block = rolePicker(data.roles, L.max_roles, 'Add a role...', null, v.block_roles);
  const save = el('button', { class: 'btn btn-primary', type: 'button', text: r ? 'Save rule' : 'Add rule' });
  const cancel = smallBtn('Cancel');
  const msg = status();

  function sync() {
    chanField.hidden = scope.value === 'all';
    wordsField.hidden = trigger.value !== 'word';
    startsField.hidden = trigger.value !== 'starts';
    membersField.hidden = trigger.value !== 'member';
    emojiField.hidden = pickMode.value === 'server';
    pickField.hidden = pickMode.value !== 'some';
    pickHint.textContent = RX_PICK_HINTS[pickMode.value] + (pickMode.value === 'set' ? ' Up to ' + L.max_set + '.' : '');
    emojis.setMax(pickMode.value === 'set' ? L.max_set : L.max_pool);
  }
  scope.onpick = sync;
  trigger.onpick = sync;
  pickMode.onpick = sync;
  sync();

  function body() {
    return {
      name: name.value, enabled: on.input.checked, scope: scope.value, channels: chans.get(), chance: Number(chance.value),
      mode: pickMode.value, pick: wholeOf(pick, 2), emojis: emojis.get(), trigger: trigger.value,
      words: rxWords(words.value), whole: whole.input.checked, starts: rxWords(starts.value), members: rxIds(members.value),
      req_roles: req.get(), block_roles: block.get(), skip_bots: skipBots.input.checked, skip_staff: skipStaff.input.checked,
      cooldown: wholeOf(cooldown, 0), min_length: wholeOf(minLen, 0)
    };
  }

  const testText = textInput('', { maxlength: '2000', placeholder: 'Type a message to see if this rule would react', 'aria-label': 'Test message' });
  const testBtn = smallBtn('Test');
  const testOut = el('div', { class: 'rx-test-out', 'aria-live': 'polite' });
  testBtn.addEventListener('click', async () => {
    const b = body();
    if (!b.name.trim()) b.name = 'Test';
    testBtn.disabled = true;
    try {
      const out = await send('POST', guildPath(guild.id, '/reactor/rules/test'), { rule: b, text: testText.value });
      testOut.className = 'rx-test-out' + (out.match ? ' ok' : (out.match === false ? ' no' : ''));
      const kids = [el('p', { class: 'hint', text: out.text })];
      if (out.emojis && out.emojis.length) kids.push(el('div', { class: 'rx-reacts' }, out.emojis.map(e => el('span', { class: 'star-count' }, [rxEmoji(e, data.emojis), ' 1']))));
      testOut.replaceChildren.apply(testOut, kids);
    } catch (e) {
      if (e.loggedOut) return showLogin(e.message, true);
      testOut.className = 'rx-test-out no';
      testOut.replaceChildren(el('p', { class: 'hint', text: e.message }));
    } finally {
      testBtn.disabled = false;
    }
  });
  testText.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); testBtn.click(); } });

  save.addEventListener('click', async () => {
    const b = body();
    if (!b.name.trim()) return msg.set('Give the rule a name.', 'bad');
    if (!isFinite(b.chance) || b.chance < 0.1 || b.chance > 100) return msg.set('The chance has to be from 0.1 to 100.', 'bad');
    if (b.mode !== 'server' && !b.emojis.length) return msg.set('Add at least one emoji.', 'bad');
    if (b.emojis.length > emojis.max()) return msg.set('Remove some emojis. This way of picking allows up to ' + emojis.max() + '.', 'bad');
    if (b.req_roles.some(id => b.block_roles.indexOf(id) >= 0)) return msg.set('A role can not be both required and blocked.', 'bad');
    const out = await run(save, msg, () => (r ? send('PUT', guildPath(guild.id, '/reactor/rules/' + r.id), b) : send('POST', guildPath(guild.id, '/reactor/rules'), b)), r ? 'Saved.' : 'Rule added.');
    if (out) setTimeout(() => main.go('reactor', 'a-rx-random'), 700);
  });
  cancel.addEventListener('click', onClose);

  const more = el('details', { class: 'fold' }, [
    el('summary', {}, [el('span', { text: 'More options' }), el('small', { text: 'Optional. Skip bots or staff, add a cooldown, or only react for certain roles.' })]),
    el('div', { class: 'fold-body' }, [
      el('div', { class: 'poll-flags' }, [
        flagRow(skipBots, 'Messages from other bots get reactions too unless this is on.'),
        flagRow(skipStaff, 'Members who can manage messages in the channel are skipped.')
      ]),
      el('div', { class: 'dash-grid' }, [field('Cooldown per channel (seconds, 0 for none)', cooldown), field('Shortest message (characters, 0 for any)', minLen)]),
      el('div', { class: 'dash-grid' }, [field('Only for members with one of these roles', req), field('Never for members with any of these roles', block)])
    ])
  ]);
  if (r && (r.skip_bots || r.skip_staff || r.cooldown || r.min_length || r.req_roles.length || r.block_roles.length)) more.open = true;

  return el('div', { class: 'rx-editor' }, [
    el('h4', { class: 'sub-head', text: r ? 'Edit this rule' : 'New rule' }),
    el('div', { class: 'dash-grid' }, [field('Rule name', name), field('Chance to react (%)', chance)]),
    el('p', { class: 'hint small', text: '100 reacts to every match. 10 reacts to about 1 in 10.' }),
    on,
    el('div', { class: 'dash-field' }, [el('span', { class: 'field-label', text: 'Where it works' }), scope]), chanField,
    el('div', { class: 'dash-field' }, [el('span', { class: 'field-label', text: 'What it reacts to' }), trigger]), wordsField, startsField, membersField,
    el('div', { class: 'dash-field' }, [el('span', { class: 'field-label', text: 'Which emojis' }), pickMode, pickHint]), emojiField, pickField,
    more,
    el('div', { class: 'rx-test' }, [el('span', { class: 'field-label', text: 'Try it' }), el('div', { class: 'dash-row' }, [testText, testBtn]), testOut]),
    el('div', { class: 'form-actions' }, [save, cancel]), msg
  ]);
}

function rxAiSection(main, guild, data) {
  const a = data.ai;
  const L = data.limits;
  const panel = section('a-rx-ai', 'AI reactions', 'Nexus reads new messages in the channels you pick and reacts with an emoji that fits what was said, in the style you choose.');
  const privacy = el('p', { class: 'hint small rx-privacy', text: 'Nexus never stores these messages. The text of a message picked for a reaction is sent to OpenAI only to choose an emoji, and OpenAI does not use it to train its models.' });
  if (a.locked) {
    panel.append(planLock('AI reactions', a.plan, 'Let AI pick a reaction that fits each message, in a style you choose.'), privacy);
    main.appendChild(panel);
    return;
  }
  const s = a.settings;
  if (!a.ready) panel.appendChild(el('div', { class: 'callout warn', text: 'AI is switched off on Nexus\'s side right now. Your settings still save, and AI reactions start once it is back.' }));
  if (a.paused_until) panel.appendChild(el('div', { class: 'callout warn', text: 'This server has used today\'s AI budget, so AI reactions are paused. They start again ' + fmtIn(a.paused_until) + '.' }));
  if (a.usage && a.usage.limit) {
    const pct = Math.min(100, Math.round(a.usage.used / a.usage.limit * 100));
    panel.appendChild(el('div', { class: 'meter-card' }, [
      el('div', { class: 'meter-top' }, [el('span', {}, [el('b', { text: pct + '%' }), ' of today\'s AI tokens used']), el('span', { class: 'hint', text: (a.model ? a.model + ' · ' : '') + Number(a.usage.left).toLocaleString() + ' tokens left. Shared with every AI feature. Resets ' + fmtIn(a.usage.resets) + '.' })]),
      el('div', { class: 'meter' }, [el('i', { style: 'width:' + pct + '%' })])
    ]));
  }
  const on = toggle('Turn on AI reactions', s.enabled);
  const chans = listPicker(chanOptions(data.channels), a.limit, 'Add a channel...', 'channel', s.channels.map(c => c.id));
  const freq = segmented([['sometimes', 'Sometimes'], ['often', 'Often'], ['always', 'Every message']], s.frequency, 'How often');
  const freqHint = el('p', { class: 'hint small' });
  const styles = rxStylePicker(a.styles, s.style);
  const pool = segmented(RX_POOLS, s.pool, 'Which emojis');
  const poolHint = el('p', { class: 'hint small' });
  const own = rxEmojiPicker(s.emojis, L.max_pool, data.emojis);
  const ownField = el('div', { class: 'dash-field' }, [el('span', { class: 'field-label', text: 'Your emojis' }), own]);
  const ignoreRoles = rolePicker(data.roles, L.max_roles, 'Add a role...', null, s.ignore_roles);
  const ignoreMembers = textInput(s.ignore_members.map(m => m.id).join(', '), { maxlength: '600', placeholder: 'Member IDs, split with commas', inputmode: 'numeric', 'aria-label': 'Members to skip' });
  const save = el('button', { class: 'btn btn-primary', type: 'button', text: 'Save AI reactions' });
  const msg = status();
  function sync() {
    freqHint.textContent = 'Nexus reacts to ' + RX_FREQ[freq.value] + ' in these channels.';
    poolHint.textContent = RX_POOL_HINTS[pool.value];
    ownField.hidden = pool.value !== 'list';
  }
  freq.onpick = sync;
  pool.onpick = sync;
  sync();
  save.addEventListener('click', async () => {
    const body = {
      enabled: on.input.checked, channels: chans.get(), frequency: freq.value, style: styles.value, pool: pool.value,
      emojis: own.get(), ignore_roles: ignoreRoles.get(), ignore_members: rxIds(ignoreMembers.value)
    };
    if (body.enabled && !body.channels.length) return msg.set('Pick at least one channel first.', 'bad');
    if (body.pool === 'list' && !body.emojis.length) return msg.set('Add at least one emoji for the AI to use.', 'bad');
    await run(save, msg, () => send('PUT', guildPath(guild.id, '/reactor/ai'), body), body.enabled ? 'Saved. AI reactions are on.' : 'Saved. AI reactions are off.');
  });
  const skip = el('details', { class: 'fold' }, [
    el('summary', {}, [el('span', { text: 'Who to skip' }), el('small', { text: 'Optional. Nexus never sends messages from these members to the AI.' })]),
    el('div', { class: 'fold-body' }, [
      el('div', { class: 'dash-grid' }, [field('Skip members with any of these roles', ignoreRoles), field('Skip these members', ignoreMembers)])
    ])
  ]);
  if (s.ignore_roles.length || s.ignore_members.length) skip.open = true;
  panel.append(
    on,
    field('Channels (up to ' + a.limit + ')', chans),
    el('div', { class: 'dash-field' }, [el('span', { class: 'field-label', text: 'How often' }), freq, freqHint]),
    el('div', { class: 'dash-field' }, [el('span', { class: 'field-label', text: 'Style' }), styles]),
    el('div', { class: 'dash-field' }, [el('span', { class: 'field-label', text: 'Which emojis' }), pool, poolHint]), ownField,
    skip,
    el('p', { class: 'hint small', text: 'Bots and messages with no text are always skipped. Messages that look like they are about something serious, like grief or self harm, are skipped too and noted in the error log, without what they said.' }),
    privacy,
    el('div', { class: 'form-actions' }, [save]), msg
  );
  main.appendChild(panel);
}

function rxMenusSection(main, guild, data) {
  const L = data.limits;
  const panel = section('a-rx-roles', 'Role menus', 'Let members give themselves roles with buttons, a dropdown or reactions. Any role below Nexus\'s highest role, and below your own, can be used.');
  if (!data.can_manage_roles) panel.appendChild(el('div', { class: 'callout warn', text: 'Nexus needs the Manage Roles permission to give roles from menus.' }));
  const full = data.menus.length >= L.menus;
  panel.appendChild(rxMeter(data.menus.length, L.menus, 'role menus', full ? 'Delete a menu to make another.' : 'Deleting a menu here also removes it from Discord.'));
  const add = el('button', { class: 'btn btn-primary', type: 'button', text: '+ New role menu' });
  add.disabled = full;
  const holder = el('div');
  add.addEventListener('click', () => {
    if (holder.firstChild) { holder.replaceChildren(); return; }
    holder.appendChild(rxMenuEditor(main, guild, data, null, () => holder.replaceChildren()));
  });
  const list = el('div', { class: 'gw-list' });
  if (!data.menus.length) list.appendChild(el('div', { class: 'empty-card', text: 'No role menus yet.' }));
  data.menus.forEach((m, i) => list.appendChild(rxMenuCard(main, guild, data, m, i)));
  panel.append(el('div', { class: 'form-actions rx-new' }, [add]), holder, list);
  main.appendChild(panel);
}

function rxMenuCard(main, guild, data, m, i) {
  const msg = status();
  const extra = el('div', { class: 'poll-extra' });
  const bad = m.problems.length > 0;
  const mode = RX_MODES[m.mode] ? RX_MODES[m.mode][0] + (m.mode === 'limit' ? ' (' + m.max_picks + ')' : '') : m.mode;
  const facts = [RX_KINDS[m.kind] || m.kind, '#' + m.channel, plural(m.options.length, 'role'), mode];
  if (!m.own) facts.push('On a message already posted');
  const kids = [
    el('div', { class: 'gw-head' }, [
      el('span', { class: 'gw-ico', 'aria-hidden': 'true', text: RX_KIND_ICONS[m.kind] || '🏷️' }),
      el('div', { class: 'gw-title' }, [el('b', { text: m.name }), el('small', { text: 'Made ' + fmtWhen(m.created) })]),
      el('span', { class: 'pill ' + (bad ? 'pause' : 'run'), text: bad ? 'Needs fixing' : 'Working' })
    ]),
    el('p', { class: 'gw-facts', text: facts.join(' · ') }),
    el('div', { class: 'chips' }, m.options.map(o => el('span', { class: 'gtag' }, o.emoji ? [rxEmoji(o.emoji, data.emojis), ' @' + o.role_name] : ['@' + o.role_name])))
  ];
  const rules = [];
  if (m.req_roles.length) rules.push(el('span', { class: 'gtag ok', text: 'Needs ' + m.req_roles.map(x => '@' + x.name).join(' or ') }));
  if (m.block_roles.length) rules.push(el('span', { class: 'gtag no', text: 'Not for ' + m.block_roles.map(x => '@' + x.name).join(', ') }));
  if (m.dm) rules.push(el('span', { class: 'gtag', text: 'DMs members' }));
  if (rules.length) kids.push(el('div', { class: 'chips' }, rules));
  if (bad) kids.push(el('div', { class: 'callout warn rx-problems' }, [el('ul', {}, m.problems.map(p => el('li', { text: p })))]));
  const actions = el('div', { class: 'gw-actions' });
  if (m.link) actions.appendChild(discordLink(m.link));
  const edit = smallBtn('Edit');
  const again = smallBtn(m.own ? 'Post again' : 'Add the reactions again');
  const del = smallBtn('Delete', 'danger');
  actions.append(edit, again, del);
  kids.push(actions, msg, extra);
  const card = el('div', { class: 'gw-card', style: '--i:' + i }, kids);
  edit.addEventListener('click', () => {
    if (extra.firstChild) { extra.replaceChildren(); return; }
    extra.appendChild(rxMenuEditor(main, guild, data, m, () => extra.replaceChildren()));
  });
  again.addEventListener('click', async () => {
    if (m.own && m.link && !confirm('Post "' + m.name + '" again? Nexus posts a fresh copy and deletes the old message.')) return;
    const out = await run(again, msg, () => send('POST', guildPath(guild.id, '/reactor/menus/' + m.id + '/repost')), m.own ? 'Posted again.' : 'Reactions added again.');
    if (out) setTimeout(() => main.go('reactor', 'a-rx-roles'), 800);
  });
  del.addEventListener('click', async () => {
    if (!confirm('Delete "' + m.name + '"? ' + (m.own ? 'Nexus also deletes its message in Discord.' : 'Nexus also takes its reactions off the message.') + ' Members keep the roles they already have. This can not be undone.')) return;
    const out = await run(del, msg, () => send('DELETE', guildPath(guild.id, '/reactor/menus/' + m.id)), 'Deleted.');
    if (out) { card.classList.add('row-out'); setTimeout(() => main.go('reactor', 'a-rx-roles'), 400); }
  });
  return card;
}

function rxOptionsEditor(data, initial, getKind, onChange) {
  const L = data.limits;
  const usable = data.roles.filter(r => r.assignable);
  const blank = () => ({ id: null, role: '', role_name: '', emoji: '', label: '', description: '', style: 'blurple' });
  const rows = (initial || []).map(o => ({ id: o.id, role: o.role, role_name: o.role_name, emoji: o.emoji || '', label: o.label || '', description: o.description || '', style: o.style || 'blurple' }));
  if (!rows.length) rows.push(blank());
  const list = el('div', { class: 'rx-opts' });
  const add = smallBtn('+ Add a role');
  function draw(fresh) {
    const kind = getKind();
    const cap = L.max_options[kind];
    list.replaceChildren();
    rows.forEach((r, i) => {
      const roles = usable.map(x => ({ id: x.id, name: '@' + x.name }));
      if (r.role && !usable.some(x => x.id === r.role)) roles.unshift({ id: r.role, name: '@' + (r.role_name || 'deleted-role') + ' (Nexus can not give this)' });
      const role = select(roles, 'Pick a role...');
      role.value = r.role || '';
      role.setAttribute('aria-label', 'Role ' + (i + 1));
      role.addEventListener('change', () => {
        const found = usable.find(x => x.id === role.value);
        r.role = role.value;
        r.role_name = found ? found.name : '';
        onChange();
      });
      const emoji = textInput(r.emoji, { class: 'search poll-emoji', maxlength: '100', placeholder: '🙂', list: 'rx-emoji-list', 'aria-label': 'Emoji for role ' + (i + 1) });
      emoji.addEventListener('input', () => { r.emoji = emoji.value; onChange(); });
      const label = textInput(r.label, { class: 'search rx-opt-label', maxlength: String(L.max_label), placeholder: 'Label (optional)','aria-label': 'Label for role ' + (i + 1) });
      label.addEventListener('input', () => { r.label = label.value; onChange(); });
      const kids = [el('span', { class: 'poll-opt-num', text: String(i + 1) }), role, emoji, label];
      if (kind === 'buttons') {
        const style = select(TK_STYLES, null);
        style.classList.add('rx-style-sel');
        style.value = r.style || 'blurple';
        style.setAttribute('aria-label', 'Button color for role ' + (i + 1));
        style.addEventListener('change', () => { r.style = style.value; onChange(); });
        kids.push(style);
      }
      const del = el('button', { class: 'poll-x', type: 'button', 'aria-label': 'Remove role ' + (i + 1), title: 'Remove', text: '×' });
      del.disabled = rows.length <= 1;
      del.addEventListener('click', () => { rows.splice(i, 1); draw(); onChange(); });
      kids.push(del);
      if (kind === 'dropdown') {
        const desc = textInput(r.description, { class: 'search rx-opt-desc', maxlength: String(L.max_description), placeholder: 'Short description (optional)', 'aria-label': 'Description for role ' + (i + 1) });
        desc.addEventListener('input', () => { r.description = desc.value; onChange(); });
        kids.push(desc);
      }
      list.appendChild(el('div', { class: 'rx-opt' + (fresh && i === rows.length - 1 ? ' fresh' : '') }, kids));
    });
    add.disabled = rows.length >= cap;
    add.textContent = rows.length >= cap ? 'Up to ' + cap + ' roles' : '+ Add a role';
  }
  add.addEventListener('click', () => {
    if (rows.length >= L.max_options[getKind()]) return;
    rows.push(blank());
    draw(true);
    onChange();
  });
  draw();
  const box = el('div', { class: 'poll-opts-box' }, [list, add]);
  box.redraw = () => draw();
  box.get = () => rows.map(r => {
    const o = { role: r.role, role_name: r.role_name, emoji: r.emoji.trim(), label: r.label.trim(), description: r.description.trim(), style: r.style };
    if (r.id) o.id = r.id;
    return o;
  });
  box.count = () => rows.length;
  return box;
}

function rxMenuEditor(main, guild, data, m, onClose) {
  const L = data.limits;
  const v = m || { name: '', kind: 'buttons', mode: 'normal', max_picks: 2, min_picks: 0, own: true, embed: true, title: '', body: '', color: '#5865f2', placeholder: '', dm: false, options: [], req_roles: [], block_roles: [] };
  let kind = v.kind;
  const name = textInput(v.name, { maxlength: String(L.max_name), placeholder: 'For example: Pick your colors', 'aria-label': 'Menu name' });
  const kindSeg = m ? null : segmented([['buttons', 'Buttons'], ['dropdown', 'Dropdown'], ['reactions', 'Reactions']], kind, 'Menu type');
  const kindHint = el('p', { class: 'hint small' });
  const where = m ? null : segmented([['own', 'New message from Nexus'], ['link', 'A message already posted']], 'own', 'Where it goes');
  const whereField = where ? el('div', { class: 'dash-field' }, [el('span', { class: 'field-label', text: 'Where the reactions go' }), where]) : el('span');
  const chan = select(chanOptions(data.channels), 'Pick a channel...');
  const chanField = field('Channel', chan);
  const link = textInput('', { maxlength: '200', placeholder: 'https://discord.com/channels/...', inputmode: 'url', 'aria-label': 'Message link' });
  const linkField = el('div', { class: 'dash-field' }, [el('label', { class: 'field-label', text: 'Message link' }), link, el('p', { class: 'hint small', text: 'In Discord, right click the message and pick Copy Message Link.' })]);
  const embed = toggle('Send it as an embed', v.embed);
  const title = textInput(v.title, { maxlength: String(L.max_title), placeholder: 'Optional', 'aria-label': 'Title' });
  const text = el('textarea', { class: 'search', rows: '4', maxlength: String(L.max_body), placeholder: 'Optional. For reaction menus, Nexus lists the roles if you leave this empty.', 'aria-label': 'Message' });
  text.value = v.body || '';
  const textCount = el('span', { class: 'count-hint' });
  const color = el('input', { class: 'tk-color', type: 'color', 'aria-label': 'Embed color' });
  color.value = safeColor(v.color, '#5865f2');
  const msgFields = el('div', {}, [
    embed,
    el('div', { class: 'dash-grid' }, [field('Title', title), field('Color', color)]),
    el('div', { class: 'dash-field' }, [el('label', { class: 'field-label', text: 'Message' }), text, textCount])
  ]);
  const placeholder = textInput(v.placeholder, { maxlength: String(L.max_placeholder), placeholder: 'Pick your roles', 'aria-label': 'Dropdown hint' });
  const placeholderField = field('Dropdown hint', placeholder);
  const options = rxOptionsEditor(data, v.options, () => kind, () => refresh());
  const optHint = el('p', { class: 'hint small' });
  const mode = select([], null);
  mode.setAttribute('aria-label', 'Mode');
  const modeHint = el('p', { class: 'hint small' });
  const maxPicks = numInput(v.max_picks || 2, 1, 25, 'Most roles a member can have');
  const maxField = field('Most roles a member can have from this menu', maxPicks);
  const minPicks = numInput(v.min_picks || 0, 0, 25, 'Fewest roles a member must pick');
  const minField = field('Fewest roles a member must pick (0 for none)', minPicks);
  const dm = toggle('DM members when their roles change', v.dm);
  const dmRow = flagRow(dm, 'Reactions can not show a private reply, so Nexus can send a DM instead. Members with DMs closed just do not get one.');
  const req = rolePicker(data.roles, L.max_roles, 'Add a role...', null, v.req_roles);
  const block = rolePicker(data.roles, L.max_roles, 'Add a role...', null, v.block_roles);
  const save = el('button', { class: 'btn btn-primary', type: 'button', text: m ? 'Save menu' : 'Post menu' });
  const cancel = smallBtn('Cancel');
  const msg = status();
  const preview = el('div', { class: 'preview-box', 'aria-live': 'polite' });
  const own = () => (m ? m.own : (kind !== 'reactions' || where.value === 'own'));

  function fillModes() {
    const keep = mode.value || v.mode;
    mode.replaceChildren();
    Object.keys(RX_MODES).filter(k => k !== 'reversed' || kind === 'reactions').forEach(k => mode.appendChild(el('option', { value: k, text: RX_MODES[k][0] })));
    mode.value = Array.prototype.some.call(mode.options, o => o.value === keep) ? keep : 'normal';
  }

  function refresh() {
    textCount.textContent = text.value.length + ' / ' + L.max_body;
    const opts = options.get();
    const kids = [el('p', { class: 'preview-label', text: 'Preview' })];
    if (!own()) {
      kids.push(el('p', { class: 'hint small', text: 'Nexus adds these reactions to your message.' }));
    } else {
      const listing = kind === 'reactions' ? opts.filter(o => o.role || o.emoji).map(o => el('p', {}, rxOptionNodes(o, data.emojis))) : [];
      const body = text.value.trim();
      if (embed.input.checked) {
        const lines = [];
        const head = title.value.trim() || (body || listing.length ? '' : (name.value.trim() || 'Role menu'));
        if (head) lines.push(el('b', { text: head }));
        if (body) lines.push(el('p', { class: 'tk-pre', text: body }));
        else listing.forEach(n => lines.push(n));
        kids.push(el('div', { class: 'pv-embed', style: 'border-left-color:' + safeColor(color.value, '#5865f2') }, lines));
      } else {
        const lines = body ? [el('p', { class: 'tk-pre', text: body })] : (listing.length ? listing : [el('p', {}, [el('strong', { text: name.value.trim() || 'Role menu' })])]);
        kids.push(el('div', { class: 'rx-pv-plain' }, lines));
      }
    }
    if (kind === 'buttons') kids.push(el('div', { class: 'pv-btns' }, opts.map(o => el('span', { class: 'pv-btn' + (o.style && o.style !== 'blurple' ? ' ' + o.style : '') }, rxButtonNodes(o, data.emojis)))));
    if (kind === 'dropdown') kids.push(el('div', { class: 'pv-select' }, [el('span', { text: placeholder.value.trim() || 'Pick your roles' }), el('span', { text: '▾' })]));
    if (kind === 'reactions') kids.push(el('div', { class: 'rx-reacts' }, opts.filter(o => o.emoji).map(o => el('span', { class: 'star-count' }, [rxEmoji(o.emoji, data.emojis), ' 1']))));
    preview.replaceChildren.apply(preview, kids);
  }

  function sync() {
    const isOwn = own();
    kindHint.textContent = {
      buttons: 'A button for each role. Members get a private reply saying what changed.',
      dropdown: 'A dropdown list of roles. Good for long lists.',
      reactions: 'Members react with an emoji to get a role. Works on a new message from Nexus or one already posted.'
    }[kind];
    whereField.hidden = !where || kind !== 'reactions';
    chanField.hidden = !!m || !isOwn;
    linkField.hidden = !!m || isOwn;
    msgFields.hidden = !isOwn;
    placeholderField.hidden = kind !== 'dropdown';
    dmRow.hidden = kind !== 'reactions';
    optHint.textContent = {
      buttons: 'Emojis, labels and colors are optional. With no label and no emoji, the button shows the role name.',
      dropdown: 'Emojis, labels and descriptions are optional. With no label, the role name is used.',
      reactions: 'Every role needs its own emoji. Use a normal emoji like 😂, or this server\'s emojis like :name:.'
    }[kind];
    modeHint.textContent = (RX_MODES[mode.value] || RX_MODES.normal)[1];
    maxField.hidden = mode.value !== 'limit';
    minField.hidden = !(kind === 'dropdown' && ['normal', 'unique', 'limit'].indexOf(mode.value) >= 0);
    refresh();
  }

  if (kindSeg) kindSeg.onpick = val => { kind = val; fillModes(); options.redraw(); sync(); };
  if (where) where.onpick = sync;
  mode.addEventListener('change', sync);
  embed.input.addEventListener('change', refresh);
  [name, title, text, color, placeholder].forEach(i => i.addEventListener('input', refresh));
  fillModes();
  sync();

  save.addEventListener('click', async () => {
    const opts = options.get();
    const isOwn = own();
    if (!name.value.trim()) return msg.set('Give the menu a name.', 'bad');
    if (opts.some(o => !o.role)) return msg.set('Pick a role for every row, or remove the empty ones.', 'bad');
    if (kind === 'reactions' && opts.some(o => !o.emoji)) return msg.set('Reaction menus need an emoji for every role.', 'bad');
    if (!m && isOwn && !chan.value) return msg.set('Pick a channel first.', 'bad');
    if (!m && !isOwn && !link.value.trim()) return msg.set('Paste the message link first.', 'bad');
    if (req.get().some(id => block.get().indexOf(id) >= 0)) return msg.set('A role can not be both required and blocked.', 'bad');
    const body = {
      name: name.value, kind: kind, mode: mode.value, max_picks: wholeOf(maxPicks, 1), min_picks: wholeOf(minPicks, 0),
      own: isOwn, embed: embed.input.checked, title: title.value, body: text.value, color: color.value, placeholder: placeholder.value,
      dm: dm.input.checked, req_roles: req.get(), block_roles: block.get(), channel: chan.value, link: link.value,
      options: opts.map(o => { const x = Object.assign({}, o); delete x.role_name; return x; })
    };
    const done = m ? 'Saved. The menu in Discord was updated.' : (isOwn ? 'Posted.' : 'Done. Nexus added the reactions.');
    const out = await run(save, msg, () => (m ? send('PUT', guildPath(guild.id, '/reactor/menus/' + m.id), body) : send('POST', guildPath(guild.id, '/reactor/menus'), body)), done);
    if (out && out.warning) msg.set(out.warning, 'bad');
    if (out) setTimeout(() => main.go('reactor', 'a-rx-roles'), out.warning ? 2600 : 900);
  });
  cancel.addEventListener('click', onClose);

  const who = el('details', { class: 'fold' }, [
    el('summary', {}, [el('span', { text: 'Who can use it' }), el('small', { text: 'Optional. On reaction menus, Nexus takes the reaction off members who can not use it.' })]),
    el('div', { class: 'fold-body' }, [
      el('div', { class: 'dash-grid' }, [field('Members need one of these roles', req), field('Members with any of these roles can not use it', block)])
    ])
  ]);
  if (v.req_roles.length || v.block_roles.length) who.open = true;

  const form = el('div', { class: 'form-col' }, [
    el('h4', { class: 'sub-head', text: m ? 'Edit this menu' : 'New role menu' }),
    field('Menu name (only staff see this)', name),
    m ? el('p', { class: 'hint small', text: 'Type: ' + RX_KINDS[kind] + '. The type and where the menu lives can not change after it is posted.' })
      : el('div', { class: 'dash-field' }, [el('span', { class: 'field-label', text: 'Type' }), kindSeg, kindHint]),
    whereField, chanField, linkField, msgFields, placeholderField,
    el('div', { class: 'dash-field' }, [el('span', { class: 'field-label', text: 'Roles' }), options, optHint]),
    el('div', { class: 'dash-field' }, [el('label', { class: 'field-label', text: 'Mode' }), mode, modeHint]),
    maxField, minField, dmRow, who,
    el('div', { class: 'form-actions' }, [save, cancel]), msg
  ]);
  return el('div', { class: 'rx-editor' }, [el('div', { class: 'split poll-split' }, [form, preview])]);
}

const WRAPPED_KINDS = [
  ['weekly', 'Weekly recap', 'Posted every Monday for the week before.', 'Last week'],
  ['monthly', 'Monthly recap', 'Posted on the 1st for the month before.', 'Last month'],
  ['yearly', 'Yearly recap', 'Posted on January 1st for the whole year.', 'Last year']
];

function wrappedPreview(guildName) {
  const tiles = [['Messages', '12.4K', '▲ 18%'], ['Voice time', '86h 12m', '▲ 4%'], ['New members', '37', '▼ 9%'], ['Active members', '214', '▲ 11%']];
  return el('div', { class: 'preview-box', 'aria-hidden': 'true' }, [
    el('p', { class: 'preview-label', text: 'What it looks like' }),
    el('div', { class: 'wrap-card' }, [
      el('b', { class: 'wrap-name', text: guildName }),
      el('small', { class: 'wrap-sub', text: 'Wrapped · November 2026' }),
      el('div', { class: 'wrap-tiles' }, tiles.map((t, i) => el('div', { class: 'wrap-tile', style: '--i:' + i }, [
        el('span', { text: t[0] }), el('b', { text: t[1] }), el('em', { class: t[2].charAt(0) === '▲' ? 'up' : 'down', text: t[2] })
      ]))),
      el('div', { class: 'wrap-rows' }, [
        el('div', { class: 'wrap-panel' }, [el('b', { text: 'Top chatters' })].concat([88, 64, 41].map((w, i) => el('i', { style: 'width:' + w + '%;--i:' + i })))),
        el('div', { class: 'wrap-panel' }, [el('b', { text: 'Highlights' }), el('small', { text: 'Busiest day' }), el('small', { text: 'Voice champion' }), el('small', { text: 'Most starred' })])
      ])
    ])
  ]);
}

function buildWrapped(main, guild, data) {
  const w = data.wrapped;
  const chan = select(chanOptions(data.channels), 'Pick a channel...');
  chan.value = w.channel || '';
  const toggles = {};
  const kinds = WRAPPED_KINDS.map(k => {
    const t = toggle(k[1], w[k[0]]);
    toggles[k[0]] = t;
    return el('div', { class: 'wrap-kind' }, [t, el('small', { class: 'hint', text: k[2] + ' Next one: ' + fmtWhen(w.next[k[0]]) + '.' })]);
  });
  const save = el('button', { class: 'btn btn-primary', type: 'button', text: 'Save recaps' });
  const msg = status();
  save.addEventListener('click', () => {
    const body = { channel: chan.value };
    WRAPPED_KINDS.forEach(k => { body[k[0]] = toggles[k[0]].input.checked; });
    if (WRAPPED_KINDS.some(k => body[k[0]]) && !chan.value) return msg.set('Pick a channel first.', 'bad');
    run(save, msg, () => send('PUT', guildPath(guild.id, '/wrapped'), body));
  });
  main.appendChild(section('a-wrapped', 'Wrapped recaps', 'Nexus makes a picture card with the server\'s messages, voice time, new members, top chatters and highlights, and compares them with the time before. Days and hours are in UTC. Members can make their own any time with -wrapped week or -wrapped month.', [
    el('div', { class: 'split' }, [
      el('div', { class: 'form-col' }, [
        el('div', { class: 'dash-grid' }, [field('Channel', chan)]),
        el('div', { class: 'wrap-kinds' }, kinds),
        el('p', { class: 'hint small', text: 'Yearly recaps use a small monthly summary Nexus saves while a recap is turned on, since detailed activity is only kept for 90 days, or a year with Plus or Pro.' }),
        el('div', { class: 'form-actions' }, [save]), msg
      ]),
      wrappedPreview(guild.name)
    ])
  ]));

  const pick = segmented(WRAPPED_KINDS.map(k => [k[0], k[3]]), 'weekly', 'Which recap');
  const post = el('button', { class: 'btn btn-outline', type: 'button', text: '📦 Post now' });
  const postMsg = status();
  post.addEventListener('click', async () => {
    if (!w.channel && !chan.value) return postMsg.set('Pick a channel and save first.', 'bad');
    await run(post, postMsg, () => send('POST', guildPath(guild.id, '/wrapped/post'), { cadence: pick.value }), 'Posted. Check the Wrapped channel.');
  });
  main.appendChild(section('a-wrapped-now', 'Post a recap now', 'Post a recap to the saved channel right away, without waiting. You can do this once every 10 minutes.', [
    pick, el('div', { class: 'form-actions' }, [post]), postMsg
  ]));
}

const STAT_RANGES = [[7, '7 days'], [30, '30 days'], [90, '90 days']];
const STAT_LINE = '#7b84f0';
const STAT_JOIN = '#1f9fca';
const STAT_LEAVE = '#d2871c';
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];
let CHART_ID = 0;

function svgNode(tag, attrs) {
  const n = document.createElementNS('http://www.w3.org/2000/svg', tag);
  Object.keys(attrs || {}).forEach(k => n.setAttribute(k, attrs[k]));
  return n;
}

function niceStep(max) {
  const raw = Math.max(1, max / 4);
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  const n = raw / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
}

function shortNum(v) {
  if (v >= 1e6) return (v / 1e6).toFixed(v >= 1e7 ? 0 : 1).replace(/\.0$/, '') + 'M';
  if (v >= 1e3) return (v / 1e3).toFixed(v >= 1e4 ? 0 : 1).replace(/\.0$/, '') + 'K';
  return String(Math.round(v * 10) / 10);
}

function axisMinutes(v) {
  return v >= 60 ? shortNum(v / 60) + 'h' : Math.round(v) + 'm';
}

function dayLabel(iso, long) {
  const d = new Date(iso + 'T00:00:00Z');
  if (isNaN(d)) return iso;
  return d.toLocaleDateString(undefined, long ? { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' } : { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

function hourName(h) {
  return new Date(2000, 0, 1, h).toLocaleTimeString(undefined, { hour: 'numeric' });
}

function lineChart(labels, series, opts) {
  const id = 'chart' + (++CHART_ID);
  const H = 220, L = 44, R = 12, T = 14, B = 28;
  const n = labels.length;
  const mirror = !!opts.mirror;
  const fmt = opts.fmt || (v => v.toLocaleString());
  const axis = opts.axis || shortNum;
  const unit = opts.unit || 1;
  const max = Math.max(1, Math.max.apply(null, series.map(s => Math.max.apply(null, s.values.concat([0])))));
  const step = mirror ? niceStep(max * 2) : max >= unit ? Math.max(1, Math.ceil(niceStep(max / unit))) * unit : niceStep(max);
  const top = Math.ceil(max / step) * step;
  const svg = svgNode('svg', { class: 'chart-svg', height: String(H), 'aria-hidden': 'true' });
  const tip = el('div', { class: 'chart-tip', hidden: '' });
  const wrap = el('div', { class: 'chart', tabindex: '0', role: 'img', 'aria-label': opts.label || '' });
  if (series.length > 1) {
    wrap.appendChild(el('div', { class: 'chart-legend' }, series.map(s => el('span', {}, [el('i', { style: 'background:' + s.color }), s.name]))));
  }
  const plot = el('div', { class: 'chart-plot' }, [svg, tip]);
  wrap.appendChild(plot);
  let W = 0;
  let hover = -1;
  let drawn = 0;
  let cross = null;
  let dots = [];
  let bars = [];
  const band = () => (W - L - R) / Math.max(1, n);
  const x = i => (mirror ? L + (i + 0.5) * band() : L + (n < 2 ? (W - L - R) / 2 : i * (W - L - R) / (n - 1)));
  const mid = T + (H - T - B) / 2;
  const y = v => (mirror ? mid - (H - T - B) / 2 * v / top : T + (H - T - B) * (1 - v / top));

  function draw() {
    const w = Math.round(plot.clientWidth);
    if (!w || w === W) return;
    W = w;
    svg.setAttribute('width', String(W));
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    svg.replaceChildren();
    const defs = svgNode('defs');
    svg.appendChild(defs);
    for (let v = mirror ? -top : 0; v <= top + 1e-9; v += step) {
      svg.appendChild(svgNode('line', { class: 'chart-rule' + (Math.abs(v) < 1e-9 ? ' base' : ''), x1: L, x2: W - R, y1: y(v), y2: y(v) }));
      const t = svgNode('text', { class: 'chart-axis', x: L - 10, y: y(v) + 4, 'text-anchor': 'end' });
      t.textContent = axis(Math.abs(v));
      svg.appendChild(t);
    }
    const ticks = Math.max(2, Math.min(n, Math.floor((W - L - R) / 86)));
    const every = Math.max(1, Math.ceil((n - 1) / (ticks - 1)));
    for (let i = n - 1; i >= 0; i -= every) {
      const t = svgNode('text', { class: 'chart-axis', x: Math.max(L + 22, Math.min(W - R - 22, x(i))), y: H - 8, 'text-anchor': 'middle' });
      t.textContent = dayLabel(labels[i]);
      svg.appendChild(t);
    }
    bars = [];
    if (mirror) {
      const bw = Math.max(2, Math.min(16, band() * 0.62));
      series.slice(0, 2).forEach((s, si) => {
        const g = svgNode('g', { class: 'chart-bars' + (drawn ? ' still' : ''), fill: s.color, style: '--i:' + si });
        s.values.forEach((v, i) => {
          if (!v) return;
          const h = Math.max(2, Math.abs(y(v) - mid) - 1);
          const r = Math.min(4, bw / 2, h / 2);
          const x0 = x(i) - bw / 2;
          const d = si === 0
            ? 'M' + x0 + ',' + (mid - 1) + 'V' + (mid - 1 - h + r) + 'Q' + x0 + ',' + (mid - 1 - h) + ' ' + (x0 + r) + ',' + (mid - 1 - h) + 'H' + (x0 + bw - r) + 'Q' + (x0 + bw) + ',' + (mid - 1 - h) + ' ' + (x0 + bw) + ',' + (mid - 1 - h + r) + 'V' + (mid - 1) + 'Z'
            : 'M' + x0 + ',' + (mid + 1) + 'V' + (mid + 1 + h - r) + 'Q' + x0 + ',' + (mid + 1 + h) + ' ' + (x0 + r) + ',' + (mid + 1 + h) + 'H' + (x0 + bw - r) + 'Q' + (x0 + bw) + ',' + (mid + 1 + h) + ' ' + (x0 + bw) + ',' + (mid + 1 + h - r) + 'V' + (mid + 1) + 'Z';
          const p = svgNode('path', { class: 'chart-bar', d: d, 'data-i': String(i) });
          g.appendChild(p);
          bars.push(p);
        });
        svg.appendChild(g);
      });
    } else {
      series.forEach((s, si) => {
        const line = 'M' + s.values.map((v, i) => x(i).toFixed(1) + ',' + y(v).toFixed(1)).join('L');
        if (opts.area) {
          const g = svgNode('linearGradient', { id: id + '-g' + si, x1: '0', x2: '0', y1: '0', y2: '1' });
          g.append(svgNode('stop', { offset: '0', 'stop-color': s.color, 'stop-opacity': '.32' }), svgNode('stop', { offset: '1', 'stop-color': s.color, 'stop-opacity': '0' }));
          defs.appendChild(g);
          svg.appendChild(svgNode('path', { class: 'chart-area' + (drawn ? ' still' : ''), d: line + 'L' + x(n - 1).toFixed(1) + ',' + y(0) + 'L' + x(0).toFixed(1) + ',' + y(0) + 'Z', fill: 'url(#' + id + '-g' + si + ')' }));
        }
        svg.appendChild(svgNode('path', { class: 'chart-line' + (drawn ? ' still' : ''), d: line, stroke: s.color, pathLength: '1', style: '--i:' + si }));
      });
    }
    cross = svgNode('line', { class: 'chart-cross', x1: '0', x2: '0', y1: T, y2: H - B, visibility: 'hidden' });
    svg.insertBefore(cross, svg.firstChild.nextSibling);
    dots = mirror ? [] : series.map(s => {
      const c = svgNode('circle', { class: 'chart-dot', r: '4.5', fill: s.color, visibility: 'hidden' });
      svg.appendChild(c);
      return c;
    });
    drawn++;
    if (hover >= 0) show(hover);
  }

  function show(i) {
    hover = i;
    if (!cross) return;
    bars.forEach(b => b.classList.toggle('dim', i >= 0 && b.getAttribute('data-i') !== String(i)));
    if (i < 0) {
      tip.hidden = true;
      cross.setAttribute('visibility', 'hidden');
      dots.forEach(d => d.setAttribute('visibility', 'hidden'));
      return;
    }
    const px = x(i);
    cross.setAttribute('x1', px);
    cross.setAttribute('x2', px);
    cross.setAttribute('visibility', mirror ? 'hidden' : 'visible');
    dots.forEach((d, si) => {
      d.setAttribute('cx', px);
      d.setAttribute('cy', y(series[si].values[i]));
      d.setAttribute('visibility', 'visible');
    });
    tip.replaceChildren(el('b', { class: 'chart-tip-day', text: dayLabel(labels[i], true) }));
    series.forEach(s => tip.appendChild(el('span', { class: 'chart-tip-row' }, [
      el('i', { style: 'background:' + s.color }), el('span', { text: s.name }), el('b', { text: fmt(s.values[i]) })
    ])));
    tip.hidden = false;
    const tw = tip.offsetWidth;
    tip.style.left = Math.max(0, Math.min(W - tw, px > W / 2 ? px - tw - 14 : px + 14)) + 'px';
  }

  const pickAt = clientX => {
    const r = svg.getBoundingClientRect();
    const rel = clientX - r.left - L;
    const i = mirror ? Math.floor(rel / band()) : (n < 2 ? 0 : Math.round(rel / ((W - L - R) / (n - 1))));
    return Math.max(0, Math.min(n - 1, i));
  };
  plot.addEventListener('pointermove', e => { if (n) show(pickAt(e.clientX)); });
  plot.addEventListener('pointerdown', e => { if (n) show(pickAt(e.clientX)); });
  plot.addEventListener('pointerleave', () => show(-1));
  wrap.addEventListener('blur', () => show(-1));
  wrap.addEventListener('keydown', e => {
    if (!n) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const next = hover < 0 ? n - 1 : hover + (e.key === 'ArrowRight' ? 1 : -1);
      show(Math.max(0, Math.min(n - 1, next)));
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      show(e.key === 'Home' ? 0 : n - 1);
    } else if (e.key === 'Escape') {
      show(-1);
    }
  });
  if ('ResizeObserver' in window) {
    const ro = new ResizeObserver(() => { if (!wrap.isConnected && drawn) { ro.disconnect(); return; } draw(); });
    ro.observe(plot);
  } else {
    window.addEventListener('resize', draw);
  }
  requestAnimationFrame(draw);
  return wrap;
}
function busyGrid(heat) {
  const shift = Math.round(-new Date().getTimezoneOffset() / 60);
  const local = DAY_NAMES.map(() => new Array(24).fill(0));
  (heat || []).forEach((row, wd) => (row || []).forEach((v, h) => {
    const k = (((wd * 24 + h + shift) % 168) + 168) % 168;
    local[Math.floor(k / 24)][k % 24] += v || 0;
  }));
  return { local: local, shift: shift };
}

function heatPanel(box, heat) {
  const g = busyGrid(heat);
  const local = g.local;
  const all = [].concat.apply([], local);
  const max = Math.max(1, Math.max.apply(null, all));
  const total = all.reduce((a, b) => a + b, 0);
  let best = [1, 0, -1];
  local.forEach((row, d) => row.forEach((v, h) => { if (v > best[2]) best = [d, h, v]; }));
  const dayTotals = local.map(r => r.reduce((a, b) => a + b, 0));
  const hourTotals = new Array(24).fill(0).map((_, h) => local.reduce((a, r) => a + r[h], 0));
  const bestDay = dayTotals.indexOf(Math.max.apply(null, dayTotals));
  const bestHour = hourTotals.indexOf(Math.max.apply(null, hourTotals));
  const zone = 'UTC' + (g.shift >= 0 ? '+' : '') + g.shift;
  const readout = el('p', { class: 'heat-read', 'aria-live': 'polite' });
  const say = (d, h) => readout.replaceChildren(
    el('b', { text: DAY_NAMES[d] + ', ' + hourName(h) + ' to ' + hourName((h + 1) % 24) }),
    el('span', { text: plural(local[d][h], 'message') })
  );
  const rest = () => (total ? say(best[0], best[1]) : readout.replaceChildren(el('span', { text: 'No messages in this range yet.' })));
  const grid = el('div', { class: 'heat', role: 'img', 'aria-label': total ? 'Busiest time: ' + DAY_NAMES[best[0]] + ' around ' + hourName(best[1]) : 'No messages yet' });
  DAY_ORDER.forEach((d, r) => {
    grid.appendChild(el('span', { class: 'heat-day', text: DAY_NAMES[d].slice(0, 3) }));
    local[d].forEach((v, h) => {
      const a = v ? 0.16 + 0.84 * Math.pow(v / max, 0.7) : 0;
      const cell = el('span', { class: 'heat-cell' + (v ? '' : ' zero') + (d === best[0] && h === best[1] && total ? ' best' : ''), style: '--a:' + a.toFixed(3) + ';--i:' + (r + h) });
      cell.addEventListener('pointerenter', () => say(d, h));
      grid.appendChild(cell);
    });
  });
  grid.appendChild(el('span'));
  for (let h = 0; h < 24; h++) grid.appendChild(el('span', { class: 'heat-hour', text: h % 6 === 0 ? hourName(h) : '' }));
  grid.addEventListener('pointerleave', rest);
  rest();
  const facts = total ? [
    ['Busiest day', DAY_NAMES[bestDay]],
    ['Busiest hour', hourName(bestHour) + ' to ' + hourName((bestHour + 1) % 24)],
    ['Quietest day', DAY_NAMES[dayTotals.indexOf(Math.min.apply(null, dayTotals))]]
  ] : [];
  box.replaceChildren(
    el('h3', { text: 'Busiest hours' }),
    el('p', { class: 'hint', text: 'When members send the most messages, shown in your time zone (' + zone + '). Point at a square to see its count.' }),
    el('div', { class: 'heat-wrap' }, [
      el('div', { class: 'heat-scroll' }, [grid]),
      el('div', { class: 'heat-side' }, [
        readout,
        el('div', { class: 'heat-facts' }, facts.map(f => el('span', {}, [el('small', { text: f[0] }), el('b', { text: f[1] })]))),
        el('div', { class: 'heat-legend', 'aria-hidden': 'true' }, [el('span', { text: 'Fewer' })].concat([0.16, 0.4, 0.62, 0.82, 1].map(a => el('i', { style: '--a:' + a }))).concat([el('span', { text: 'More' })]))
      ])
    ])
  );
}

function rankList(items, fmt, empty, prefix) {
  if (!items || !items.length) return el('p', { class: 'hint rank-empty', text: empty });
  const max = Math.max(1, Math.max.apply(null, items.map(x => x.value)));
  return el('ol', { class: 'rank-list' }, items.map((x, i) => el('li', { class: x.here === false ? 'gone' : '', style: '--i:' + i }, [
    el('span', { class: 'rank-n', text: String(i + 1) }),
    el('span', { class: 'rank-main' }, [
      el('span', { class: 'rank-top' }, [el('span', { class: 'rank-name', text: (prefix || '') + x.name }), el('b', { text: fmt(x.value) })]),
      el('span', { class: 'rank-track' }, [el('i', { style: 'width:' + Math.max(3, Math.round(x.value / max * 100)) + '%' })])
    ])
  ])));
}

function chartPanel(title, big, sub, chart) {
  return el('div', { class: 'dash-panel chart-panel' }, [
    el('div', { class: 'chart-head' }, [
      el('div', { class: 'chart-title' }, [el('h3', { text: title }), el('p', { class: 'hint small', text: sub })]),
      el('b', { class: 'chart-big', text: big })
    ]),
    chart
  ]);
}

function busiestDay(labels, values, fmt) {
  let i = 0;
  values.forEach((v, k) => { if (v > values[i]) i = k; });
  return values.length && values[i] ? 'Busiest day: ' + dayLabel(labels[i]) + ', ' + fmt(values[i]) : 'Nothing counted in this range yet';
}

function buildStatistics(main, guild, data) {
  let days = data.days || 30;
  const pick = segmented(STAT_RANGES, days, 'Time range');
  const msg = status();
  main.appendChild(el('div', { class: 'stat-bar' }, [
    el('span', { class: 'stat-bar-label', text: 'Show the last' }), pick,
    el('span', { class: 'hint small stat-bar-note', text: 'Graphs use UTC days. Nexus keeps 90 days of activity, or a year with Plus or Pro.' })
  ]));
  main.appendChild(msg);
  const body = el('div', { class: 'stat-body' });
  const glanceBox = el('div', { class: 'stat-block', id: 'a-st-glance' });
  const graphBox = el('div', { class: 'stat-block', id: 'a-st-graphs' });
  const hourBox = el('section', { class: 'dash-panel stat-block heat-panel', id: 'a-st-hours' });
  const topBox = el('div', { class: 'stat-block', id: 'a-st-top' });
  const serverBox = el('div', { class: 'stat-block', id: 'a-st-server' });
  body.append(glanceBox, graphBox, hourBox, topBox, serverBox);
  main.appendChild(body);

  function fill(d) {
    const t = d.totals;
    const p = d.previous;
    const S = d.series;
    const L = d.labels;
    const span = 'vs the ' + d.days + ' days before';
    const vs = (k, flip) => {
      if (!p) return null;
      const tag = deltaTag(t[k], p[k]);
      if (!tag) return null;
      if (flip && tag.classList.contains('up')) tag.classList.replace('up', 'down');
      else if (flip && tag.classList.contains('down')) tag.classList.replace('down', 'up');
      return [tag, el('span', { text: span })];
    };
    const quiet = !(t.messages || t.voice_minutes || t.joins || t.leaves);
    glanceBox.replaceChildren(
      el('h2', { class: 'list-head ov-head', text: 'Last ' + d.days + ' days' }),
      el('div', { class: 'ov-tiles six' }, [
        ovTile('Messages', t.messages, '#b8bdf8', vs('messages')),
        ovTile('Voice time', fmtMinutes(t.voice_minutes), '#8fd3ea', vs('voice_minutes')),
        ovTile('Members who chatted', t.active_members, '#8fe0aa', vs('active_members')),
        ovTile('Active channels', t.active_channels, '#c9a7f5', vs('active_channels')),
        ovTile('Joined', t.joins, '#f5c76a', vs('joins')),
        ovTile('Left', t.leaves, '#f0a8e0', vs('leaves', true))
      ]),
      quiet ? el('div', { class: 'callout', style: 'margin-top:14px', text: 'Nothing counted in the last ' + d.days + ' days yet. Nexus starts counting once it is in your server, so check back soon.' }) : el('span')
    );

    const net = t.joins - t.leaves;
    graphBox.replaceChildren(
      el('h2', { class: 'list-head ov-head', text: 'Graphs' }),
      el('div', { class: 'chart-grid' }, [
        chartPanel('Messages per day', shortNum(t.messages), busiestDay(L, S.messages, v => plural(v, 'message')),
          lineChart(L, [{ name: 'Messages', values: S.messages, color: STAT_LINE }], { area: true, fmt: v => plural(v, 'message'), label: 'Messages per day, ' + t.messages + ' in total' })),
        chartPanel('Voice time per day', fmtMinutes(t.voice_minutes), busiestDay(L, S.voice_minutes, fmtMinutes),
          lineChart(L, [{ name: 'Voice time', values: S.voice_minutes, color: STAT_LINE }], { area: true, fmt: fmtMinutes, axis: axisMinutes, unit: 60, label: 'Voice time per day, ' + fmtMinutes(t.voice_minutes) + ' in total' })),
        chartPanel('Joins and leaves', (net > 0 ? '+' : '') + net, plural(t.joins, 'join') + ' and ' + plural(t.leaves, 'leave') + ', so ' + (net >= 0 ? 'the server grew by ' + net : 'the server shrank by ' + Math.abs(net)),
          lineChart(L, [{ name: 'Joined', values: S.joins, color: STAT_JOIN }, { name: 'Left', values: S.leaves, color: STAT_LEAVE }], { mirror: true, fmt: v => plural(v, 'member'), label: t.joins + ' joined and ' + t.leaves + ' left' })),
        chartPanel('Members who chatted', shortNum(t.active_members), 'Different people each day, ' + plural(t.active_members, 'person', 'people') + ' in total',
          lineChart(L, [{ name: 'Members', values: S.active_members, color: STAT_LINE }], { area: true, fmt: v => plural(v, 'member'), label: 'Members who chatted per day' }))
      ])
    );

    heatPanel(hourBox, d.heat);

    topBox.replaceChildren(
      el('h2', { class: 'list-head ov-head', text: 'Top members and channels' }),
      el('div', { class: 'rank-grid' }, [
        el('div', { class: 'dash-panel rank-panel' }, [el('h3', { text: 'Top chatters' }), el('p', { class: 'hint small', text: 'Most messages sent' }),
          rankList(d.top_members, v => plural(v, 'message'), 'Nobody has chatted in this range yet.')]),
        el('div', { class: 'dash-panel rank-panel' }, [el('h3', { text: 'Busiest channels' }), el('p', { class: 'hint small', text: 'Most messages' }),
          rankList(d.top_channels, v => plural(v, 'message'), 'No messages in this range yet.', '#')]),
        el('div', { class: 'dash-panel rank-panel' }, [el('h3', { text: 'Voice champions' }), el('p', { class: 'hint small', text: 'Most time in voice' }),
          rankList(d.top_voice, fmtMinutes, 'Nobody has been in voice in this range yet.')]),
        el('div', { class: 'dash-panel rank-panel' }, [el('h3', { text: 'Busiest voice channels' }), el('p', { class: 'hint small', text: 'Most time spent' }),
          rankList(d.top_voice_channels, fmtMinutes, 'No voice time in this range yet.')])
      ])
    );

    const s = d.server;
    serverBox.replaceChildren(
      el('h2', { class: 'list-head ov-head', text: 'Your server' }),
      el('div', { class: 'ov-tiles six' }, [
        ovTile('Members', s.members, '#8fd3ea'), ovTile('People', s.humans, '#8fe0aa'), ovTile('Bots', s.bots, '#c9a7f5'),
        ovTile('Channels', s.channels, '#f5c76a'), ovTile('Roles', s.roles, '#f0a8e0'), ovTile('Boosts', s.boosts, '#f3a3a4', [el('span', { text: 'Level ' + s.boost_level })])
      ]),
      el('p', { class: 'hint small ov-sub', text: [plural(s.text_channels, 'text channel'), plural(s.voice_channels, 'voice channel'), 'created ' + fmtDay(s.created), fmtSince(s.created) + ' old'].join(' · ') })
    );
  }

  fill(data);
  pick.onpick = async v => {
    if (v === days) return;
    const was = days;
    days = v;
    body.classList.add('busy');
    pick.classList.add('busy');
    msg.set('');
    try {
      const d = await dashFetch(guildPath(guild.id, '/statistics?days=' + encodeURIComponent(v)));
      fill(d);
    } catch (e) {
      if (e.loggedOut) { showLogin(e.message, true); return; }
      days = was;
      pick.set(was, false);
      msg.set(e.message, 'bad');
    } finally {
      body.classList.remove('busy');
      pick.classList.remove('busy');
    }
  };

  main.appendChild(el('h2', { class: 'list-head ov-head stat-wrap-head', text: 'Wrapped' }));
  buildWrapped(main, guild, data);
}

function buildSubscriptions(main, guild) {
  main.appendChild(el('section', { class: 'dash-panel soon-card' }, [
    el('span', { class: 'soon-badge', text: 'Coming soon' }),
    el('h3', { text: 'Subscriptions' }),
    el('p', { text: 'Premium plans for ' + guild.name + ' will be managed here: what you have, when it renews, and your receipts.' }),
    el('div', { class: 'actions' }, [el('a', { class: 'btn btn-outline', href: siteHref('premium.html'), text: 'See premium plans' })])
  ]));
}


function buildPrivacy(main, guild, data) {
  const listed = toggle('Show this server on the Nexus website', data.listed);
  const listMsg = status();
  listed.input.addEventListener('change', async () => {
    const want = listed.input.checked;
    listed.input.disabled = true;
    const done = want ? 'Saved. This server can appear on the website again.' : 'Saved. This server is hidden from the website.';
    const out = await run(null, listMsg, () => send('PUT', guildPath(guild.id, '/privacy/listing'), { listed: want }), done);
    if (!out) listed.input.checked = !want;
    listed.input.disabled = false;
  });
  main.appendChild(section('a-listing', 'Website listing', 'The Nexus home page shows the servers with the most members, with their name, icon and member count. Turn this off to keep this server off it. A change can take up to five minutes to show.', [listed, listMsg]));

  const panel = section('a-wipe', 'Data wipe', 'Ask for everything Nexus has stored about this server to be permanently deleted: cases, notes, stats, and every setting. Nexus stays in the server and starts fresh. Each server can only make one request.');
  const list = el('div', { class: 'case-list' });
  const names = { pending: ['monitoring', 'Waiting to be processed'], completed: ['resolved', 'Completed'] };
  if (!data.requests.length) list.appendChild(emptyRow('This server has no data wipe requests.'));
  data.requests.forEach(r => {
    const n = names[r.status] || ['', r.status];
    const row = el('div', { class: 'case-row' }, [
      el('div', { class: 'case-head' }, [el('span', { class: 'case-type', text: 'Data wipe request' }), el('span', { class: 'tag ' + n[0], text: n[1] }), el('span', { class: 'case-when', text: 'Asked ' + fmtDay(r.created) })]),
      el('p', { text: 'Requested by ' + r.by + (r.completed ? ' · Wiped ' + fmtDay(r.completed) : '') })
    ]);
    if (r.code) row.appendChild(el('p', { class: 'case-dur' }, ['Request number: ', el('code', { text: r.code })]));
    list.appendChild(row);
  });
  panel.appendChild(el('h4', { class: 'sub-head', text: 'Your requests' }));
  panel.appendChild(list);

  panel.appendChild(el('h4', { class: 'sub-head', text: 'Make a request' }));
  if (!data.is_owner) {
    panel.appendChild(el('div', { class: 'callout', text: 'Only the server owner can ask for a data wipe.' }));
  } else if (data.requests.length) {
    panel.appendChild(el('div', { class: 'callout' }, ['This server already has a request, and only one is allowed. If you need help with it, ask in the ', discordLink(data.support, 'support server'), '.']));
  } else {
    const lose = el('ul', { class: 'danger-list' }, ['Moderation cases and member history', 'Staff notes', 'Message, voice, join and leave stats', 'AutoMod, logging, ticket and autorole settings', 'Command permission changes', 'Giveaways, polls, reminders, starboard and your custom prefix'].map(t => el('li', { text: t })));
    const confirmBox = textInput('', { placeholder: guild.name, 'aria-label': 'Type the server name to confirm', spellcheck: 'false' });
    const go = el('button', { class: 'btn btn-danger', type: 'button', text: 'Request a data wipe' });
    go.disabled = true;
    confirmBox.addEventListener('input', () => { go.disabled = confirmBox.value.trim() !== guild.name; });
    const msg = status();
    go.addEventListener('click', async () => {
      if (!confirm('Last check: once processed, all of this server\'s Nexus data is deleted for good. There is no undo. Continue?')) return;
      const out = await run(go, msg, () => send('POST', guildPath(guild.id, '/privacy/wipe'), { confirm: confirmBox.value.trim() }), 'Request created.');
      if (out) setTimeout(() => main.reload(), 900);
    });
    panel.append(
      el('p', { class: 'hint', text: 'If you go ahead, this is erased for good once the Nexus team processes it:' }), lose,
      field('Type the server name, ' + guild.name + ', to confirm', confirmBox),
      el('div', { style: 'margin-top:14px' }, [go]), msg
    );
  }
  main.appendChild(panel);
}

const LV_LEVELS = [1, 5, 10, 20, 50, 100];
const LV_MARK = { text: '#', voice: '🔊 ', stage: '🎙️ ', forum: '💬 ', category: '📁 ' };
const LV_TAGS = ['{member}', '{member_name}', '{level}', '{old_level}', '{server}', '{next_role}', '{reward_roles}'];
const LV_IMPORT_BYTES = 2 * 1024 * 1024;

function lvTotals(curve, linear, upTo) {
  const out = [0];
  for (let l = 0; l < upTo; l++) out.push(out[l] + (curve === 'linear' ? linear : 75 + 35 * l + 5 * l * l));
  return out;
}

function lvSpan(min) {
  if (min < 60) return Math.max(1, min) + ' min';
  if (min < 2880) return fmtMinutes(min);
  return plural(Math.round(min / 1440), 'day');
}

function lvCount(n, one, many) {
  return n.toLocaleString() + ' ' + (n === 1 ? one : (many || one + 's'));
}

function lvTimes(m) {
  return 'x' + m + (m < 1 ? ' (less XP)' : m === 1 ? ' (normal)' : '');
}

function lvPlaces(data) {
  return data.places.map(p => ({ id: p.id, name: (LV_MARK[p.kind] || '#') + p.name }));
}

function lvPut(guild, body) {
  return send('PUT', guildPath(guild.id, '/leveling'), body);
}

function lvSaveBtn(text) {
  return el('button', { class: 'btn btn-primary', type: 'button', text: text });
}

function lvHead(labels) {
  return el('thead', {}, [el('tr', {}, labels.map(t => el('th', { text: t })))]);
}

async function lvDo(button, msg, busy, work, okText) {
  if (button) button.disabled = true;
  msg.set(busy);
  try {
    const out = await work();
    msg.set(okText || '', okText ? 'ok' : '');
    return out;
  } catch (e) {
    if (e.loggedOut) { showLogin(e.message, true); return undefined; }
    msg.fail(e);
    return undefined;
  } finally {
    if (button) button.disabled = false;
  }
}

function buildLeveling(main, guild, data) {
  lvSwitch(main, guild, data);
  lvEarning(main, guild, data);
  lvBoosts(main, guild, data);
  lvMessages(main, guild, data);
  lvRewards(main, guild, data);
  lvCard(main, guild, data);
  lvBoard(main, guild, data);
  lvMembers(main, guild, data);
}

function lvSwitch(main, guild, data) {
  const S = data.settings;
  const on = toggle('Turn on leveling', S.enabled);
  const msg = status();
  const note = el('p', { class: 'hint small' });
  function sync() {
    if (!S.enabled) note.textContent = 'Members do not earn XP while leveling is off. XP they already have is kept.';
    else if (!data.stats.members) note.textContent = 'Leveling is on. Nobody has earned XP yet.';
    else note.textContent = 'Leveling is on. ' + lvCount(data.stats.members, 'member has', 'members have') + ' earned ' + data.stats.xp.toLocaleString() + ' XP so far.';
  }
  on.input.addEventListener('change', async () => {
    const want = on.input.checked;
    on.input.disabled = true;
    const out = await run(null, msg, () => lvPut(guild, { enabled: want }), want ? 'Leveling is on.' : 'Leveling is off.');
    if (out) S.enabled = want;
    else on.input.checked = !want;
    on.input.disabled = false;
    sync();
  });
  sync();
  main.appendChild(section('a-lv-on', 'On or off', 'Members earn XP for chatting and time in voice, level up, and unlock roles. They can see their rank card with -rank and the top 10 with -leaderboard.', [on, note, msg]));
}

function lvEarning(main, guild, data) {
  const S = data.settings;
  const L = data.limits;
  const perMsg = numInput(S.xp_per_message, 5, 50, 'XP for each message');
  const perMin = numInput(S.xp_per_minute, 15, 150, 'Most XP a minute');
  const minLen = numInput(S.min_length, 0, 200, 'Shortest message');
  const voiceOn = toggle('Give XP for time in voice channels', S.voice_enabled);
  const voiceXp = numInput(S.voice_xp, 1, 20, 'Voice XP a minute');
  const voiceField = field('Voice XP a minute (1 to 20)', voiceXp);
  const curve = segmented([['exponential', 'Harder each level'], ['linear', 'Same every level']], S.curve, 'How levels grow');
  const curveHint = el('p', { class: 'hint small' });
  const linear = numInput(S.linear_xp, 100, 10000, 'XP for each level');
  const linearField = field('XP for each level (100 to 10,000)', linear);
  const table = el('div', { class: 'tk-table-wrap' });
  const noChans = listPicker(lvPlaces(data), L.max_ids, 'Add a channel or category...', 'channel', S.no_xp_channels);
  const noRoles = listPicker(data.roles.map(r => ({ id: r.id, name: '@' + r.name })), L.max_ids, 'Add a role...', 'role', S.no_xp_roles);
  const keep = toggle('Keep XP when a member leaves the server', S.keep_on_leave);
  const save = lvSaveBtn('Save earning XP');
  const msg = status();
  function draw() {
    voiceField.hidden = !voiceOn.input.checked;
    linearField.hidden = curve.value !== 'linear';
    curveHint.textContent = curve.value === 'linear' ? 'Every level needs the same amount of XP.' : 'Each level needs a bit more XP than the last, so high levels take real time.';
    const per = Math.min(50, Math.max(5, wholeOf(perMsg, S.xp_per_message)));
    const cap = Math.max(per, Math.min(150, wholeOf(perMin, S.xp_per_minute)));
    const step = Math.min(10000, Math.max(100, wholeOf(linear, S.linear_xp)));
    const totals = lvTotals(curve.value, step, LV_LEVELS[LV_LEVELS.length - 1]);
    table.replaceChildren(el('table', { class: 'tk-table' }, [
      lvHead(['Level', 'Total XP', 'Messages', 'Fastest, chatting nonstop']),
      el('tbody', {}, LV_LEVELS.map(l => el('tr', {}, [
        el('td', { text: String(l) }),
        el('td', { text: totals[l].toLocaleString() }),
        el('td', { text: 'About ' + Math.ceil(totals[l] / per).toLocaleString() }),
        el('td', { text: lvSpan(Math.ceil(totals[l] / cap)) })
      ])))
    ]));
  }
  voiceOn.input.addEventListener('change', draw);
  curve.onpick = draw;
  [perMsg, perMin, linear].forEach(i => i.addEventListener('input', draw));
  draw();
  save.addEventListener('click', async () => {
    const body = {
      xp_per_message: wholeOf(perMsg, -1), xp_per_minute: wholeOf(perMin, -1), min_length: wholeOf(minLen, -1),
      voice_enabled: voiceOn.input.checked, voice_xp: wholeOf(voiceXp, S.voice_xp), curve: curve.value,
      linear_xp: wholeOf(linear, S.linear_xp), no_xp_channels: noChans.get(), no_xp_roles: noRoles.get(),
      keep_on_leave: keep.input.checked
    };
    if (body.xp_per_minute > 0 && body.xp_per_minute < body.xp_per_message) return msg.set('The most XP a minute can not be lower than the XP for one message.', 'bad');
    const moved = body.curve !== S.curve || (body.curve === 'linear' && body.linear_xp !== S.linear_xp);
    const out = await run(save, msg, () => lvPut(guild, body), moved && data.rewards.length ? 'Saved. Nexus is updating reward roles for the new levels.' : 'Saved.');
    if (out) Object.assign(S, out.settings);
  });
  main.appendChild(section('a-lv-earning', 'Earning XP', 'How fast members level up. Nexus gives XP for each message, up to a limit each minute, so spamming does not help.', [
    el('h4', { class: 'sub-head', text: 'Messages' }),
    el('div', { class: 'dash-grid' }, [field('XP for each message (5 to 50)', perMsg), field('Most XP a minute (15 to 150)', perMin), field('Shortest message (characters)', minLen)]),
    el('p', { class: 'hint small', text: 'Bots, commands, and the same message sent again within 5 minutes never earn XP. Messages AutoMod removes do not count either.' }),
    el('h4', { class: 'sub-head', text: 'Voice' }),
    voiceOn,
    el('div', { class: 'dash-grid' }, [voiceField]),
    el('p', { class: 'hint small', text: 'Nobody earns voice XP alone or with only bots, while muted or deafened, or in the AFK channel. In stage channels only speakers earn it.' }),
    el('h4', { class: 'sub-head', text: 'Levels' }),
    curve, curveHint,
    el('div', { class: 'dash-grid' }, [linearField]),
    table,
    el('p', { class: 'hint small', text: 'The highest level is ' + L.max_level + '. Changing this keeps everyone\'s XP, so their level can move up or down.' }),
    el('h4', { class: 'sub-head', text: 'Where XP is off' }),
    el('div', { class: 'dash-grid' }, [field('No XP in these channels', noChans), field('No XP for members with these roles', noRoles)]),
    el('p', { class: 'hint small', text: 'Threads follow their channel, and channels follow their category, so picking a category covers every channel in it.' }),
    keep,
    el('p', { class: 'hint small', text: 'When this is off, a member\'s XP is deleted when they leave.' }),
    el('div', { class: 'form-actions' }, [save]), msg
  ]));
}

function lvBoosts(main, guild, data) {
  const L = data.limits;
  let boosts = data.boosts.map(b => Object.assign({}, b));
  const placeKind = {};
  data.places.forEach(p => { placeKind[p.id] = p.kind; });
  const label = b => (b.kind === 'role' ? '@' : (LV_MARK[placeKind[b.id]] || '#')) + b.name;
  const panel = section('a-lv-boosts', 'Boosts and events', 'Give some roles or channels more XP, or less. A member with more than one boosted role gets the biggest boost, and a channel boost multiplies on top.');
  const meterBox = el('div');
  const paused = el('div');
  const list = el('div', { class: 'lv-list' });
  const kind = segmented([['role', 'Role'], ['channel', 'Channel']], 'role', 'Boost a');
  const target = select([], '');
  target.setAttribute('aria-label', 'What to boost');
  const multOpts = data.multipliers.map(m => ({ id: String(m), name: lvTimes(m) }));
  const mult = select(multOpts);
  mult.value = '2';
  mult.setAttribute('aria-label', 'Boost');
  const add = smallBtn('Add boost');
  const save = lvSaveBtn('Save boosts');
  const msg = status();
  const roleOpts = data.roles.map(r => ({ id: r.id, name: '@' + r.name }));
  const placeOpts = lvPlaces(data);
  function fillTargets() {
    const taken = boosts.filter(b => b.kind === kind.value).map(b => b.id);
    target.replaceChildren(el('option', { value: '', text: kind.value === 'role' ? 'Pick a role...' : 'Pick a channel or category...' }));
    (kind.value === 'role' ? roleOpts : placeOpts).filter(o => taken.indexOf(o.id) < 0).forEach(o => target.appendChild(el('option', { value: o.id, text: o.name })));
  }
  function draw() {
    list.replaceChildren();
    if (!boosts.length) list.appendChild(emptyRow('No boosts yet. Everyone earns the normal amount.'));
    boosts.forEach((b, i) => {
      const pick = select(multOpts);
      pick.value = String(b.multiplier);
      pick.setAttribute('aria-label', 'Boost for ' + label(b));
      pick.addEventListener('change', () => { b.multiplier = parseFloat(pick.value); });
      const del = smallBtn('Remove', 'danger');
      del.addEventListener('click', () => { boosts.splice(i, 1); draw(); });
      const kids = [el('span', { class: 'lv-row-name', text: label(b) })];
      if (b.broken) kids.push(el('span', { class: 'gtag no', text: 'Deleted' }));
      if (b.active === false) kids.push(el('span', { class: 'gtag off', text: 'Paused' }));
      kids.push(pick, del);
      list.appendChild(el('div', { class: 'lv-row' }, kids));
    });
    const full = boosts.length >= L.boosts;
    meterBox.replaceChildren(rxMeter(boosts.length, L.boosts, 'boosts', full ? 'Remove a boost to add another.' : 'Changes are kept when you press Save boosts.'));
    const over = boosts.filter(b => b.active === false).length;
    paused.replaceChildren();
    if (over) paused.appendChild(el('div', { class: 'callout warn', text: plural(over, 'boost is', 'boosts are') + ' paused because this server\'s plan allows ' + L.boosts + '. Remove some, or upgrade to turn them back on.' }));
    add.disabled = full;
    fillTargets();
  }
  kind.onpick = fillTargets;
  add.addEventListener('click', () => {
    if (!target.value) return msg.set(kind.value === 'role' ? 'Pick a role to boost.' : 'Pick a channel to boost.', 'bad');
    const src = kind.value === 'role' ? data.roles.find(r => r.id === target.value) : data.places.find(p => p.id === target.value);
    boosts.push({ kind: kind.value, id: target.value, multiplier: parseFloat(mult.value), name: src ? src.name : 'Unknown', broken: false, active: true });
    msg.set('');
    draw();
  });
  save.addEventListener('click', async () => {
    const body = { boosts: boosts.map(b => ({ kind: b.kind, id: b.id, multiplier: b.multiplier })) };
    const out = await run(save, msg, () => lvPut(guild, body), 'Saved.');
    if (out) { boosts = out.boosts.map(b => Object.assign({}, b)); Object.assign(data.settings, out.settings); draw(); }
  });
  draw();
  panel.append(
    el('h4', { class: 'sub-head', text: 'XP boosts' }),
    meterBox, paused, list,
    el('div', { class: 'dash-field' }, [el('span', { class: 'field-label', text: 'Add a boost for a' }), kind]),
    el('div', { class: 'dash-row lv-add' }, [target, mult, add]),
    el('div', { class: 'form-actions' }, [save]), msg,
    el('h4', { class: 'sub-head', text: 'Double XP events' }),
    el('p', { class: 'hint small', text: 'Boost XP for everyone for a set time, like a Double XP weekend.' }),
    lvEventBox(guild, data)
  );
  main.appendChild(panel);
}

function lvEventBox(guild, data) {
  const box = el('div');
  if (data.event_plan && data.event_plan.locked) {
    box.appendChild(planLock('Double XP events', data.event_plan, 'Run a Double XP weekend, or any event that boosts XP for everyone for a set time.'));
    return box;
  }
  let ev = data.event;
  const now = Date.now();
  const start = el('input', { class: 'search', type: 'datetime-local', 'aria-label': 'Event start' });
  const end = el('input', { class: 'search', type: 'datetime-local', 'aria-label': 'Event end' });
  start.value = localInput(new Date(ev ? ev.start * 1000 : now));
  end.value = localInput(new Date(ev ? ev.end * 1000 : now + 2 * 86400000));
  const mult = segmented(data.event_multipliers.map(m => [String(m), 'x' + m]), String(ev ? ev.multiplier : 2), 'Event boost');
  const announce = toggle('Post when the event starts and ends', ev ? ev.announce : false);
  const chan = select(chanOptions(data.channels), 'Pick a channel...');
  chan.value = ev && ev.channel_id ? ev.channel_id : '';
  const chanField = field('Announcement channel', chan);
  const card = el('div');
  const save = lvSaveBtn('Set up event');
  const stop = smallBtn('End event', 'danger');
  const msg = status();
  function draw() {
    chanField.hidden = !announce.input.checked;
    stop.hidden = !ev;
    save.textContent = ev ? 'Save event' : 'Set up event';
    card.replaceChildren();
    if (!ev) return;
    const live = ev.active || ev.start * 1000 <= Date.now();
    card.appendChild(el('div', { class: 'gw-card lv-event' }, [
      el('div', { class: 'gw-head' }, [
        el('span', { class: 'gw-ico', 'aria-hidden': 'true', text: '⚡' }),
        el('div', { class: 'gw-title' }, [
          el('b', { text: 'x' + ev.multiplier + ' XP for everyone' }),
          el('small', { text: live ? 'Ends ' + fmtWhen(ev.end) : 'Starts ' + fmtWhen(ev.start) + ' · ends ' + fmtWhen(ev.end) })
        ]),
        el('span', { class: 'pill ' + (live ? 'run' : 'sched'), text: live ? 'Running' : 'Scheduled' })
      ]),
      ev.announce ? el('p', { class: 'gw-facts', text: 'Posts in #' + (ev.channel || 'deleted-channel') + ' when it starts and ends.' }) : null
    ].filter(Boolean)));
  }
  announce.input.addEventListener('change', draw);
  save.addEventListener('click', async () => {
    const s = Math.floor(new Date(start.value).getTime() / 1000);
    const e = Math.floor(new Date(end.value).getTime() / 1000);
    if (!isFinite(s) || !isFinite(e)) return msg.set('Pick a start and an end time.', 'bad');
    if (e <= s) return msg.set('The event has to end after it starts.', 'bad');
    if (announce.input.checked && !chan.value) return msg.set('Pick a channel for the announcements.', 'bad');
    const body = { start: s, end: e, multiplier: parseFloat(mult.value), announce: announce.input.checked, channel_id: chan.value };
    const out = await run(save, msg, () => send('PUT', guildPath(guild.id, '/leveling/event'), body), 'Saved.');
    if (out) { ev = out.event; draw(); }
  });
  stop.addEventListener('click', async () => {
    if (!confirm('End the XP event now?')) return;
    const out = await run(stop, msg, () => send('DELETE', guildPath(guild.id, '/leveling/event')), 'The event is over.');
    if (out) { ev = null; draw(); }
  });
  draw();
  box.append(card,
    el('div', { class: 'dash-grid' }, [field('Starts (your time zone)', start), field('Ends (your time zone)', end)]),
    el('div', { class: 'dash-field' }, [el('span', { class: 'field-label', text: 'Boost' }), mult]),
    announce,
    el('div', { class: 'dash-grid' }, [chanField]),
    el('p', { class: 'hint small', text: 'An event can last up to ' + data.limits.max_event_days + ' days, and multiplies on top of role and channel boosts.' }),
    el('div', { class: 'form-actions' }, [save, stop]), msg
  );
  return box;
}

function lvMessages(main, guild, data) {
  const S = data.settings;
  const L = data.limits;
  const mode = segmented([['same', 'Where they leveled up'], ['channel', 'In one channel'], ['off', 'Don\'t post']], S.announce_mode, 'Where level-up messages go');
  const modeHint = el('p', { class: 'hint small' });
  const chan = select(chanOptions(data.channels), 'Pick a channel...');
  chan.value = S.announce_channel_id || '';
  const chanField = field('Level-up channel', chan);
  const area = (value, label) => {
    const t = el('textarea', { class: 'search', rows: '3', maxlength: String(L.max_template), 'aria-label': label });
    t.value = value || '';
    return t;
  };
  const text = area(S.announce_text, 'Level-up message');
  const reward = area(S.reward_text, 'Reward message');
  const milestone = area(S.milestone_text, 'Milestone message');
  const levels = textInput(S.milestone_levels.join(', '), { maxlength: '400', placeholder: '10, 25, 50, 100', inputmode: 'numeric', 'aria-label': 'Milestone levels' });
  const embed = toggle('Send as an embed', S.announce_embed);
  const ping = toggle('Ping the member', S.announce_ping);
  const only = toggle('Only rewards and milestones', S.announce_only_rewards);
  const which = segmented([['text', 'Level up'], ['reward', 'Reward'], ['milestone', 'Milestone']], 'text', 'Which message to preview');
  const preview = el('div', { class: 'lv-pv' });
  const save = lvSaveBtn('Save level-up messages');
  const msg = status();
  let focused = text;
  [text, reward, milestone].forEach(t => {
    t.addEventListener('focus', () => { focused = t; });
    t.addEventListener('input', draw);
  });
  const tags = el('div', { class: 'chips' }, LV_TAGS.map(tag => {
    const b = el('button', { type: 'button', class: 'gtag lv-tag', text: tag, 'aria-label': 'Add ' + tag });
    b.addEventListener('click', () => {
      const t = focused;
      if (t.value.length + tag.length > L.max_template) return;
      t.setRangeText(tag, t.selectionStart, t.selectionEnd, 'end');
      t.focus();
      draw();
    });
    return b;
  }));
  const me = (main.user && main.user.name) || 'member';
  const firstReward = data.rewards.find(r => !r.broken);
  function sample(tpl, kind) {
    const lvl = kind === 'reward' && firstReward ? firstReward.level : kind === 'milestone' ? (S.milestone_levels[0] || 10) : 5;
    const next = data.rewards.find(r => r.level > lvl && !r.broken);
    const values = {
      member: '@' + me, member_name: me, level: String(lvl), old_level: String(Math.max(0, lvl - 1)), server: guild.name,
      next_role: next ? '@' + next.role_name + ' (level ' + next.level + ')' : 'nothing left',
      reward_roles: kind === 'reward' ? '@' + (firstReward ? firstReward.role_name : 'Reward role') : 'nothing new'
    };
    return String(tpl || '').replace(/\{(\w+)\}/g, (all, key) => (Object.prototype.hasOwnProperty.call(values, key) ? values[key] : all));
  }
  function draw() {
    chanField.hidden = mode.value === 'off';
    chanField.querySelector('.field-label').textContent = mode.value === 'channel' ? 'Level-up channel' : 'Backup channel (optional)';
    modeHint.textContent = {
      same: 'Nexus posts where the member leveled up. If it can\'t post there, it uses the backup channel.',
      channel: 'Every level-up message goes to one channel.',
      off: 'Members still level up and get their rewards. Nexus just doesn\'t post about it.'
    }[mode.value];
    const pick = which.value === 'reward' ? reward.value : which.value === 'milestone' ? milestone.value : text.value;
    const body = sample(pick.trim() ? pick : text.value, which.value);
    preview.replaceChildren();
    if (mode.value === 'off') { preview.appendChild(el('p', { class: 'lv-pv-off', text: 'Nexus won\'t post level-up messages.' })); return; }
    if (embed.input.checked) {
      if (ping.input.checked) preview.appendChild(el('span', { class: 'pv-ping', text: '@' + me }));
      preview.appendChild(el('div', { class: 'pv-embed', style: 'border-left-color:' + safeColor(S.card_accent) }, [el('p', { class: 'tk-pre', text: body })]));
    } else {
      preview.appendChild(el('p', { class: 'lv-pv-text tk-pre', text: body }));
    }
  }
  mode.onpick = draw;
  which.onpick = draw;
  [embed, ping].forEach(t => t.input.addEventListener('change', draw));
  draw();
  save.addEventListener('click', async () => {
    const nums = levels.value.split(/[\s,]+/).filter(Boolean).map(Number);
    if (nums.some(n => !Number.isInteger(n) || n < 1 || n > L.max_level)) return msg.set('Milestone levels have to be whole numbers from 1 to ' + L.max_level + '.', 'bad');
    if (nums.length > L.max_milestones) return msg.set('You can pick up to ' + L.max_milestones + ' milestone levels.', 'bad');
    if (mode.value === 'channel' && !chan.value) return msg.set('Pick a channel for level-up messages.', 'bad');
    if (!text.value.trim()) return msg.set('Write a level-up message.', 'bad');
    const body = {
      announce_mode: mode.value, announce_channel_id: chan.value, announce_text: text.value, reward_text: reward.value,
      milestone_text: milestone.value, milestone_levels: nums, announce_embed: embed.input.checked,
      announce_ping: ping.input.checked, announce_only_rewards: only.input.checked
    };
    const out = await run(save, msg, () => lvPut(guild, body), 'Saved.');
    if (out) { Object.assign(S, out.settings); levels.value = S.milestone_levels.join(', '); draw(); }
  });
  main.appendChild(section('a-lv-messages', 'Level-up messages', 'What Nexus posts when someone levels up. The reward and milestone messages are used instead of the normal one when they fit. Leave them empty to always use the normal one.', [
    el('div', { class: 'split' }, [
      el('div', {}, [
        el('div', { class: 'dash-field' }, [el('span', { class: 'field-label', text: 'Where they go' }), mode, modeHint]),
        el('div', { class: 'dash-grid' }, [chanField]),
        field('Level-up message', text),
        field('When they get a reward role', reward),
        field('When they reach a milestone level', milestone),
        field('Milestone levels', levels),
        el('span', { class: 'field-label', text: 'Placeholders (click to add one)' }), tags,
        el('p', { class: 'hint small', text: '{member} pings them and {member_name} is their name. {level} and {old_level} are the new and old level. {next_role} is the next reward, and {reward_roles} lists the roles they just got.' }),
        el('div', { class: 'poll-flags' }, [
          flagRow(embed, 'Puts the message in an embed with their avatar.'),
          flagRow(ping, 'Sends them a notification. Turn off to show their name without a ping.'),
          flagRow(only, 'Skips normal level-ups and only posts for rewards and milestones.')
        ]),
        el('div', { class: 'form-actions' }, [save]), msg
      ]),
      el('div', { class: 'preview-box' }, [el('p', { class: 'preview-label', text: 'Preview' }), which, preview])
    ])
  ]));
}

function lvRewards(main, guild, data) {
  const S = data.settings;
  const L = data.limits;
  let rewards = data.rewards.map(r => Object.assign({}, r));
  const panel = section('a-lv-rewards', 'Role rewards', 'Give members a role when they reach a level. Nexus adds it the moment they level up.');
  if (!data.can_manage_roles) panel.appendChild(el('div', { class: 'callout warn', text: 'Nexus needs the Manage Roles permission to give rewards.' }));
  const meterBox = el('div');
  const paused = el('div');
  const list = el('div', { class: 'lv-list' });
  const level = numInput(5, 1, L.max_level, 'Reward level');
  const role = select(data.roles.filter(r => r.assignable).map(r => ({ id: r.id, name: '@' + r.name })), 'Pick a role...');
  role.setAttribute('aria-label', 'Reward role');
  const add = smallBtn('Add reward');
  const stack = segmented([['stack', 'Keep every reward'], ['replace', 'Only keep the highest']], S.stack_rewards ? 'stack' : 'replace', 'Reward roles');
  const stackHint = el('p', { class: 'hint small' });
  const remove = toggle('Take reward roles away if a member drops below their level', S.remove_below);
  const save = lvSaveBtn('Save rewards');
  const msg = status();
  const syncBtn = smallBtn('Sync everyone now');
  const syncMsg = status();
  function draw() {
    rewards.sort((a, b) => a.level - b.level);
    list.replaceChildren();
    if (!rewards.length) list.appendChild(emptyRow('No rewards yet.'));
    rewards.forEach((r, i) => {
      const del = smallBtn('Remove', 'danger');
      del.addEventListener('click', () => { rewards.splice(i, 1); draw(); });
      const kids = [el('span', { class: 'lv-lvl', text: 'Level ' + r.level }), el('span', { class: 'lv-row-name', text: '@' + r.role_name })];
      if (r.broken) kids.push(el('span', { class: 'gtag no', text: 'Deleted' }));
      else if (r.too_high) kids.push(el('span', { class: 'gtag no', text: 'Above Nexus' }));
      if (r.active === false) kids.push(el('span', { class: 'gtag off', text: 'Paused' }));
      kids.push(del);
      list.appendChild(el('div', { class: 'lv-row' }, kids));
    });
    const full = rewards.length >= L.rewards;
    meterBox.replaceChildren(rxMeter(rewards.length, L.rewards, 'rewards', full ? 'Remove a reward to add another.' : 'Changes are kept when you press Save rewards.'));
    const over = rewards.filter(r => r.active === false).length;
    paused.replaceChildren();
    if (over) paused.appendChild(el('div', { class: 'callout warn', text: plural(over, 'reward is', 'rewards are') + ' paused because this server\'s plan allows ' + L.rewards + '. Remove some, or upgrade to turn them back on.' }));
    add.disabled = full;
    stackHint.textContent = stack.value === 'stack' ? 'Members keep every reward role they have reached.' : 'Members only keep the role for their highest reward. Lower ones are taken away.';
  }
  stack.onpick = draw;
  add.addEventListener('click', () => {
    const lv = wholeOf(level, 0);
    if (lv < 1 || lv > L.max_level) return msg.set('Pick a level from 1 to ' + L.max_level + '.', 'bad');
    if (!role.value) return msg.set('Pick a role for the reward.', 'bad');
    if (rewards.some(r => r.level === lv)) return msg.set('Level ' + lv + ' already has a reward.', 'bad');
    if (rewards.some(r => r.role === role.value)) return msg.set('That role is already a reward.', 'bad');
    const found = data.roles.find(x => x.id === role.value);
    rewards.push({ level: lv, role: role.value, role_name: found ? found.name : 'Role', broken: false, too_high: false, active: true });
    role.value = '';
    msg.set('');
    draw();
  });
  save.addEventListener('click', async () => {
    const body = { rewards: rewards.map(r => ({ level: r.level, role: r.role })), stack_rewards: stack.value === 'stack', remove_below: remove.input.checked };
    const out = await run(save, msg, () => lvPut(guild, body), 'Saved.');
    if (out) {
      rewards = out.rewards.map(r => Object.assign({}, r));
      data.rewards = out.rewards;
      Object.assign(S, out.settings);
      draw();
      if (out.syncing) { showSync(out.syncing); watch(0); }
    }
  });
  let watching = false;
  function showSync(p) {
    syncBtn.disabled = true;
    syncMsg.set(p && p.total ? 'Syncing roles: ' + p.done.toLocaleString() + ' of ' + p.total.toLocaleString() + ' members done.' : 'Syncing roles...');
  }
  async function watch(n) {
    if (watching && n === 0) return;
    watching = true;
    await new Promise(r => setTimeout(r, 5000));
    if (!panel.isConnected || n > 60) { watching = false; return; }
    try {
      const d = await dashFetch(guildPath(guild.id, '/leveling'));
      if (d.syncing) { showSync(d.syncing); watch(n + 1); return; }
      syncMsg.set('Everyone\'s reward roles are up to date.', 'ok');
    } catch (e) {
      syncMsg.set('');
    }
    watching = false;
    syncBtn.disabled = false;
  }
  syncBtn.addEventListener('click', async () => {
    const out = await lvDo(syncBtn, syncMsg, 'Starting...', () => send('POST', guildPath(guild.id, '/leveling/sync')), '');
    if (out) { showSync(out.syncing); watch(0); }
  });
  draw();
  if (data.syncing) { showSync(data.syncing); watch(0); }
  panel.append(
    meterBox, paused, list,
    el('div', { class: 'dash-row lv-add' }, [level, role, add]),
    el('div', { class: 'dash-field' }, [el('span', { class: 'field-label', text: 'When a member has more than one' }), stack, stackHint]),
    remove,
    el('p', { class: 'hint small', text: 'Nexus can only give roles below its own highest role. Server Booster and app roles can not be rewards.' }),
    el('div', { class: 'form-actions' }, [save]), msg,
    el('h4', { class: 'sub-head', text: 'Sync roles' }),
    el('p', { class: 'hint small', text: 'Added rewards after people already leveled up? Syncing gives everyone the roles that match their level now. It runs in the background.' }),
    el('div', {}, [syncBtn]), syncMsg
  );
  main.appendChild(panel);
}

function lvCard(main, guild, data) {
  const S = data.settings;
  const L = data.limits;
  let design = S.card_design;
  const grid = el('div', { class: 'lv-designs', role: 'radiogroup', 'aria-label': 'Card design' });
  const btns = data.designs.map(d => {
    const kids = [
      el('span', { class: 'lv-swatch', style: 'background:linear-gradient(135deg,' + safeColor(d.bg1) + ',' + safeColor(d.bg2) + ')' }, [
        el('b', { style: 'background:' + safeColor(d.text) }), el('i', { style: 'background:' + safeColor(d.accent) })
      ]),
      el('span', { text: d.name })
    ];
    if (d.locked) kids.push(dIcon('lock', 'lv-design-lock'));
    const b = el('button', { type: 'button', class: 'lv-design' + (d.locked ? ' locked' : ''), role: 'radio', title: d.locked ? d.name + ' needs a higher plan' : d.name }, kids);
    b.disabled = d.locked && d.key !== design;
    b.addEventListener('click', () => { design = d.key; mark(); });
    grid.appendChild(b);
    return [d.key, b];
  });
  function mark() {
    btns.forEach(x => { x[1].classList.toggle('on', x[0] === design); x[1].setAttribute('aria-checked', x[0] === design ? 'true' : 'false'); });
  }
  mark();
  const own = toggle('Use my own colour', !!S.card_accent);
  const color = el('input', { type: 'color', class: 'tk-color', 'aria-label': 'Card colour' });
  color.value = /^#[0-9a-fA-F]{6}$/.test(S.card_accent || '') ? S.card_accent : '#5865F2';
  const colorField = field('Card colour', color);
  const members = toggle('Let members pick their own design with -rank design', S.member_designs);
  const save = lvSaveBtn('Save rank card');
  const msg = status();
  const show = smallBtn('Show preview');
  const pvMsg = status();
  const pvBox = el('div', { class: 'lv-card-box' }, [el('p', { class: 'hint small', text: 'Press Show preview to see your own rank card with these settings.' })]);
  function sync() { colorField.hidden = !own.input.checked; }
  own.input.addEventListener('change', sync);
  sync();
  show.addEventListener('click', async () => {
    const body = { design: design, accent: own.input.checked ? color.value : '' };
    const out = await lvDo(show, pvMsg, 'Drawing your card...', () => send('POST', guildPath(guild.id, '/leveling/preview'), body), '');
    if (out && typeof out.image === 'string' && out.image.indexOf('data:image/png;base64,') === 0) {
      pvBox.replaceChildren(el('img', { class: 'lv-card-img', src: out.image, alt: 'Your rank card', width: '1000', height: '300' }));
    }
  });
  save.addEventListener('click', async () => {
    const body = { card_design: design, card_accent: own.input.checked ? color.value : '', member_designs: members.input.checked };
    const out = await run(save, msg, () => lvPut(guild, body), 'Saved.');
    if (out) Object.assign(S, out.settings);
  });
  const locked = data.designs.filter(d => d.locked).length;
  const count = el('p', { class: 'hint small' }, [L.designs + ' of ' + data.designs.length + ' designs on this server\'s plan.']);
  if (locked) count.append(' ', el('a', { class: 'inline', href: siteHref('premium.html'), text: 'Get more designs' }));
  main.appendChild(section('a-lv-card', 'Rank card', 'The card members see when they use -rank. Pick the design the server uses.', [
    count, grid,
    own, el('div', { class: 'dash-grid' }, [colorField]),
    el('p', { class: 'hint small', text: 'The colour is used for the XP bar, and for level-up and leaderboard embeds.' }),
    members,
    el('p', { class: 'hint small', text: 'Members can only pick from the designs this server\'s plan has.' }),
    el('div', { class: 'form-actions' }, [save, show]), msg,
    pvBox, pvMsg
  ]));
}

function lvBoard(main, guild, data) {
  const S = data.settings;
  const chan = select(chanOptions(data.channels), 'Pick a channel...');
  chan.value = S.board_channel_id || '';
  const daily = toggle('Every day', S.board_daily);
  const weekly = toggle('Every week', S.board_weekly);
  const monthly = toggle('Every month', S.board_monthly);
  const size = segmented([['3', 'Top 3'], ['5', 'Top 5'], ['10', 'Top 10']], String(S.board_size), 'How many people');
  const climber = toggle('Biggest climber', S.board_climber);
  const voice = toggle('Most time in voice', S.board_voice);
  const fresh = toggle('New on the board', S.board_new);
  const ping = toggle('Ping the winners', S.board_ping);
  const save = lvSaveBtn('Save leaderboard posts');
  const msg = status();
  const postMsg = status();
  const postBtns = [['daily', 'Post today so far'], ['weekly', 'Post this week so far'], ['monthly', 'Post this month so far']].map(p => {
    const b = smallBtn(p[1]);
    b.dataset.period = p[0];
    return b;
  });
  let waitUntil = Date.now() + (data.post_wait || 0) * 1000;
  let timer = null;
  let panel = null;
  function tick(quiet) {
    clearTimeout(timer);
    const left = Math.ceil((waitUntil - Date.now()) / 1000);
    postBtns.forEach(b => { b.disabled = left > 0; });
    if (left <= 0) { if (!quiet) postMsg.set(''); return; }
    if (!quiet) postMsg.set('You can post again in ' + Math.ceil(left / 60) + ' min.');
    timer = setTimeout(() => { if (panel && panel.isConnected) tick(false); }, Math.min(left * 1000, 15000));
  }
  postBtns.forEach(b => b.addEventListener('click', async () => {
    if (!S.board_channel_id) return postMsg.set('Pick a channel and save first.', 'bad');
    const out = await lvDo(b, postMsg, 'Posting...', () => send('POST', guildPath(guild.id, '/leveling/post'), { period: b.dataset.period }), 'Posted.');
    if (out) { waitUntil = Date.now() + (out.post_wait || 600) * 1000; tick(true); }
  }));
  save.addEventListener('click', async () => {
    const body = {
      board_channel_id: chan.value, board_daily: daily.input.checked, board_weekly: weekly.input.checked,
      board_monthly: monthly.input.checked, board_size: parseInt(size.value, 10), board_climber: climber.input.checked,
      board_voice: voice.input.checked, board_new: fresh.input.checked, board_ping: ping.input.checked
    };
    if ((body.board_daily || body.board_weekly || body.board_monthly) && !body.board_channel_id) return msg.set('Pick a channel for the leaderboard posts.', 'bad');
    const out = await run(save, msg, () => lvPut(guild, body), 'Saved.');
    if (out) Object.assign(S, out.settings);
  });
  panel = section('a-lv-board', 'Leaderboard posts', 'Nexus can post the top members of the day, week or month in a channel. Members can check the top 10 any time with -leaderboard.', [
    el('div', { class: 'dash-grid' }, [field('Post in', chan)]),
    el('div', { class: 'poll-flags' }, [
      flagRow(daily, 'Posts yesterday\'s top members each day.'),
      flagRow(weekly, 'Posts last week\'s top members each Monday.'),
      flagRow(monthly, 'Posts last month\'s top members on the 1st.')
    ]),
    el('div', { class: 'dash-field' }, [el('span', { class: 'field-label', text: 'How many people' }), size]),
    el('div', { class: 'poll-flags' }, [
      flagRow(climber, 'Who moved up the most places since the last board.'),
      flagRow(voice, 'Who spent the most time in voice.'),
      flagRow(fresh, 'Who was not on the last board.'),
      flagRow(ping, 'Mentions the people on the board.')
    ]),
    el('p', { class: 'hint small', text: 'Days, weeks and months end at midnight UTC. Posts go out within a few hours after that.' }),
    el('div', { class: 'form-actions' }, [save]), msg,
    el('h4', { class: 'sub-head', text: 'Post now' }),
    el('p', { class: 'hint small', text: 'Post the board so far in the channel above. You can do this once every 10 minutes.' }),
    el('div', { class: 'gw-actions' }, postBtns), postMsg
  ]);
  main.appendChild(panel);
  tick(false);
}

function lvMembers(main, guild, data) {
  const panel = section('a-lv-members', 'Members', 'Look up anyone\'s XP and change it. Every change shows in the dashboard log.');
  const q = textInput('', { maxlength: '100', placeholder: 'Search by name or ID', 'aria-label': 'Search members' });
  const go = smallBtn('Search');
  const tableBox = el('div', { class: 'tk-table-wrap' });
  const pager = el('div', { class: 'gw-actions' });
  const editor = el('div');
  let page = 0;
  let query = '';
  async function load() {
    tableBox.replaceChildren(emptyRow('Loading...'));
    pager.replaceChildren();
    let d;
    try {
      d = await dashFetch(guildPath(guild.id, '/leveling/members?page=' + page + (query ? '&q=' + encodeURIComponent(query) : '')));
    } catch (e) {
      if (e.loggedOut) { showLogin(e.message, true); return; }
      tableBox.replaceChildren(emptyRow(e.message));
      return;
    }
    if (!d.members.length) { tableBox.replaceChildren(emptyRow(query ? 'Nobody matches that search.' : 'Nobody has XP yet.')); return; }
    const rows = d.members.map(m => {
      const edit = smallBtn('Change XP');
      edit.addEventListener('click', () => openEditor(m));
      const who = [];
      const ava = safeIcon(m.avatar);
      if (ava) who.push(el('img', { class: 'lv-ava', src: ava, alt: '', width: '24', height: '24', loading: 'lazy' }));
      who.push(el('span', { text: m.in_server ? m.name : 'Left the server (' + m.id + ')' }));
      return el('tr', {}, [
        el('td', { text: m.rank ? '#' + m.rank : '-' }),
        el('td', {}, [el('span', { class: 'lv-who' }, who)]),
        el('td', { text: String(m.level) }),
        el('td', { text: m.xp.toLocaleString() }),
        el('td', { text: m.messages.toLocaleString() }),
        el('td', { text: fmtMinutes(m.voice) }),
        el('td', {}, [edit])
      ]);
    });
    tableBox.replaceChildren(el('table', { class: 'tk-table' }, [lvHead(['Rank', 'Member', 'Level', 'XP', 'Messages', 'Voice', '']), el('tbody', {}, rows)]));
    if (d.pages > 1) {
      const prev = smallBtn('Previous');
      const next = smallBtn('Next');
      prev.disabled = d.page <= 0;
      next.disabled = d.page >= d.pages - 1;
      prev.addEventListener('click', () => { page = Math.max(0, d.page - 1); load(); });
      next.addEventListener('click', () => { page = d.page + 1; load(); });
      pager.append(prev, next, el('span', { class: 'hint small', text: 'Page ' + (d.page + 1) + ' of ' + d.pages + ' · ' + lvCount(d.total, 'member') }));
    }
  }
  function openEditor(m) {
    const name = m.in_server ? m.name : m.id;
    const action = segmented([['give', 'Give'], ['take', 'Take'], ['set', 'Set to'], ['reset', 'Reset']], 'give', 'What to do');
    const amount = numInput(100, 0, 1000000000, 'Amount of XP');
    const amountField = field('XP', amount);
    const apply = el('button', { class: 'btn btn-primary btn-small', type: 'button', text: 'Apply' });
    const close = smallBtn('Close');
    const emsg = status();
    const now = el('p', { class: 'hint small', text: 'Now ' + m.xp.toLocaleString() + ' XP, level ' + m.level + '.' });
    function sync() { amountField.hidden = action.value === 'reset'; }
    action.onpick = sync;
    sync();
    apply.addEventListener('click', async () => {
      const body = { action: action.value };
      if (action.value !== 'reset') {
        body.amount = wholeOf(amount, -1);
        if (body.amount < (action.value === 'set' ? 0 : 1)) return emsg.set('Pick how much XP.', 'bad');
      } else if (!confirm('Reset all of ' + name + '\'s XP? This can not be undone.')) {
        return;
      }
      const out = await run(apply, emsg, () => send('POST', guildPath(guild.id, '/leveling/members/' + encodeURIComponent(m.id)), body), 'Done.');
      if (out) {
        m.xp = out.xp;
        m.level = out.level;
        now.textContent = 'Now ' + out.xp.toLocaleString() + ' XP, level ' + out.level + '.';
        emsg.set(name + ' now has ' + out.xp.toLocaleString() + ' XP.', 'ok');
        load();
      }
    });
    close.addEventListener('click', () => editor.replaceChildren());
    editor.replaceChildren(el('div', { class: 'gw-card lv-edit' }, [
      el('div', { class: 'gw-title' }, [el('b', { text: 'Change XP for ' + name })]), now,
      el('div', { class: 'dash-field' }, [el('span', { class: 'field-label', text: 'What to do' }), action]),
      el('div', { class: 'dash-grid' }, [amountField]),
      el('div', { class: 'gw-actions' }, [apply, close]), emsg
    ]));
    editor.scrollIntoView({ behavior: REDUCED ? 'auto' : 'smooth', block: 'nearest' });
  }
  go.addEventListener('click', () => { query = q.value.trim(); page = 0; load(); });
  q.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); go.click(); } });

  const file = el('input', { type: 'file', accept: '.csv,.txt,text/csv,text/plain', class: 'lv-file', 'aria-label': 'CSV file' });
  const check = smallBtn('Check file');
  const importMsg = status();
  const importBox = el('div');
  check.addEventListener('click', async () => {
    const f = file.files && file.files[0];
    importBox.replaceChildren();
    if (!f) return importMsg.set('Pick a file first.', 'bad');
    if (f.size > LV_IMPORT_BYTES) return importMsg.set('The file is too big. It can be up to 2 MB.', 'bad');
    let text;
    try { text = await f.text(); } catch (e) { return importMsg.set('That file could not be read.', 'bad'); }
    if (new Blob([JSON.stringify({ text: text, apply: true })]).size > LV_IMPORT_BYTES) return importMsg.set('The file is too big. It can be up to 2 MB.', 'bad');
    const path = guildPath(guild.id, '/leveling/import');
    const out = await lvDo(check, importMsg, 'Reading the file...', () => send('POST', path, { text: text, apply: false }), '');
    if (!out) return;
    importMsg.set(lvCount(out.rows, 'member') + ' found' + (out.skipped ? ', ' + lvCount(out.skipped, 'row') + ' skipped' : '') + '.', 'ok');
    if (!out.rows) return;
    const apply = lvSaveBtn('Import ' + lvCount(out.rows, 'member'));
    apply.addEventListener('click', async () => {
      if (!confirm('Replace the XP of ' + lvCount(out.rows, 'member') + ' with the XP in the file?')) return;
      const done = await lvDo(apply, importMsg, 'Importing...', () => send('POST', path, { text: text, apply: true }), 'Imported XP for ' + lvCount(out.rows, 'member') + '.');
      if (done) { importBox.replaceChildren(); file.value = ''; page = 0; query = ''; q.value = ''; load(); }
    });
    importBox.append(
      el('p', { class: 'hint small', text: 'The first ' + plural(out.sample.length, 'row') + ':' }),
      el('div', { class: 'tk-table-wrap' }, [el('table', { class: 'tk-table' }, [
        lvHead(['Member', 'XP', 'Level']),
        el('tbody', {}, out.sample.map(s => el('tr', {}, [el('td', { text: s.name }), el('td', { text: s.xp.toLocaleString() }), el('td', { text: String(s.level) })])))
      ])]),
      el('div', { class: 'form-actions' }, [apply])
    );
  });

  const confirmBox = textInput('', { placeholder: guild.name, 'aria-label': 'Type the server name to confirm', spellcheck: 'false' });
  const wipe = el('button', { class: 'btn btn-danger', type: 'button', text: 'Reset everyone\'s XP' });
  const wipeMsg = status();
  wipe.disabled = true;
  confirmBox.addEventListener('input', () => { wipe.disabled = confirmBox.value.trim().toLowerCase() !== guild.name.trim().toLowerCase(); });
  wipe.addEventListener('click', async () => {
    if (!confirm('Reset XP for everyone in ' + guild.name + '? Everyone goes back to level 0 and their XP history is deleted. This can not be undone.')) return;
    const out = await run(wipe, wipeMsg, () => send('POST', guildPath(guild.id, '/leveling/reset'), { confirm: confirmBox.value.trim() }), 'Done.');
    if (out) {
      wipeMsg.set('Reset XP for ' + lvCount(out.count, 'member') + '.', 'ok');
      confirmBox.value = '';
      wipe.disabled = true;
      editor.replaceChildren();
      page = 0;
      load();
    }
  });

  panel.append(
    el('div', { class: 'dash-row' }, [q, go]),
    tableBox, pager, editor,
    el('details', { class: 'fold' }, [
      el('summary', {}, [el('span', { text: 'Import XP from a file' }), el('small', { text: 'Bring levels over from another bot with a CSV file.' })]),
      el('div', { class: 'fold-body' }, [
        el('p', { class: 'hint small', text: 'Each row needs a member\'s user ID, then their XP, like 123456789012345678,1500. Members who are not in the server are skipped. Imported XP replaces what they have now. Up to ' + data.limits.max_import.toLocaleString() + ' rows and 2 MB.' }),
        el('div', { class: 'dash-row' }, [file, check]), importMsg, importBox
      ])
    ]),
    el('details', { class: 'fold' }, [
      el('summary', {}, [el('span', { text: 'Reset everyone\'s XP' }), el('small', { text: 'Start the whole server over from level 0.' })]),
      el('div', { class: 'fold-body' }, [
        field('Type the server name, ' + guild.name + ', to confirm', confirmBox),
        el('div', { style: 'margin-top:14px' }, [wipe]), wipeMsg
      ])
    ])
  );
  main.appendChild(panel);
  load();
}

const AI_SCORES = [['intelligence', 'Intelligence'], ['speed', 'Speed'], ['tokens', 'Token usage']];

function aiScoreColor(n, lowIsGood) {
  const v = Math.max(0, Math.min(100, n));
  return 'hsl(' + Math.round((lowIsGood ? 100 - v : v) * 1.3) + ', 78%, 55%)';
}

function aiModel(data, id) {
  return data.models.find(m => m.id === id) || data.models.find(m => m.id === data.default);
}

function aiEffortName(model, effort) {
  const e = model.efforts.find(x => x.id === effort);
  return e ? 'Effort: ' + e.name : 'No effort setting';
}

function aiTipCard(model, data) {
  const rows = AI_SCORES.map(s => {
    const n = model[s[0]];
    const c = aiScoreColor(n, s[0] === 'tokens');
    return el('div', { class: 'ai-score' }, [
      el('span', { class: 'ai-score-name', text: s[1] }),
      el('span', { class: 'ai-bar', 'aria-hidden': 'true' }, [el('i', { style: 'width:' + n + '%;background:' + c })]),
      el('b', { style: 'color:' + c, text: n + '/100' })
    ]);
  });
  const kids = [el('b', { class: 'ai-tip-name', text: model.name }), el('p', { class: 'ai-tip-about', text: model.about })].concat(rows);
  if (model.id !== data.default && model.cost > 1) kids.push(el('p', { class: 'ai-tip-note', text: 'Uses your daily AI allowance about ' + model.cost + 'x faster than GPT-6 Luna.' }));
  if (model.locked) kids.push(el('p', { class: 'ai-tip-note warn', text: 'Needs ' + (model.need || 'Pro') + '.' }));
  if (model.unavailable) kids.push(el('p', { class: 'ai-tip-note warn', text: 'OpenAI turned this model down recently, so Nexus used GPT-6 Luna instead.' }));
  return kids;
}

function buildAI(main, guild, data) {
  const fixed = (data.fixed || []).map(f => {
    const row = el('button', { class: 'ai-feat fixed-model', type: 'button' }, [
      el('span', { class: 'ai-feat-text' }, [el('b', { text: f.name }), el('small', { text: f.about })]),
      el('span', { class: 'ai-feat-pick' }, [el('span', { class: 'ai-chip' }, [dIcon('lock'), f.model]), el('small', { text: 'Can\'t be changed' })])
    ]);
    row.addEventListener('click', () => main.go(f.page, f.page === 'moderation' ? 'a-img-safety' : undefined));
    return row;
  });
  if (data.locked) {
    main.appendChild(section('a-ai-models', 'AI', null, [
      planLock('AI features', data.plan, 'Pick AI models, use the ask command, get AI moderation, ticket summaries and AI reactions, and manage token limits.'),
      el('div', { class: 'ai-feats', style: 'margin-top:14px' }, fixed)
    ]));
    return;
  }
  const panel = section('a-ai-models', 'Models', 'Every AI feature uses GPT-6 Luna unless you pick another model. Click a feature to change its model and how hard it thinks before it answers.');
  if (!data.ready) panel.appendChild(el('div', { class: 'callout warn', text: 'AI is not set up on Nexus right now, so AI features are paused. Your choices are still saved.' }));
  panel.appendChild(el('p', { class: 'hint small', text: 'Bigger models and higher effort use up your daily tokens faster.' }));
  const list = el('div', { class: 'ai-feats' });
  function draw() {
    list.replaceChildren.apply(list, data.features.map(f => {
      const model = aiModel(data, f.model);
      const row = el('button', { class: 'ai-feat', type: 'button', 'aria-haspopup': 'dialog' }, [
        el('span', { class: 'ai-feat-text' }, [el('b', { text: f.name }), el('small', { text: f.about })]),
        el('span', { class: 'ai-feat-pick' }, [
          el('span', { class: 'ai-chip', text: model.name }),
          el('small', { text: f.locked ? 'Needs ' + ((f.plan && f.plan.need_name) || 'Plus') : aiEffortName(model, f.effort) })
        ])
      ]);
      if (f.locked) {
        row.disabled = true;
        row.title = f.name + ' needs ' + ((f.plan && f.plan.need_name) || 'Plus') + ' or Pro.';
      } else {
        row.addEventListener('click', () => openAIPicker(guild, data, f, draw));
      }
      return row;
    }).concat(fixed));
  }
  draw();
  panel.appendChild(list);
  main.appendChild(panel);
  buildAIUsage(main, guild, data);
}

function aiTokens(n) { return (Number(n) || 0).toLocaleString(); }

function buildAIUsage(main, guild, data) {
  let M = data.manager;
  if (!M) return;
  const panel = section('a-ai-usage', 'Token usage', 'See how many AI tokens this server used today, and set how many each role or member can use a day.');
  const meter = el('div', {});
  const feats = el('div', { class: 'ai-use-feats' });
  const limits = el('div', { class: 'case-list' });
  const people = el('div', {});
  const msg = status();
  const path = p => guildPath(guild.id, '/ai/usage/' + p);

  function readTokens(input) {
    const text = input.value.trim();
    const n = Number(text);
    if (text === '' || !Number.isInteger(n) || (n !== 0 && (n < M.min_limit || n > M.max_limit))) {
      msg.set('Pick a limit from ' + aiTokens(M.min_limit) + ' to ' + aiTokens(M.max_limit) + ' tokens, or 0 to block AI.', 'bad');
      input.focus();
      return null;
    }
    return n;
  }
  async function change(btn, body, okText) {
    const out = await run(btn, msg, () => send('PUT', path('limit'), body), okText);
    if (out) { M = out.manager; draw(); }
    return out;
  }

  function limitRow(kind, id, name, tokens, note) {
    const input = numInput(tokens === null ? '' : tokens, 0, M.max_limit, 'Tokens a day for ' + name);
    if (tokens === null) input.placeholder = 'No limit';
    const save = smallBtn('Save');
    save.addEventListener('click', () => {
      const n = readTokens(input);
      if (n !== null) change(save, { kind: kind, target: id, tokens: n }, 'Saved.');
    });
    const kids = [input, save];
    if (tokens !== null) {
      const remove = smallBtn('Remove', 'danger');
      remove.addEventListener('click', () => change(remove, { kind: kind, target: id, tokens: null }, 'Removed.'));
      kids.push(remove);
    }
    return el('div', { class: 'case-row ai-limit' }, [
      el('div', { class: 'ai-limit-who' }, [el('b', { text: name }), el('small', { text: tokens === 0 ? 'Can\'t use AI' : note })]),
      el('div', { class: 'ai-limit-set' }, kids)
    ]);
  }

  function draw() {
    const u = M.usage;
    const pct = u.limit ? Math.min(100, Math.round(u.used / u.limit * 100)) : 0;
    meter.replaceChildren(el('div', { class: 'meter-card' }, [
      el('div', { class: 'meter-top' }, [
        el('span', {}, [el('b', { text: aiTokens(u.left) }), ' of ' + aiTokens(u.limit) + ' tokens left today']),
        el('span', { class: 'hint', text: 'Resets ' + fmtIn(u.resets) + '.' })
      ]),
      el('div', { class: 'meter', role: 'img', 'aria-label': pct + '% used' }, [el('i', { style: 'width:' + pct + '%' })])
    ]));
    feats.replaceChildren.apply(feats, M.by_feature.map(f => el('div', { class: 'ai-use-feat' }, [el('small', { text: f.name }), el('b', { text: aiTokens(f.used) })])));
    limits.replaceChildren.apply(limits, [limitRow('everyone', null, 'Everyone', M.everyone, 'Each member without a limit below')].concat(
      M.limits.map(l => limitRow(l.kind, l.id, (l.kind === 'role' ? '@' : '') + l.name, l.tokens, l.kind === 'role' ? 'Each member with this role' : 'Member'))));
    if (!M.members.length) {
      people.replaceChildren(emptyRow('No member has used AI today.'));
      return;
    }
    const body = el('tbody', {}, M.members.map(p => {
      const reset = smallBtn('Reset');
      reset.setAttribute('aria-label', 'Reset ' + p.name);
      reset.disabled = !p.counted;
      reset.addEventListener('click', async () => {
        const out = await run(reset, msg, () => send('POST', path('reset'), { user: p.id }), 'Reset.');
        if (out) { M = out.manager; draw(); }
      });
      const cap = p.limit === null ? 'No limit' : (p.limit === 0 ? 'Blocked' : aiTokens(p.counted) + ' of ' + aiTokens(p.limit));
      return el('tr', {}, [el('td', { text: p.name }), el('td', { text: aiTokens(p.used) }), el('td', { text: cap }), el('td', {}, [reset])]);
    }));
    people.replaceChildren(el('div', { class: 'tk-table-wrap' }, [el('table', { class: 'tk-table ai-people' }, [
      el('thead', {}, [el('tr', {}, ['Member', 'Used today', 'Towards their limit', ''].map(t => el('th', { text: t })))]), body
    ])]));
  }

  const kind = segmented([['role', 'Role'], ['member', 'Member']], 'role', 'Who the limit is for');
  const roleSel = select(data.roles.map(r => ({ id: r.id, name: '@' + r.name })), 'Pick a role...');
  roleSel.setAttribute('aria-label', 'Role');
  const who = textInput('', { maxlength: '100', placeholder: 'Username or user ID', 'aria-label': 'Member' });
  who.hidden = true;
  const amount = numInput('', 0, M.max_limit, 'Tokens a day');
  amount.placeholder = 'Tokens a day';
  const add = el('button', { class: 'btn btn-primary btn-small', type: 'button', text: 'Add limit' });
  kind.onpick = v => { roleSel.hidden = v !== 'role'; who.hidden = v !== 'member'; };
  add.addEventListener('click', async () => {
    const target = kind.value === 'role' ? roleSel.value : who.value.trim();
    if (!target) { msg.set(kind.value === 'role' ? 'Pick a role first.' : 'Type a username or user ID first.', 'bad'); return; }
    const n = readTokens(amount);
    if (n === null) return;
    const out = await change(add, { kind: kind.value, target: target, tokens: n }, 'Added.');
    if (out) { roleSel.value = ''; who.value = ''; amount.value = ''; }
  });

  draw();
  panel.append(meter, feats,
    el('h4', { class: 'tk-sub', text: 'Daily limits' }),
    el('p', { class: 'hint small', text: 'A member\'s own limit comes first, then their highest role limit, then the limit for everyone. Set 0 to stop someone using AI. Limits cover the ask command and ticket summaries. AI reactions only use the server\'s tokens.' }),
    limits,
    el('div', { class: 'ai-limit-add' }, [kind, roleSel, who, amount, add]), msg,
    el('h4', { class: 'tk-sub', text: 'Who used AI today' }),
    el('p', { class: 'hint small', text: 'Reset lets a member start their own limit again today. It does not give the server more tokens.' }),
    people);
  main.appendChild(panel);
}

function openAIPicker(guild, data, feature, onSaved) {
  let pickedModel = aiModel(data, feature.model).id;
  let pickedEffort = feature.effort;
  let opener = document.activeElement;
  const close = el('button', { class: 'modal-x', type: 'button', 'aria-label': 'Close', text: '×' });
  const fams = segmented([['all', 'All']].concat(data.families.map(f => [f.id, f.name])), 'all', 'Model family');
  const grid = el('div', { class: 'ai-models', role: 'radiogroup', 'aria-label': 'Models' });
  const effortBox = el('div', { class: 'ai-effort' });
  const msg = status();
  const save = el('button', { class: 'btn btn-primary', type: 'button', text: 'Save' });
  const cancel = el('button', { class: 'btn btn-outline', type: 'button', text: 'Cancel' });
  const tip = el('div', { class: 'ai-tip', role: 'tooltip', hidden: '' });
  const box = el('div', { class: 'modal-box ai-modal-box', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'ai-pick-title' }, [
    close,
    el('p', { class: 'eyebrow', text: 'AI model' }),
    el('h2', { id: 'ai-pick-title', text: feature.name }),
    el('p', { class: 'modal-lead', text: 'Pick the model ' + feature.name + ' uses. Hover over a model to see what it is good at.' }),
    fams, grid,
    el('h4', { class: 'ai-sub', text: 'Effort' }), effortBox,
    el('div', { class: 'ai-actions' }, [save, cancel]), msg
  ]);
  const overlay = el('div', { class: 'modal', hidden: '' }, [box, tip]);

  function showTip(btn, model) {
    tip.replaceChildren.apply(tip, aiTipCard(model, data));
    tip.hidden = false;
    const r = btn.getBoundingClientRect();
    const w = tip.offsetWidth, h = tip.offsetHeight;
    let left = Math.min(Math.max(8, r.left + r.width / 2 - w / 2), window.innerWidth - w - 8);
    let top = r.top - h - 10;
    if (top < 8) top = Math.min(r.bottom + 10, window.innerHeight - h - 8);
    tip.style.left = left + 'px';
    tip.style.top = top + 'px';
  }
  function hideTip() { tip.hidden = true; }

  function drawEffort() {
    const model = aiModel(data, pickedModel);
    if (!model.efforts.length) {
      pickedEffort = 'none';
      effortBox.replaceChildren(el('p', { class: 'hint small', text: model.name + ' does not think before it answers, so it has no effort setting.' }));
      return;
    }
    if (!model.efforts.some(e => e.id === pickedEffort)) pickedEffort = model.efforts[0].id;
    const seg = segmented(model.efforts.map(e => [e.id, e.name]), pickedEffort, 'Effort');
    seg.onpick = v => { pickedEffort = v; };
    effortBox.replaceChildren(seg, el('p', { class: 'hint small', text: 'Higher effort thinks longer before answering. It can be smarter, but it is slower and uses more tokens.' }));
  }

  function drawGrid() {
    const fam = fams.value;
    grid.replaceChildren.apply(grid, data.models.filter(m => fam === 'all' || m.family === fam).map(m => {
      const on = m.id === pickedModel;
      const b = el('button', { class: 'ai-model' + (on ? ' on' : '') + (m.locked ? ' locked' : ''), type: 'button', role: 'radio', 'aria-checked': on ? 'true' : 'false', 'aria-disabled': m.locked ? 'true' : 'false' }, [
        el('b', { text: m.name }),
        m.locked ? el('small', { class: 'warn', text: 'Needs ' + (m.need || 'Pro') }) : m.id === data.default ? el('small', { text: 'Default' }) : (m.unavailable ? el('small', { class: 'warn', text: 'Not working' }) : null)
      ].filter(Boolean));
      b.addEventListener('mouseenter', () => showTip(b, m));
      b.addEventListener('mouseleave', hideTip);
      b.addEventListener('focus', () => showTip(b, m));
      b.addEventListener('blur', hideTip);
      b.addEventListener('click', () => {
        if (m.locked) { msg.set(m.name + ' needs ' + (m.need || 'Pro') + '.', 'bad'); return; }
        pickedModel = m.id;
        grid.querySelectorAll('.ai-model').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', x === b ? 'true' : 'false'); });
        drawEffort();
      });
      return b;
    }));
  }

  function hide() {
    hideTip();
    overlay.classList.remove('show');
    document.removeEventListener('keydown', onKey);
    setTimeout(() => overlay.remove(), REDUCED ? 0 : 220);
    if (opener && opener.focus) opener.focus();
  }
  function onKey(e) {
    if (e.key === 'Escape') { hide(); return; }
    if (e.key === 'Tab') {
      const items = Array.from(box.querySelectorAll('button:not([disabled])'));
      const first = items[0], last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  }

  fams.onpick = () => { hideTip(); drawGrid(); };
  box.addEventListener('scroll', hideTip);
  close.addEventListener('click', hide);
  cancel.addEventListener('click', hide);
  overlay.addEventListener('click', e => { if (e.target === overlay) hide(); });
  save.addEventListener('click', async () => {
    const out = await run(save, msg, () => send('PUT', guildPath(guild.id, '/ai/' + encodeURIComponent(feature.id)), { model: pickedModel, effort: pickedEffort }));
    if (!out) return;
    feature.model = out.model;
    feature.effort = out.effort;
    onSaved();
    opener = null;
    hide();
  });

  drawGrid();
  drawEffort();
  document.body.appendChild(overlay);
  overlay.hidden = false;
  requestAnimationFrame(() => overlay.classList.add('show'));
  document.addEventListener('keydown', onKey);
  close.focus({ preventScroll: true });
}

function showOffline() {
  setHero(true);
  const root = dashClear();
  root.appendChild(el('div', { class: 'login-card dash-down' }, [
    el('div', { class: 'login-glow', 'aria-hidden': 'true' }),
    el('span', { class: 'down-icon', 'aria-hidden': 'true', text: '🔌' }),
    el('h2', { text: 'The dashboard is down right now' }),
    el('p', { class: 'hint', text: 'Nexus could not be reached, so nothing can be loaded or changed at the moment. This page reconnects by itself as soon as Nexus is back.' }),
    el('a', { class: 'btn btn-primary btn-lg', href: siteHref('status.html'), text: 'Check the status page' })
  ]));
}

function waitForLive(timeoutMs) {
  return new Promise(resolve => {
    if (typeof Live === 'undefined') return resolve(true);
    let done = false;
    const finish = v => { if (!done) { done = true; resolve(v); } };
    Live.subscribe(live => finish(!live.error && !!(live.stats && live.stats.online)));
    setTimeout(() => finish(true), timeoutMs);
  });
}

async function enter(user) {
  let place = null;
  try {
    place = JSON.parse(sessionStorage.getItem(PLACE_KEY) || 'null');
    sessionStorage.removeItem(PLACE_KEY);
  } catch (e) {}
  if (place && typeof place.guild === 'string' && Date.now() - Number(place.at) < 900000) {
    try {
      const guild = (await loadGuilds(true)).find(g => g.id === place.guild);
      if (guild) return showAdmin(user, guild, place.page);
    } catch (e) {}
  }
  return showGuilds(user);
}

async function startUser() {
  try {
    const me = await dashFetch('/api/me');
    showGuilds(me);
  } catch (e) {
    showLogin(e.loggedOut ? null : e.message, !e.loggedOut);
  }
}

async function initDashboard() {
  if (FRAMED || !dashRoot()) return;
  const params = new URLSearchParams(location.hash.slice(1));
  const ticket = params.get('ticket');
  const error = params.get('error');
  if (ticket || error) history.replaceState(null, '', location.pathname);

  if (!(await waitForLive(8000))) {
    showOffline();
    let resumed = false;
    Live.subscribe(live => {
      if (resumed || live.error || !(live.stats && live.stats.online)) return;
      resumed = true;
      continueDashboard(params, error);
    });
    return;
  }
  return continueDashboard(params, error);
}

async function continueDashboard(params, error) {
  const ticket = params.get('ticket');
  if (error) {
    const reasons = {
      state: 'That login attempt expired or did not match. Please try again.',
      denied: 'Login was cancelled.',
      rate: 'Too many attempts. Wait a minute and try again.',
      busy: 'Too many people are logging in right now. Try again in a few minutes.',
      discord: 'Discord could not confirm your login. Please try again.'
    };
    return showLogin(reasons[error] || 'Login failed. Please try again.', true);
  }

  if (ticket) {
    try {
      const proof = typeof loginProof === 'function' ? await loginProof(params) : { ticket: ticket };
      const out = await dashFetch('/auth/session', { method: 'POST', body: JSON.stringify(proof) });
      setToken(out.token);
      return enter(out.user);
    } catch (e) {
      return showLogin(e.message, true);
    }
  }

  if (getToken()) return startUser();
  showLogin();
}

document.addEventListener('DOMContentLoaded', initDashboard);
