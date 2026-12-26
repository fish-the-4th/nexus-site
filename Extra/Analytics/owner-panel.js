const AN_TOKEN = 'nexus_dash_token';
const AN_ZONE = 'America/New_York';
const AN_PERIODS = [[7, '7 days'], [14, '14 days'], [30, '30 days'], [60, '60 days'], [90, '90 days'], [180, '180 days'], [365, '365 days'], [0, 'All time']];
const AN_WINDOWS = ['7d', '14d', '30d', '60d', '90d', '180d', '365d', 'All'];
const AN_PLANS = { free: 'Free', plus: 'Plus', pro: 'Pro' };
const AN_PAGE = 25;
const AN_LOGIN_ERRORS = {
  state: 'That login attempt expired or did not match. Please try again.',
  denied: 'Login was cancelled.',
  rate: 'Too many attempts. Wait a minute and try again.',
  busy: 'Too many people are logging in right now. Try again in a few minutes.',
  discord: 'Discord could not confirm your login. Please try again.'
};

ICONS.chart = ICONS.chart || '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h16M7 16v-5M12 16V5M17 16V9"/></svg>';

const AN = { data: null, days: 30, share: 'all', query: '', sort: 'uses2', down: true, page: 0, log: 'all', request: 0 };

function anToken(t) {
  try {
    if (t === undefined) return sessionStorage.getItem(AN_TOKEN);
    if (t) sessionStorage.setItem(AN_TOKEN, t); else sessionStorage.removeItem(AN_TOKEN);
  } catch (e) { return null; }
}

async function anFetch(path, options) {
  const opts = Object.assign({ headers: {}, credentials: 'omit', redirect: 'error', cache: 'no-store', referrerPolicy: 'no-referrer' }, options || {});
  const anon = opts.anon;
  delete opts.anon;
  opts.headers = Object.assign({}, opts.headers);
  const token = anon ? null : anToken();
  if (token) opts.headers['Authorization'] = 'Bearer ' + token;
  if (opts.body) opts.headers['Content-Type'] = 'application/json';
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 20000);
  opts.signal = ctrl.signal;
  let res;
  let body = null;
  try {
    res = await fetch(NEXUS.api + path, opts);
    try { body = await res.json(); } catch (e) {}
  } catch (e) { throw new Error('Nexus could not be reached. Try again in a minute.'); }
  finally { clearTimeout(timer); }
  if (res.status === 401 && !anon) {
    anToken(null);
    const err = new Error((body && body.error) || 'Please log in again.');
    err.loggedOut = true;
    throw err;
  }
  if (res.status === 404 && !anon) {
    const err = new Error('not found');
    err.denied = true;
    throw err;
  }
  if (!res.ok || !body) throw new Error((body && body.error) || 'Something went wrong. Try again.');
  return body;
}

const anNum = n => Number(n || 0).toLocaleString('en-US');
const anPlural = (n, word) => anNum(n) + ' ' + word + (Number(n) === 1 ? '' : 's');

function anPct(part, whole) {
  if (!whole || !part) return '0%';
  const p = part / whole * 100;
  return p < 0.1 ? '<0.1%' : (p >= 10 ? Math.round(p) : Math.round(p * 10) / 10) + '%';
}

function anTime(sec) {
  return sec ? new Date(sec * 1000).toLocaleString('en-US', { timeZone: AN_ZONE, month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }) : 'Unknown';
}

function anDay(iso, year) {
  const opts = { timeZone: 'UTC', month: 'short', day: 'numeric' };
  if (year) opts.year = 'numeric';
  return new Date(iso + 'T00:00:00Z').toLocaleDateString('en-US', opts);
}

function anHour(h) { return (h % 12 || 12) + (h < 12 ? ' AM' : ' PM'); }

function anRoot() { return document.getElementById('an-root'); }

function anLogin(message) {
  AN.data = null;
  anRoot().replaceChildren(el('section', { class: 'pm-card pm-login' }, [
    el('span', { class: 'pm-login-ico' }, [svgIcon('chart')]),
    el('h2', { text: 'Log in to see analytics' }),
    el('p', { text: 'Only the bot owner can open this page.' }),
    message ? el('p', { class: 'pm-error', role: 'alert', text: message }) : null,
    typeof loginLink === 'function' ? loginLink('analytics', { class: 'btn btn-primary btn-lg' }) : el('a', { class: 'btn btn-primary btn-lg', href: NEXUS.api + '/auth/login?next=analytics', text: 'Log in with Discord' })
  ].filter(Boolean)));
}

function anDenied() {
  AN.data = null;
  anRoot().replaceChildren(el('section', { class: 'pm-card pm-login' }, [
    el('span', { class: 'pm-login-ico' }, [svgIcon('lock')]),
    el('h2', { text: 'This page is not available' }),
    el('p', { text: 'There is nothing here for your account.' }),
    el('a', { class: 'btn btn-outline', href: siteHref('index.html'), text: 'Back to the home page' })
  ]));
}

function anCard(title, text, kids, extra) {
  const head = el('div', { class: 'pm-head' }, [el('h2', { text: title }), text ? el('p', { text }) : null].filter(Boolean));
  return el('section', { class: 'pm-card' }, [extra ? el('div', { class: 'an-head-row' }, [head, extra]) : head].concat(kids.filter(Boolean)));
}

function anEmpty(text) { return el('p', { class: 'pm-empty-line', text }); }

function anSeg(label, options, value, onPick) {
  return el('div', { class: 'period an-seg', role: 'group', 'aria-label': label }, options.map(([id, text]) => {
    const on = id === value;
    const b = el('button', { type: 'button', class: on ? 'on' : '', 'aria-pressed': String(on), text });
    b.addEventListener('click', () => onPick(id));
    return b;
  }));
}

function anBars(rows) {
  const top = Math.max(1, ...rows.map(r => r.value));
  return el('ul', { class: 'an-list' }, rows.map(r => {
    const fill = el('i');
    fill.style.width = (r.of ? r.value / r.of : r.value / top) * 100 + '%';
    if (!r.value) fill.style.minWidth = '0';
    const value = el('span', { class: 'an-value' }, [el('b', { text: r.main })].concat(r.extra ? [' ' + r.extra] : []));
    return el('li', {}, [el('span', { class: 'an-name', text: r.name }), value, el('span', { class: 'an-track', 'aria-hidden': 'true' }, [fill])]);
  }));
}

function anTable(heads, rows) {
  return el('details', { class: 'an-more' }, [
    el('summary', { text: 'Show as a table' }),
    el('div', { class: 'an-scroll', tabindex: '0' }, [el('table', { class: 'an-table' }, [
      el('thead', {}, [el('tr', {}, heads.map(h => el('th', { scope: 'col', text: h })))]),
      el('tbody', {}, rows.map(r => el('tr', {}, r.map(c => el('td', { text: String(c) })))))
    ])])
  ]);
}

function anTips(chart, plot, targets, points) {
  const tip = el('div', { class: 'an-tip', hidden: '' });
  chart.appendChild(tip);
  targets.forEach((target, i) => {
    target.addEventListener('pointerenter', () => {
      tip.replaceChildren(el('b', { text: points[i].label }), ...points[i].lines.map(t => el('span', { style: 'display:block', text: t })));
      tip.hidden = false;
      const box = chart.getBoundingClientRect();
      const at = target.getBoundingClientRect();
      const x = at.left + at.width / 2 - box.left - tip.offsetWidth / 2;
      tip.style.left = Math.max(0, Math.min(box.width - tip.offsetWidth, x)) + 'px';
    });
  });
  plot.addEventListener('pointerleave', () => { tip.hidden = true; });
}

function anAxis(points) {
  const spots = points.length > 2 ? [points[0], points[Math.floor((points.length - 1) / 2)], points[points.length - 1]] : points;
  return el('div', { class: 'an-axis', 'aria-hidden': 'true' }, spots.map(p => el('span', { text: p.short || p.label })));
}

function anColumns(points, label) {
  const top = Math.max(1, ...points.map(p => p.value));
  const cols = points.map(p => {
    const bar = el('i');
    bar.style.height = p.value / top * 100 + '%';
    return el('span', { class: 'an-col' }, [bar]);
  });
  const plot = el('div', { class: 'an-plot', role: 'img', 'aria-label': label }, cols);
  const chart = el('div', { class: 'an-chart' }, [el('span', { class: 'an-max', text: 'Highest: ' + anNum(Math.max(0, ...points.map(p => p.value))) }), plot, anAxis(points)]);
  anTips(chart, plot, cols, points);
  return chart;
}

function anLine(points, label) {
  const ns = 'http://www.w3.org/2000/svg';
  const top = Math.max(1, ...points.map(p => p.value)) * 1.08;
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 100 100');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(ns, 'path');
  const at = i => (i + 0.5) / points.length * 100;
  path.setAttribute('class', 'an-line');
  path.setAttribute('d', points.map((p, i) => (i ? 'L' : 'M') + at(i).toFixed(2) + ' ' + (100 - p.value / top * 100).toFixed(2)).join(' ') + (points.length === 1 ? ' h0.01' : ''));
  svg.appendChild(path);
  const hits = points.map(() => el('span'));
  const plot = el('div', { class: 'an-plot', role: 'img', 'aria-label': label }, [svg, el('div', { class: 'an-hits' }, hits)]);
  const chart = el('div', { class: 'an-chart' }, [el('span', { class: 'an-max', text: 'Now: ' + anNum(points[points.length - 1].value) }), plot, anAxis(points)]);
  anTips(chart, plot, hits, points);
  return chart;
}

function anWeekly(rows) {
  if (rows.length <= 92) return rows.map(r => [r]);
  const out = [];
  for (let end = rows.length; end > 0; end -= 7) out.unshift(rows.slice(Math.max(0, end - 7), end));
  return out;
}

function anRange(group) {
  const a = group[0].date, b = group[group.length - 1].date;
  return a === b ? anDay(a, true) : anDay(a) + ' to ' + anDay(b, true);
}

function anPeriodText() {
  return AN.days ? 'the last ' + AN.days + ' days' : 'all time';
}

function anTiles() {
  const d = AN.data, t = d.totals;
  const tile = (label, value, sub) => el('div', { class: 'pm-stat' }, [el('small', { text: label }), el('b', { text: value }), sub ? el('span', { class: 'pm-stat-sub', text: sub }) : null].filter(Boolean));
  let change = AN.days ? 'In the last ' + AN.days + ' days' : 'Since counting began';
  if (t.previous !== null) {
    if (t.previous) {
      const p = Math.round((t.commands - t.previous) / t.previous * 100);
      change = p === 0 ? 'Same as the ' + AN.days + ' days before' : Math.abs(p) + '% ' + (p > 0 ? 'more' : 'less') + ' than the ' + AN.days + ' days before';
    } else if (t.commands) change = 'Up from 0 in the ' + AN.days + ' days before';
  }
  const servers = d.servers.length;
  return el('div', { class: 'an-tiles' }, [
    tile('Servers', anNum(servers), anNum(t.added) + ' added, ' + anNum(t.removed) + ' removed'),
    tile('Members', anNum(d.live.members), 'Across every server'),
    tile('Commands used', anNum(t.commands), change),
    tile('Commands, all time', anNum(t.all_time), 'Includes before this page'),
    tile('Servers using commands', anNum(t.active_7), 'In the last 7 days, ' + anPct(t.active_7, servers)),
    tile('Quiet servers', anNum(Math.max(0, servers - t.active_30)), 'No commands in 30 days'),
    tile('Done automatically', anNum(t.automatic), 'Logs, XP levels, AutoMod and more'),
    tile('Commands that failed', anNum(t.failed), anPct(t.failed, t.failed + t.commands) + ' of commands'),
    tile('Website visits', anNum(t.site_visits), anNum(t.site_visits_all) + ' all time'),
    tile('Dashboard opens', anNum(t.dashboard_visits), anNum(t.dashboard_visits_all) + ' all time')
  ]);
}

function anShareCard() {
  const pick = { all: r => r.commands + r.auto, commands: r => r.commands, auto: r => r.auto }[AN.share];
  const rows = AN.data.features.map(r => ({ name: r.name, value: pick(r) })).filter(r => r.value).sort((a, b) => b.value - a.value);
  const total = rows.reduce((n, r) => n + r.value, 0);
  const hints = {
    all: 'Commands people ran, plus what Nexus did by itself.',
    commands: 'Only commands people ran.',
    auto: 'Only what Nexus did by itself, like logs posted, level-ups and reactions added.'
  };
  const seg = anSeg('What to count', [['all', 'Everything'], ['commands', 'Commands'], ['auto', 'Automatic']], AN.share, v => { AN.share = v; const fresh = anShareCard(); card.replaceWith(fresh); fresh.querySelector('.an-seg .on').focus(); });
  const card = anCard('What Nexus is used for', hints[AN.share], [
    rows.length ? anBars(rows.map(r => ({ name: r.name, value: r.value, of: total, main: anPct(r.value, total), extra: anNum(r.value) }))) : anEmpty('Nothing counted in ' + anPeriodText() + ' yet.')
  ], seg);
  return card;
}

function anDailyCard() {
  const groups = anWeekly(AN.data.by_day);
  const weekly = groups.some(g => g.length > 1);
  const points = groups.map(g => {
    const value = g.reduce((n, r) => n + r.uses, 0);
    return { label: anRange(g), short: anDay(g[0].date), value, lines: [anPlural(value, 'command')] };
  });
  return anCard(weekly ? 'Commands per week' : 'Commands per day', 'Days start at midnight Eastern time.', [
    anColumns(points, (weekly ? 'Commands per week, ' : 'Commands per day, ') + anPeriodText()),
    anTable([weekly ? 'Week' : 'Day', 'Commands'], points.slice().reverse().map(p => [p.label, anNum(p.value)]))
  ]);
}

function anGrowthCard() {
  const points = anWeekly(AN.data.growth).map(g => {
    const added = g.reduce((n, r) => n + r.added, 0), removed = g.reduce((n, r) => n + r.removed, 0);
    const value = g[g.length - 1].servers;
    return { label: anRange(g), short: anDay(g[0].date), value, added, removed, lines: [anPlural(value, 'server'), anNum(added) + ' added, ' + anNum(removed) + ' removed'] };
  });
  return anCard('Server growth', 'Servers that left before ' + anTime(AN.data.since).split(',').slice(0, 2).join(',') + ' were never recorded, so they are missing here.', [
    anLine(points, 'Number of servers, ' + anPeriodText()),
    anTable(['When', 'Servers', 'Added', 'Removed'], points.slice().reverse().map(p => [p.label, anNum(p.value), anNum(p.added), anNum(p.removed)]))
  ]);
}

function anBusyCard() {
  const hours = AN.data.hours, week = AN.data.weekdays;
  const names = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const any = hours.some(Boolean);
  const points = hours.map((v, h) => ({ label: anHour(h), value: v, lines: [anPlural(v, 'command')] }));
  return anCard('Busiest times', any ? 'Busiest hour: ' + anHour(hours.indexOf(Math.max(...hours))) + '. Times are Eastern.' : 'Times are Eastern.', any ? [
    anColumns(points, 'Commands by hour of the day'),
    el('h3', { class: 'an-sub', text: 'By day of the week' }),
    anBars(names.map((name, i) => ({ name, value: week[i], main: anNum(week[i]) }))),
    anTable(['Hour', 'Commands'], points.map(p => [p.label, anNum(p.value)]))
  ] : [anEmpty('No commands in ' + anPeriodText() + ' yet.')]);
}

function anTopCard() {
  const total = AN.data.totals.commands;
  const split = AN.data.split;
  const rows = AN.data.commands;
  return anCard('Top commands', 'The 15 most used.', rows.length ? [
    anBars(rows.map(r => ({ name: r.name, value: r.uses, main: anNum(r.uses), extra: anPct(r.uses, total) }))),
    el('h3', { class: 'an-sub', text: 'How people run them' }),
    anBars([['Slash commands', split.slash], ['With a prefix', split.prefix]].map(([name, value]) => ({ name, value, of: split.slash + split.prefix, main: anPct(value, split.slash + split.prefix), extra: anNum(value) })))
  ] : [anEmpty('No commands in ' + anPeriodText() + ' yet.')]);
}

function anFailedCard() {
  const d = AN.data;
  return anCard('Failed and unused commands', 'Failed means Nexus hit an error. Typos and missing permissions do not count.', [
    d.failed.length ? anBars(d.failed.map(r => ({ name: r.name, value: r.uses, main: anNum(r.uses), extra: anPct(r.uses, r.runs) + ' of runs' }))) : anEmpty('No failed commands in ' + anPeriodText() + '.'),
    el('h3', { class: 'an-sub', text: 'Never used since counting began (' + d.unused.length + ')' }),
    d.unused.length ? el('div', { class: 'an-chips' }, d.unused.map(n => el('code', { text: n }))) : anEmpty('Every command has been used.')
  ]);
}

function anSetupCard() {
  const servers = AN.data.servers.length;
  return anCard('Features set up', 'How many servers have each one set up right now.', [
    anBars(AN.data.adoption.map(r => ({ name: r.name, value: r.servers, of: servers, main: anPct(r.servers, servers), extra: anPlural(r.servers, 'server') })))
  ]);
}

function anServersMixCard() {
  const d = AN.data, servers = d.servers.length;
  const row = (name, n) => ({ name, value: n, of: servers, main: anNum(n), extra: anPct(n, servers) });
  return anCard('Plans and server sizes', '', [
    anBars(Object.keys(AN_PLANS).map(k => row(AN_PLANS[k], d.plans[k]))),
    el('h3', { class: 'an-sub', text: 'Members per server' }),
    anBars(d.sizes.map(s => row(s.name, s.servers)))
  ]);
}

function anAiCard() {
  const rows = AN.data.ai;
  return anCard('AI tokens', 'Every server together. Totals only go back 7 days, and an AI day resets at midnight UTC.', [
    rows.length ? anBars(rows.map(r => ({ name: r.name, value: r.week, main: anNum(r.week) + ' in 7 days', extra: anNum(r.today) + ' today' }))) : anEmpty('No AI used in the last 7 days.')
  ]);
}

function anHealthCard() {
  const up = AN.data.uptime, live = AN.data.live;
  const pct = v => v === null || v === undefined ? 'No data' : v + '%';
  const stat = (label, value) => el('div', { class: 'pm-stat' }, [el('small', { text: label }), el('b', { text: value })]);
  return anCard('Uptime and speed', 'Running since ' + anTime(live.online_since) + '.', [
    el('div', { class: 'an-facts' }, [stat('7 days', pct(up.d7)), stat('30 days', pct(up.d30)), stat('90 days', pct(up.d90))]),
    el('p', { class: 'an-note', text: live.latency_ms === null ? 'Discord response time is not known right now.' : 'Discord response time: ' + anNum(live.latency_ms) + ' ms.' })
  ]);
}

function anServersCard() {
  const cols = [['name', 'Server'], ['added', 'Added (Eastern)'], ['plan', 'Plan'], ['members', 'Members']].concat(AN_WINDOWS.map((w, i) => ['uses' + i, w]));
  const order = ['free', 'plus', 'pro'];
  const value = (s, key) => key === 'name' ? s.name.toLowerCase() : key === 'added' ? s.added_at || 0 : key === 'plan' ? order.indexOf(s.plan) : key === 'members' ? s.members : s.uses[Number(key.slice(4))];
  const head = el('tr');
  const body = el('tbody');
  const count = el('p', { role: 'status' });
  const prev = el('button', { class: 'btn btn-outline pm-btn', type: 'button', text: 'Back' });
  const next = el('button', { class: 'btn btn-outline pm-btn', type: 'button', text: 'Next' });
  const search = el('input', { class: 'search', type: 'search', placeholder: 'Search servers', 'aria-label': 'Search servers', maxlength: '100' });
  search.value = AN.query;
  const draw = () => {
    const q = AN.query.trim().toLowerCase();
    const rows = AN.data.servers.filter(s => !q || s.name.toLowerCase().includes(q)).sort((a, b) => {
      const x = value(a, AN.sort), y = value(b, AN.sort);
      return (x < y ? -1 : x > y ? 1 : 0) * (AN.down ? -1 : 1) || a.name.localeCompare(b.name);
    });
    AN.page = Math.max(0, Math.min(AN.page, Math.ceil(rows.length / AN_PAGE) - 1));
    const from = AN.page * AN_PAGE, shown = rows.slice(from, from + AN_PAGE);
    Array.from(head.children).forEach((th, i) => {
      const on = cols[i][0] === AN.sort;
      if (on) th.setAttribute('aria-sort', AN.down ? 'descending' : 'ascending'); else th.removeAttribute('aria-sort');
      th.firstChild.textContent = cols[i][1] + (on ? (AN.down ? ' ↓' : ' ↑') : '');
    });
    body.replaceChildren(...shown.map(s => el('tr', {}, [
      el('td', { text: s.name, title: s.name }), el('td', { text: anTime(s.added_at) }), el('td', { text: AN_PLANS[s.plan] || s.plan }), el('td', { text: anNum(s.members) })
    ].concat(s.uses.map(n => el('td', { class: n ? '' : 'zero', text: anNum(n) }))))));
    if (!shown.length) body.appendChild(el('tr', {}, [el('td', { colspan: String(cols.length), text: 'No servers match.' })]));
    count.textContent = rows.length ? (from + 1) + ' to ' + (from + shown.length) + ' of ' + anPlural(rows.length, 'server') : '0 servers';
    prev.disabled = AN.page === 0;
    next.disabled = from + AN_PAGE >= rows.length;
  };
  cols.forEach(([key, label]) => {
    const b = el('button', { type: 'button', text: label });
    b.addEventListener('click', () => {
      if (AN.sort === key) AN.down = !AN.down; else { AN.sort = key; AN.down = key !== 'name'; }
      AN.page = 0;
      draw();
    });
    head.appendChild(el('th', { scope: 'col' }, [b]));
  });
  search.addEventListener('input', () => { AN.query = search.value; AN.page = 0; draw(); });
  prev.addEventListener('click', () => { AN.page--; draw(); });
  next.addEventListener('click', () => { AN.page++; draw(); });
  draw();
  return anCard('Servers', 'Commands each server has used. Press a column to sort by it.', [
    el('div', { class: 'pm-tools' }, [el('span', { class: 'pm-search-wrap' }, [search])]),
    el('div', { class: 'an-scroll', tabindex: '0', role: 'region', 'aria-label': 'Servers' }, [el('table', { class: 'an-table an-servers' }, [el('thead', {}, [head]), body])]),
    el('div', { class: 'an-foot' }, [count, el('span', {}, [prev, next])])
  ]);
}

function anLogCard() {
  const rows = AN.data.log.filter(r => AN.log === 'all' || r.event === AN.log);
  const seg = anSeg('What to show', [['all', 'All'], ['added', 'Added'], ['removed', 'Removed']], AN.log, v => { AN.log = v; const fresh = anLogCard(); card.replaceWith(fresh); fresh.querySelector('.an-seg .on').focus(); });
  const card = anCard('Server log', 'Every time Nexus was added or removed, in Eastern time.', [
    rows.length ? el('ul', { class: 'an-log', tabindex: '0', 'aria-label': 'Server log' }, rows.map(r => el('li', {}, [
      el('span', { class: 'pm-pill ' + (r.event === 'added' ? 'good' : 'bad'), text: r.event === 'added' ? 'Added' : 'Removed' }),
      el('b', { text: r.name }),
      el('small', { text: anTime(r.at) })
    ]))) : anEmpty('Nothing here yet.')
  ], seg);
  return card;
}

function anBar() {
  return el('div', { class: 'an-bar' }, [
    anSeg('Period', AN_PERIODS, AN.days, days => { if (days !== AN.days) { AN.days = days; anLoad(); } }),
    el('p', { text: 'Counting since ' + anTime(AN.data.since) })
  ]);
}

function anDraw() {
  const y = window.scrollY;
  anRoot().replaceChildren(
    el('p', { class: 'pm-notice bad', id: 'an-notice', role: 'alert', hidden: '' }),
    anBar(), anTiles(), anServersCard(),
    el('div', { class: 'an-grid' }, [anDailyCard(), anGrowthCard(), anShareCard(), anTopCard(), anBusyCard(), anSetupCard(), anServersMixCard(), anFailedCard(), anAiCard(), anHealthCard()]),
    anLogCard()
  );
  window.scrollTo(0, y);
}

async function anLoad() {
  const request = ++AN.request;
  const bar = document.querySelector('#an-root > .an-bar');
  if (bar) { bar.replaceWith(anBar()); document.querySelector('#an-root > .an-bar .on').focus(); }
  try {
    const data = await anFetch('/api/analytics?days=' + AN.days);
    if (request !== AN.request) return;
    const focused = document.activeElement && document.activeElement.closest('#an-root > .an-bar');
    AN.data = data;
    anDraw();
    if (focused) document.querySelector('#an-root > .an-bar .on').focus();
  } catch (e) {
    if (request !== AN.request) return;
    if (e.loggedOut) return anLogin(e.message);
    if (e.denied) return anDenied();
    if (!AN.data) {
      anRoot().replaceChildren(el('section', { class: 'pm-card' }, [el('p', { class: 'pm-error', role: 'alert', text: e.message })]));
      return;
    }
    AN.days = AN.data.days;
    anDraw();
    const notice = document.getElementById('an-notice');
    notice.textContent = e.message;
    notice.hidden = false;
  }
}

async function initAnalytics() {
  const params = new URLSearchParams(location.hash.slice(1));
  const ticket = params.get('ticket');
  const error = params.get('error');
  let message = null;
  if (ticket || error) history.replaceState(null, '', location.pathname + location.search);
  if (error) message = AN_LOGIN_ERRORS[error] || 'Login failed. Please try again.';
  if (ticket && /^[A-Za-z0-9_-]{20,100}$/.test(ticket)) {
    try {
      const proof = typeof loginProof === 'function' ? await loginProof(params) : { ticket: ticket };
      const out = await anFetch('/auth/session', { method: 'POST', body: JSON.stringify(proof), anon: true });
      anToken(out.token);
    } catch (e) {
      message = e.message;
    }
  }
  if (!anToken()) return anLogin(message);
  anRoot().replaceChildren(skeleton(4));
  anLoad();
}

window.addEventListener('pagehide', () => {
  AN.data = null;
  anRoot().replaceChildren();
});
window.addEventListener('pageshow', e => { if (e.persisted) initAnalytics(); });

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initAnalytics);
else initAnalytics();
