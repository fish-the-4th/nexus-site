const PM_TOKEN = 'nexus_dash_token';
const PM_FRAMED = (() => { try { return window.top !== window.self; } catch (e) { return true; } })();
if (PM_FRAMED) {
  document.documentElement.style.display = 'none';
  try { window.top.location.replace(window.location.href); } catch (e) {}
}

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
  const timer = setTimeout(() => ctrl.abort(), 10000);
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
  if (!res.ok) throw new Error((body && body.error) || 'Something went wrong. Try again.');
  return body || {};
}

function pmLogin(message) {
  const root = pmRoot();
  root.replaceChildren(el('div', { class: 'pm-card pm-login' }, [
    el('span', { class: 'pm-login-ico', 'aria-hidden': 'true' }, [svgIcon('bag')]),
    el('h2', { text: 'Log in to see your purchases' }),
    el('p', { text: 'Nexus only asks Discord for your username and avatar. It never sees your password, email or payment details.' }),
    message ? el('p', { class: 'pm-error', role: 'alert', text: message }) : el('span'),
    el('a', { class: 'btn btn-primary btn-lg', href: NEXUS.api + '/auth/login?next=purchases', text: 'Log in with Discord' })
  ]));
}

function pmSection(title, desc, kids) {
  return el('section', { class: 'pm-card' }, [
    el('div', { class: 'pm-head' }, [el('h2', { text: title }), desc ? el('p', { text: desc }) : el('span')])
  ].concat(kids));
}

function pmStat(label, value, tone) {
  return el('div', { class: 'pm-stat' + (tone ? ' ' + tone : '') }, [el('small', { text: label }), el('b', { text: value })]);
}

function pmDonations(data) {
  const list = Array.isArray(data.donations) ? data.donations : [];
  const left = Math.max(0, (data.minimum || 500) - (data.total || 0));
  const stats = el('div', { class: 'pm-stats' }, [
    pmStat('Total donated', money(data.total || 0, data.currency)),
    pmStat('Donations', String(list.length)),
    data.donor ? pmStat('Perks', 'Unlocked', 'good') : pmStat('Perks', money(left, data.currency) + ' to go')
  ]);
  let body;
  if (!list.length) {
    body = el('div', { class: 'pm-empty' }, [
      el('p', { text: 'No donations yet.' }),
      el('a', { class: 'btn btn-outline', href: NEXUS.kofi, target: '_blank', rel: 'noopener', text: 'Donate on Ko-fi' })
    ]);
  } else {
    body = el('ul', { class: 'pm-list' }, list.map(d => el('li', {}, [
      el('span', { class: 'pm-ico', 'aria-hidden': 'true' }, [svgIcon('heart')]),
      el('span', { class: 'pm-what' }, [
        el('b', { text: d.kind === 'monthly' ? 'Monthly Ko-fi donation' : 'Ko-fi donation' }),
        el('small', { text: fmtDate(new Date((Number(d.at) || 0) * 1000).toISOString()) + ' · Ref ' + String(d.ref || '').replace(/[^A-Z0-9]/g, '') })
      ]),
      el('span', { class: 'pm-amt', text: money(d.amount, d.currency) })
    ])));
  }
  return pmSection('Donations', 'Every donation linked to your Discord account.', [
    stats, body,
    el('p', { class: 'pm-note' }, [
      'Missing one? Connect Discord on Ko-fi before donating, or email ',
      el('a', { class: 'inline', href: 'mailto:billing@nexusbothq.com', text: 'billing@nexusbothq.com' }),
      ' with your Ko-fi receipt.'
    ])
  ]);
}

function pmPremium() {
  return pmSection('Premium subscriptions', null, [
    el('div', { class: 'pm-soon' }, [
      el('b', { text: 'Coming soon' }),
      el('p', {}, ['Premium is coming soon. Your plans will show here once it launches. ', el('a', { class: 'inline', href: 'premium.html', text: 'Learn about Premium' })])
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

function pmAccount(user) {
  const out = el('button', { class: 'btn btn-outline pm-out', type: 'button', text: 'Log out' });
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
    out
  ]);
}

async function pmLoad(user) {
  const root = pmRoot();
  root.replaceChildren(skeleton(4));
  try {
    const me = user || await pmFetch('/api/me');
    const data = await pmFetch('/api/me/purchases');
    root.replaceChildren(pmAccount(me), pmDonations(data), pmPrivacy(data), pmPremium());
  } catch (e) {
    if (e.loggedOut || !pmToken()) return pmLogin(e.loggedOut ? e.message : null);
    root.replaceChildren(el('p', { class: 'empty', text: e.message }));
  }
}

async function initPurchases() {
  if (PM_FRAMED || !pmRoot()) return;
  const params = new URLSearchParams(location.hash.slice(1));
  const ticket = params.get('ticket');
  const error = params.get('error');
  if (ticket || error) history.replaceState(null, '', location.pathname);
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
      const out = await pmFetch('/auth/session', { method: 'POST', body: JSON.stringify({ ticket }) });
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
