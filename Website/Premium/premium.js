const BUY_TOKEN = 'nexus_dash_token';
const BUY_INTENT = 'nexus_buy';
const BUY_PLANS = { pro: 'Nexus Pro' };
const BUY_TIERS = { pro: 'Pro' };
const BUY_CHECKOUT = /^https:\/\/checkout\.stripe\.com\/[^\s"'<>\\]+$/;
const BUY_ID = /^\d{15,21}$/;
const BUY_LOGIN_ERRORS = {
  state: 'That login attempt expired or did not match. Please try again.',
  denied: 'Login was cancelled.',
  rate: 'Too many attempts. Wait a minute and try again.',
  busy: 'Too many people are logging in right now. Try again in a few minutes.',
  discord: 'Discord could not confirm your login. Please try again.'
};

ICONS.close = ICONS.close || '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 6l12 12M18 6 6 18"/></svg>';

const BUY = { period: 'yearly', open: false, me: null, guilds: null, tiers: {}, plan: null, guild: null, query: '', busy: false, lastFocus: null };

function buyToken(t) {
  try {
    if (t === undefined) return sessionStorage.getItem(BUY_TOKEN);
    if (t) sessionStorage.setItem(BUY_TOKEN, t); else sessionStorage.removeItem(BUY_TOKEN);
  } catch (e) { return null; }
}

async function buyFetch(path, options) {
  const opts = Object.assign({ headers: {}, credentials: 'omit', redirect: 'error', cache: 'no-store', referrerPolicy: 'no-referrer' }, options || {});
  const anon = opts.anon;
  delete opts.anon;
  opts.headers = Object.assign({}, opts.headers);
  const token = anon ? null : buyToken();
  if (token) opts.headers['Authorization'] = 'Bearer ' + token;
  if (opts.body) opts.headers['Content-Type'] = 'application/json';
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  opts.signal = ctrl.signal;
  let res;
  try { res = await fetch(NEXUS.api + path, opts); }
  catch (e) { throw new Error('Nexus could not be reached. Try again in a minute.'); }
  finally { clearTimeout(timer); }
  let body = null;
  try { body = await res.json(); } catch (e) {}
  if (res.status === 401 && !anon) {
    buyToken(null);
    BUY.me = null;
    BUY.guilds = null;
    BUY.tiers = {};
    const err = new Error((body && body.error) || 'Please log in again.');
    err.loggedOut = true;
    throw err;
  }
  if (!res.ok) throw new Error((body && body.error) || 'Something went wrong. Try again.');
  return body || {};
}

function setPeriod(period) {
  BUY.period = period === 'monthly' ? 'monthly' : 'yearly';
  document.querySelectorAll('[data-period]').forEach(b => {
    const on = b.dataset.period === BUY.period;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  document.querySelectorAll('[data-monthly][data-yearly]').forEach(node => {
    node.textContent = node.dataset[BUY.period];
  });
  try { localStorage.setItem('nexus_period', BUY.period); } catch (e) {}
}

function setOpen(open) {
  BUY.open = open;
  document.querySelectorAll('[data-soon]').forEach(n => { n.hidden = open; });
  document.querySelectorAll('[data-live]').forEach(n => { n.hidden = !open; });
  document.querySelectorAll('[data-live-text]').forEach(n => {
    if (n.dataset.soonText === undefined) n.dataset.soonText = n.textContent;
    n.textContent = open ? n.dataset.liveText : n.dataset.soonText;
  });
  document.querySelectorAll('.plan-btn[data-buy]').forEach(b => {
    b.disabled = !open;
    b.classList.toggle('plan-soon', !open);
    b.classList.toggle('btn-primary', open);
    b.textContent = open ? 'Get ' + BUY_TIERS[b.dataset.buy] : 'Coming soon';
  });
}

function buyPrices(plan) {
  const card = document.querySelector('.plan-' + plan);
  const d = card ? card.dataset : {};
  return { monthly: d.totalMonthly || '', yearly: d.totalYearly || '' };
}

function buySaveIntent() {
  try { sessionStorage.setItem(BUY_INTENT, JSON.stringify({ plan: BUY.plan, period: BUY.period, at: Date.now() })); } catch (e) {}
}

function buyTakeIntent() {
  try {
    const raw = sessionStorage.getItem(BUY_INTENT);
    sessionStorage.removeItem(BUY_INTENT);
    const v = JSON.parse(raw || 'null');
    if (v && BUY_PLANS[v.plan] && Date.now() - Number(v.at) < 15 * 60 * 1000) return v;
  } catch (e) {}
  return null;
}

function buyClose() {
  const m = document.getElementById('buy-modal');
  if (m) m.remove();
  document.body.classList.remove('pm-modal-open');
  document.removeEventListener('keydown', buyKeys);
  BUY.busy = false;
  const back = BUY.lastFocus;
  BUY.lastFocus = null;
  if (back && document.contains(back)) back.focus();
}

function buyKeys(e) {
  const m = document.getElementById('buy-modal');
  if (!m) return;
  if (e.key === 'Escape') { e.preventDefault(); buyClose(); return; }
  if (e.key !== 'Tab') return;
  const items = Array.from(m.querySelectorAll('a[href], button:not([disabled]), input:not([disabled])')).filter(n => n.offsetParent !== null);
  if (!items.length) return;
  const first = items[0], last = items[items.length - 1];
  if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
}

function buyShow(kids) {
  let m = document.getElementById('buy-modal');
  if (!m) {
    if (!BUY.lastFocus) BUY.lastFocus = document.activeElement;
    const panel = el('div', { class: 'pm-modal-panel buy-panel', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'buy-title' });
    m = el('div', { class: 'pm-modal', id: 'buy-modal' }, [panel]);
    m.addEventListener('click', e => { if (e.target === m) buyClose(); });
    document.body.appendChild(m);
    document.body.classList.add('pm-modal-open');
    document.addEventListener('keydown', buyKeys);
  }
  const panel = m.firstChild;
  panel.replaceChildren.apply(panel, kids.filter(Boolean));
  const focus = panel.querySelector('.buy-focus') || panel.querySelector('input[name="buy-server"]:checked') || panel.querySelector('input[name="buy-server"]') || panel.querySelector('.pm-close');
  if (focus) focus.focus();
}

function buyTop(title) {
  const close = el('button', { class: 'pm-icon-btn pm-close', type: 'button', 'aria-label': 'Close' }, [svgIcon('close')]);
  close.addEventListener('click', buyClose);
  return el('div', { class: 'pm-modal-top' }, [
    el('div', {}, [el('small', { text: BUY_PLANS[BUY.plan] + ' · per server' }), el('h2', { id: 'buy-title', text: title })]),
    close
  ]);
}

function buyLoginView(message) {
  const go = typeof loginLink === 'function' ? loginLink('premium', { class: 'btn btn-primary btn-lg buy-wide buy-focus' }) : el('a', { class: 'btn btn-primary btn-lg buy-wide buy-focus', href: NEXUS.api + '/auth/login?next=premium', text: 'Log in with Discord' });
  go.addEventListener('click', buySaveIntent);
  return [
    buyTop('Log in to pick a server'),
    el('p', { class: 'buy-lead', text: 'Premium is per server, so Nexus needs to see which servers you manage. It only asks Discord for your username and avatar, never your password or email.' }),
    message ? el('p', { class: 'pm-error buy-msg', role: 'alert', text: message }) : null,
    go,
    el('p', { class: 'pm-note', text: 'You\'ll come straight back here after logging in.' })
  ];
}

function buyErrorView(message) {
  const retry = el('button', { class: 'btn btn-outline buy-focus', type: 'button', text: 'Try again' });
  retry.addEventListener('click', () => openBuy(BUY.plan));
  return [
    buyTop('Something went wrong'),
    el('p', { class: 'pm-error buy-msg', role: 'alert', text: message }),
    el('div', { class: 'pm-actions' }, [retry])
  ];
}

function buyAccount() {
  const me = BUY.me || {};
  const name = String(me.name || 'You');
  const icon = typeof me.avatar === 'string' && me.avatar.indexOf('https://cdn.discordapp.com/') === 0
    ? el('img', { src: me.avatar, alt: '', width: '36', height: '36', referrerpolicy: 'no-referrer' })
    : el('span', { class: 'pm-avatar', text: name.charAt(0).toUpperCase() });
  const out = el('button', { class: 'buy-link', type: 'button', text: 'Log out' });
  out.addEventListener('click', async () => {
    out.disabled = true;
    try { await buyFetch('/auth/logout', { method: 'POST' }); } catch (e) {}
    buyToken(null);
    BUY.me = null;
    BUY.guilds = null;
    BUY.tiers = {};
    BUY.guild = null;
    buyShow(buyLoginView());
  });
  return el('div', { class: 'buy-account' }, [icon, el('span', {}, [el('small', { text: 'Logged in as' }), el('b', { text: name })]), out]);
}

function buyPeriodSeg() {
  const mk = p => el('button', {
    type: 'button',
    'data-period': p,
    'aria-pressed': BUY.period === p ? 'true' : 'false',
    class: BUY.period === p ? 'on' : '',
    text: p === 'monthly' ? 'Monthly' : 'Yearly'
  });
  return el('div', { class: 'period-row buy-period' }, [
    el('div', { class: 'period', role: 'group', 'aria-label': 'Billing period' }, [mk('monthly'), mk('yearly')]),
    el('span', { class: 'period-save', text: 'Save 25%' })
  ]);
}

function buyServerRow(g) {
  const id = 'buy-g-' + g.id;
  const input = el('input', { type: 'radio', name: 'buy-server', id, value: g.id });
  if (BUY.guild === g.id) input.checked = true;
  input.addEventListener('change', () => buyPick(g));
  const name = String(g.name || 'Server');
  const icon = typeof g.icon === 'string' && g.icon.indexOf('https://cdn.discordapp.com/') === 0
    ? el('img', { src: g.icon, alt: '', width: '36', height: '36', referrerpolicy: 'no-referrer', loading: 'lazy' })
    : el('span', { class: 'buy-initial', text: name.charAt(0).toUpperCase() });
  const count = Number(g.members) || 0;
  return el('label', { class: 'buy-server', for: id }, [
    input,
    icon,
    el('span', { class: 'buy-what' }, [el('b', { text: name }), el('small', { text: count ? count.toLocaleString() + (count === 1 ? ' member' : ' members') : 'Server' })]),
    el('span', { class: 'buy-tick', 'aria-hidden': 'true' })
  ]);
}

function buyDrawServers(list) {
  const q = BUY.query;
  const rows = BUY.guilds.filter(g => !q || String(g.name || '').toLowerCase().indexOf(q) >= 0);
  if (!rows.length) {
    list.replaceChildren(el('p', { class: 'buy-none', text: 'No servers match that search.' }));
    return;
  }
  list.replaceChildren.apply(list, rows.map(buyServerRow));
}

function buyPickView() {
  const kids = [buyTop('Upgrade a server'), buyAccount(), el('p', { class: 'buy-label', text: 'Billing period' }), buyPeriodSeg(), el('p', { class: 'buy-label', id: 'buy-server-label', text: 'Server' })];
  if (!BUY.guilds.length) {
    kids.push(el('div', { class: 'buy-empty' }, [
      el('b', { text: 'No servers to show' }),
      el('p', { text: 'You need to own a server, or be an admin in one, and Nexus needs to be in it. Add Nexus to your server, then come back here.' }),
      el('a', { class: 'btn btn-outline buy-focus', href: NEXUS.invite, target: '_blank', rel: 'noopener', text: 'Add to Discord' })
    ]));
    return kids;
  }
  const list = el('div', { class: 'buy-servers', role: 'radiogroup', 'aria-labelledby': 'buy-server-label' });
  if (BUY.guilds.length > 6) {
    const search = el('input', { class: 'search buy-search', type: 'search', placeholder: 'Search your servers', 'aria-label': 'Search your servers', maxlength: '100', autocomplete: 'off' });
    search.value = BUY.query;
    search.addEventListener('input', () => { BUY.query = search.value.trim().toLowerCase().slice(0, 100); buyDrawServers(list); });
    kids.push(search);
  }
  buyDrawServers(list);
  kids.push(list, el('div', { id: 'buy-foot' }, buyFootKids()));
  return kids;
}

function buyGuild() {
  return BUY.guilds ? BUY.guilds.find(g => g.id === BUY.guild) || null : null;
}

function buyFootKids() {
  const g = buyGuild();
  const t = g ? BUY.tiers[g.id] : undefined;
  const prices = buyPrices(BUY.plan);
  const kids = [];
  if (t === 'loading') {
    kids.push(el('p', { class: 'buy-status', role: 'status', text: 'Checking ' + g.name + '...' }));
  } else if (t && t.tier) {
    kids.push(el('div', { class: 'buy-have', role: 'status' }, [
      el('b', { text: g.name + ' already has Nexus ' + BUY_TIERS[t.tier] + '.' }),
      el('p', {}, [
        'There\'s nothing more to buy for it. ',
        el('a', { class: 'inline', href: siteHref('purchases.html'), text: 'See your purchases' })
      ])
    ]));
  }
  kids.push(el('div', { class: 'buy-sum' }, [
    el('span', { class: 'buy-sum-for' }, [el('small', { text: 'You pay' }), el('span', { text: g ? BUY_PLANS[BUY.plan] + ' for ' + g.name : 'Pick a server above' })]),
    el('b', { 'data-monthly': prices.monthly, 'data-yearly': prices.yearly, text: prices[BUY.period] })
  ]));
  const error = el('p', { id: 'buy-error', class: 'pm-error buy-msg', role: 'alert', hidden: '' });
  const go = el('button', { class: 'btn btn-primary btn-lg buy-wide', type: 'button' }, [el('span', { text: 'Continue to Stripe' })]);
  go.disabled = !g || t === 'loading' || !!(t && t.tier);
  go.addEventListener('click', () => buyCheckout(go));
  kids.push(error, go);
  kids.push(el('p', { class: 'pm-note' }, [
    'You\'ll pay on Stripe, our payment provider. Stripe shows the final price, with any tax, before you pay. Cancel any time from your ',
    el('a', { class: 'inline', href: siteHref('purchases.html'), text: 'Purchases page' }),
    '.'
  ]));
  return kids;
}

function buyFoot() {
  const box = document.getElementById('buy-foot');
  if (box) box.replaceChildren.apply(box, buyFootKids());
}

async function buyPick(g) {
  if (BUY.busy) return;
  BUY.guild = g.id;
  if (!(g.id in BUY.tiers)) {
    BUY.tiers[g.id] = 'loading';
    buyFoot();
    try {
      const out = await buyFetch('/api/guilds/' + g.id + '/premium');
      BUY.tiers[g.id] = { tier: BUY_TIERS[out.tier] ? out.tier : null };
    } catch (e) {
      if (e.loggedOut) return buyShow(buyLoginView(e.message));
      BUY.tiers[g.id] = { tier: null };
    }
  }
  if (BUY.guild === g.id) buyFoot();
}

async function buyCheckout(btn) {
  const g = buyGuild();
  if (!g || BUY.busy || !BUY_ID.test(g.id)) return;
  const label = btn.querySelector('span');
  const error = document.getElementById('buy-error');
  BUY.busy = true;
  btn.disabled = true;
  label.textContent = 'Opening Stripe...';
  if (error) error.hidden = true;
  try {
    const out = await buyFetch('/api/guilds/' + g.id + '/billing/checkout', { method: 'POST', body: JSON.stringify({ plan: BUY.plan, interval: BUY.period }) });
    if (typeof out.url === 'string' && BUY_CHECKOUT.test(out.url)) {
      location.assign(out.url);
      return;
    }
    throw new Error('Could not start checkout. Try again soon.');
  } catch (e) {
    BUY.busy = false;
    if (e.loggedOut) return buyShow(buyLoginView(e.message));
    btn.disabled = false;
    label.textContent = 'Continue to Stripe';
    if (error) {
      error.textContent = e.message;
      error.hidden = false;
    }
  }
}

async function openBuy(plan, message) {
  if (!BUY_PLANS[plan]) return;
  BUY.plan = plan;
  BUY.busy = false;
  if (!buyToken()) return buyShow(buyLoginView(message));
  buyShow([buyTop('Upgrade a server'), skeleton(3)]);
  try {
    if (!BUY.me) BUY.me = await buyFetch('/api/me');
    if (!BUY.guilds) {
      const out = await buyFetch('/api/guilds');
      BUY.guilds = (Array.isArray(out.guilds) ? out.guilds : []).filter(g => g && BUY_ID.test(String(g.id))).map(g => Object.assign({}, g, { id: String(g.id) }));
    }
    if (BUY.guild && !buyGuild()) BUY.guild = null;
    buyShow(buyPickView());
    if (!BUY.guild && BUY.guilds.length === 1) {
      const only = document.getElementById('buy-g-' + BUY.guilds[0].id);
      if (only) { only.checked = true; buyPick(BUY.guilds[0]); }
    }
  } catch (e) {
    if (e.loggedOut) return buyShow(buyLoginView(e.message));
    buyShow(buyErrorView(e.message));
  }
}

async function buyStatus() {
  let open = false;
  try {
    const out = await buyFetch('/api/premium', { anon: true });
    open = out.open === true;
  } catch (e) {}
  if (!open && buyToken()) {
    try {
      const out = await buyFetch('/api/me/billing');
      open = out.open === true;
    } catch (e) {}
  }
  setOpen(open);
}

async function initBuy() {
  let saved = null;
  try { saved = localStorage.getItem('nexus_period'); } catch (e) {}
  setPeriod(saved === 'monthly' ? 'monthly' : 'yearly');
  document.addEventListener('click', e => {
    const period = e.target.closest('[data-period]');
    if (period) { setPeriod(period.dataset.period); return; }
    const buy = e.target.closest('[data-buy]');
    if (buy && BUY.open && !buy.disabled) {
      BUY.lastFocus = buy;
      openBuy(buy.dataset.buy);
    }
  });
  window.addEventListener('pageshow', e => { if (e.persisted) buyClose(); });

  const params = new URLSearchParams(location.hash.slice(1));
  const ticket = params.get('ticket');
  const error = params.get('error');
  let intent = null;
  let message = null;
  if (ticket || error) {
    history.replaceState(null, '', location.pathname + location.search);
    intent = buyTakeIntent();
  }
  if (error) message = BUY_LOGIN_ERRORS[error] || 'Login failed. Please try again.';
  if (ticket && /^[A-Za-z0-9_-]{20,100}$/.test(ticket)) {
    try {
      const proof = typeof loginProof === 'function' ? await loginProof(params) : { ticket: ticket };
      const out = await buyFetch('/auth/session', { method: 'POST', body: JSON.stringify(proof), anon: true });
      buyToken(out.token);
      BUY.me = out.user || null;
    } catch (e) {
      message = e.message;
    }
  }
  await buyStatus();
  if (intent && BUY.open) {
    setPeriod(intent.period);
    openBuy(intent.plan, message);
  }
}

function planItem(item) {
  const text = String(item.text || '').trim();
  const li = el('li', item.has === false ? { class: 'no' } : {});
  const word = String(item.link_text || '').trim();
  const href = String(item.link || '').trim();
  const at = word ? text.indexOf(word) : -1;
  if (at >= 0 && /^(#[\w-]+|[\w-]+\.html(#[\w-]+)?)$/.test(href)) {
    li.append(text.slice(0, at), el('a', { class: 'inline', href: href, text: word }), text.slice(at + word.length));
  } else {
    li.textContent = text;
  }
  return li;
}

async function initPlanLists() {
  let data;
  try { data = await loadJSON('plans.json'); } catch (e) { return; }
  if (!data || typeof data !== 'object') return;
  ['free', 'pro'].forEach(plan => {
    const items = Array.isArray(data[plan]) ? data[plan].filter(i => i && String(i.text || '').trim()) : [];
    const card = document.querySelector('.plan-' + plan);
    if (!card || !items.length) return;
    const list = el('ul', { class: 'plan-list' }, items.map(planItem));
    const old = card.querySelector('.plan-list') || card.querySelector('.plan-later');
    if (old) old.replaceWith(list);
    else card.appendChild(list);
  });
}

async function initLimits() {
  const body = document.querySelector('.limits tbody');
  if (!body) return;
  let data;
  try { data = await loadJSON('limits.json'); } catch (e) { return; }
  const text = v => (v === undefined || v === null ? '' : String(v).trim());
  const rows = (Array.isArray(data && data.limits) ? data.limits : []).filter(r => r && text(r.name));
  if (!rows.length) return;
  body.replaceChildren.apply(body, rows.map(r => el('tr', {}, [r.name, r.free, r.pro].map(v => el('td', { text: text(v) || '—' })))));
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initBuy);
else initBuy();
initPlanLists();
initLimits();
