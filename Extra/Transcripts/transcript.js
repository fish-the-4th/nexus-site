const TR_TOKEN = 'nexus_dash_token';
const TR_PAGE = 'nexus_transcript';
const TR_NAME = /^[A-Za-z0-9]{16,40}$/;
const TR_LOGIN_ERRORS = {
  state: 'That login attempt expired or did not match. Please try again.',
  denied: 'Login was cancelled.',
  rate: 'Too many attempts. Wait a minute and try again.',
  busy: 'Too many people are logging in right now. Try again in a few minutes.',
  discord: 'Discord could not confirm your login. Please try again.'
};

let trName = '';

function trStore(key, value) {
  try {
    if (value === undefined) return sessionStorage.getItem(key);
    if (value) sessionStorage.setItem(key, value); else sessionStorage.removeItem(key);
  } catch (e) { return null; }
}

async function trFetch(path, options) {
  const opts = Object.assign({ headers: {}, credentials: 'omit', redirect: 'error', cache: 'no-store', referrerPolicy: 'no-referrer' }, options || {});
  const anon = opts.anon;
  delete opts.anon;
  opts.headers = Object.assign({}, opts.headers);
  const token = anon ? null : trStore(TR_TOKEN);
  if (token) opts.headers['Authorization'] = 'Bearer ' + token;
  if (opts.body) opts.headers['Content-Type'] = 'application/json';
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 180000);
  opts.signal = ctrl.signal;
  let res, body = null;
  try {
    res = await fetch(NEXUS.api + path, opts);
    try { body = await res.json(); } catch (e) {}
  } catch (e) {
    throw new Error('Nexus could not be reached. Try again in a minute.');
  } finally { clearTimeout(timer); }
  if (res.status === 401 && !anon) {
    trStore(TR_TOKEN, null);
    const err = new Error((body && body.error) || 'Please log in again.');
    err.loggedOut = true;
    throw err;
  }
  if (!res.ok || !body) {
    const err = new Error((body && body.error) || 'Something went wrong. Try again.');
    err.status = res.status;
    throw err;
  }
  return body;
}

function trRoot() { return document.getElementById('tr-root'); }

function trCard(title, text, bad, buttons) {
  trRoot().replaceChildren(el('section', { class: 'tr-card' }, [
    el('h1', { text: title }),
    el('p', { class: bad ? 'tr-bad' : '', role: bad ? 'alert' : 'status', text: text })
  ].concat(buttons || [])));
}

function trLogin(message) {
  trStore(TR_PAGE, trName);
  trCard('Log in to read this transcript', message || 'Nexus checks that you were part of this ticket or on its support team. It only asks Discord for your username and avatar.', !!message,
    [typeof loginLink === 'function' ? loginLink('transcript', { class: 'btn btn-primary btn-lg' }) : el('a', { class: 'btn btn-primary btn-lg', href: NEXUS.api + '/auth/login?next=transcript', text: 'Log in with Discord' })]);
}

function trSwitch() {
  const out = el('button', { class: 'btn btn-outline', type: 'button', text: 'Use another account' });
  out.addEventListener('click', async () => {
    out.disabled = true;
    try { await trFetch('/auth/logout', { method: 'POST' }); } catch (e) {}
    trStore(TR_TOKEN, null);
    trLogin();
  });
  return out;
}

function trRetry() {
  const again = el('button', { class: 'btn btn-primary', type: 'button', text: 'Try again' });
  again.addEventListener('click', trLoad);
  return again;
}

function trTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return isNaN(d) ? '' : d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

function trSize(bytes) {
  let n = Number(bytes);
  if (!isFinite(n) || n < 0) return '';
  const units = ['B', 'KB', 'MB', 'GB'];
  let i = 0;
  while (n >= 1024 && i < units.length - 1) { n /= 1024; i++; }
  return n.toFixed(i ? 1 : 0) + ' ' + units[i];
}

function trSpan(a, b) {
  const s = Math.round((new Date(b) - new Date(a)) / 1000);
  if (!isFinite(s) || s < 0) return '';
  if (s < 3600) return Math.max(1, Math.round(s / 60)) + ' min';
  if (s < 86400) return Math.floor(s / 3600) + 'h ' + Math.floor((s % 3600) / 60) + 'm';
  return Math.floor(s / 86400) + 'd ' + Math.floor((s % 86400) / 3600) + 'h';
}

function trEscape(text) {
  return String(text).replace(/\u0000/g, '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function trUrl(url) {
  try {
    const u = new URL(url);
    return (u.protocol === 'https:' || u.protocol === 'http:') ? u.href : null;
  } catch (e) { return null; }
}

function trMarkdown(text) {
  if (!text) return '';
  const blocks = [];
  let html = trEscape(text);
  const stash = piece => {
    blocks.push(piece);
    return '\u0000' + (blocks.length - 1) + '\u0000';
  };
  const anchor = (url, label) => {
    const href = trUrl(url.replace(/&amp;/g, '&'));
    return href ? stash('<a href="' + trEscape(href) + '" target="_blank" rel="noopener noreferrer">' + label + '</a>') : null;
  };
  html = html
    .replace(/```(?:[\w+-]*\n)?([\s\S]*?)```/g, (_, code) => stash('<pre><code>' + code.replace(/^\n|\n$/g, '') + '</code></pre>'))
    .replace(/`([^`\n]+)`/g, (_, code) => stash('<code>' + code + '</code>'))
    .replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, (whole, label, url) => anchor(url, label) || label)
    .replace(/(^|[\s(])(https?:\/\/[^\s<\u0000]+)/g, (whole, lead, url) => lead + (anchor(url, url) || url))
    .replace(/\*\*([\s\S]+?)\*\*/g, '<b>$1</b>')
    .replace(/__([\s\S]+?)__/g, '<u>$1</u>')
    .replace(/\*([^*\n]+)\*/g, '<i>$1</i>')
    .replace(/(^|\W)_([^_\n]+)_(?=\W|$)/g, '$1<i>$2</i>')
    .replace(/~~([\s\S]+?)~~/g, '<s>$1</s>')
    .replace(/^-# (.*)$/gm, '<small>$1</small>')
    .replace(/^&gt; (.*)$/gm, '<blockquote>$1</blockquote>');
  for (let pass = 0; pass < 3 && html.indexOf('\u0000') >= 0; pass++) {
    html = html.replace(/\u0000(\d+)\u0000/g, (_, i) => blocks[Number(i)]);
  }
  return html;
}

function trRich(cls, text) {
  const box = el('div', { class: cls });
  box.innerHTML = trMarkdown(text);
  return box;
}

function trLink(url, text) {
  const href = trUrl(url);
  return href ? el('a', { href: href, target: '_blank', rel: 'noopener noreferrer', text: text }) : el('span', { text: text });
}

function trFile(file) {
  const isImage = String(file.type || '').indexOf('image/') === 0;
  const name = String(file.name || 'file');
  if (isImage && typeof file.data === 'string' && /^data:image\/(png|jpeg|gif|webp);base64,[A-Za-z0-9+/=]+$/.test(file.data)) {
    return el('div', { class: 'tr-attach' }, [el('img', { src: file.data, alt: name, loading: 'lazy' })]);
  }
  const note = trSize(file.size) + (isImage ? ' · image too large to keep' : ' · Discord links expire after a while');
  return el('div', { class: 'tr-attach' }, [el('div', { class: 'tr-file' }, [trLink(file.url, name), el('small', { text: note })])]);
}

function trEmbed(e) {
  const box = el('div', { class: 'tr-embed' });
  if (typeof e.color === 'number') box.style.borderLeftColor = '#' + e.color.toString(16).padStart(6, '0');
  if (e.author && e.author.name) box.appendChild(el('div', { class: 'tr-embed-by', text: e.author.name }));
  if (e.title) box.appendChild(el('div', { class: 'tr-embed-title' }, [trLink(e.url, e.title)]));
  if (e.description) box.appendChild(trRich('tr-embed-desc', e.description));
  if (Array.isArray(e.fields) && e.fields.length) {
    box.appendChild(el('div', { class: 'tr-fields' }, e.fields.map(f =>
      el('div', { class: 'tr-field' + (f.inline ? ' inline' : '') }, [el('b', { text: f.name || '' }), trRich('', f.value || '')]))));
  }
  const image = e.image && trUrl(e.image.url);
  if (image) {
    const img = el('img', { src: image, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' });
    img.addEventListener('error', () => img.remove());
    box.appendChild(img);
  }
  const foot = [e.footer && e.footer.text, trTime(e.timestamp)].filter(Boolean);
  if (foot.length) box.appendChild(el('div', { class: 'tr-embed-foot', text: foot.join(' · ') }));
  return box;
}

function trMessage(m, grouped) {
  const a = m.author || {};
  const avatar = el('img', { class: 'tr-avatar', alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' });
  const src = trUrl(a.avatar);
  avatar.addEventListener('error', () => avatar.removeAttribute('src'));
  if (src && !grouped) avatar.src = src;
  const body = el('div', { class: 'tr-body' });
  if (!grouped) {
    const name = el('span', { class: 'tr-name', title: (a.username || '') + ' (' + (a.id || '') + ')', text: a.name || a.username || 'Unknown' });
    if (typeof a.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(a.color)) name.style.color = a.color;
    body.appendChild(el('div', { class: 'tr-meta' }, [name, a.bot ? el('span', { class: 'tr-tag', text: 'BOT' }) : null, el('span', { class: 'tr-time', text: trTime(m.time) })].filter(Boolean)));
  }
  if (m.content) {
    const content = trRich('tr-content', m.content);
    if (m.edited) content.appendChild(el('span', { class: 'tr-edited', title: trTime(m.edited), text: ' (edited)' }));
    body.appendChild(content);
  }
  (m.attachments || []).forEach(f => body.appendChild(trFile(f)));
  (m.embeds || []).forEach(e => body.appendChild(trEmbed(e)));
  return el('div', { class: 'tr-msg' + (grouped ? ' cont' : '') }, [avatar, body]);
}

function trPairs(rows) {
  const list = el('dl');
  rows.forEach(r => { if (r[1]) list.appendChild(el('div', {}, [el('dt', { text: r[0] }), el('dd', { text: r[1] })])); });
  return list;
}

function trSummary(state, box) {
  box.hidden = !state || state.state === 'hidden';
  if (box.hidden) return;
  if (state.state === 'locked') {
    box.replaceChildren(el('h2', { text: 'Want a quick summary?' }), el('p', { text: 'Ticket summaries need ' + (state.need || 'Plus') + ' or Pro. Only admins see this.' }),
      el('a', { class: 'btn btn-outline', href: siteHref('premium.html'), text: 'See the plans' }));
    return;
  }
  if (state.state === 'off') {
    box.replaceChildren(el('h2', { text: 'Want a quick summary?' }), el('p', { text: 'Turn on AI summaries in the ticket settings on the dashboard. Only admins see this.' }),
      el('a', { class: 'btn btn-outline', href: siteHref('dashboard.html'), text: 'Open the dashboard' }));
    return;
  }
  const declare = el('p', { class: 'tr-declare', text: state.declare || '' });
  if (state.state === 'done') {
    const s = state.summary || {};
    box.replaceChildren(el('h2', { text: 'Summary' }), el('dl', {}, [
      el('div', {}, [el('dt', { text: 'What they needed' }), el('dd', { text: s.needed || '' })]),
      el('div', {}, [el('dt', { text: 'What staff did' }), el('dd', { text: s.done || '' })]),
      el('div', {}, [el('dt', { text: 'How it ended' }), el('dd', {}, [el('span', { class: 'tr-result', text: s.result || 'Unclear' })])])
    ]), el('p', { class: 'tr-note', text: 'AI summary. Check the messages for anything important.' }), declare);
    return;
  }
  const go = el('button', { class: 'btn btn-primary', type: 'button', text: 'Summarise' });
  const msg = el('p', { class: 'tr-bad', role: 'alert', hidden: '' });
  go.addEventListener('click', async () => {
    go.disabled = true;
    go.textContent = 'Reading the ticket...';
    msg.hidden = true;
    try {
      trSummary(await trFetch('/api/transcripts/' + trName + '/summary', { method: 'POST' }), box);
    } catch (e) {
      if (e.loggedOut) { trLogin(e.message); return; }
      msg.textContent = e.message;
      msg.hidden = false;
      go.disabled = false;
      go.textContent = 'Summarise';
    }
  });
  box.replaceChildren(el('h2', { text: 'Want a quick summary?' }), el('p', { text: 'AI reads this ticket and sums it up. It is sent to OpenAI without names, IDs or links.' }), go, msg, declare);
}

function trRender(data, summary) {
  const t = data.ticket || {};
  const messages = Array.isArray(data.messages) ? data.messages : [];
  const person = p => (p && p.name ? String(p.name) : '');
  const closedAt = t.closed_at || t.deleted_at;
  const title = ((t.type || 'Ticket') + (t.id ? ' #' + t.id : '')).trim();
  document.title = title + ' - Nexus transcript';
  const log = el('section', { class: 'tr-log', 'aria-label': 'Messages' });
  if (data.whole === false) log.appendChild(el('p', { class: 'tr-empty', text: 'This ticket was too long to save in full, so older messages are missing here.' }));
  if (!messages.length) log.appendChild(el('p', { class: 'tr-empty', text: 'Nobody wrote anything in this ticket.' }));
  let last = null;
  messages.forEach(m => {
    const same = last && (last.author || {}).id === (m.author || {}).id && new Date(m.time) - new Date(last.time) < 420000;
    log.appendChild(trMessage(m, same));
    last = m;
  });
  const sum = el('section', { class: 'tr-box tr-sum', 'aria-live': 'polite' });
  trSummary(summary, sum);
  const side = [sum, el('section', { class: 'tr-box' }, [el('h2', { text: 'Ticket details' }), trPairs([
    ['Opened by', person(t.owner)], ['Claimed by', person(t.claimed_by)], ['Closed by', person(t.closed_by || t.deleted_by)],
    ['Priority', t.priority && t.priority !== 'Normal' ? t.priority : ''], ['Opened', trTime(t.opened_at)], ['Closed', trTime(closedAt)],
    ['Open for', t.opened_at && closedAt ? trSpan(t.opened_at, closedAt) : ''], ['Messages', String(messages.length)], ['Reason', t.close_reason || '']
  ])])];
  const answers = (Array.isArray(t.answers) ? t.answers : []).filter(a => a && a.q);
  if (answers.length) side.push(el('section', { class: 'tr-box' }, [el('h2', { text: 'Form answers' }), trPairs(answers.map(a => [a.q, a.a || '—']))]));
  trRoot().replaceChildren(
    el('div', { class: 'tr-head' }, [el('h1', { text: title }), el('p', { text: [data.server, data.channel ? '#' + data.channel : ''].filter(Boolean).join(' · ') })]),
    el('div', { class: 'tr-grid' }, [log, el('aside', { class: 'tr-side', 'aria-label': 'About this ticket' }, side)])
  );
}

async function trLoad() {
  trRoot().replaceChildren(skeleton(3));
  try {
    const out = await trFetch('/api/transcripts/' + trName);
    trRender(out.transcript || {}, out.summary);
  } catch (e) {
    if (e.loggedOut) trLogin(e.message);
    else if (e.status === 404) trCard('Can\'t open this transcript', e.message, true, [trSwitch()]);
    else trCard('Transcript not loaded', e.message, true, [trRetry()]);
  }
}

async function initTranscript() {
  const params = new URLSearchParams(location.hash.slice(1));
  const ticket = params.get('ticket');
  const error = params.get('error');
  let name = new URLSearchParams(location.search).get('t') || '';
  if (!name && (ticket || error)) name = trStore(TR_PAGE) || '';
  trStore(TR_PAGE, null);
  trName = TR_NAME.test(name) ? name : '';
  if (location.hash || trName) history.replaceState(null, '', location.pathname + (trName ? '?t=' + trName : ''));
  let message = error ? (TR_LOGIN_ERRORS[error] || 'Login failed. Please try again.') : null;
  if (ticket && /^[A-Za-z0-9_-]{20,100}$/.test(ticket)) {
    try {
      const proof = typeof loginProof === 'function' ? await loginProof(params) : { ticket: ticket };
      const out = await trFetch('/auth/session', { method: 'POST', body: JSON.stringify(proof), anon: true });
      trStore(TR_TOKEN, out.token);
    } catch (e) { message = e.message; }
  }
  if (!trName) { trCard('This link isn\'t complete', 'Open the transcript again from the button in Discord or on the dashboard.', true); return; }
  if (!trStore(TR_TOKEN)) trLogin(message);
  else trLoad();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initTranscript);
else initTranscript();
