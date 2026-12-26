const RD_TOKEN = 'nexus_dash_token';
const RD_ID = /^\d{15,21}$/;
const RD_TIERS = { plus: 'Plus', pro: 'Pro' };
const RD_STATES = {
  active: ['Active', 'good'],
  paused: ['Paused', 'warn'],
  expired: ['Ended', 'muted'],
  removed: ['Removed', 'bad'],
  revoked: ['Removed', 'bad'],
  replaced: ['Replaced', 'muted'],
  deleted: ['Removed', 'bad']
};
const RD_LOGIN_ERRORS = {
  state: 'That login attempt expired or did not match. Please try again.',
  denied: 'Login was cancelled.',
  rate: 'Too many attempts. Wait a minute and try again.',
  busy: 'Too many people are logging in right now. Try again in a few minutes.',
  discord: 'Discord could not confirm your login. Please try again.'
};

const RD = { me: null, guilds: null, guild: null, mine: [], busy: false };

function rdToken(t) {
  try {
    if (t === undefined) return sessionStorage.getItem(RD_TOKEN);
    if (t) sessionStorage.setItem(RD_TOKEN, t); else sessionStorage.removeItem(RD_TOKEN);
  } catch (e) { return null; }
}

async function rdFetch(path, options) {
  const opts = Object.assign({ headers: {}, credentials: 'omit', redirect: 'error', cache: 'no-store', referrerPolicy: 'no-referrer' }, options || {});
  const anon = opts.anon;
  delete opts.anon;
  opts.headers = Object.assign({}, opts.headers);
  const token = anon ? null : rdToken();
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
    rdToken(null);
    RD.me = null;
    const err = new Error((body && body.error) || 'Please log in again.');
    err.loggedOut = true;
    throw err;
  }
  if (!res.ok) throw new Error((body && body.error) || 'Something went wrong. Try again.');
  return body || {};
}

function rdDate(sec) {
  const n = Number(sec);
  if (!n) return '';
  return new Date(n * 1000).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

function rdRoot() { return document.getElementById('rd-root'); }

function rdLogin(message) {
  const go = typeof loginLink === 'function' ? loginLink('redeem', { class: 'btn btn-primary btn-lg' }) : el('a', { class: 'btn btn-primary btn-lg', href: NEXUS.api + '/auth/login?next=redeem', text: 'Log in with Discord' });
  rdRoot().replaceChildren(el('section', { class: 'pm-card pm-login' }, [
    el('span', { class: 'pm-login-ico' }, [svgIcon('lock')]),
    el('h2', { text: 'Log in to redeem a key' }),
    el('p', { text: 'Keys are used on a server, so Nexus needs to see which servers you manage. It only asks Discord for your username and avatar.' }),
    message ? el('p', { class: 'pm-error', role: 'alert', text: message }) : null,
    go
  ].filter(Boolean)));
}

function rdAccount() {
  const me = RD.me || {};
  const name = String(me.name || 'You');
  const icon = typeof me.avatar === 'string' && me.avatar.indexOf('https://cdn.discordapp.com/') === 0
    ? el('img', { src: me.avatar, alt: '', width: '44', height: '44', referrerpolicy: 'no-referrer' })
    : el('span', { class: 'pm-avatar', text: name.charAt(0).toUpperCase() });
  const out = el('button', { class: 'btn btn-outline pm-btn pm-out', type: 'button', text: 'Log out' });
  out.addEventListener('click', async () => {
    out.disabled = true;
    try { await rdFetch('/auth/logout', { method: 'POST' }); } catch (e) {}
    rdToken(null);
    RD.me = null;
    RD.guilds = null;
    rdLogin();
  });
  return el('div', { class: 'pm-account' }, [icon, el('div', {}, [el('small', { text: 'Logged in as' }), el('b', { text: name })]), out]);
}

function rdServerOptions(select) {
  select.replaceChildren(el('option', { value: '', text: RD.guilds.length ? 'Pick a server' : 'No servers to show' }));
  RD.guilds.forEach(g => {
    const o = el('option', { value: g.id, text: String(g.name || 'Server') });
    if (RD.guild === g.id) o.selected = true;
    select.appendChild(o);
  });
}

const RD_KEY_CHAR = '[A-HJKMNP-Za-kmnp-z2-9!@#$%&*+=?]';
const RD_KEY = new RegExp('^' + RD_KEY_CHAR + '{5}(?:-' + RD_KEY_CHAR + '{5}){5}$');
const RD_PIN = /^[0-9]{3}$/;

function rdForm() {
  const select = el('select', { class: 'search rd-select', id: 'rd-server', 'aria-label': 'Server' });
  rdServerOptions(select);
  select.addEventListener('change', () => { RD.guild = select.value || null; });
  const code = el('input', { class: 'search rd-code', id: 'rd-code', type: 'text', placeholder: 'XXXXX-XXXXX-XXXXX-XXXXX-XXXXX-XXXXX', maxlength: '35', autocomplete: 'off', autocorrect: 'off', spellcheck: 'false', autocapitalize: 'off', 'aria-label': 'Key' });
  code.addEventListener('input', () => { if (/\s/.test(code.value)) code.value = code.value.replace(/\s+/g, ''); });
  const pin = el('input', { class: 'search rd-code rd-pin', id: 'rd-pin', type: 'password', inputmode: 'numeric', pattern: '[0-9]*', placeholder: '000', maxlength: '3', autocomplete: 'off', 'aria-label': 'Security code' });
  pin.addEventListener('input', () => { const v = pin.value.replace(/[^0-9]/g, '').slice(0, 3); if (v !== pin.value) pin.value = v; });
  const msg = el('p', { class: 'pm-saved rd-msg', role: 'status' });
  const go = el('button', { class: 'btn btn-primary btn-lg rd-go', type: 'button', text: 'Redeem key' });
  const submit = () => rdRedeem(select, code, pin, go, msg);
  go.addEventListener('click', submit);
  [code, pin].forEach(input => input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); submit(); } }));
  const kids = [
    el('div', { class: 'pm-head' }, [el('h2', { text: 'Use a key' }), el('p', { text: 'You need to own the server or be an admin in it, and Nexus needs to be in it.' })]),
    el('label', { class: 'rd-label', for: 'rd-server', text: 'Server' }),
    select,
    el('label', { class: 'rd-label', for: 'rd-code', text: 'Key' }),
    code,
    el('p', { class: 'pm-note rd-hint', text: 'Type it exactly as you got it. Capital and small letters count.' }),
    el('label', { class: 'rd-label', for: 'rd-pin', text: 'Security code' }),
    pin,
    go,
    msg
  ];
  if (!RD.guilds.length) {
    kids.splice(2, 0, el('p', { class: 'pm-note' }, ['Nexus is not in any server you manage yet. ', el('a', { class: 'inline', href: NEXUS.invite, target: '_blank', rel: 'noopener', text: 'Add Nexus to your server' }), ', then reload this page.']));
  }
  return el('section', { class: 'pm-card rd-card' }, kids);
}

async function rdRedeem(select, code, pin, go, msg) {
  if (RD.busy) return;
  const gid = select.value;
  const value = code.value.trim();
  const secret = pin.value.trim();
  msg.className = 'pm-saved rd-msg';
  if (!RD_ID.test(gid)) { msg.classList.add('bad'); msg.textContent = 'Pick a server first.'; select.focus(); return; }
  if (!RD_KEY.test(value)) { msg.classList.add('bad'); msg.textContent = 'Keys are 6 groups of 5 characters, like XXXXX-XXXXX-XXXXX-XXXXX-XXXXX-XXXXX.'; code.focus(); return; }
  if (!RD_PIN.test(secret)) { msg.classList.add('bad'); msg.textContent = 'The security code is 3 numbers.'; pin.focus(); return; }
  RD.busy = true;
  go.disabled = true;
  go.textContent = 'Checking...';
  msg.textContent = '';
  pin.value = '';
  try {
    const out = await rdFetch('/api/guilds/' + gid + '/premium/redeem', { method: 'POST', body: JSON.stringify({ code: value, security_code: secret }) });
    code.value = '';
    const tier = RD_TIERS[out.tier] || 'Premium';
    const until = out.ends_at ? ' until ' + rdDate(out.ends_at) : ' with no end date';
    msg.classList.add('ok');
    msg.textContent = 'Done. ' + String(out.guild_name || 'Your server') + ' now has Nexus ' + tier + until + '.' + (out.also_paid ? ' This server also has a paid plan, so you may want to cancel it on your Purchases page.' : '');
    rdLoadMine();
  } catch (e) {
    if (e.loggedOut) return rdLogin(e.message);
    msg.classList.add('bad');
    msg.textContent = e.message;
  } finally {
    RD.busy = false;
    go.disabled = false;
    go.textContent = 'Redeem key';
  }
}

function rdMineCard() {
  return el('section', { class: 'pm-card', id: 'rd-mine' }, [
    el('div', { class: 'pm-head' }, [el('h2', { text: 'Keys you used' }), el('p', { text: 'Every key you redeemed, and whether it is still on.' })]),
    el('div', { id: 'rd-mine-list' }, [skeleton(2)])
  ]);
}

function rdDrawMine() {
  const box = document.getElementById('rd-mine-list');
  if (!box) return;
  if (!RD.mine.length) {
    box.replaceChildren(el('p', { class: 'pm-empty-line', text: 'You have not used a key yet.' }));
    return;
  }
  const list = el('ul', { class: 'pm-list' });
  RD.mine.forEach(g => {
    const st = RD_STATES[g.state] || ['Ended', 'muted'];
    const tier = RD_TIERS[g.tier] || 'Premium';
    let when = 'Used ' + rdDate(g.started_at);
    if (g.state === 'active' || g.state === 'paused') when += g.ends_at ? ' · ends ' + rdDate(g.ends_at) : ' · no end date';
    else if (g.ended_at || g.ends_at) when += ' · ended ' + rdDate(g.ended_at || g.ends_at);
    list.appendChild(el('li', {}, [
      el('span', { class: 'pm-ico plan-' + (g.tier === 'pro' ? 'pro' : 'plus') }, [svgIcon('star')]),
      el('span', { class: 'pm-what' }, [el('b', { text: 'Nexus ' + tier + ' · ' + String(g.guild_name || 'A server Nexus left') }), el('small', { text: when })]),
      el('span', { class: 'pm-pill ' + st[1], text: st[0] })
    ]));
  });
  box.replaceChildren(list);
}

async function rdLoadMine() {
  try {
    const out = await rdFetch('/api/me/keys');
    RD.mine = Array.isArray(out.keys) ? out.keys : [];
  } catch (e) {
    if (e.loggedOut) return rdLogin(e.message);
    RD.mine = [];
  }
  rdDrawMine();
}

async function rdStart(message) {
  if (!rdToken()) return rdLogin(message);
  rdRoot().replaceChildren(skeleton(3));
  try {
    if (!RD.me) RD.me = await rdFetch('/api/me');
    const out = await rdFetch('/api/guilds');
    RD.guilds = (Array.isArray(out.guilds) ? out.guilds : []).filter(g => g && RD_ID.test(String(g.id)) && g.admin !== false).map(g => Object.assign({}, g, { id: String(g.id) }));
  } catch (e) {
    if (e.loggedOut) return rdLogin(e.message);
    rdRoot().replaceChildren(el('section', { class: 'pm-card' }, [el('p', { class: 'pm-error', role: 'alert', text: e.message })]));
    return;
  }
  if (RD.guilds.length === 1) RD.guild = RD.guilds[0].id;
  rdRoot().replaceChildren(rdAccount(), rdForm(), rdMineCard());
  rdLoadMine();
}

async function initRedeem() {
  const params = new URLSearchParams(location.hash.slice(1));
  const ticket = params.get('ticket');
  const error = params.get('error');
  let message = null;
  if (ticket || error) history.replaceState(null, '', location.pathname + location.search);
  if (error) message = RD_LOGIN_ERRORS[error] || 'Login failed. Please try again.';
  if (ticket && /^[A-Za-z0-9_-]{20,100}$/.test(ticket)) {
    try {
      const proof = typeof loginProof === 'function' ? await loginProof(params) : { ticket: ticket };
      const out = await rdFetch('/auth/session', { method: 'POST', body: JSON.stringify(proof), anon: true });
      rdToken(out.token);
      RD.me = out.user || null;
    } catch (e) {
      message = e.message;
    }
  }
  rdStart(message);
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initRedeem);
else initRedeem();
