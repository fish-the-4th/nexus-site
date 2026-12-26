const PM_TOKEN = 'nexus_dash_token';
const PM_FRAMED = (() => { try { return window.top !== window.self; } catch (e) { return true; } })();
if (PM_FRAMED) {
  document.documentElement.style.display = 'none';
  try { window.top.location.replace(window.location.href); } catch (e) {}
}

const PM_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">';
Object.assign(ICONS, {
  card: PM_SVG + '<rect x="3" y="5.5" width="18" height="13" rx="2.5"/><path d="M3 10h18M7 15h3"/></svg>',
  download: PM_SVG + '<path d="M12 4v11"/><path d="m7 10.5 5 5 5-5"/><path d="M5 20h14"/></svg>',
  search: PM_SVG + '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/></svg>',
  chart: PM_SVG + '<path d="M4 20h16"/><path d="M7 16v-5M12 16V7M17 16v-8"/></svg>',
  calendar: PM_SVG + '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>',
  refresh: PM_SVG + '<path d="M20 11a8 8 0 0 0-14.3-4.9L4 8"/><path d="M4 3.5V8h4.5"/><path d="M4 13a8 8 0 0 0 14.3 4.9L20 16"/><path d="M20 20.5V16h-4.5"/></svg>',
  external: PM_SVG + '<path d="M14 4h6v6"/><path d="M20 4l-9 9"/><path d="M18 14v4.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H10"/></svg>',
  printer: PM_SVG + '<path d="M7 8V3.5h10V8"/><rect x="3.5" y="8" width="17" height="8.5" rx="2"/><path d="M7 14h10v6.5H7z"/></svg>',
  close: PM_SVG + '<path d="M6 6l12 12M18 6 6 18"/></svg>'
});

const PM_PLANS = { plus: 'Nexus Plus', pro: 'Nexus Pro', custombot: 'Custom Bot add-on' };
const PM_CYCLES = { monthly: 'Monthly', yearly: 'Yearly' };
const PM_REASONS = { subscription_create: 'New subscription', subscription_cycle: 'Renewal', subscription_update: 'Plan change', manual: 'One-off payment' };
const PM_STATUS = {
  paid: ['Paid', 'good'],
  partly_refunded: ['Partly refunded', 'warn'],
  refunded: ['Refunded', 'info'],
  failed: ['Failed', 'bad'],
  due: ['Due', 'warn'],
  pending: ['Pending', 'warn'],
  void: ['Cancelled', 'muted']
};
const PM_SUB_STATUS = {
  active: ['Active', 'good'],
  trialing: ['Trial', 'good'],
  past_due: ['Payment failed', 'bad'],
  canceled: ['Ended', 'muted'],
  unpaid: ['Unpaid', 'bad'],
  incomplete: ['Not finished', 'warn'],
  incomplete_expired: ['Expired', 'muted'],
  paused: ['Paused', 'warn']
};
const PM_BRANDS = { visa: 'Visa', mastercard: 'Mastercard', amex: 'American Express', discover: 'Discover', jcb: 'JCB', diners: 'Diners Club', unionpay: 'UnionPay' };
const PM_LIVE = ['active', 'trialing', 'past_due'];
const PM_SPENT = ['paid', 'partly_refunded', 'refunded'];
const PM_STRIPE_HOSTS = ['https://pay.stripe.com/', 'https://invoice.stripe.com/'];
const PM_PAGE_SIZE = 12;

const PM = {
  me: null, billing: null, donations: null, rows: [], subs: [], currency: 'USD',
  filter: { q: '', type: 'all', status: 'all', year: 'all' },
  sort: { key: 'at', dir: -1 },
  page: 0,
  results: null,
  notice: null,
  lastFocus: null
};

function pmToken(t) {
  try {
    if (t === undefined) return sessionStorage.getItem(PM_TOKEN);
    if (t) sessionStorage.setItem(PM_TOKEN, t); else sessionStorage.removeItem(PM_TOKEN);
  } catch (e) { return null; }
}

function pmRoot() { return document.getElementById('pm-root'); }

async function pmFetch(path, options) {
  const opts = Object.assign({ headers: {}, credentials: 'omit', redirect: 'error', cache: 'no-store', referrerPolicy: 'no-referrer' }, options || {});
  opts.headers = Object.assign({}, opts.headers);
  const token = pmToken();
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
  if (res.status === 401) {
    pmToken(null);
    const err = new Error((body && body.error) || 'Please log in again.');
    err.loggedOut = true;
    throw err;
  }
  if (!res.ok) {
    const err = new Error((body && body.error) || 'Something went wrong. Try again.');
    err.code = body && body.code;
    throw err;
  }
  return body || {};
}

async function pmAgain(message) {
  try { await pmFetch('/auth/logout', { method: 'POST' }); } catch (e) {}
  pmToken(null);
  pmLogin(message);
}

function pmLogin(message) {
  const root = pmRoot();
  root.replaceChildren(el('div', { class: 'pm-card pm-login' }, [
    el('span', { class: 'pm-login-ico', 'aria-hidden': 'true' }, [svgIcon('bag')]),
    el('h2', { text: 'Log in to see your purchases' }),
    el('p', { text: 'Nexus only asks Discord for your username and avatar. It never sees your password, email or card details.' }),
    message ? el('p', { class: 'pm-error', role: 'alert', text: message }) : el('span'),
    typeof loginLink === 'function' ? loginLink('purchases', { class: 'btn btn-primary btn-lg' }) : el('a', { class: 'btn btn-primary btn-lg', href: NEXUS.api + '/auth/login?next=purchases', text: 'Log in with Discord' })
  ]));
}

function pmDate(sec, opts) {
  const n = Number(sec) || 0;
  if (!n) return '—';
  const d = new Date(n * 1000);
  if (isNaN(d)) return '—';
  return d.toLocaleString(undefined, opts || { year: 'numeric', month: 'short', day: 'numeric' });
}

function pmDays(sec) { return Math.ceil(((Number(sec) || 0) * 1000 - Date.now()) / 86400000); }

function pmIn(days) {
  if (days <= 0) return 'today';
  if (days === 1) return 'tomorrow';
  return 'in ' + days + ' days';
}

function pmPill(map, key) {
  const s = map[key] || [String(key || 'Unknown').replace(/_/g, ' '), 'muted'];
  return el('span', { class: 'pm-pill ' + s[1], text: s[0] });
}

function pmPlanName(plan) { return PM_PLANS[plan] || 'Nexus Premium'; }

function pmLink(url) {
  return typeof url === 'string' && PM_STRIPE_HOSTS.some(h => url.indexOf(h) === 0) && !/[\s"'<>\\]/.test(url) ? url : null;
}

function pmCard(card) {
  if (!card || !/^\d{4}$/.test(String(card.last4 || ''))) return null;
  return (PM_BRANDS[card.brand] || 'Card') + ' ending ' + card.last4;
}

function pmSection(title, desc, kids, extra) {
  return el('section', { class: 'pm-card' + (extra ? ' ' + extra : '') }, [
    el('div', { class: 'pm-head' }, [el('h2', { text: title }), desc ? el('p', { text: desc }) : el('span')])
  ].concat(kids));
}

function pmStat(label, value, tone, sub) {
  return el('div', { class: 'pm-stat' + (tone ? ' ' + tone : '') }, [
    el('small', { text: label }),
    el('b', { text: value }),
    sub ? el('span', { class: 'pm-stat-sub', text: sub }) : el('span')
  ]);
}

function pmButton(text, icon, cls) {
  return el('button', { class: 'btn ' + (cls || 'btn-outline') + ' pm-btn', type: 'button' }, [icon ? svgIcon(icon) : el('span'), el('span', { text })]);
}

function pmNotice(message, tone) {
  const box = document.getElementById('pm-notice');
  if (!box) { PM.notice = [message, tone]; return; }
  box.replaceChildren();
  if (!message) { box.hidden = true; return; }
  box.className = 'pm-notice ' + (tone || 'info');
  box.hidden = false;
  box.appendChild(el('p', { text: message }));
  const x = el('button', { class: 'pm-icon-btn', type: 'button', 'aria-label': 'Dismiss' }, [svgIcon('close')]);
  x.addEventListener('click', () => pmNotice(null));
  box.appendChild(x);
}

function pmBuildRows(billing, donations) {
  const rows = [];
  (Array.isArray(billing.payments) ? billing.payments : []).forEach((p, i) => {
    const item = p.plan ? pmPlanName(p.plan) + (PM_CYCLES[p.interval] ? ' · ' + PM_CYCLES[p.interval] : '') : String(p.description || 'Payment').slice(0, 120);
    rows.push({
      key: 's' + i,
      source: 'stripe',
      type: 'premium',
      at: Number(p.at) || 0,
      item,
      server: p.guild_name ? String(p.guild_name).slice(0, 100) : '',
      ref: String(p.ref || '').replace(/[^A-Za-z0-9-]/g, ''),
      amount: Math.max(0, Number(p.amount) || 0),
      refunded: Math.max(0, Number(p.refunded) || 0),
      currency: /^[A-Z]{3}$/.test(p.currency || '') ? p.currency : 'USD',
      status: String(p.status || 'paid'),
      reason: PM_REASONS[p.reason] || null,
      card: p.card || null,
      receipt: pmLink(p.receipt_url),
      invoice: pmLink(p.invoice_url),
      pdf: pmLink(p.pdf_url)
    });
  });
  (Array.isArray(donations.donations) ? donations.donations : []).forEach((d, i) => {
    rows.push({
      key: 'k' + i,
      source: 'kofi',
      type: 'donation',
      at: Number(d.at) || 0,
      item: d.kind === 'monthly' ? 'Monthly Ko-fi donation' : 'Ko-fi donation',
      server: '',
      ref: String(d.ref || '').replace(/[^A-Z0-9]/g, ''),
      amount: Math.max(0, Number(d.amount) || 0),
      refunded: 0,
      currency: /^[A-Z]{3}$/.test(d.currency || '') ? d.currency : 'USD',
      status: 'paid',
      reason: null,
      card: null,
      receipt: null,
      invoice: null,
      pdf: null
    });
  });
  return rows;
}

function pmNet(r) { return PM_SPENT.indexOf(r.status) >= 0 ? Math.max(0, r.amount - r.refunded) : 0; }

function pmMainCurrency(rows) {
  const count = {};
  rows.forEach(r => { if (PM_SPENT.indexOf(r.status) >= 0) count[r.currency] = (count[r.currency] || 0) + 1; });
  const best = Object.keys(count).sort((a, b) => count[b] - count[a])[0];
  return best || 'USD';
}

function pmTotals(rows) {
  const now = new Date();
  const t = { all: 0, month: 0, year: 0, refunded: 0, count: 0, other: {} };
  rows.forEach(r => {
    if (PM_SPENT.indexOf(r.status) < 0) return;
    const net = pmNet(r);
    if (r.currency !== PM.currency) { t.other[r.currency] = (t.other[r.currency] || 0) + net; return; }
    const d = new Date(r.at * 1000);
    t.all += net;
    t.refunded += r.refunded;
    t.count += 1;
    if (d.getFullYear() === now.getFullYear()) {
      t.year += net;
      if (d.getMonth() === now.getMonth()) t.month += net;
    }
  });
  return t;
}

function pmStats() {
  const t = pmTotals(PM.rows);
  const live = PM.subs.filter(s => PM_LIVE.indexOf(s.status) >= 0).length;
  const now = new Date();
  const kids = [
    pmStat('Total spent', money(t.all, PM.currency), null, t.refunded ? money(t.refunded, PM.currency) + ' refunded' : 'After refunds'),
    pmStat('This month', money(t.month, PM.currency), null, now.toLocaleDateString(undefined, { month: 'long' })),
    pmStat('This year', money(t.year, PM.currency), null, String(now.getFullYear())),
    pmStat('Purchases', String(t.count), null, 'Premium and donations'),
    pmStat('Active plans', String(live), live ? 'good' : null, live ? 'Being paid for now' : 'None right now')
  ];
  const wrap = el('div', { class: 'pm-overview' }, [el('div', { class: 'pm-stats pm-stats-5' }, kids)]);
  const others = Object.keys(t.other).filter(c => t.other[c] > 0);
  if (others.length) {
    wrap.appendChild(el('p', { class: 'pm-note', text: 'Also spent in other currencies: ' + others.map(c => money(t.other[c], c)).join(', ') + '. These aren\'t in the totals above.' }));
  }
  return wrap;
}

async function pmPortal(btn, flow, sub) {
  const label = btn.querySelector('span:last-child');
  const old = label ? label.textContent : '';
  btn.disabled = true;
  if (label) label.textContent = 'Opening Stripe...';
  try {
    const body = flow ? JSON.stringify({ flow, subscription: sub || undefined }) : undefined;
    const out = await pmFetch('/api/me/billing/portal', { method: 'POST', body });
    if (typeof out.url === 'string' && out.url.indexOf('https://billing.stripe.com/') === 0) {
      location.assign(out.url);
      return;
    }
    throw new Error('Could not open billing. Try again soon.');
  } catch (e) {
    if (e.loggedOut) return pmLogin(e.message);
    if (e.code === 'login_again') return pmAgain('Changing your billing needs a login from the last hour. Log in again to continue.');
    pmNotice(e.message, 'bad');
    btn.disabled = false;
    if (label) label.textContent = old;
  }
}

function pmSubCard(s) {
  const live = PM_LIVE.indexOf(s.status) >= 0;
  const price = s.amount == null ? 'See Stripe' : money(s.amount, s.currency) + (s.interval === 'yearly' ? ' a year' : ' a month');
  let next = '—';
  let nextLabel = 'Next payment';
  if (s.cancelling && live) { nextLabel = 'Ends on'; next = pmDate(s.cancel_at || s.renews_at); }
  else if (s.status === 'past_due') { nextLabel = 'Next payment'; next = 'Retrying now'; }
  else if (live && s.renews_at) next = pmDate(s.renews_at) + ' (' + pmIn(pmDays(s.renews_at)) + ')';
  else if (!live) { nextLabel = 'Ended'; next = pmDate(s.ended_at || s.renews_at); }
  const pills = el('span', { class: 'pm-pills' }, [pmPill(PM_SUB_STATUS, s.status)]);
  if (s.cancelling && live) pills.appendChild(el('span', { class: 'pm-pill warn', text: 'Cancelling' }));
  const head = el('div', { class: 'pm-sub-head' }, [
    el('span', { class: 'pm-ico plan-' + (s.plan || 'plus'), 'aria-hidden': 'true' }, [svgIcon(s.plan === 'custombot' ? 'bot' : 'sparkle')]),
    el('span', { class: 'pm-what' }, [
      el('b', { text: pmPlanName(s.plan) }),
      el('small', { text: s.guild_name ? 'For ' + s.guild_name : (s.guild_id ? 'For a server Nexus has left' : 'Server not set') })
    ]),
    pills
  ]);
  const facts = el('dl', { class: 'pm-facts' }, [
    el('div', {}, [el('dt', { text: 'Price' }), el('dd', { text: price })]),
    el('div', {}, [el('dt', { text: 'Billing cycle' }), el('dd', { text: PM_CYCLES[s.interval] || '—' })]),
    el('div', {}, [el('dt', { text: nextLabel }), el('dd', { text: next })]),
    el('div', {}, [el('dt', { text: 'Started' }), el('dd', { text: pmDate(s.started_at) })])
  ]);
  const kids = [head, facts];
  if (s.status === 'past_due') {
    kids.push(el('p', { class: 'pm-warn-line', text: 'Your last payment didn\'t go through. Stripe will try again. Update your card to keep this plan.' }));
  }
  if (live && s.id) {
    const actions = el('div', { class: 'pm-actions' });
    const manage = pmButton('Manage', 'external');
    manage.addEventListener('click', () => pmPortal(manage, null));
    actions.appendChild(manage);
    if (s.status === 'past_due') {
      const card = pmButton('Update card', 'card', 'btn-primary');
      card.addEventListener('click', () => pmPortal(card, 'payment'));
      actions.appendChild(card);
    }
    if (!s.cancelling && (s.plan === 'plus' || s.plan === 'pro')) {
      const change = pmButton(s.plan === 'plus' ? 'Upgrade or change' : 'Change plan', 'refresh');
      change.addEventListener('click', () => pmPortal(change, 'change', s.id));
      actions.appendChild(change);
    }
    if (s.cancelling) {
      const keep = pmButton('Keep my plan', 'check');
      keep.addEventListener('click', () => pmPortal(keep, null));
      actions.appendChild(keep);
    } else {
      const cancel = pmButton('Cancel', 'close', 'btn-outline pm-danger');
      cancel.addEventListener('click', () => pmPortal(cancel, 'cancel', s.id));
      actions.appendChild(cancel);
    }
    kids.push(actions);
  }
  if (s.ref) kids.push(el('small', { class: 'pm-ref', text: 'Ref ' + s.ref }));
  return el('article', { class: 'pm-sub' + (live ? '' : ' ended') }, kids);
}

function pmSubscriptions() {
  const billing = PM.billing || {};
  const live = PM.subs.filter(s => PM_LIVE.indexOf(s.status) >= 0);
  const past = PM.subs.filter(s => PM_LIVE.indexOf(s.status) < 0 && s.status !== 'incomplete_expired');
  const kids = [];
  if (live.length) {
    kids.push(el('div', { class: 'pm-sub-list' }, live.map(pmSubCard)));
  } else {
    kids.push(el('div', { class: 'pm-soon' }, billing.open ? [
      el('b', { text: 'No active plans' }),
      el('p', {}, ['You aren\'t paying for Premium on any server right now. ', el('a', { class: 'inline', href: siteHref('premium.html'), text: 'See the plans' })])
    ] : [
      el('b', { text: 'Coming soon' }),
      el('p', {}, ['Premium is coming soon. Your plans will show here once it launches. ', el('a', { class: 'inline', href: siteHref('premium.html'), text: 'Learn about Premium' })])
    ]));
  }
  if (past.length) {
    const box = el('details', { class: 'pm-past' }, [el('summary', { text: 'Past subscriptions (' + past.length + ')' })]);
    box.appendChild(el('div', { class: 'pm-sub-list' }, past.map(pmSubCard)));
    kids.push(box);
  }
  kids.push(el('p', { class: 'pm-note', text: 'Cancelling keeps Premium until the end of the time you\'ve paid for. Buttons open Stripe, our payment provider, in this tab.' }));
  return pmSection('Active subscriptions', 'What you\'re paying for now, per server.', kids, 'pm-subs');
}

function pmUpcoming() {
  const soon = PM.subs
    .filter(s => PM_LIVE.indexOf(s.status) >= 0 && (s.renews_at || s.cancel_at))
    .map(s => ({ s, at: s.cancelling ? (s.cancel_at || s.renews_at) : s.renews_at, ending: s.cancelling }))
    .filter(x => { const d = pmDays(x.at); return d >= 0 && d <= 90; })
    .sort((a, b) => a.at - b.at);
  const due30 = soon.filter(x => !x.ending && pmDays(x.at) <= 30 && x.s.currency === PM.currency).reduce((n, x) => n + (x.s.amount || 0), 0);
  const kids = [pmStat('Due in the next 30 days', money(due30, PM.currency))];
  if (!soon.length) {
    kids.push(el('p', { class: 'pm-empty-line', text: 'Nothing due in the next 90 days.' }));
  } else {
    kids.push(el('ul', { class: 'pm-list pm-upcoming' }, soon.slice(0, 5).map(x => el('li', {}, [
      el('span', { class: 'pm-ico cal', 'aria-hidden': 'true' }, [svgIcon('calendar')]),
      el('span', { class: 'pm-what' }, [
        el('b', { text: pmPlanName(x.s.plan) + (x.ending ? ' ends' : ' renews') }),
        el('small', { text: pmDate(x.at) + ' · ' + pmIn(pmDays(x.at)) + (x.s.guild_name ? ' · ' + x.s.guild_name : '') })
      ]),
      el('span', { class: 'pm-amt' + (x.ending ? ' muted' : ''), text: x.ending ? 'No charge' : (x.s.amount == null ? '—' : money(x.s.amount, x.s.currency)) })
    ]))));
  }
  kids.push(el('p', { class: 'pm-note', text: 'Amounts are before any tax or discounts.' }));
  return pmSection('Upcoming payments', 'What\'s due soon.', kids, 'pm-side-card');
}

function pmPayment() {
  const billing = PM.billing || {};
  const label = pmCard(billing.card);
  const kids = [];
  if (label) {
    kids.push(el('div', { class: 'pm-card-line' }, [
      el('span', { class: 'pm-ico card', 'aria-hidden': 'true' }, [svgIcon('card')]),
      el('span', { class: 'pm-what' }, [el('b', { text: label }), el('small', { text: billing.card.exp ? 'Expires ' + billing.card.exp : 'Used for your last payment' })])
    ]));
  } else {
    kids.push(el('p', { class: 'pm-empty-line', text: 'No card on file for Premium.' }));
  }
  if (billing.stripe === 'ok' || billing.stripe === 'partial') {
    if (PM.subs.length || label) {
      const btn = pmButton(label ? 'Update card' : 'Add a card', 'card');
      btn.addEventListener('click', () => pmPortal(btn, 'payment'));
      kids.push(el('div', { class: 'pm-actions' }, [btn]));
    }
  }
  kids.push(el('p', { class: 'pm-note', text: 'Stripe keeps your card details. Nexus only ever sees the card type and last 4 digits. Ko-fi donations are paid on Ko-fi.' }));
  return pmSection('Payment method', null, kids, 'pm-side-card');
}

function pmNice(v) {
  if (v <= 0) return 1;
  const pow = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / pow;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * pow;
}

function pmSvg(tag, attrs) {
  const n = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const k in attrs) n.setAttribute(k, attrs[k]);
  return n;
}

function pmChart() {
  const now = new Date();
  const months = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    months.push({ y: d.getFullYear(), m: d.getMonth(), total: 0, count: 0, short: d.toLocaleDateString(undefined, { month: 'short' }), full: d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }) });
  }
  PM.rows.forEach(r => {
    if (PM_SPENT.indexOf(r.status) < 0 || r.currency !== PM.currency) return;
    const d = new Date(r.at * 1000);
    const b = months.find(x => x.y === d.getFullYear() && x.m === d.getMonth());
    if (b) { b.total += pmNet(r); b.count += 1; }
  });
  const max = Math.max.apply(null, months.map(b => b.total));
  if (!max) {
    return pmSection('Spending', 'The last 12 months, after refunds.', [el('p', { class: 'pm-empty-line', text: 'No spending in the last 12 months.' })], 'pm-chart-card');
  }
  const step = pmNice(max / 3);
  const top = Math.ceil(max / step) * step;
  const box = el('div', { class: 'pm-chart' });
  const tip = el('div', { class: 'pm-tip', role: 'status', hidden: '' });
  const draw = () => {
    const width = Math.max(320, Math.round(box.clientWidth || 720));
    const H = 230, L = 64, R = 8, T = 22, B = 30;
    const plotW = width - L - R, plotH = H - T - B;
    const col = plotW / months.length;
    const barW = Math.min(34, col * 0.58);
    const svg = pmSvg('svg', { viewBox: '0 0 ' + width + ' ' + H, width: String(width), height: String(H), role: 'img', 'aria-label': 'Bar chart of spending per month for the last 12 months, in ' + PM.currency + '.' });
    for (let v = 0; v <= top + 0.5; v += step) {
      const y = T + plotH - (v / top) * plotH;
      svg.appendChild(pmSvg('line', { x1: String(L), x2: String(width - R), y1: String(y), y2: String(y), class: v === 0 ? 'pm-axis' : 'pm-gridline' }));
      const label = pmSvg('text', { x: String(L - 10), y: String(y + 4), 'text-anchor': 'end', class: 'pm-tick' });
      label.textContent = money(v, PM.currency);
      svg.appendChild(label);
    }
    const peak = months.reduce((a, b) => (b.total > a.total ? b : a), months[0]);
    months.forEach((b, i) => {
      const x0 = L + col * i;
      const cx = x0 + col / 2;
      if (b.total > 0) {
        const h = Math.max(2, (b.total / top) * plotH);
        const x = cx - barW / 2, yb = T + plotH, y = yb - h, r = Math.min(4, h, barW / 2);
        svg.appendChild(pmSvg('path', { class: 'pm-bar', d: 'M' + x + ',' + yb + ' L' + x + ',' + (y + r) + ' Q' + x + ',' + y + ' ' + (x + r) + ',' + y + ' L' + (x + barW - r) + ',' + y + ' Q' + (x + barW) + ',' + y + ' ' + (x + barW) + ',' + (y + r) + ' L' + (x + barW) + ',' + yb + ' Z' }));
        if (b === peak) {
          const t = pmSvg('text', { x: String(cx), y: String(y - 7), 'text-anchor': 'middle', class: 'pm-peak' });
          t.textContent = money(b.total, PM.currency);
          svg.appendChild(t);
        }
      }
      if (col >= 36 || (months.length - 1 - i) % 2 === 0) {
        const xl = pmSvg('text', { x: String(cx), y: String(H - 9), 'text-anchor': 'middle', class: 'pm-tick' + (i === months.length - 1 ? ' now' : '') });
        xl.textContent = b.short;
        svg.appendChild(xl);
      }
      const text = b.full + ': ' + money(b.total, PM.currency) + (b.count ? ' from ' + b.count + (b.count === 1 ? ' purchase' : ' purchases') : '');
      const hit = pmSvg('rect', { x: String(x0), y: String(T), width: String(col), height: String(plotH), class: 'pm-hit', tabindex: '0', 'aria-label': text });
      const show = () => {
        tip.textContent = text;
        tip.hidden = false;
        const bw = box.getBoundingClientRect().width || width;
        tip.style.left = Math.min(Math.max(cx * (bw / width), 80), bw - 80) + 'px';
        tip.style.top = Math.max(0, T + plotH - (b.total / top) * plotH - 12) + 'px';
        hit.classList.add('on');
      };
      const hide = () => { tip.hidden = true; hit.classList.remove('on'); };
      hit.addEventListener('mouseenter', show);
      hit.addEventListener('focus', show);
      hit.addEventListener('mouseleave', hide);
      hit.addEventListener('blur', hide);
      svg.appendChild(hit);
    });
    box.querySelectorAll('svg').forEach(n => n.remove());
    box.insertBefore(svg, tip);
  };
  box.appendChild(tip);
  window.addEventListener('scroll', () => { if (!tip.hidden) { tip.hidden = true; box.querySelectorAll('.pm-hit.on').forEach(n => n.classList.remove('on')); } }, { passive: true });
  let lastW = 0;
  if (window.ResizeObserver) {
    new ResizeObserver(() => {
      const w = Math.round(box.clientWidth);
      if (w && w !== lastW) { lastW = w; draw(); }
    }).observe(box);
  } else {
    setTimeout(draw, 0);
  }
  const active = months.filter(b => b.total > 0);
  const avg = active.length ? Math.round(active.reduce((n, b) => n + b.total, 0) / 12) : 0;
  const peak = months.reduce((a, b) => (b.total > a.total ? b : a), months[0]);
  const summary = el('div', { class: 'pm-chart-sum' }, [
    pmStat('Last 12 months', money(months.reduce((n, b) => n + b.total, 0), PM.currency)),
    pmStat('Monthly average', money(avg, PM.currency)),
    pmStat('Biggest month', peak.full, null, money(peak.total, PM.currency))
  ]);
  return pmSection('Spending', 'The last 12 months, after refunds. Hover or tab to a month for details.', [box, summary], 'pm-chart-card');
}

function pmMatches(r) {
  const f = PM.filter;
  if (f.type !== 'all' && r.type !== f.type) return false;
  if (f.status !== 'all' && r.status !== f.status) return false;
  if (f.year !== 'all' && String(new Date(r.at * 1000).getFullYear()) !== f.year) return false;
  if (f.q) {
    const hay = [r.item, r.server, r.ref, (PM_STATUS[r.status] || [r.status])[0], money(r.amount, r.currency), pmDate(r.at), r.reason || ''].join(' ').toLowerCase();
    if (f.q.split(/\s+/).some(word => word && hay.indexOf(word) < 0)) return false;
  }
  return true;
}

function pmSorted(rows) {
  const k = PM.sort.key, dir = PM.sort.dir;
  return rows.slice().sort((a, b) => {
    let x, y;
    if (k === 'amount') { x = a.amount; y = b.amount; }
    else if (k === 'item') { x = a.item.toLowerCase(); y = b.item.toLowerCase(); }
    else if (k === 'status') { x = (PM_STATUS[a.status] || [a.status])[0]; y = (PM_STATUS[b.status] || [b.status])[0]; }
    else { x = a.at; y = b.at; }
    if (x < y) return -dir;
    if (x > y) return dir;
    return b.at - a.at;
  });
}

function pmCsvCell(value) {
  let s = String(value == null ? '' : value);
  if (/^[=+\-@\t\r]/.test(s)) s = '\'' + s;
  return '"' + s.replace(/"/g, '""') + '"';
}

function pmExport(rows) {
  const lines = [['Date', 'Item', 'Server', 'Reference', 'Amount', 'Refunded', 'Currency', 'Status', 'Source']];
  rows.forEach(r => lines.push([
    new Date(r.at * 1000).toISOString().slice(0, 10),
    r.item, r.server, r.ref,
    (r.amount / 100).toFixed(2), (r.refunded / 100).toFixed(2), r.currency,
    (PM_STATUS[r.status] || [r.status])[0],
    r.source === 'kofi' ? 'Ko-fi' : 'Stripe'
  ]));
  const csv = lines.map(l => l.map(pmCsvCell).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
  const a = el('a', { href: url, download: 'nexus-purchases-' + new Date().toISOString().slice(0, 10) + '.csv' });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function pmSelect(label, key, options) {
  const sel = el('select', { class: 'search pm-filter', 'aria-label': label });
  options.forEach(o => {
    const opt = el('option', { value: o[0], text: o[1] });
    if (PM.filter[key] === o[0]) opt.selected = true;
    sel.appendChild(opt);
  });
  sel.addEventListener('change', () => { PM.filter[key] = sel.value; PM.page = 0; pmRenderResults(); });
  return sel;
}

function pmHistory() {
  const search = el('input', { class: 'search pm-search', type: 'search', placeholder: 'Search item, server, reference or amount', 'aria-label': 'Search purchases', maxlength: '80', autocomplete: 'off' });
  search.value = PM.filter.q;
  let timer;
  search.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(() => { PM.filter.q = search.value.trim().toLowerCase().slice(0, 80); PM.page = 0; pmRenderResults(); }, 150);
  });
  const statuses = Object.keys(PM_STATUS).filter(s => PM.rows.some(r => r.status === s)).map(s => [s, PM_STATUS[s][0]]);
  const years = Array.from(new Set(PM.rows.filter(r => r.at).map(r => String(new Date(r.at * 1000).getFullYear())))).sort().reverse();
  const exportBtn = pmButton('Export CSV', 'download');
  exportBtn.addEventListener('click', () => pmExport(pmSorted(PM.rows.filter(pmMatches))));
  if (!PM.rows.length) exportBtn.disabled = true;
  const tools = el('div', { class: 'pm-tools' }, [
    el('label', { class: 'pm-search-wrap' }, [svgIcon('search'), search]),
    pmSelect('Type', 'type', [['all', 'All types'], ['premium', 'Premium'], ['donation', 'Donations']]),
    pmSelect('Status', 'status', [['all', 'Any status']].concat(statuses)),
    pmSelect('Year', 'year', [['all', 'All years']].concat(years.map(y => [y, y]))),
    exportBtn
  ]);
  PM.results = el('div', { class: 'pm-results', 'aria-live': 'polite' });
  pmRenderResults();
  return pmSection('Purchase history', 'Every payment and donation, newest first. Select one to see its receipt.', [tools, PM.results], 'pm-history');
}

function pmSortHead(label, key, cls) {
  const active = PM.sort.key === key;
  const th = el('th', { class: cls || '', scope: 'col', 'aria-sort': active ? (PM.sort.dir > 0 ? 'ascending' : 'descending') : 'none' });
  const btn = el('button', { type: 'button', class: 'pm-sort' + (active ? ' on' : '') }, [el('span', { text: label }), el('i', { 'aria-hidden': 'true', text: active ? (PM.sort.dir > 0 ? '↑' : '↓') : '↕' })]);
  btn.addEventListener('click', () => {
    if (PM.sort.key === key) PM.sort.dir = -PM.sort.dir;
    else PM.sort = { key, dir: key === 'item' || key === 'status' ? 1 : -1 };
    pmRenderResults();
  });
  th.appendChild(btn);
  return th;
}

function pmRenderResults() {
  const box = PM.results;
  if (!box) return;
  const rows = pmSorted(PM.rows.filter(pmMatches));
  const pages = Math.max(1, Math.ceil(rows.length / PM_PAGE_SIZE));
  PM.page = Math.min(PM.page, pages - 1);
  const slice = rows.slice(PM.page * PM_PAGE_SIZE, (PM.page + 1) * PM_PAGE_SIZE);
  if (!PM.rows.length) {
    box.replaceChildren(el('div', { class: 'pm-empty' }, [
      el('p', { text: 'No purchases yet.' }),
      el('a', { class: 'btn btn-outline', href: NEXUS.kofi, target: '_blank', rel: 'noopener', text: 'Donate on Ko-fi' })
    ]));
    return;
  }
  if (!rows.length) {
    const clear = pmButton('Clear filters', 'close');
    clear.addEventListener('click', () => { PM.filter = { q: '', type: 'all', status: 'all', year: 'all' }; PM.page = 0; pmRender(); });
    box.replaceChildren(el('div', { class: 'pm-empty' }, [el('p', { text: 'No purchases match these filters.' }), clear]));
    return;
  }
  const body = el('tbody', {}, slice.map(r => {
    const view = el('button', { class: 'pm-link-btn', type: 'button', 'aria-label': 'Receipt for ' + r.item + ' on ' + pmDate(r.at) }, [svgIcon('receipt'), el('span', { text: 'Receipt' })]);
    view.addEventListener('click', e => { e.stopPropagation(); pmReceipt(r, view); });
    const amount = el('td', { class: 'pm-num', 'data-label': 'Amount' }, [el('b', { text: money(r.amount, r.currency) })]);
    if (r.refunded) amount.appendChild(el('small', { text: money(r.refunded, r.currency) + ' refunded' }));
    const tr = el('tr', { class: 'pm-row' }, [
      el('td', { 'data-label': 'Date' }, [el('span', { text: pmDate(r.at) })]),
      el('td', { 'data-label': 'Item', class: 'pm-item' }, [el('div', { class: 'pm-item-in' }, [
        el('span', { class: 'pm-ico mini ' + r.type, 'aria-hidden': 'true' }, [svgIcon(r.type === 'donation' ? 'heart' : 'sparkle')]),
        el('span', { class: 'pm-what' }, [el('b', { text: r.item }), el('small', { text: [r.reason, r.ref ? 'Ref ' + r.ref : ''].filter(Boolean).join(' · ') || (r.source === 'kofi' ? 'Ko-fi' : 'Stripe') })])
      ])]),
      el('td', { 'data-label': 'Server', class: 'pm-server', text: r.server || '—' }),
      el('td', { 'data-label': 'Status' }, [pmPill(PM_STATUS, r.status)]),
      amount,
      el('td', { class: 'pm-end' }, [view])
    ]);
    tr.addEventListener('click', () => pmReceipt(r, view));
    return tr;
  }));
  const table = el('table', { class: 'pm-table' }, [
    el('thead', {}, [el('tr', {}, [
      pmSortHead('Date', 'at'),
      pmSortHead('Item', 'item'),
      el('th', { scope: 'col', text: 'Server' }),
      pmSortHead('Status', 'status'),
      pmSortHead('Amount', 'amount', 'pm-num'),
      el('th', { scope: 'col' }, [el('span', { class: 'pm-sr', text: 'Receipt' })])
    ])]),
    body
  ]);
  const prev = pmButton('Previous', 'left');
  const nextBtn = pmButton('Next', 'right');
  prev.disabled = PM.page === 0;
  nextBtn.disabled = PM.page >= pages - 1;
  prev.addEventListener('click', () => { PM.page -= 1; pmRenderResults(); });
  nextBtn.addEventListener('click', () => { PM.page += 1; pmRenderResults(); });
  const from = PM.page * PM_PAGE_SIZE + 1, to = Math.min(rows.length, from + PM_PAGE_SIZE - 1);
  const foot = el('div', { class: 'pm-pager' }, [
    el('span', { text: 'Showing ' + from + '–' + to + ' of ' + rows.length + (rows.length === 1 ? ' purchase' : ' purchases') }),
    pages > 1 ? el('span', { class: 'pm-pager-btns' }, [prev, nextBtn]) : el('span')
  ]);
  box.replaceChildren(el('div', { class: 'pm-table-wrap' }, [table]), foot);
}

function pmCloseReceipt() {
  const m = document.getElementById('pm-modal');
  if (m) m.remove();
  document.body.classList.remove('pm-modal-open');
  document.removeEventListener('keydown', pmModalKeys);
  if (PM.lastFocus && document.contains(PM.lastFocus)) PM.lastFocus.focus();
}

function pmModalKeys(e) {
  const m = document.getElementById('pm-modal');
  if (!m) return;
  if (e.key === 'Escape') { e.preventDefault(); pmCloseReceipt(); return; }
  if (e.key !== 'Tab') return;
  const items = Array.from(m.querySelectorAll('a[href], button:not([disabled])'));
  if (!items.length) return;
  const first = items[0], last = items[items.length - 1];
  if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
}

function pmReceipt(r, opener) {
  pmCloseReceipt();
  PM.lastFocus = opener || document.activeElement;
  const lines = [
    ['Date', pmDate(r.at, { year: 'numeric', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' })],
    ['Item', r.item],
    ['Type', r.reason || (r.type === 'donation' ? 'Donation' : 'Premium')],
    ['Server', r.server || '—'],
    ['Reference', r.ref || '—'],
    ['Paid with', r.source === 'kofi' ? 'Ko-fi' : (pmCard(r.card) || '—')],
    ['Status', (PM_STATUS[r.status] || [r.status])[0]],
    ['Amount', money(r.amount, r.currency)]
  ];
  if (r.refunded) {
    lines.push(['Refunded', money(r.refunded, r.currency)]);
    lines.push(['You paid', money(Math.max(0, r.amount - r.refunded), r.currency)]);
  }
  const links = [];
  const ext = (href, text, icon) => el('a', { class: 'btn btn-outline pm-btn', href, target: '_blank', rel: 'noopener noreferrer' }, [svgIcon(icon), el('span', { text })]);
  if (r.receipt) links.push(ext(r.receipt, 'Stripe receipt', 'external'));
  if (r.invoice) links.push(ext(r.invoice, 'View invoice', 'external'));
  if (r.pdf) links.push(ext(r.pdf, 'Download PDF', 'download'));
  const print = pmButton('Print or save', 'printer');
  print.addEventListener('click', () => {
    document.body.classList.add('pm-printing');
    window.print();
    setTimeout(() => document.body.classList.remove('pm-printing'), 500);
  });
  links.push(print);
  const close = el('button', { class: 'pm-icon-btn pm-close', type: 'button', 'aria-label': 'Close receipt' }, [svgIcon('close')]);
  close.addEventListener('click', pmCloseReceipt);
  const note = r.source === 'kofi'
    ? 'Ko-fi emails you the official receipt for donations. This is Nexus\'s record of it.'
    : 'Stripe handles Nexus payments. The Stripe receipt and invoice are the official copies.';
  const panel = el('div', { class: 'pm-modal-panel', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'pm-modal-title' }, [
    el('div', { class: 'pm-modal-top' }, [
      el('div', {}, [el('small', { text: 'Nexus · nexusbothq.com' }), el('h2', { id: 'pm-modal-title', text: 'Receipt' })]),
      close
    ]),
    el('div', { class: 'pm-receipt-amount' }, [el('b', { text: money(Math.max(0, r.amount - r.refunded), r.currency) }), pmPill(PM_STATUS, r.status)]),
    el('dl', { class: 'pm-receipt' }, lines.map(l => el('div', {}, [el('dt', { text: l[0] }), el('dd', { text: l[1] })]))),
    el('div', { class: 'pm-actions pm-modal-actions' }, links),
    el('p', { class: 'pm-note', text: note })
  ]);
  const modal = el('div', { class: 'pm-modal', id: 'pm-modal' }, [panel]);
  modal.addEventListener('click', e => { if (e.target === modal) pmCloseReceipt(); });
  document.body.appendChild(modal);
  document.body.classList.add('pm-modal-open');
  document.addEventListener('keydown', pmModalKeys);
  close.focus();
}

function pmDonations(data) {
  const left = Math.max(0, (data.minimum || 500) - (data.total || 0));
  const list = Array.isArray(data.donations) ? data.donations : [];
  const stats = el('div', { class: 'pm-stats' }, [
    pmStat('Total donated', money(data.total || 0, data.currency)),
    pmStat('Donations', String(list.length)),
    data.donor ? pmStat('Perks', 'Unlocked', 'good') : pmStat('Perks', money(left, data.currency) + ' to go')
  ]);
  return pmSection('Donations and perks', 'Donate $5 or more in total for the Donator role, private channels and leaks.', [
    stats,
    el('div', { class: 'pm-actions' }, [el('a', { class: 'btn btn-outline pm-btn', href: NEXUS.kofi, target: '_blank', rel: 'noopener' }, [svgIcon('heart'), el('span', { text: 'Donate on Ko-fi' })])]),
    el('p', { class: 'pm-note' }, [
      'Missing one? Connect Discord on Ko-fi before donating, or email ',
      el('a', { class: 'inline', href: 'mailto:billing@nexusbothq.com', text: 'billing@nexusbothq.com' }),
      ' with your Ko-fi receipt.'
    ])
  ]);
}

function pmPrivacy(data) {
  const id = 'pm-belt';
  const input = el('input', { type: 'checkbox', id, role: 'switch' });
  input.checked = !!data.belt;
  const status = el('span', { class: 'pm-saved', 'aria-live': 'polite' });
  input.addEventListener('change', async () => {
    const want = input.checked;
    input.disabled = true;
    status.className = 'pm-saved';
    status.textContent = 'Saving...';
    try {
      const out = await pmFetch('/api/me/purchases/privacy', { method: 'PUT', body: JSON.stringify({ belt: want }) });
      input.checked = !!out.belt;
      status.textContent = out.belt ? 'You\'re on the belt.' : 'You\'re off the belt.';
      status.classList.add('ok');
    } catch (e) {
      input.checked = !want;
      if (e.loggedOut) return pmLogin(e.message);
      status.textContent = e.message;
      status.classList.add('bad');
    } finally {
      input.disabled = false;
    }
  });
  const row = el('div', { class: 'pm-toggle' }, [
    el('label', { for: id }, [
      el('b', { text: 'Show me on the supporters belt' }),
      el('small', { text: 'Shows your Discord name, avatar and total donated on the Donations page. Off unless you turn it on.' })
    ]),
    el('span', { class: 'switch' }, [input, el('i', { 'aria-hidden': 'true' })])
  ]);
  const notes = [];
  if (!data.donor) notes.push('You\'ll appear once you\'ve donated $5 or more in total.');
  notes.push('The belt only shows once at least ' + (data.belt_minimum || 12) + ' supporters have opted in.');
  return pmSection('Privacy manager', 'Choose what other people can see about your donations.', [
    row, status, el('p', { class: 'pm-note', text: notes.join(' ') })
  ]);
}

function pmHelp() {
  return pmSection('Need help?', null, [
    el('ul', { class: 'pm-help' }, [
      el('li', {}, [el('b', { text: 'Refunds' }), el('span', {}, ['Read the ', el('a', { class: 'inline', href: siteHref('refunds.html'), text: 'Refund Policy' }), '. Refunds show in your history within a few minutes.'])]),
      el('li', {}, [el('b', { text: 'Billing questions' }), el('span', {}, ['Email ', el('a', { class: 'inline', href: 'mailto:billing@nexusbothq.com', text: 'billing@nexusbothq.com' }), ' with the reference from your receipt.'])]),
      el('li', {}, [el('b', { text: 'Your data' }), el('span', {}, ['Payments go through Stripe and Ko-fi. See the ', el('a', { class: 'inline', href: siteHref('privacy.html'), text: 'Privacy Policy' }), ' for what Nexus keeps.'])])
    ])
  ], 'pm-help-card');
}

function pmAccount(user) {
  const refresh = el('button', { class: 'btn btn-outline pm-btn', type: 'button' }, [svgIcon('refresh'), el('span', { text: 'Refresh' })]);
  refresh.addEventListener('click', () => pmLoad(PM.me));
  const out = el('button', { class: 'btn btn-outline pm-btn', type: 'button', text: 'Log out' });
  out.addEventListener('click', async () => {
    out.disabled = true;
    try { await pmFetch('/auth/logout', { method: 'POST' }); } catch (e) {}
    pmToken(null);
    pmLogin();
  });
  const icon = typeof user.avatar === 'string' && user.avatar.indexOf('https://cdn.discordapp.com/') === 0 ? user.avatar : null;
  const name = String(user.name || 'You');
  return el('div', { class: 'pm-account' }, [
    icon ? el('img', { src: icon, alt: '', width: '44', height: '44', referrerpolicy: 'no-referrer' }) : el('span', { class: 'pm-avatar', text: name.charAt(0).toUpperCase() }),
    el('span', {}, [el('small', { text: 'Logged in as' }), el('b', { text: name })]),
    el('span', { class: 'pm-account-btns' }, [refresh, out])
  ]);
}

function pmRender() {
  const root = pmRoot();
  const billing = PM.billing || {};
  const notice = el('div', { id: 'pm-notice', class: 'pm-notice', role: 'status', hidden: '' });
  root.replaceChildren(
    pmAccount(PM.me),
    notice,
    pmStats(),
    el('div', { class: 'pm-grid' }, [pmSubscriptions(), el('div', { class: 'pm-side' }, [pmUpcoming(), pmPayment()])]),
    pmChart(),
    pmHistory(),
    el('div', { class: 'pm-grid pm-grid-even' }, [pmDonations(PM.donations), pmPrivacy(PM.donations)]),
    pmHelp()
  );
  if (PM.notice) {
    pmNotice(PM.notice[0], PM.notice[1]);
    PM.notice = null;
  } else if (billing.stripe === 'error') {
    pmNotice('Your Premium payments couldn\'t load from Stripe right now. Donations still show. Try Refresh in a minute.', 'warn');
  } else if (billing.stripe === 'partial') {
    pmNotice('Some details, like refunds and the card used, couldn\'t load right now. Try Refresh in a minute.', 'warn');
  }
}

async function pmLoad(user) {
  const root = pmRoot();
  root.replaceChildren(skeleton(6));
  try {
    const me = user || await pmFetch('/api/me');
    const result = await Promise.all([
      pmFetch('/api/me/purchases'),
      pmFetch('/api/me/billing/details').catch(e => {
        if (e.loggedOut) throw e;
        return { stripe: 'error', subscriptions: [], payments: [], card: null, open: false };
      })
    ]);
    PM.me = me;
    PM.donations = result[0];
    PM.billing = result[1];
    PM.subs = (Array.isArray(PM.billing.subscriptions) ? PM.billing.subscriptions : []).filter(s => s && typeof s === 'object');
    PM.rows = pmBuildRows(PM.billing, PM.donations);
    PM.currency = pmMainCurrency(PM.rows);
    PM.page = 0;
    pmRender();
  } catch (e) {
    if (e.loggedOut || !pmToken()) return pmLogin(e.loggedOut ? e.message : null);
    root.replaceChildren(el('p', { class: 'empty', text: e.message }));
  }
}

async function initPurchases() {
  if (PM_FRAMED || !pmRoot()) return;
  const query = new URLSearchParams(location.search);
  const params = new URLSearchParams(location.hash.slice(1));
  const ticket = params.get('ticket');
  const error = params.get('error');
  const back = { updated: ['Your billing changes were saved. They can take a minute to show here.', 'good'] };
  const checkout = { success: ['Thank you! Your plan is being set up. It can take a minute to show here.', 'good'], cancel: ['Checkout was cancelled. You weren\'t charged.', 'info'] };
  const msg = back[query.get('billing')] || checkout[query.get('checkout')];
  if (msg) PM.notice = msg;
  if (ticket || error || msg) history.replaceState(null, '', location.pathname);
  if (error) {
    const reasons = {
      state: 'That login attempt expired or did not match. Please try again.',
      denied: 'Login was cancelled.',
      rate: 'Too many attempts. Wait a minute and try again.',
      busy: 'Too many people are logging in right now. Try again in a few minutes.',
      discord: 'Discord could not confirm your login. Please try again.'
    };
    return pmLogin(reasons[error] || 'Login failed. Please try again.');
  }
  if (ticket && /^[A-Za-z0-9_-]{20,100}$/.test(ticket)) {
    try {
      const proof = typeof loginProof === 'function' ? await loginProof(params) : { ticket: ticket };
      const out = await pmFetch('/auth/session', { method: 'POST', body: JSON.stringify(proof) });
      pmToken(out.token);
      return pmLoad(out.user);
    } catch (e) {
      return pmLogin(e.message);
    }
  }
  if (pmToken()) return pmLoad();
  pmLogin();
}

document.addEventListener('DOMContentLoaded', initPurchases);
