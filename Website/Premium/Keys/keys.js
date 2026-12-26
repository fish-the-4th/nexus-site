const KM_TOKEN = 'nexus_dash_token';
const KM_TIERS = { plus: 'Plus', pro: 'Pro' };
const KM_KEY_STATES = {
  ready: ['Ready', 'good'],
  used: ['Used up', 'info'],
  expired: ['Not redeemed in time', 'muted'],
  frozen: ['Frozen', 'warn'],
  revoked: ['Revoked', 'bad']
};
const KM_GRANT_STATES = {
  active: ['Active', 'good'],
  paused: ['Paused', 'warn'],
  expired: ['Time ran out', 'muted'],
  removed: ['Removed', 'bad'],
  revoked: ['Revoked', 'bad'],
  replaced: ['Replaced', 'muted'],
  deleted: ['Removed', 'bad']
};
const KM_LOG_WORDS = { create: 'Made', redeem: 'Redeemed', freeze: 'Frozen', unfreeze: 'Unfrozen', revoke: 'Revoked', extend: 'Extended', forever: 'Made forever', edit: 'Edited', remove: 'Removed', delete: 'Deleted', badpin: 'Wrong security code', reveal: 'Looked at' };
const KM_LOGIN_ERRORS = {
  state: 'That login attempt expired or did not match. Please try again.',
  denied: 'Login was cancelled.',
  rate: 'Too many attempts. Wait a minute and try again.',
  busy: 'Too many people are logging in right now. Try again in a few minutes.',
  discord: 'Discord could not confirm your login. Please try again.'
};

ICONS.key = ICONS.key || '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="15" r="4"/><path d="m10.8 12.2 8.7-8.7M16 7l2.5 2.5M14 9l2 2"/></svg>';
ICONS.copy = ICONS.copy || '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>';

const KM = { data: null, query: '', filter: 'all', tier: 'plus', open: {}, shown: {}, fresh: null, busy: false };

function kmToken(t) {
  try {
    if (t === undefined) return sessionStorage.getItem(KM_TOKEN);
    if (t) sessionStorage.setItem(KM_TOKEN, t); else sessionStorage.removeItem(KM_TOKEN);
  } catch (e) { return null; }
}

async function kmFetch(path, options) {
  const opts = Object.assign({ headers: {}, credentials: 'omit', redirect: 'error', cache: 'no-store', referrerPolicy: 'no-referrer' }, options || {});
  const anon = opts.anon;
  delete opts.anon;
  opts.headers = Object.assign({}, opts.headers);
  const token = anon ? null : kmToken();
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
    kmToken(null);
    const err = new Error((body && body.error) || 'Please log in again.');
    err.loggedOut = true;
    throw err;
  }
  if (res.status === 404 && path === '/api/keys') {
    const err = new Error('not found');
    err.denied = true;
    throw err;
  }
  if (!res.ok) throw new Error((body && body.error) || 'Something went wrong. Try again.');
  return body || {};
}

function kmDate(sec, withTime) {
  const n = Number(sec);
  if (!n) return '';
  const opts = { day: 'numeric', month: 'short', year: 'numeric' };
  if (withTime) { opts.hour = 'numeric'; opts.minute = '2-digit'; }
  return new Date(n * 1000).toLocaleString(undefined, opts);
}

function kmLeft(sec) {
  const now = KM.data ? KM.data.now : Math.floor(Date.now() / 1000);
  const days = Math.ceil((Number(sec) - now) / 86400);
  if (days <= 0) return 'ends today';
  return days === 1 ? '1 day left' : days + ' days left';
}

function kmRoot() { return document.getElementById('km-root'); }

function kmLogin(message) {
  kmRoot().replaceChildren(el('section', { class: 'pm-card pm-login' }, [
    el('span', { class: 'pm-login-ico' }, [svgIcon('key')]),
    el('h2', { text: 'Log in to manage keys' }),
    el('p', { text: 'Only the bot owner can open the key manager.' }),
    message ? el('p', { class: 'pm-error', role: 'alert', text: message }) : null,
    typeof loginLink === 'function' ? loginLink('keys', { class: 'btn btn-primary btn-lg' }) : el('a', { class: 'btn btn-primary btn-lg', href: NEXUS.api + '/auth/login?next=keys', text: 'Log in with Discord' })
  ].filter(Boolean)));
}

function kmDenied() {
  kmRoot().replaceChildren(el('section', { class: 'pm-card pm-login' }, [
    el('span', { class: 'pm-login-ico' }, [svgIcon('lock')]),
    el('h2', { text: 'This page is not available' }),
    el('p', { text: 'There is nothing here for your account.' }),
    el('a', { class: 'btn btn-outline', href: siteHref('redeem.html'), text: 'Redeem a key instead' })
  ]));
}

function kmPill(map, state) {
  const st = map[state] || [state, 'muted'];
  return el('span', { class: 'pm-pill ' + st[1], text: st[0] });
}

function kmButton(text, cls, onClick) {
  const b = el('button', { class: 'btn btn-outline pm-btn ' + (cls || ''), type: 'button', text });
  b.addEventListener('click', () => onClick(b));
  return b;
}

async function kmCall(btn, path, method, body, doneText) {
  if (KM.busy) return;
  KM.busy = true;
  if (btn) btn.disabled = true;
  try {
    await kmFetch(path, { method, body: body ? JSON.stringify(body) : undefined });
    await kmLoad(doneText);
  } catch (e) {
    if (e.loggedOut) return kmLogin(e.message);
    kmNotice(e.message, 'bad');
  } finally {
    KM.busy = false;
    if (btn && document.contains(btn)) btn.disabled = false;
  }
}

function kmNotice(text, kind) {
  const box = document.getElementById('km-notice');
  if (!box) return;
  box.className = 'pm-notice ' + (kind || 'good');
  box.replaceChildren(el('p', { role: kind === 'bad' ? 'alert' : 'status', text }));
  box.hidden = false;
  clearTimeout(kmNotice.timer);
  kmNotice.timer = setTimeout(() => { box.hidden = true; }, kind === 'bad' ? 9000 : 5000);
}

function kmStats() {
  const s = KM.data.summary;
  const stat = (label, value, sub, cls) => el('div', { class: 'pm-stat' + (cls ? ' ' + cls : '') }, [el('small', { text: label }), el('b', { text: String(value) }), sub ? el('span', { class: 'pm-stat-sub', text: sub }) : null].filter(Boolean));
  return el('div', { class: 'pm-overview' }, [el('div', { class: 'pm-stats pm-stats-5' }, [
    stat('Keys', s.keys, s.ready + ' ready to use'),
    stat('Servers with key Premium', s.servers, s.plus + ' Plus · ' + s.pro + ' Pro', 'good'),
    stat('Redeemed in 30 days', s.redeemed_30d),
    stat('Frozen', s.frozen),
    stat('Revoked', s.revoked)
  ])]);
}

function kmField(label, input, hint) {
  return el('label', { class: 'km-field' }, [el('span', { text: label }), input, hint ? el('small', { text: hint }) : null].filter(Boolean));
}

function kmCreateCard() {
  const lim = KM.data.limits;
  const seg = el('div', { class: 'period km-seg', role: 'group', 'aria-label': 'Plan' });
  ['plus', 'pro'].forEach(t => {
    const b = el('button', { type: 'button', class: KM.tier === t ? 'on' : '', 'aria-pressed': KM.tier === t ? 'true' : 'false', text: KM_TIERS[t] });
    b.addEventListener('click', () => {
      KM.tier = t;
      seg.querySelectorAll('button').forEach(x => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on ? 'true' : 'false'); });
    });
    seg.appendChild(b);
  });
  const days = el('input', { class: 'search', type: 'number', min: '1', max: String(lim.days), placeholder: 'Forever', inputmode: 'numeric' });
  const uses = el('input', { class: 'search', type: 'number', min: '1', max: String(lim.uses), value: '1', inputmode: 'numeric' });
  const count = el('input', { class: 'search', type: 'number', min: '1', max: String(lim.batch), value: '1', inputmode: 'numeric' });
  const label = el('input', { class: 'search', type: 'text', maxlength: String(lim.label), placeholder: 'e.g. For Sam (mod team)' });
  const only = el('input', { class: 'search', type: 'text', maxlength: '21', placeholder: 'Anyone can use it', inputmode: 'numeric' });
  const within = el('input', { class: 'search', type: 'number', min: '1', max: String(lim.days), placeholder: 'No deadline', inputmode: 'numeric' });
  const make = el('button', { class: 'btn btn-primary', type: 'button', text: 'Make keys' });
  const msg = el('p', { class: 'pm-saved', role: 'status' });
  make.addEventListener('click', async () => {
    if (KM.busy) return;
    msg.className = 'pm-saved';
    msg.textContent = '';
    KM.busy = true;
    make.disabled = true;
    try {
      const out = await kmFetch('/api/keys', { method: 'POST', body: JSON.stringify({
        tier: KM.tier,
        days: days.value.trim(),
        uses: uses.value.trim() || '1',
        count: count.value.trim() || '1',
        label: label.value,
        only_user: only.value.trim(),
        redeem_within: within.value.trim()
      }) });
      KM.fresh = { codes: Array.isArray(out.codes) ? out.codes.filter(c => c && typeof c.key === 'string' && typeof c.security_code === 'string') : [] };
      label.value = '';
      KM.busy = false;
      await kmLoad();
    } catch (e) {
      if (e.loggedOut) return kmLogin(e.message);
      msg.classList.add('bad');
      msg.textContent = e.message;
    } finally {
      KM.busy = false;
      if (document.contains(make)) make.disabled = false;
    }
  });
  return el('section', { class: 'pm-card' }, [
    el('div', { class: 'pm-head' }, [el('h2', { text: 'Make keys' }), el('p', { text: 'Each key turns on Premium for one server per use. You can look at a key again later with Show key.' })]),
    el('div', { class: 'km-form' }, [
      kmField('Plan', seg),
      kmField('Lasts (days)', days, 'Empty means forever. The clock starts when it is redeemed.'),
      kmField('Uses', uses, 'How many servers can use this one key.'),
      kmField('How many keys', count, 'Up to ' + lim.batch + ' at once.'),
      kmField('Name', label, 'Only you see this.'),
      kmField('Only for this Discord user ID', only, 'Nobody else can use it, even if it leaks.'),
      kmField('Must be redeemed within (days)', within, 'Empty means no deadline.')
    ]),
    el('div', { class: 'pm-actions' }, [make]),
    msg
  ]);
}

function kmBoth(c) { return 'Key: ' + c.key + '\nSecurity code: ' + c.security_code; }

function kmCopyBtn(label, value, done) {
  const b = el('button', { class: 'pm-icon-btn', type: 'button', 'aria-label': label, title: label }, [svgIcon('copy')]);
  b.addEventListener('click', async () => { await copyText(value); kmNotice(done); });
  return b;
}

function kmCodeRow(c) {
  return el('li', { class: 'km-code-row' }, [
    el('small', { class: 'km-code-id', text: '#' + c.id }),
    el('span', { class: 'km-code-part' }, [el('small', { text: 'Key' }), el('code', { text: c.key }), kmCopyBtn('Copy key #' + c.id, c.key, 'Copied key #' + c.id + '.')]),
    el('span', { class: 'km-code-part km-code-pin' }, [el('small', { text: 'Security code' }), el('code', { text: c.security_code }), kmCopyBtn('Copy security code for key #' + c.id, c.security_code, 'Copied the security code for key #' + c.id + '.')]),
    kmCopyBtn('Copy key and security code #' + c.id, kmBoth(c), 'Copied key #' + c.id + ' with its security code.')
  ]);
}

function kmHideKey(id) {
  clearTimeout((KM.shown[id] || {}).timer);
  delete KM.shown[id];
}

async function kmShowKey(k, btn) {
  if (KM.shown[k.id]) { kmHideKey(k.id); kmDraw(); return; }
  btn.disabled = true;
  try {
    const out = await kmFetch('/api/keys/' + k.id + '/reveal', { method: 'POST' });
    if (typeof out.key !== 'string' || typeof out.security_code !== 'string') throw new Error('Try again.');
    KM.shown[k.id] = { id: k.id, key: out.key, security_code: out.security_code, timer: setTimeout(() => { kmHideKey(k.id); kmDraw(); }, 60000) };
    kmDraw();
  } catch (e) {
    if (e.loggedOut) return kmLogin(e.message);
    kmNotice(e.message, 'bad');
    if (document.contains(btn)) btn.disabled = false;
  }
}

function kmFreshCard() {
  if (!KM.fresh || !KM.fresh.codes.length) return null;
  const codes = KM.fresh.codes;
  const all = kmButton(codes.length > 1 ? 'Copy all ' + codes.length : 'Copy both', '', async () => { await copyText(codes.map(kmBoth).join('\n\n')); kmNotice('Copied.'); });
  const done = kmButton('I saved them', '', () => { KM.fresh = null; kmDraw(); });
  return el('section', { class: 'pm-card km-fresh' }, [
    el('div', { class: 'pm-head' }, [el('h2', { text: codes.length > 1 ? 'Your new keys' : 'Your new key' }), el('p', { text: 'Copy them now, or press Show key on the key later. Only you can see them. Give the key and its security code to the person in a private message.' })]),
    el('ul', { class: 'km-codes' }, codes.map(kmCodeRow)),
    el('div', { class: 'pm-actions' }, [all, done])
  ]);
}

function kmMatches(k) {
  if (KM.filter === 'live' && !k.grants.some(g => g.state === 'active')) return false;
  if (KM.filter !== 'all' && KM.filter !== 'live' && k.state !== KM.filter) return false;
  const q = KM.query;
  if (!q) return true;
  const hay = ['#' + k.id, k.label, k.tier, k.only_user ? k.only_user.id + ' ' + (k.only_user.name || '') : '']
    .concat(k.grants.map(g => [g.guild_id, g.guild_name, g.user_id, g.user_name].join(' '))).join(' ').toLowerCase();
  return hay.indexOf(q) >= 0;
}

function kmDaysBox(placeholder, onGo) {
  const input = el('input', { class: 'search km-days', type: 'number', min: '1', max: String(KM.data.limits.days), placeholder, inputmode: 'numeric', 'aria-label': 'Days to add' });
  const go = kmButton('Add', '', b => {
    const n = Number(input.value);
    if (!Number.isInteger(n) || n < 1) { input.focus(); return; }
    onGo(b, n);
  });
  input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); go.click(); } });
  return el('span', { class: 'km-inline' }, [input, go]);
}

function kmEditBox(k) {
  const label = el('input', { class: 'search', type: 'text', maxlength: String(KM.data.limits.label), value: k.label || '' });
  const tier = el('select', { class: 'search' }, ['plus', 'pro'].map(t => { const o = el('option', { value: t, text: KM_TIERS[t] }); if (k.tier === t) o.selected = true; return o; }));
  const uses = el('input', { class: 'search', type: 'number', min: String(Math.max(1, k.uses)), max: String(KM.data.limits.uses), value: String(k.max_uses) });
  const days = el('input', { class: 'search', type: 'number', min: '1', max: String(KM.data.limits.days), placeholder: 'Forever', value: k.days ? String(k.days) : '' });
  const revoked = k.status === 'revoked';
  const save = kmButton('Save', 'btn-primary', b => {
    const body = { action: 'edit', label: label.value };
    if (!revoked) Object.assign(body, { tier: tier.value, uses: uses.value, days: days.value.trim() });
    KM.open[k.id] = null;
    kmCall(b, '/api/keys/' + k.id, 'POST', body, 'Saved key #' + k.id + '.');
  });
  const cancel = kmButton('Cancel', '', () => { KM.open[k.id] = null; kmDraw(); });
  const fields = [kmField('Name', label)];
  if (!revoked) fields.push(kmField('Plan', tier, 'Also changes servers already using it.'), kmField('Uses', uses), kmField('New redeems last (days)', days, 'Empty means forever.'));
  return el('div', { class: 'km-edit' }, [el('div', { class: 'km-form' }, fields), el('div', { class: 'pm-actions' }, [save, cancel])]);
}

function kmGrantRow(k, g) {
  const live = g.state === 'active' || g.state === 'paused' || g.state === 'expired';
  const ended = !!g.ended_at;
  let when = 'Redeemed ' + kmDate(g.started_at);
  if (!ended) when += g.ends_at ? (g.state === 'expired' ? ' · ran out ' + kmDate(g.ends_at) : ' · ends ' + kmDate(g.ends_at) + ' (' + kmLeft(g.ends_at) + ')') : ' · no end date';
  else when += ' · ended ' + kmDate(g.ended_at);
  const actions = [];
  if (live && !ended && k.status !== 'revoked') {
    if (g.ends_at) {
      actions.push(kmDaysBox('+ days', (b, n) => kmCall(b, '/api/keys/grants/' + g.id, 'POST', { action: 'extend', days: n }, 'Added ' + n + ' days for ' + (g.guild_name || 'that server') + '.')));
      actions.push(kmButton('Forever', '', b => kmCall(b, '/api/keys/grants/' + g.id, 'POST', { action: 'forever' }, 'That server now has it forever.')));
    }
    actions.push(kmButton('Remove', 'pm-danger', b => {
      if (!confirm('Remove Premium from ' + (g.guild_name || 'this server') + '? The key keeps its other servers.')) return;
      kmCall(b, '/api/keys/grants/' + g.id, 'POST', { action: 'remove' }, 'Removed Premium from ' + (g.guild_name || 'that server') + '.');
    }));
  }
  return el('li', { class: 'km-grant' }, [
    el('span', { class: 'pm-what' }, [
      el('b', { text: (g.guild_name || 'A server Nexus is not in') + ' · ' + (KM_TIERS[g.tier] || g.tier) }),
      el('small', { text: 'Server ' + g.guild_id + ' · by ' + (g.user_name || 'user') + ' (' + g.user_id + ')' }),
      el('small', { text: when })
    ]),
    kmPill(KM_GRANT_STATES, g.state),
    actions.length ? el('span', { class: 'km-grant-actions' }, actions) : el('span')
  ]);
}

function kmKeyCard(k) {
  const facts = [
    ['Uses', k.uses + ' of ' + k.max_uses],
    ['Lasts', k.days ? k.days + ' days' : 'Forever'],
    ['Made', kmDate(k.created_at)],
    ['Redeem by', k.redeem_by ? kmDate(k.redeem_by) : 'Any time']
  ];
  if (k.only_user) facts.push(['Only for', (k.only_user.name || 'user') + ' (' + k.only_user.id + ')']);
  const actions = [];
  const revoked = k.status === 'revoked';
  if (k.can_show) actions.push(kmButton(KM.shown[k.id] ? 'Hide key' : 'Show key', '', b => kmShowKey(k, b)));
  if (!revoked) {
    if (k.status === 'frozen' || k.bad_pins >= 5) actions.push(kmButton('Unfreeze', '', b => kmCall(b, '/api/keys/' + k.id, 'POST', { action: 'unfreeze' }, 'Unfroze key #' + k.id + '.')));
    if (k.status !== 'frozen') actions.push(kmButton('Freeze', '', b => kmCall(b, '/api/keys/' + k.id, 'POST', { action: 'freeze' }, 'Froze key #' + k.id + '. Its servers lose Premium until you unfreeze it.')));
    if (k.grants.some(g => !g.ended_at && g.ends_at)) {
      actions.push(kmDaysBox('+ days to all', (b, n) => kmCall(b, '/api/keys/' + k.id, 'POST', { action: 'extend', days: n }, 'Added ' + n + ' days to every server on key #' + k.id + '.')));
    }
    if (k.days || k.grants.some(g => !g.ended_at && g.ends_at)) {
      actions.push(kmButton('Make forever', '', b => kmCall(b, '/api/keys/' + k.id, 'POST', { action: 'forever' }, 'Key #' + k.id + ' now lasts forever.')));
    }
  }
  actions.push(kmButton(KM.open[k.id] === 'edit' ? 'Close' : 'Edit', '', () => { KM.open[k.id] = KM.open[k.id] === 'edit' ? null : 'edit'; kmDraw(); }));
  if (!revoked) {
    actions.push(kmButton('Revoke', 'pm-danger', b => {
      if (!confirm('Revoke key #' + k.id + '? Every server using it loses Premium, and this cannot be undone.')) return;
      kmCall(b, '/api/keys/' + k.id, 'POST', { action: 'revoke' }, 'Revoked key #' + k.id + '.');
    }));
  }
  if (revoked || k.uses === 0) {
    actions.push(kmButton('Delete', 'pm-danger', b => {
      if (!confirm('Delete key #' + k.id + ' for good? Its history is removed too.')) return;
      kmCall(b, '/api/keys/' + k.id, 'DELETE', null, 'Deleted key #' + k.id + '.');
    }));
  }
  const grants = k.grants.length
    ? el('ul', { class: 'km-grants' }, k.grants.map(g => kmGrantRow(k, g)))
    : el('p', { class: 'pm-empty-line', text: 'Nobody has used this key yet.' });
  return el('article', { class: 'pm-sub km-key' + (revoked ? ' ended' : '') }, [
    el('div', { class: 'pm-sub-head' }, [
      el('span', { class: 'pm-ico plan-' + k.tier }, [svgIcon('key')]),
      el('span', { class: 'pm-what' }, [el('b', { text: (k.label || 'Key') + ' · #' + k.id }), el('small', { class: 'km-hint' + (k.bad_pins > 0 ? ' bad' : ''), text: k.bad_pins > 0 ? k.bad_pins + ' wrong security code' + (k.bad_pins === 1 ? '' : 's') + ' tried' : 'Key #' + k.id })]),
      el('span', { class: 'pm-pills' }, [el('span', { class: 'pm-pill info', text: KM_TIERS[k.tier] || k.tier }), kmPill(KM_KEY_STATES, k.state)])
    ]),
    el('div', { class: 'pm-facts' }, facts.map(f => el('div', { class: 'pm-stat' }, [el('small', { text: f[0] }), el('b', { class: 'km-fact', text: f[1] })]))),
    el('div', { class: 'pm-actions' }, actions),
    KM.shown[k.id] ? el('ul', { class: 'km-codes km-shown' }, [kmCodeRow(KM.shown[k.id])]) : null,
    KM.shown[k.id] ? el('p', { class: 'pm-note', text: 'Hides by itself after 1 minute.' }) : null,
    KM.open[k.id] === 'edit' ? kmEditBox(k) : null,
    el('p', { class: 'km-sub-title', text: 'Servers' }),
    grants
  ].filter(Boolean));
}

function kmListCard() {
  const search = el('input', { class: 'search', type: 'search', placeholder: 'Search by name, #id, server, user', 'aria-label': 'Search keys', maxlength: '100' });
  search.value = KM.query;
  const filter = el('select', { class: 'search km-filter', 'aria-label': 'Show' }, [
    ['all', 'All keys'], ['live', 'Giving Premium now'], ['ready', 'Ready'], ['used', 'Used up'], ['frozen', 'Frozen'], ['revoked', 'Revoked'], ['expired', 'Not redeemed in time']
  ].map(f => { const o = el('option', { value: f[0], text: f[1] }); if (KM.filter === f[0]) o.selected = true; return o; }));
  const list = el('div', { class: 'pm-sub-list', id: 'km-list' });
  const draw = () => {
    const rows = KM.data.keys.filter(kmMatches);
    list.replaceChildren.apply(list, rows.length ? rows.map(kmKeyCard) : [el('p', { class: 'pm-empty', text: KM.data.keys.length ? 'No keys match.' : 'No keys yet. Make one above.' })]);
  };
  search.addEventListener('input', () => { KM.query = search.value.trim().toLowerCase().slice(0, 100); draw(); });
  filter.addEventListener('change', () => { KM.filter = filter.value; draw(); });
  draw();
  return el('section', { class: 'pm-card' }, [
    el('div', { class: 'pm-head' }, [el('h2', { text: 'All keys' }), el('p', { text: 'Freezing pauses Premium on its servers until you unfreeze it. Revoking ends it for good.' })]),
    el('div', { class: 'pm-tools' }, [el('span', { class: 'pm-search-wrap' }, [search]), filter]),
    list
  ]);
}

function kmLogCard() {
  const log = KM.data.log;
  const list = log.length
    ? el('ul', { class: 'pm-list km-log' }, log.map(l => el('li', {}, [
        el('span', { class: 'pm-ico mini cal' }, [svgIcon('list')]),
        el('span', { class: 'pm-what' }, [el('b', { text: (KM_LOG_WORDS[l.action] || l.action) + (l.key_id ? ' · key #' + l.key_id : '') }), el('small', { text: l.detail })]),
        el('small', { class: 'km-when', text: kmDate(l.at, true) })
      ])))
    : el('p', { class: 'pm-empty-line', text: 'Nothing yet.' });
  return el('section', { class: 'pm-card' }, [el('div', { class: 'pm-head' }, [el('h2', { text: 'Activity' }), el('p', { text: 'The latest key changes and redeems.' })]), list]);
}

function kmDraw() {
  const y = window.scrollY;
  const notice = document.getElementById('km-notice') || el('div', { class: 'pm-notice', id: 'km-notice', hidden: '' });
  kmRoot().replaceChildren.apply(kmRoot(), [notice, kmStats(), kmFreshCard(), kmCreateCard(), kmListCard(), kmLogCard()].filter(Boolean));
  window.scrollTo(0, y);
}

async function kmLoad(doneText) {
  try {
    KM.data = await kmFetch('/api/keys');
    ['keys', 'log'].forEach(n => { if (!Array.isArray(KM.data[n])) KM.data[n] = []; });
    KM.data.keys.forEach(k => { if (!Array.isArray(k.grants)) k.grants = []; });
  } catch (e) {
    if (e.loggedOut) return kmLogin(e.message);
    if (e.denied) return kmDenied();
    kmRoot().replaceChildren(el('section', { class: 'pm-card' }, [el('p', { class: 'pm-error', role: 'alert', text: e.message })]));
    return;
  }
  kmDraw();
  if (doneText) kmNotice(doneText);
}

async function initKeys() {
  const params = new URLSearchParams(location.hash.slice(1));
  const ticket = params.get('ticket');
  const error = params.get('error');
  let message = null;
  if (ticket || error) history.replaceState(null, '', location.pathname + location.search);
  if (error) message = KM_LOGIN_ERRORS[error] || 'Login failed. Please try again.';
  if (ticket && /^[A-Za-z0-9_-]{20,100}$/.test(ticket)) {
    try {
      const proof = typeof loginProof === 'function' ? await loginProof(params) : { ticket: ticket };
      const out = await kmFetch('/auth/session', { method: 'POST', body: JSON.stringify(proof), anon: true });
      kmToken(out.token);
    } catch (e) {
      message = e.message;
    }
  }
  if (!kmToken()) return kmLogin(message);
  kmRoot().replaceChildren(skeleton(4));
  kmLoad();
}

window.addEventListener('pagehide', () => {
  KM.fresh = null;
  Object.keys(KM.shown).forEach(kmHideKey);
  document.querySelectorAll('.km-fresh, .km-shown').forEach(n => n.remove());
});

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initKeys);
else initKeys();
