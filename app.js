/* BAEBLADE ACADEMY — app logic.
   You don't need to edit this file to run the party: everything is managed in the Admin panel. */
(() => {
'use strict';

const CFG = window.BAEBLADE_CONFIG || {};
const DEF = window.BAEBLADE_DEFAULTS || { roster: [], questions: [] };
const SUPABASE_LIB = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.117.2/dist/umd/supabase.js';
const LS = 'baeblade:';

const STATS = [
  { k: 'atk', name: 'Attack',  short: 'ATK' },
  { k: 'def', name: 'Defense', short: 'DEF' },
  { k: 'sta', name: 'Stamina', short: 'STA' },
  { k: 'bal', name: 'Balance', short: 'BAL' },
];
const EXP = ['Beginner', 'Intermediate', 'Expert'];
const EXP_W = { Beginner: 1, Intermediate: 2, Expert: 3 };

const LOGO = `<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="28" fill="none" stroke="#effaf1" stroke-width="3" stroke-dasharray="34 10"/><circle cx="32" cy="32" r="20" fill="none" stroke="#213a29" stroke-width="2"/><path d="M13 13h10l9 12 9-12h10L37 32l14 19H41l-9-12-9 12H13l14-19z" fill="#4dff3a"/></svg>`;

/* ---------- small helpers ---------- */
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 10);
const pad = (n, l = 2) => String(n).padStart(l, '0');
const mem = {};
const local = {
  get(k) { try { const v = localStorage.getItem('bbu:' + k); return v === null ? mem[k] ?? null : v; } catch { return mem[k] ?? null; } },
  set(k, v) { mem[k] = v; try { v === null ? localStorage.removeItem('bbu:' + k) : localStorage.setItem('bbu:' + k, v); } catch {} },
};

function toast(msg, kind = 'ok') {
  const el = document.createElement('div');
  el.className = 'toast' + (kind === 'bad' ? ' bad' : '');
  el.textContent = msg;
  $('#toasts').appendChild(el);
  setTimeout(() => el.remove(), 3800);
}

function loadScript(src) {
  return new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = src; s.onload = res; s.onerror = () => rej(new Error('Could not load the live-sync library'));
    document.head.appendChild(s);
  });
}

function download(filename, text, type = 'text/plain') {
  try {
    const blob = new Blob([text], { type });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    toast('Downloaded ' + filename);
  } catch (e) { toast('Download blocked by this browser.', 'bad'); }
}

/* ---------- data store: local browser storage, or Supabase when configured ---------- */
const Store = {
  mode: 'local', error: '',
  state: { settings: null, questions: null, charq: null, teams: null, arena: null, liveq: null, match: null, tourney: null, challenges: null, bans: null, chaos: null, punters: {}, bets: {}, live: null, bladers: {}, answers: {}, joins: {} },

  apply(key, value) {
    const pre = key.split(':')[0];
    const map = { blader: 'bladers', ans: 'answers', join: 'joins', punter: 'punters', bet: 'bets' }[pre];
    if (map) {
      const id = key.slice(pre.length + 1);
      if (value == null) delete this.state[map][id]; else this.state[map][id] = value;
    } else this.state[key] = value;
  },

  async init() {
    if (CFG.SUPABASE_URL && CFG.SUPABASE_ANON_KEY) {
      try { await this.initRemote(); this.mode = 'live'; }
      catch (e) { console.warn(e); this.error = e.message || String(e); this.mode = 'local'; this.initLocal(); }
    } else this.initLocal();
    await this.seed();
  },

  initLocal() {
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith(LS)) this.apply(k.slice(LS.length), JSON.parse(localStorage.getItem(k)));
      }
    } catch {}
    window.addEventListener('storage', e => {
      if (!e.key || !e.key.startsWith(LS)) return;
      this.apply(e.key.slice(LS.length), e.newValue ? JSON.parse(e.newValue) : null);
      changed();
    });
  },

  async initRemote() {
    await loadScript(SUPABASE_LIB);
    this.sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY);
    const { data, error } = await this.sb.from('kv').select('key,value');
    if (error) throw new Error(error.message + ' — did you run supabase-setup.sql?');
    data.forEach(r => this.apply(r.key, r.value));
    this.sb.channel('kv-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'kv' }, p => {
        if (p.eventType === 'DELETE') { if (p.old && p.old.key) this.apply(p.old.key, null); }
        else this.apply(p.new.key, p.new.value);
        changed();
      })
      .subscribe();
  },

  async set(key, value) {
    this.apply(key, value); changed();
    if (this.mode === 'live') {
      const { error } = await this.sb.from('kv').upsert({ key, value, updated_at: new Date().toISOString() });
      if (error) toast('Not saved: ' + error.message, 'bad');
    } else {
      try { localStorage.setItem(LS + key, JSON.stringify(value)); }
      catch { toast('This browser is full or blocking storage. Changes last until you close the tab.', 'bad'); }
    }
  },

  async del(key) {
    this.apply(key, null); changed();
    if (this.mode === 'live') {
      const { error } = await this.sb.from('kv').delete().eq('key', key);
      if (error) toast('Not deleted: ' + error.message, 'bad');
    } else { try { localStorage.removeItem(LS + key); } catch {} }
  },

  async seed() {
    const s = this.state;
    const cv = DEF.contentVersion || 1;
    const have = s.settings ? (s.settings.contentVersion || 1) : cv;
    if (s.settings && have < 2) {
      await this.set('questions', defaultQuestions());
      await this.set('liveq', defaultLiveQ());
    } else if (s.settings && have < 3 && s.questions) {
      const def = defaultQuestions().find(q => q.role === 'style');
      const qs = s.questions.map(q => (q.role === 'style' || /everyday style/i.test(q.text)) ? { ...def, id: q.id } : q);
      await this.set('questions', qs);
    }
    if (s.settings && have < 4) await this.set('charq', defaultCharQ());
    if (s.settings && have >= 5 && have < 6) {
      const m = this.state.match || defaultMatch();
      await this.set('match', { ...m, target: 7, queue: (m.queue || []).map(x => ({ ...x, target: 7 })), cur: m.cur && !m.cur.winner ? { ...m.cur, target: 7 } : m.cur });
      const atk = (DEF.challenges || []).find(c => c.box === 'atk');
      if (atk && this.state.challenges) await this.set('challenges', this.state.challenges.map(c => c.box === 'atk' && c.title === 'Cup Knockdown' ? { ...c, title: atk.title, how: atk.how } : c));
    }
    if (s.settings && have < 5) { await this.set('match', defaultMatch()); await this.set('tourney', defaultTourney()); await this.set('liveq', defaultLiveQ()); await this.set('challenges', defaultChallenges()); }
    if (s.settings && have < cv) await this.set('settings', { ...this.state.settings, contentVersion: cv });
    if (!s.questions) await this.set('questions', defaultQuestions());
    if (!s.teams) await this.set('teams', []);
    if (!s.arena) await this.set('arena', defaultArena());
    if (!s.match) await this.set('match', defaultMatch());
    if (!s.tourney) await this.set('tourney', defaultTourney());
    if (!s.challenges) await this.set('challenges', defaultChallenges());
    if (!s.bans) await this.set('bans', []);
    if (!s.chaos) await this.set('chaos', defaultChaos());
    if (!s.liveq) await this.set('liveq', defaultLiveQ());
    if (!s.charq) await this.set('charq', defaultCharQ());
    if (!s.live) await this.set('live', { status: 'idle', qIndex: 0, stamp: '' });
    if (!s.settings) {
      await this.set('settings', { eventName: DEF.eventName || 'Baeblade Academy', tagline: DEF.tagline || 'Blader Assessment Day', adminPin: '1234', contentVersion: DEF.contentVersion || 1, teamSize: 3, showTeams: false, siteUrl: '', requirePin: true, selfJoin: true });
      if (!Object.keys(s.bladers).length) {
        for (const r of DEF.roster || []) await addBlader(r.name, r.exp);
      }
    }
  },
};

const defaultQuestions = () => (DEF.questions || []).map(q => ({ id: uid(), text: q.text, ...(q.role ? { role: q.role } : {}), options: q.options.map(o => ({ text: o.text, fx: { ...o.fx }, arch: o.arch || '', look: o.look || '' })) }));
const defaultArena = () => ({ screen: 'lobby', revealed: 0, battle: { label: 'Battle 01', a: '', b: '', note: 'Bladers — prepare to launch' }, message: { big: 'Let it rip', small: '' } });
const defaultCharQ = () => (DEF.charQuiz || []).map(q => ({ id: 'c' + uid(), text: q.text, slot: q.slot || 'person', ...(q.type === 'text' ? { type: 'text', placeholder: q.placeholder || '', look: q.look || '{answer}', options: [] } : { options: q.options.map(o => ({ text: o.text, look: o.look == null ? o.text : o.look })) }) }));
const defaultMatch = () => ({ target: 7, cur: null, queue: [], history: [] });
const defaultChaos = () => ({ used: {}, show: null });
const defaultChallenges = () => (DEF.challenges || []).map(c => ({ id: uid(), box: c.box, title: c.title, how: c.how, winner: '' }));
const defaultLiveQ = () => (DEF.teamQuiz || []).map(q => ({ id: uid(), text: q.text, options: q.options.slice(), correct: q.correct || 0, seconds: q.seconds || 20, checkMe: !!q.checkMe }));

/* ---------- domain helpers ---------- */
const S = () => Store.state.settings || {};
const bladers = () => Object.values(Store.state.bladers).sort((a, b) => a.id.localeCompare(b.id));
const questions = () => Store.state.questions || [];
const charQs = () => Store.state.charq || [];
const EXP_Q = { id: 'exp', exp: true, text: 'How much Beyblade have you played?', options: [
  { text: 'Beginner: new to it, or it has been years' },
  { text: 'Intermediate: I know the basics and have battled a bit' },
  { text: 'Expert: I have a collection and know my combos' }] };
const quizQs = () => [EXP_Q].concat(questions());
const TYPE_LOOK = { atk: 'aggressive, sharp angular accents', def: 'sturdy, heavily shielded silhouette', sta: 'sleek, streamlined and agile build', bal: 'versatile, well-balanced design' };
const ARCH = DEF.archetypes || {};
const perkOf = b => { if (!b || isWild(b.id)) return null; const ar = ARCH[archOf(b.answers) || b.arch]; return ar && ar.perk ? { ...ar.perk, arch: ar.name } : null; };
// Archetype = the one the Blader picked most, weighted by how often the quiz offers it
// (so archetypes that appear in more questions don't win by default). Ties go to the archetype of the latest answer.
function archOf(answers) {
  const tally = {}, offered = {}, last = {};
  questions().forEach((q, qi) => {
    const opts = q.options || []; if (!opts.length) return;
    for (const o of opts) if (o.arch && ARCH[o.arch]) offered[o.arch] = (offered[o.arch] || 0) + 1 / opts.length;
    const o = opts[(answers || {})[q.id]]; if (o && o.arch && ARCH[o.arch]) { tally[o.arch] = (tally[o.arch] || 0) + 1; last[o.arch] = qi; }
  });
  let best = '', bs = -1;
  for (const k of Object.keys(tally)) { const sc = tally[k] / (offered[k] || 1); if (sc > bs + 1e-9 || (Math.abs(sc - bs) < 1e-9 && last[k] > last[best])) { best = k; bs = sc; } }
  return best;
}
function styleLooks(b) {
  const a = b.answers || {};
  return questions().filter(q => q.role !== 'style').map(q => (q.options[a[q.id]] || {}).look).filter(Boolean);
}
function fashionOf(b) {
  const q = questions().find(x => x.role === 'style');
  return q ? (q.options[(b.answers || {})[q.id]] || {}).look || '' : '';
}
const clean = t => String(t || '').replace(/[<>{}]/g, '').replace(/\s+/g, ' ').trim().slice(0, 140);
function lookOf(b) {
  const a = b.answers || {};
  return charQs().map(q => {
    if (q.type === 'text') { const t = clean(a[q.id]); return t ? { q: q.text, pick: t, look: (q.look || '{answer}').replace('{answer}', t), slot: q.slot, typed: true } : null; }
    const o = (q.options || [])[a[q.id]]; return o ? { q: q.text, pick: o.text, look: o.look, slot: q.slot } : null;
  }).filter(Boolean);
}
function briefOf(b) {
  const picks = lookOf(b).filter(x => x.look);
  const of = slot => picks.filter(x => (x.slot || 'person') === slot).map(x => x.look);
  const typedOutfit = picks.filter(x => x.typed && x.slot === 'outfit').map(x => x.look);
  const outfit = typedOutfit.concat(fashionOf(b) ? ['overall style ' + fashionOf(b)] : [], picks.filter(x => !x.typed && x.slot === 'outfit').map(x => x.look));
  const person = of('person'), scene = of('scene'), flavour = styleLooks(b);
  const looks = person.concat(scene, flavour);
  const ar = ARCH[archOf(b.answers) || b.arch];
  const bits = [
    'Turn the person in the reference photo into an original anime-style spinning-top battle character, in the style of a modern Japanese battling-tops anime (inspired by Beyblade, but not a copy of any existing character).',
    'This must look like THIS specific person: keep their face shape, features, skin tone, hairstyle, hair colour and any facial hair exactly as in the photo.',
    outfit.length ? `OUTFIT: dress them in their own real style, the first thing anyone should notice: ${outfit.join('; ')}. Keep it true to how they actually dress, with only light battle-ready touches.` : '',
    person.length ? `PERSONAL DETAILS that make them recognisable: ${person.join('; ')}.` : '',
    b.type ? `They are ${b.type === 'atk' ? 'an' : 'a'} ${typeName(b.type)}-type Blader: ${TYPE_LOOK[b.type]}.` : '',
    ar ? `Archetype: ${ar.name} — ${ar.look}.` : '',
    scene.length ? 'Scene: ' + scene.join('; ') + '.' : '',
    flavour.length ? 'Extra flavour: ' + flavour.join('; ') + '.' : '',
    'Holding their own glowing spinning top. Bold clean line art, cel shading, dramatic rim lighting' + (looks.some(l => /background/.test(l)) ? '.' : ', dynamic stadium arena background.'),
    'Square 1:1 head-and-torso portrait, face centred. No spirit animals or magical creatures (a real pet they mention is fine). No text, no logos.'
  ];
  return bits.filter(Boolean).join(' ');
}
const teams = () => Store.state.teams || [];
const teamOf = id => teams().find(t => t.members.includes(id));
const wildTeam = () => teams().find(t => t.wildcard);
const regTeams = () => teams().filter(t => !t.wildcard);
const isWild = id => !!(teamOf(id) || {}).wildcard;

function nextId() {
  const nums = bladers().map(b => parseInt(String(b.id).replace(/\D/g, ''), 10)).filter(n => !isNaN(n));
  return 'BB-' + pad((nums.length ? Math.max(...nums) : 0) + 1, 3);
}
function newPin() {
  const used = new Set(bladers().map(b => b.pin));
  let p; do { p = pad(Math.floor(Math.random() * 10000), 4); } while (used.has(p));
  return p;
}
async function addBlader(name, exp = 'Beginner', pin) {
  const b = { id: nextId(), name: String(name).trim(), exp: EXP.includes(exp) ? exp : 'Beginner', pin: /^\d{4}$/.test(pin || '') ? pin : newPin(), img: '', answers: {}, stats: null, type: '', done: false };
  await Store.set('blader:' + b.id, b);
  return b;
}

function computeStats(answers) {
  const raw = { atk: 0, def: 0, sta: 0, bal: 0 }, max = { atk: 0, def: 0, sta: 0, bal: 0 };
  for (const q of questions()) {
    for (const s of STATS) max[s.k] += Math.max(0, ...q.options.map(o => +(o.fx?.[s.k]) || 0));
    const o = q.options[answers[q.id]];
    if (o) for (const s of STATS) raw[s.k] += +(o.fx?.[s.k]) || 0;
  }
  const stats = {};
  for (const s of STATS) stats[s.k] = max[s.k] ? Math.min(99, Math.round(20 + 79 * raw[s.k] / max[s.k])) : 20;
  let type = 'bal';
  for (const s of STATS) if (stats[s.k] > stats[type]) type = s.k;
  return { stats, type };
}
const typeName = t => (STATS.find(s => s.k === t) || {}).name || '';
const capOf = k => { const v = (S().typeCaps || {})[k]; return v === '' || v == null ? Infinity : +v; };
function typeCounts(excludeId) {
  const c = { atk: 0, def: 0, sta: 0, bal: 0 };
  for (const b of bladers()) if (b.done && b.type && b.id !== excludeId && c[b.type] != null) c[b.type]++;
  return c;
}
// first come, first served: strongest stat that still has a free slot
function assignType(stats, counts) {
  const order = STATS.map(s => s.k).sort((x, y) => stats[y] - stats[x]);
  return order.find(k => counts[k] < capOf(k)) || order[0];
}

/* ---------- links, QR codes, copying ---------- */
const siteBase = () => (S().siteUrl || '').trim() || location.href.split('#')[0];
const linkTo = h => siteBase() + '#' + h;
const inviteLink = b => linkTo('invite.' + b.id + '.' + b.pin);
function qrSvg(text) {
  if (typeof window.qrcode !== 'function') return `<p class="muted">${esc(text)}</p>`;
  const q = window.qrcode(0, 'M'); q.addData(text); q.make();
  return q.createSvgTag({ cellSize: 4, margin: 4, scalable: true, alt: 'QR code for ' + text });
}
async function copyText(text, label = 'Copied') {
  try { await navigator.clipboard.writeText(text); toast(label); }
  catch { openModal({ type: 'copy', text }); }
}
function handleInvite() {
  const h = location.hash.replace('#', '');
  if (!h.startsWith('invite.')) return false;
  const [, id, pin] = h.split('.');
  const b = Store.state.bladers[id];
  if (b && b.pin === pin) { local.set('me', b.id); ui.draft = JSON.parse(local.get('draft:' + b.id) || '{}'); ui.qIndex = 0; }
  else toast("That invite link doesn't match anyone. Pick your name instead.", 'bad');
  history.replaceState(null, '', '#play');
  return true;
}
const initials = n => String(n || '?').trim().slice(0, 2).toUpperCase();
const avatar = (b, cls = '') => `<div class="avatar ${cls} ${b.type ? 't-' + b.type : ''}">${b.img ? `<img src="${esc(b.img)}" alt="">` : esc(initials(b.name))}</div>`;

function statBars(b) {
  return `<div class="stats">${STATS.map(s => `<div class="stat t-${s.k}"><span class="k">${s.short}</span><div class="track"><div class="fill" style="width:${b.stats ? b.stats[s.k] : 0}%"></div></div><b>${b.stats ? b.stats[s.k] : '—'}</b></div>`).join('')}</div>`;
}

/* ---------- render loop ---------- */
const ui = { pickQuery: '', pinFor: null, pin: '', qIndex: 0, draft: {}, justFinished: false, adminTab: 'setup', modal: null, showPins: false };
let pending = false;

function busy() {
  const a = document.activeElement;
  return !!ui.modal || (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.type !== 'checkbox' && a.type !== 'file');
}
function changed() { if (busy()) pending = true; else render(); }
document.addEventListener('focusout', () => setTimeout(() => { if (pending && !busy()) render(); }, 0));

const route = () => (location.hash.replace('#', '') || 'home').split(/[/?]/)[0];
window.addEventListener('hashchange', () => { if (route() === 'home') { ui.pinFor = null; ui.pin = ''; ui.pickQuery = ''; } closeModal(true); render(); window.scrollTo(0, 0); });

function render() {
  pending = false;
  handleInvite();
  const r = route();
  document.body.dataset.view = r;
  const views = { play: viewPlay, admin: viewAdmin, arena: viewArena, live: viewLive, bet: viewBet };
  $('#app').innerHTML = (views[r] || viewHome)();
  if (r === 'arena') { keepAwake(); scheduleArenaRefresh(); }
  if (r === 'live' && me()) markJoined();
}

function topbar(current) {
  const pill = Store.mode === 'live' ? '<span class="pill live"><i></i>Live</span>' : Store.error ? '<span class="pill err" title="' + esc(Store.error) + '"><i></i>Offline</span>' : '<span class="pill"><i></i>This device</span>';
  const link = (h, t) => `<a class="navlink" href="#${h}" ${current === h ? 'aria-current="page"' : ''}>${t}</a>`;
  return `<header class="bar"><a class="brand" href="#" aria-label="Home">${LOGO}<b>${esc(S().eventName)}</b></a>${link('play', 'Bladers')}${link('bet', 'Bets')}${link('arena', 'Arena')}${link('admin', 'Admin')}${pill}</header>`;
}

/* ---------- HOME ---------- */
function viewHome() {
  const all = bladers(), done = all.filter(b => b.done).length;
  const words = esc(S().eventName).split(' ');
  const title = words.length > 1 ? words.slice(0, -1).join(' ') + ' <span>' + words.slice(-1) + '</span>' : words[0];
  return `${topbar('home')}<main class="wrap"><section class="hero">
    <div class="hero-mark">${LOGO}</div>
    <p class="eyebrow">${esc(S().tagline)}</p>
    <h1>${title}</h1>
    <p class="lede">Take the Blader quiz to find your type, your archetype and the look of your Blader character.</p>
    <div class="doors">
      <a class="door door-main" href="#play"><span class="k">Bladers</span><strong>Enter the Academy</strong><span>Log in and take your assessment</span></a>
      <a class="door" href="#arena"><span class="k">TV</span><strong>Arena screen</strong><span>Put this on the big screen</span></a>
      <a class="door" href="#admin"><span class="k">Host</span><strong>Admin</strong><span>Roster, questions, teams, arena</span></a>
    </div>
    <div class="ticker"><div><span class="k">Registered</span><b>${all.length}</b></div><div><span class="k">Assessed</span><b>${done}</b></div><div><span class="k">Teams</span><b>${teams().length}</b></div></div>
  </section></main>`;
}

/* ---------- PLAYER ---------- */
function me() { const id = local.get('me'); return id ? Store.state.bladers[id] : null; }
function signIn(id) {
  local.set('me', id); ui.qIndex = 0; ui.pickQuery = '';
  ui.draft = JSON.parse(local.get('draft:' + id) || '{}');
  render(); window.scrollTo(0, 0);
}

function viewPlay() {
  const b = me();
  let body;
  if (!b) body = ui.pinFor ? viewPin() : viewPick();
  else if (!b.done) body = viewQuiz(b);
  else body = viewProfile(b);
  return `${topbar('play')}<main class="wrap narrow">${body}</main>`;
}

function viewPick(mode = 'play') {
  const q = ui.pickQuery.toLowerCase();
  const list = bladers().filter(b => !q || b.name.toLowerCase().includes(q) || b.id.toLowerCase().includes(q));
  const title = mode === 'live' ? 'Tap your name to join' : 'Who are you?';
  return `<div class="screen-head"><p class="eyebrow">${mode === 'live' ? 'Team quiz' : 'Blader login'}</p><h1>${title}</h1></div>
    <input class="search" id="pick-search" type="text" placeholder="Search your name" value="${esc(ui.pickQuery)}" autocomplete="off">
    <div class="names">${list.map(b => `<button class="name-btn" data-act="pick" data-mode="${mode}" data-id="${esc(b.id)}">${avatar(b)}<span style="min-width:0"><b>${esc(b.name)}</b><small>${esc(b.id)}${b.done ? ' · done' : ''}</small></span></button>`).join('') || '<p class="muted">No Bladers match that search.</p>'}</div>
    ${S().selfJoin !== false ? `<form class="plate form" data-form="selfjoin" style="margin-top:20px"><div class="field"><label for="f-selfname">Not on the list? Type your name</label><input id="f-selfname" type="text" autocomplete="given-name" maxlength="24" required></div><button class="btn primary small" type="submit">Join as a new Blader</button></form>` : ''}`;
}

function viewPin() {
  const b = Store.state.bladers[ui.pinFor];
  if (!b) { ui.pinFor = null; return viewPick(); }
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'back', '0', 'clear'];
  return `<div class="pinpad">
    ${avatar(b, 'lg')}
    <div style="text-align:center"><p class="eyebrow">${esc(b.id)}</p><h1 style="font-size:48px">${esc(b.name)}</h1></div>
    <p class="muted" style="margin:0">Enter your 4-digit Blader PIN</p>
    <div class="pin-dots" id="pin-dots">${[0, 1, 2, 3].map(i => `<i class="${i < ui.pin.length ? 'on' : ''}"></i>`).join('')}</div>
    <div class="keys">${keys.map(k => `<button class="key ${k.length > 1 ? 'fn' : ''}" data-act="pin-key" data-k="${k}">${k === 'back' ? 'Back' : k === 'clear' ? 'Clear' : k}</button>`).join('')}</div>
    <button class="btn ghost small" data-act="pin-cancel">Not you? Go back</button>
  </div>`;
}

function pinKey(k) {
  if (k === 'back') { ui.pin = ui.pin.slice(0, -1); }
  else if (k === 'clear') { ui.pin = ''; }
  else if (ui.pin.length < 4) ui.pin += k;
  if (ui.pin.length === 4) {
    const b = Store.state.bladers[ui.pinFor];
    if (b && b.pin === ui.pin) { ui.pinFor = null; ui.pin = ''; signIn(b.id); return; }
    ui.pin = ''; render();
    const d = $('#pin-dots'); if (d) d.classList.add('shake');
    toast("That PIN doesn't match. Ask the host if you've forgotten it.", 'bad');
    return;
  }
  render();
}

function viewQuiz(b) {
  const qs = quizQs();
  if (!qs.length) return `<div class="screen-head"><p class="eyebrow">${esc(b.id)}</p><h1>Hang tight, ${esc(b.name)}</h1><p class="muted">The host hasn't added any assessment questions yet.</p></div><button class="btn ghost" data-act="logout">Log out</button>`;
  ui.qIndex = Math.min(ui.qIndex, qs.length - 1);
  const q = qs[ui.qIndex];
  const picked = ui.draft[q.id];
  return `<div class="progress"><span style="width:${(ui.qIndex) / qs.length * 100}%"></span></div>
    <p class="q-count">Question ${pad(ui.qIndex + 1)} / ${pad(qs.length)}${q.char ? ' · Your character' : q.exp ? ' · Experience' : ''}</p>
    <h1 class="q-text">${esc(q.text)}</h1>
    ${q.type === 'text' ? `<form class="form" data-form="text-answer"><div class="field"><label for="f-typed">Type your answer</label><input id="f-typed" type="text" maxlength="120" autocomplete="off" placeholder="${esc(q.placeholder || '')}" value="${esc(typeof picked === 'string' ? picked : '')}"></div><div class="row"><button class="btn primary" type="submit">Next</button><button class="btn ghost small" type="button" data-act="answer-skip">Skip</button></div><p class="muted" style="margin:0;font-size:14px">The more specific, the more your character looks like you.</p></form>`
    : `<div class="options">${q.options.map((o, i) => `<button class="opt ${picked === i ? 'picked' : ''}" data-act="answer" data-i="${i}"><b>${String.fromCharCode(65 + i)}</b><span>${esc(o.text)}</span></button>`).join('')}</div>`}
    <div class="row spread" style="margin-top:22px"><button class="btn ghost small" data-act="q-back" ${ui.qIndex === 0 ? 'disabled' : ''}>Previous</button><button class="btn ghost small" data-act="logout">Log out</button></div>`;
}

async function answer(i) {
  const b = me(); const qs = quizQs(); const q = qs[ui.qIndex];
  if (!b || !q) return;
  ui.draft[q.id] = i;
  local.set('draft:' + b.id, JSON.stringify(ui.draft));
  if (ui.qIndex < qs.length - 1) { ui.qIndex++; render(); window.scrollTo(0, 0); return; }
  const { stats, type: topType } = computeStats(ui.draft);
  const type = assignType(stats, typeCounts(b.id));
  ui.justFinished = true;
  const exp = EXP[ui.draft.exp] || b.exp;
  await Store.set('blader:' + b.id, { ...b, exp, answers: { ...ui.draft }, stats, type, topType, typeLocked: false, arch: archOf(ui.draft), done: true, doneAt: new Date().toISOString() });
  local.set('draft:' + b.id, null);
  window.scrollTo(0, 0);
}

function perkCard(b) {
  const pk = perkOf(b); if (!pk) return '';
  return `<div class="perk ${b.perkUsed ? 'used' : ''}"><p class="perk-head"><span>Perk · one-time use</span><span class="chip ${b.perkUsed ? '' : 'ok'}">${b.perkUsed ? 'Used' : 'Ready'}</span></p><b class="perk-name">${esc(pk.name)}</b><p>${esc(pk.text)}</p><p class="perk-how">${b.perkUsed ? 'You have played your perk for today.' : 'Tell the host before you use it. Once it is played it is gone for the day.'}</p></div>`;
}
function viewProfile(b) {
  const t = teamOf(b.id);
  const anim = ui.justFinished ? 'reveal' : ''; ui.justFinished = false;
  return `<div class="screen-head"><p class="eyebrow">Assessment complete</p></div>
  <article class="plate bcard ${anim} t-${esc(b.type)}">
    ${avatar(b, 'lg')}
    <div style="min-width:0">
      <span class="bcard-id">${esc(b.id)} · ${esc(b.exp)}</span>
      <h1>${esc(b.name)}</h1>
      <span class="type-badge">${esc(typeName(b.type))} type</span>${isWild(b.id) ? `<p class="arch wild-arch"><b>Wildcard</b> · Outside the tournament. Challenges anyone, any time.</p>` : (() => { const ar = ARCH[archOf(b.answers) || b.arch]; return ar ? `<p class="arch"><b>${esc(ar.name)}</b> · ${esc(ar.blurb)}</p>` : ''; })()}
      ${perkCard(b)}
      ${bansOf(b.id).length ? `<p class="banned">Banned today: ${bansOf(b.id).map(x => esc(x.part)).join(', ')}</p>` : ''}
      ${statBars(b)}
    </div>
  </article>
  ${b.topType && b.topType !== b.type ? `<div class="note" style="margin-top:14px"><p>Your strongest stat was <b>${esc(typeName(b.topType))}</b>, but those slots were already full, so you're battling as <b>${esc(typeName(b.type))}</b>, your next-best fit.</p></div>` : ''}
  <div class="plate photo-card ${b.img ? '' : 'needs'}" style="margin-top:14px"><div><p class="eyebrow">${b.img ? 'Your Blader photo' : 'One last thing'}</p><h2 style="font-size:32px;margin:6px 0 4px">${b.img ? 'Looking sharp' : 'Add your photo'}</h2><p class="muted" style="margin:0">${b.img ? 'This is what everyone sees on the TV and leaderboard.' : 'A clear photo of your face. It goes on your Blader card and the TV.'}</p></div>
    <label class="btn ${b.img ? 'ghost small' : 'primary'}" for="f-myphoto">${b.img ? 'Change photo' : 'Upload photo'}</label><input id="f-myphoto" type="file" accept="image/*" hidden data-change="myphoto"></div>
  ${S().showTeams && t ? `<div class="plate" style="margin-top:14px"><p class="eyebrow">Your team</p><h2 style="font-size:40px;margin:6px 0 12px">${esc(t.name)}</h2><div class="row">${t.members.filter(id => id !== b.id).map(id => Store.state.bladers[id]).filter(Boolean).map(m => `<div class="who">${avatar(m)}<b>${esc(m.name)}</b></div>`).join('')}</div></div>` : `<p class="muted" style="margin-top:18px">Teams are revealed on the arena screen. Keep this page open.</p>`}
  <div class="row" style="margin-top:18px"><button class="btn ghost small" data-act="logout">Log out</button><span class="muted" style="font-size:14px">Your PIN is <b class="num">${esc(b.pin)}</b> if you need to log in on another phone.</span></div>`;
}

/* ---------- ADMIN ---------- */
const adminOk = () => local.get('admin') === S().adminPin;

function viewAdmin() {
  if (!adminOk()) return `${topbar('admin')}<main class="wrap narrow"><div class="screen-head"><p class="eyebrow">Host only</p><h1>Admin login</h1></div>
    <form class="plate form" data-form="admin-login"><div class="field"><label for="f-adminpin">Admin PIN</label><input id="f-adminpin" type="password" inputmode="numeric" autocomplete="off" required></div>
    <button class="btn primary" type="submit">Unlock</button><p class="muted" style="margin:0;font-size:14px">First time? The PIN is 1234. Change it in Admin → Settings.</p></form></main>`;
  const tabs = [['setup', 'Setup'], ['bladers', 'Bladers'], ['questions', 'Profile quiz'], ['teams', 'Teams'], ['matches', 'Tournament'], ['challenges', 'Challenges'], ['betting', 'Betting'], ['live', 'Team quiz'], ['arena', 'Arena control'], ['settings', 'Settings']];
  const views = { setup: adminSetup, bladers: adminBladers, questions: adminQuestions, teams: adminTeams, live: adminLive, matches: adminMatches, challenges: adminChallenges, betting: adminBetting, arena: adminArena, settings: adminSettings };
  return `${topbar('admin')}<main class="wrap"><nav class="tabs" role="tablist">${tabs.map(([k, l]) => `<button class="tab" role="tab" aria-selected="${ui.adminTab === k}" data-act="tab" data-tab="${k}">${l}</button>`).join('')}</nav>${views[ui.adminTab]()}</main>`;
}

function adminSetup() {
  const all = bladers(), n = all.length;
  const done = all.filter(b => b.done).length, art = all.filter(b => b.img).length;
  const ts = teams(), placed = ts.reduce((a, t) => a + t.members.length, 0);
  const pct = (a, b) => b ? Math.round(a / b * 100) : 0;
  const step = (num, ok, title, text, meter, action) => `<div class="step ${ok ? 'done' : ''}"><span class="step-n">${pad(num)}</span><div><h3>${title}</h3><p>${text}</p>${meter != null ? `<div class="meter"><span style="width:${meter}%"></span></div>` : ''}</div>${action}</div>`;
  return `<div class="section-head"><div><p class="eyebrow">Party setup</p><h2>Event status</h2></div>${connBadge()}</div>
  <div class="steps">
    ${step(1, n > 0, 'Bladers', `${n} registered`, null, `<button class="btn small" data-act="tab" data-tab="bladers">Manage Bladers</button>`)}
    ${step(2, n > 0 && done === n, 'Assessments', `${done} of ${n} completed`, pct(done, n), `<button class="btn small" data-act="tab" data-tab="questions">Edit questions</button>`)}
    ${step(3, n > 0 && art === n, 'Photos', `${art} of ${n} uploaded`, pct(art, n), `<button class="btn small" data-act="tab" data-tab="bladers">Manage photos</button>`)}
    ${step(4, ts.length > 0 && placed === n, 'Teams', ts.length ? `${ts.length} teams · ${placed} of ${n} Bladers placed` : 'Not generated yet', ts.length ? pct(placed, n) : null, `<button class="btn small" data-act="tab" data-tab="teams">${ts.length ? 'Adjust teams' : 'Generate teams'}</button>`)}
    ${step(5, false, 'Arena', `TV is showing: ${esc((Store.state.arena || {}).screen || 'lobby')}`, null, `<a class="btn small primary" href="#arena" target="_blank" rel="noopener">Open arena screen</a>`)}
    ${step(6, liveQs().length > 0 && !liveQs().some(x => x.checkMe), 'Team quiz', `${liveQs().length} questions${liveQs().some(x => x.checkMe) ? ` · ${liveQs().filter(x => x.checkMe).length} answers to check` : ''}`, null, `<button class="btn small" data-act="tab" data-tab="live">Set up team quiz</button>`)}
  </div>`;
}
function connBadge() {
  return Store.mode === 'live' ? `<span class="pill live"><i></i>Live sync on · every phone shares this data</span>`
    : `<span class="pill ${Store.error ? 'err' : ''}"><i></i>${Store.error ? 'Live sync failed · saving on this device' : 'Saving on this device only'}</span>`;
}

function adminBladers() {
  const all = bladers();
  return `<div class="section-head"><div><p class="eyebrow">${all.length} Bladers</p><h2>Roster</h2></div>
    <div class="row"><button class="btn primary small" data-act="blader-new">Add Blader</button><button class="btn small" data-act="invite-all">Copy all invite links</button><button class="btn small" data-act="import-open">Import CSV</button><button class="btn small" data-act="export-csv">Export CSV</button><button class="btn ghost small" data-act="toggle-pins">${ui.showPins ? 'Hide PINs' : 'Show PINs'}</button></div></div>
  <div class="note" style="margin-bottom:14px"><p>Send each guest their invite link (WhatsApp works well). Tapping it opens their own profile quiz, no name or PIN needed.</p></div>
  <div class="tablewrap"><table><thead><tr><th>Blader</th><th>ID</th><th>PIN</th><th>Experience</th><th>Assessment</th><th>Type</th><th>Perk</th><th>Team</th><th></th></tr></thead><tbody>
  ${all.map(b => { const t = teamOf(b.id); return `<tr>
    <td><div class="who">${avatar(b)}<b>${esc(b.name)}</b></div></td>
    <td class="num">${esc(b.id)}</td>
    <td class="num">${ui.showPins ? esc(b.pin) : '••••'}</td>
    <td>${esc(b.exp)}</td>
    <td>${b.done ? '<span class="chip ok">Done</span>' : '<span class="chip">Waiting</span>'}</td>
    <td>${b.type ? `<span class="chip t t-${b.type}">${typeName(b.type)}</span>` : '—'}</td>
    <td>${perkOf(b) && b.done ? (b.perkUsed ? `<span class="chip">${esc(perkOf(b).name)} · used</span> <button class="btn small ghost" data-act="perk-reset" data-id="${esc(b.id)}">Undo</button>` : `<span class="chip ok">${esc(perkOf(b).name)}</span> <button class="btn small ghost" data-act="perk-use" data-id="${esc(b.id)}" data-confirm="Mark used?">Use</button>`) : '—'}</td>
    <td>${t ? esc(t.name) : '—'}</td>
    <td><div class="row" style="flex-wrap:nowrap;gap:6px"><button class="btn small ghost" data-act="invite-copy" data-id="${esc(b.id)}">Copy invite</button><button class="btn small ghost" data-act="blader-edit" data-id="${esc(b.id)}">Edit</button></div></td></tr>`; }).join('') || '<tr><td colspan="9" class="muted">No Bladers yet. Add one or import a CSV.</td></tr>'}
  </tbody></table></div>`;
}

function adminQuestions() {
  const qs = questions();
  return `<div class="section-head"><div><p class="eyebrow">${qs.length} questions · each answer sets stats and an archetype</p><h2>Profile quiz</h2></div>
    <div class="row"><button class="btn primary small" data-act="q-new">Add question</button><button class="btn danger small" data-act="q-restore" data-confirm="Replace all questions?">Restore defaults</button></div></div>
  <div class="note warn" style="margin-bottom:14px"><p>Bladers who already finished keep their stats. To re-score someone after editing questions, open them in Bladers and reset their assessment.</p></div>
  <div class="qlist">${qs.map((q, i) => `<div class="qitem"><span class="n">${pad(i + 1)}</span><div style="min-width:0"><p>${esc(q.text)}</p><div class="qopts">${q.options.map(o => `<span>${esc(o.text)} <b class="num">${STATS.filter(s => +o.fx?.[s.k]).map(s => `${s.short}+${o.fx[s.k]}`).join(' ')}</b></span>`).join('')}</div></div>
    <div class="qactions"><button class="btn ghost small" data-act="q-move" data-i="${i}" data-d="-1" ${i === 0 ? 'disabled' : ''} aria-label="Move up">↑</button><button class="btn ghost small" data-act="q-move" data-i="${i}" data-d="1" ${i === qs.length - 1 ? 'disabled' : ''} aria-label="Move down">↓</button><button class="btn small" data-act="q-edit" data-i="${i}">Edit</button><button class="btn danger small" data-act="q-del" data-i="${i}" data-confirm="Delete?">Delete</button></div></div>`).join('') || '<p class="muted">No questions yet.</p>'}</div>
`;
}

function adminCharQs() {
  const cs = charQs();
  return `<div class="section-head" style="margin-top:40px"><div><p class="eyebrow">${cs.length} questions · asked after the assessment · shape each Blader's character art</p><h2>Character</h2></div>
    <div class="row"><button class="btn primary small" data-act="cq-new">Add question</button><button class="btn danger small" data-act="cq-restore" data-confirm="Replace all character questions?">Restore defaults</button></div></div>
  <div class="note" style="margin-bottom:14px"><p>Each answer adds a phrase to that Blader's character description. Copy it from Admin → Bladers and paste it into Artlist with their photo.</p></div>
  <div class="qlist">${cs.map((q, i) => `<div class="qitem"><span class="n">C${i + 1}</span><div style="min-width:0"><p>${esc(q.text)}</p><div class="qopts">${q.type === 'text' ? `<span>Typed answer → ${esc(q.look || '')}</span>` : (q.options || []).map(o => `<span title="${esc(o.look)}">${esc(o.text)}</span>`).join('')}</div><p class="muted" style="margin:8px 0 0;font-size:13px">Shapes: ${esc({ outfit: 'outfit', person: 'personal details', scene: 'scene' }[q.slot] || 'personal details')}</p></div>
    <div class="qactions"><button class="btn ghost small" data-act="cq-move" data-i="${i}" data-d="-1" ${i === 0 ? 'disabled' : ''} aria-label="Move up">↑</button><button class="btn ghost small" data-act="cq-move" data-i="${i}" data-d="1" ${i === cs.length - 1 ? 'disabled' : ''} aria-label="Move down">↓</button><button class="btn small" data-act="cq-edit" data-i="${i}">Edit</button><button class="btn danger small" data-act="cq-del" data-i="${i}" data-confirm="Delete?">Delete</button></div></div>`).join('') || '<p class="muted">No character questions.</p>'}</div>`;
}

function modalCharQ(m) {
  const d = m.draft;
  return `<h2>${m.index == null ? 'New character question' : 'Character question C' + (m.index + 1)}</h2>
  <div class="field"><label for="f-cqtext">Question</label><textarea id="f-cqtext" rows="2">${esc(d.text)}</textarea></div>
  <div class="grid2"><div class="field"><label for="f-cqtype">Answer type</label><select id="f-cqtype" data-change="cqtype"><option value="choice" ${d.type !== 'text' ? 'selected' : ''}>Tap an answer</option><option value="text" ${d.type === 'text' ? 'selected' : ''}>Type an answer</option></select></div>
  <div class="field"><label for="f-cqslot">Part of the art</label><select id="f-cqslot">${[['outfit', 'Outfit'], ['person', 'Personal details'], ['scene', 'Scene (aura, pose)']].map(([k, l]) => `<option value="${k}" ${(d.slot || 'person') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div></div>
  ${d.type === 'text' ? `<div class="field"><label for="f-cqph">Example shown in the box</label><input id="f-cqph" type="text" value="${esc(d.placeholder || '')}"></div><div class="field"><label for="f-cqlook">Description phrase ({answer} is replaced with what they type)</label><input id="f-cqlook" type="text" value="${esc(d.look || '{answer}')}"></div>` : `<p class="muted" style="margin:0;font-size:14px">The answer is what guests tap. The description phrase is what goes into the art prompt.</p>
  ${(d.options || []).map((o, i) => `<div class="optrow"><div class="row spread"><span class="lbl">Answer ${String.fromCharCode(65 + i)}</span>${d.options.length > 2 ? `<button class="btn danger small" data-act="cqopt-del" data-i="${i}">Remove</button>` : ''}</div>
    <input id="cq-t-${i}" type="text" value="${esc(o.text)}" aria-label="Answer ${i + 1}" placeholder="What guests see">
    <input id="cq-l-${i}" type="text" value="${esc(o.look)}" aria-label="Description phrase ${i + 1}" placeholder="Phrase added to the art description"></div>`).join('')}
  ${(d.options || []).length < 10 ? '<button class="btn ghost small" data-act="cqopt-add">Add answer</button>' : ''}`}
  <div class="modal-foot"><span></span><div class="row"><button class="btn ghost" data-act="modal-close">Cancel</button><button class="btn primary" data-act="cq-save">Save question</button></div></div>`;
}
function readCQForm() {
  const d = ui.modal.draft;
  d.text = $('#f-cqtext').value; d.slot = $('#f-cqslot').value;
  if (d.type === 'text') { d.placeholder = $('#f-cqph').value; d.look = $('#f-cqlook').value; }
  else d.options = (d.options || []).map((_, i) => ({ text: $('#cq-t-' + i).value, look: $('#cq-l-' + i).value }));
}

function adminTeams() {
  const ts = teams(), all = bladers();
  const placed = new Set(ts.flatMap(t => t.members));
  const free = all.filter(b => !placed.has(b.id));
  const opts = cur => `<option value="">Unassigned</option>` + ts.map(t => `<option value="${esc(t.id)}" ${t.id === cur ? 'selected' : ''}>${esc(t.name)}</option>`).join('');
  const member = (b, tid) => `<div class="member">${tid ? `<span class="ord"><button class="btn small ghost" data-act="mem-up" data-id="${esc(b.id)}" ${teams().find(t => t.id === tid).members[0] === b.id ? 'disabled' : ''} aria-label="Launch earlier">↑</button></span>` : ''}${avatar(b)}<span style="min-width:0"><b>${tid ? (teams().find(t => t.id === tid).members.indexOf(b.id) + 1) + '. ' : ''}${esc(b.name)}</b><br><span class="team-meta">${esc(b.exp)}${b.type ? ' · ' + typeName(b.type) : ''}</span></span><select aria-label="Move ${esc(b.name)}" data-change="move" data-id="${esc(b.id)}">${opts(tid)}</select></div>`;
  const counts = typeCounts(), caps = S().typeCaps || {};
  const lvl = t => { const m = t.members.map(id => Store.state.bladers[id]).filter(Boolean); return EXP.map(e => `<span class="chip ${m.some(b => b.exp === e) ? 'ok' : 'miss'}">${e[0]} ${m.filter(b => b.exp === e).length}</span>`).join(' '); };
  return `<div class="section-head"><div><p class="eyebrow">First come, first served</p><h2>Type slots</h2></div><button class="btn small" data-act="types-reapply" data-confirm="Re-sort everyone?">Re-apply slots to everyone</button></div>
  <div class="slots">${STATS.map(st => `<div class="slot t-${st.k}"><label for="f-cap-${st.k}" style="color:var(--tc)">${st.name}</label><div class="row" style="gap:8px;flex-wrap:nowrap"><b class="num">${counts[st.k]}</b><span class="muted">of</span><input id="f-cap-${st.k}" type="number" min="0" placeholder="∞" value="${caps[st.k] ?? ''}" data-change="typecap" data-k="${st.k}"></div><div class="meter"><span style="width:${isFinite(capOf(st.k)) && capOf(st.k) > 0 ? Math.min(100, counts[st.k] / capOf(st.k) * 100) : 0}%;background:var(--tc)"></span></div></div>`).join('')}</div>
  <p class="muted" style="margin:10px 0 34px;font-size:14px">Leave blank for no limit. Bladers get their strongest stat that still has room; once a type is full, newcomers go to their next-strongest. "Re-apply" re-sorts everyone in the order they finished (for when you set the numbers after people have played). Types you set by hand in Bladers are kept.</p>
  <div class="section-head"><div><p class="eyebrow">One Beginner, one Intermediate, one Expert per group · numbers are each team's launch order (use ↑)</p><h2>Groups</h2></div>
    <div class="row"><button class="btn primary" data-act="teams-gen" ${ts.length ? `data-confirm="${(match().history || []).length || match().cur ? 'Matches have been played. New groups reset the standings. Replace?' : 'Replace current groups?'}"` : ''}>${ts.length ? 'Regenerate groups' : 'Generate groups'}</button><button class="btn ghost small" data-act="team-add">Add empty group</button></div></div>
  <label class="check" style="margin-bottom:18px"><input type="checkbox" id="f-showteams" data-change="showteams" ${S().showTeams ? 'checked' : ''}> Show each Blader their group on their phone</label>
  ${free.length ? `<div class="team" style="margin-bottom:14px"><p class="eyebrow">Unassigned · ${free.length}</p>${free.map(b => member(b, '')).join('')}</div>` : ''}
  <div class="teams">${ts.map(t => `<div class="team ${t.wildcard ? 'wild' : ''}">${t.wildcard ? '<span class="wild-tag">Wildcards · outside the tournament</span>' : ''}<input class="team-name" aria-label="Team name" value="${esc(t.name)}" data-change="team-name" data-id="${esc(t.id)}">
    ${t.wildcard ? '' : `<div class="row" style="gap:6px">${lvl(t)}</div>`}
    ${t.members.map(id => Store.state.bladers[id]).filter(Boolean).map(b => member(b, t.id)).join('') || '<p class="muted" style="margin:0">Empty</p>'}
    <div class="row"><button class="btn small ${t.wildcard ? '' : 'ghost'}" data-act="team-wild" data-id="${esc(t.id)}" ${t.wildcard ? '' : (wildTeam() ? 'disabled title="Only one Wildcard team"' : 'data-confirm="Make these the Wildcards?"')}>${t.wildcard ? 'Remove Wildcard status' : 'Make Wildcard team'}</button><button class="btn danger small" data-act="team-del" data-id="${esc(t.id)}" data-confirm="Delete group?">Delete group</button></div></div>`).join('')}</div>
  <p class="muted" style="margin:12px 0 0;font-size:14px">Wildcards are assigned by hand: put the three in one group (move people with the dropdowns or use Add empty group), then press Make Wildcard team. They're left out of the Swiss rounds and keep their group when you regenerate.</p>`;
}
const bladerPower = b => EXP_W[b.exp] * 60 + (b.stats ? STATS.reduce((a, s) => a + b.stats[s.k], 0) / 4 : 50);
const teamPower = t => Math.round(t.members.map(id => Store.state.bladers[id]).filter(Boolean).reduce((a, b) => a + bladerPower(b), 0));

async function generateTeams() {
  const keep = teams().filter(t => t.wildcard), kept = new Set(keep.flatMap(t => t.members));
  const all = bladers().filter(b => !kept.has(b.id));
  if (!all.length) { toast('No Bladers to group yet.', 'bad'); return; }
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const n = Math.max(1, Math.ceil(all.length / 3));
  const gs = Array.from({ length: n }, (_, i) => ({ id: uid(), name: 'Team ' + pad(i + 1), members: [], lv: new Set(), ty: new Set() }));
  const add = (g, b, e) => { g.members.push(b.id); g.lv.add(e); if (b.type) g.ty.add(b.type); };
  const pools = {}; for (const e of EXP) pools[e] = shuffle(all.filter(x => (EXP.includes(x.exp) ? x.exp : 'Beginner') === e));
  // 1. one of each level into groups in the same order, so as many groups as possible get the full set
  for (const e of ['Expert', 'Intermediate', 'Beginner']) for (let i = 0; i < n && pools[e].length; i++) add(gs[i], pools[e].shift(), e);
  // 2. anyone left over goes to the smallest group that lacks their level, then one without their type
  for (const e of ['Expert', 'Intermediate', 'Beginner']) for (const b of pools[e]) {
    const g = gs.slice().sort((x, y) => (x.members.length - y.members.length) || (x.lv.has(e) - y.lv.has(e)) || ((b.type && x.ty.has(b.type)) - (b.type && y.ty.has(b.type))))[0];
    add(g, b, e);
  }
  const ts = keep.concat(gs.map(({ id, name, members }) => ({ id, name, members })));
  await Store.set('teams', ts);
  await Store.set('arena', { ...Store.state.arena, revealed: 0 });
  const full = gs.filter(g => g.lv.size === 3).length;
  toast(`${n} groups made · ${full} of ${n} have one of each level`);
}

async function reapplyTypes() {
  const done = bladers().filter(b => b.done && b.stats).sort((x, y) => String(x.doneAt || '').localeCompare(String(y.doneAt || '')));
  const counts = { atk: 0, def: 0, sta: 0, bal: 0 };
  for (const b of done) if (b.typeLocked && counts[b.type] != null) counts[b.type]++;
  let moved = 0;
  for (const b of done) {
    if (b.typeLocked) continue;
    const top = computeTop(b.stats), type = assignType(b.stats, counts);
    counts[type]++;
    if (type !== b.type || top !== b.topType) { moved++; await Store.set('blader:' + b.id, { ...b, type, topType: top }); }
  }
  toast(moved ? `Re-sorted · ${moved} Bladers changed type` : 'Everyone already fits the slots');
}
const computeTop = st => STATS.map(s => s.k).sort((x, y) => st[y] - st[x])[0];

function adminArena() {
  const a = Store.state.arena || defaultArena(), ts = teams();
  const scr = (k, l) => `<button class="btn small" aria-pressed="${a.screen === k}" data-act="arena-screen" data-s="${k}">${l}</button>`;
  const tsel = (id, cur) => `<select id="${id}"><option value="">Choose team</option>${ts.map(t => `<option value="${esc(t.id)}" ${t.id === cur ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select>`;
  return `<div class="section-head"><div><p class="eyebrow">Controls what the TV shows</p><h2>Arena control</h2></div><a class="btn primary small" href="#arena" target="_blank" rel="noopener">Open arena screen</a></div>
  <div class="screen-pick" style="margin-bottom:18px">${scr('lobby', 'Lobby')}${scr('match', 'Match')}${scr('standings', 'Standings')}${scr('bets', 'Betting')}${scr('teams', 'Team reveal')}${scr('live', 'Team quiz')}${scr('battle', 'Battle')}${scr('message', 'Message')}</div>
  <div class="cards2">
    <div class="plate form"><h3 style="font-size:28px">Team reveal</h3><p class="muted" style="margin:0">${ts.length ? `${Math.min(a.revealed, ts.length)} of ${ts.length} teams revealed` : 'Generate teams first.'}</p>
      <div class="row"><button class="btn primary small" data-act="reveal-next" ${!ts.length || a.revealed >= ts.length ? 'disabled' : ''}>Reveal next team</button><button class="btn small" data-act="reveal-all" ${!ts.length ? 'disabled' : ''}>Reveal all</button><button class="btn ghost small" data-act="reveal-reset">Hide all</button></div></div>
    <div class="plate form"><h3 style="font-size:28px">Battle</h3>
      <div class="field"><label for="f-blabel">Label</label><input id="f-blabel" type="text" value="${esc(a.battle.label)}"></div>
      <div class="grid2"><div class="field"><label for="f-ba">Left</label>${tsel('f-ba', a.battle.a)}</div><div class="field"><label for="f-bb">Right</label>${tsel('f-bb', a.battle.b)}</div></div>
      <div class="field"><label for="f-bnote">Call-out</label><input id="f-bnote" type="text" value="${esc(a.battle.note)}"></div>
      <button class="btn primary small" data-act="battle-show">Show battle on TV</button></div>
    <div class="plate form"><h3 style="font-size:28px">Message</h3>
      <div class="field"><label for="f-mbig">Big text</label><input id="f-mbig" type="text" value="${esc(a.message.big)}"></div>
      <div class="field"><label for="f-msmall">Small text</label><input id="f-msmall" type="text" value="${esc(a.message.small)}"></div>
      <button class="btn primary small" data-act="message-show">Show message on TV</button></div>
  </div>`;
}

function adminSettings() {
  const s = S();
  return `<div class="section-head"><div><p class="eyebrow">Event</p><h2>Settings</h2></div></div>
  <div class="cards2">
    <form class="plate form" data-form="settings">
      <div class="field"><label for="f-ename">Event name</label><input id="f-ename" type="text" value="${esc(s.eventName)}" required></div>
      <div class="field"><label for="f-tag">Tagline</label><input id="f-tag" type="text" value="${esc(s.tagline)}"></div>
      <div class="field"><label for="f-apin">Admin PIN</label><input id="f-apin" type="text" inputmode="numeric" value="${esc(s.adminPin)}" required minlength="4"></div>
      <div class="field"><label for="f-site">Website address</label><input id="f-site" type="text" inputmode="url" placeholder="${esc(location.href.split('#')[0])}" value="${esc(s.siteUrl || '')}"><span class="muted" style="font-size:13px">Used in invite links and QR codes. Leave blank to use the address you're on now.</span></div>
      <label class="check"><input type="checkbox" id="f-reqpin" ${s.requirePin !== false ? 'checked' : ''}> Ask for a PIN when a guest picks their name (invite links never ask)</label>
      <label class="check"><input type="checkbox" id="f-selfjoin" ${s.selfJoin !== false ? 'checked' : ''}> Let guests who aren't on the roster add themselves</label>
      <button class="btn primary" type="submit">Save settings</button>
    </form>
    <div class="plate form"><h3 style="font-size:28px">Sync</h3>${connBadge()}
      ${Store.mode === 'live' ? '<p class="muted" style="margin:0">Phones, the TV and this admin all read and write the same database.</p>'
        : `<div class="note"><p>Right now everything is saved in this browser only. That's fine for testing, or for running the party from one laptop with the arena open in a second window.</p><p>For guests to log in from their own phones, turn on live sync: see README.md, section "Turn on live sync".</p></div>`}
      ${Store.error ? `<div class="note warn"><p>Live sync error: ${esc(Store.error)}</p></div>` : ''}
    </div>
    <div class="plate form"><h3 style="font-size:28px">Backup</h3><p class="muted" style="margin:0">Everything: settings, Bladers and photos, questions, teams, matches, Wildcard bans and chaos cards, bets.</p>
      <div class="row"><button class="btn small" data-act="backup">Download backup</button><label class="btn small ghost" for="f-restore">Restore backup</label><input id="f-restore" type="file" accept=".json,application/json" hidden data-change="restore"></div>
      <button class="btn danger small" data-act="wipe" data-confirm="Tap again to erase roster and teams">Clear roster and teams</button>
      <button class="btn ghost small" data-act="admin-logout">Lock admin</button></div>
  </div>`;
}

/* ---------- modals ---------- */
function openModal(m) { ui.modal = m; drawModal(); }
function closeModal(silent) { ui.modal = null; $('#modal-root').innerHTML = ''; if (!silent) render(); }
function drawModal() {
  const m = ui.modal; if (!m) { $('#modal-root').innerHTML = ''; return; }
  const inner = m.type === 'blader' ? modalBlader(m) : m.type === 'import' ? modalImport() : m.type === 'copy' ? modalCopy(m) : m.type === 'lq' ? modalLiveQ(m) : m.type === 'cq' ? modalCharQ(m) : m.type === 'ch' ? modalChallenge(m) : modalQuestion(m);
  $('#modal-root').innerHTML = `<div class="modal-bg" data-act="modal-bg"><div class="modal" role="dialog" aria-modal="true">${inner}</div></div>`;
  const f = $('#modal-root input[type="text"], #modal-root textarea'); if (f && !m.focused) { f.focus(); m.focused = true; }
}

function modalBlader(m) {
  const b = m.id ? Store.state.bladers[m.id] : null;
  const d = m.draft;
  return `<h2>${b ? 'Edit ' + esc(b.name) : 'New Blader'}</h2>
  <div class="row" style="align-items:center">${avatar({ name: d.name, img: d.img, type: d.type }, 'lg')}
    <div class="form" style="gap:8px"><label class="btn small" for="f-img">${d.img ? 'Replace photo' : 'Upload photo'}</label><input id="f-img" type="file" accept="image/*" hidden data-change="img">${d.img ? '<button class="btn ghost small" data-act="img-clear">Remove photo</button>' : ''}</div></div>
  <div class="grid2"><div class="field"><label for="f-name">Name</label><input id="f-name" type="text" value="${esc(d.name)}"></div>
    <div class="field"><label for="f-exp">Experience</label><select id="f-exp">${EXP.map(e => `<option ${e === d.exp ? 'selected' : ''}>${e}</option>`).join('')}</select></div></div>
  <div class="grid2"><div class="field"><label for="f-pin">PIN (4 digits)</label><input id="f-pin" type="text" inputmode="numeric" maxlength="4" value="${esc(d.pin)}"></div>
    <div class="field"><label>Blader ID</label><input type="text" value="${esc(b ? b.id : nextId())}" disabled></div></div>
  ${b ? `<div class="field"><span class="lbl">Stats ${b.done ? '' : '(fill in to override, or let the assessment set them)'}</span><div class="grid4">${STATS.map(s => `<div class="field t-${s.k}"><label for="f-${s.k}" style="color:var(--tc)">${s.short}</label><input id="f-${s.k}" type="number" min="0" max="99" value="${d.stats ? d.stats[s.k] : ''}"></div>`).join('')}</div></div>
  <div class="field"><label for="f-type">Type</label><select id="f-type"><option value="">Auto (highest stat)</option>${STATS.map(s => `<option value="${s.k}" ${d.type === s.k ? 'selected' : ''}>${s.name}</option>`).join('')}</select></div>` : ''}
  <div class="modal-foot"><div class="row">${b ? `<button class="btn danger small" data-act="blader-reset" data-confirm="Reset assessment?">Reset assessment</button><button class="btn danger small" data-act="blader-del" data-confirm="Delete ${esc(b.name)}?">Delete</button>` : ''}</div>
    <div class="row"><button class="btn ghost" data-act="modal-close">Cancel</button><button class="btn primary" data-act="blader-save">Save</button></div></div>`;
}

function modalCopy(m) {
  return `<h2>Copy this</h2><p class="muted" style="margin:0">This browser blocked automatic copying. Select the text and copy it.</p>
  <div class="field"><label for="f-copy">Text</label><textarea id="f-copy" rows="8" readonly onfocus="this.select()">${esc(m.text)}</textarea></div>
  <div class="modal-foot"><span></span><button class="btn primary" data-act="modal-close">Done</button></div>`;
}

function modalImport() {
  return `<h2>Import Bladers</h2>
  <p class="muted" style="margin:0">One Blader per line. Columns: <b>Name, Experience</b>, optional <b>PIN</b>. Experience is Beginner, Intermediate or Expert. IDs and missing PINs are generated. A header row is fine.</p>
  <div class="field"><label for="f-csv">Paste rows</label><textarea id="f-csv" rows="8" placeholder="Name,Experience&#10;Mig,Expert&#10;Cuthy,Beginner"></textarea></div>
  <div class="row"><label class="btn small ghost" for="f-csvfile">Or choose a .csv file</label><input id="f-csvfile" type="file" accept=".csv,text/csv,text/plain" hidden data-change="csvfile"></div>
  <label class="check"><input type="checkbox" id="f-skipdup" checked> Skip names already on the roster</label>
  <div class="modal-foot"><span></span><div class="row"><button class="btn ghost" data-act="modal-close">Cancel</button><button class="btn primary" data-act="import-run">Import</button></div></div>`;
}

function modalQuestion(m) {
  const d = m.draft;
  return `<h2>${m.index == null ? 'New question' : 'Question ' + pad(m.index + 1)}</h2>
  <div class="field"><label for="f-qtext">Question</label><textarea id="f-qtext" rows="2">${esc(d.text)}</textarea></div>
  <p class="muted" style="margin:0;font-size:14px">For each answer, set how many points it adds to each stat (0–5).</p>
  ${d.options.map((o, i) => `<div class="optrow"><div class="row spread"><span class="lbl">Answer ${String.fromCharCode(65 + i)}</span>${d.options.length > 2 ? `<button class="btn danger small" data-act="opt-del" data-i="${i}">Remove</button>` : ''}</div>
    <input id="o-text-${i}" type="text" value="${esc(o.text)}" aria-label="Answer ${i + 1} text">
    <div class="grid4">${STATS.map(s => `<div class="field t-${s.k}"><label for="o-${s.k}-${i}">${s.short}</label><input id="o-${s.k}-${i}" type="number" min="0" max="5" value="${+o.fx?.[s.k] || 0}"></div>`).join('')}</div>
    <div class="field"><label for="o-arch-${i}">Archetype</label><select id="o-arch-${i}"><option value="">None</option>${Object.entries(ARCH).map(([k, a]) => `<option value="${k}" ${o.arch === k ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select></div></div>`).join('')}
  ${d.options.length < 6 ? '<button class="btn ghost small" data-act="opt-add">Add answer</button>' : ''}
  <div class="modal-foot"><span></span><div class="row"><button class="btn ghost" data-act="modal-close">Cancel</button><button class="btn primary" data-act="q-save">Save question</button></div></div>`;
}
function readQForm() {
  const d = ui.modal.draft;
  d.text = $('#f-qtext').value;
  d.options = d.options.map((o, i) => ({ text: $('#o-text-' + i).value, fx: Object.fromEntries(STATS.map(s => [s.k, Math.max(0, Math.min(5, +$('#o-' + s.k + '-' + i).value || 0))])), arch: $('#o-arch-' + i).value }));
}
function readBladerForm() {
  const d = ui.modal.draft;
  d.name = $('#f-name').value; d.exp = $('#f-exp').value; d.pin = $('#f-pin').value.trim();
  if ($('#f-type')) {
    d.type = $('#f-type').value;
    const vals = STATS.map(s => $('#f-' + s.k).value);
    d.stats = vals.every(v => v === '') ? null : Object.fromEntries(STATS.map((s, i) => [s.k, Math.max(0, Math.min(99, +vals[i] || 0))]));
  }
}

function resizeImage(file) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onerror = () => rej(new Error('Could not read that file'));
    r.onload = () => {
      const img = new Image();
      img.onerror = () => rej(new Error('That file is not an image this browser can open'));
      img.onload = () => {
        const size = 480, c = document.createElement('canvas'); c.width = c.height = size;
        const s = Math.min(img.width, img.height);
        c.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size);
        res(c.toDataURL('image/jpeg', 0.8));
      };
      img.src = r.result;
    };
    r.readAsDataURL(file);
  });
}

function parseCSV(text) {
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; }
    else if (c === '"') q = true;
    else if (c === ',' || c === ';' || c === '\t') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  row.push(cell); rows.push(row);
  return rows.map(r => r.map(x => x.trim())).filter(r => r.some(Boolean));
}
const csvCell = v => /[",\n]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : String(v);

async function runImport() {
  const rows = parseCSV($('#f-csv').value);
  if (!rows.length) { toast('Paste some rows or choose a file first.', 'bad'); return; }
  let ni = 0, ei = 1, pi = -1;
  const h = rows[0].map(x => x.toLowerCase());
  if (h.some(x => x === 'name')) {
    ni = h.indexOf('name'); ei = h.findIndex(x => /exp|level/.test(x)); pi = h.findIndex(x => /pin/.test(x)); rows.shift();
  }
  const skip = $('#f-skipdup').checked;
  const names = new Set(bladers().map(b => b.name.toLowerCase()));
  let added = 0, skipped = 0;
  for (const r of rows) {
    const name = r[ni]; if (!name) continue;
    if (skip && names.has(name.toLowerCase())) { skipped++; continue; }
    const expRaw = (r[ei] || '').toLowerCase();
    const exp = EXP.find(e => e.toLowerCase().startsWith(expRaw.slice(0, 3))) || 'Beginner';
    await addBlader(name, expRaw ? exp : 'Beginner', pi >= 0 ? r[pi] : '');
    names.add(name.toLowerCase()); added++;
  }
  closeModal();
  toast(`Imported ${added} Bladers${skipped ? `, skipped ${skipped} already on the roster` : ''}`);
}

function exportCSV() {
  const head = ['Name', 'Blader ID', 'PIN', 'Experience', 'Assessed', 'Type', 'ATK', 'DEF', 'STA', 'BAL', 'Team', 'Invite link'];
  const lines = [head.join(',')].concat(bladers().map(b => [b.name, b.id, b.pin, b.exp, b.done ? 'Yes' : 'No', typeName(b.type), ...STATS.map(s => b.stats ? b.stats[s.k] : ''), (teamOf(b.id) || {}).name || '', inviteLink(b)].map(csvCell).join(',')));
  download('Baeblade_Blader_Data.csv', lines.join('\n'), 'text/csv');
}

async function restoreBackup(file) {
  try {
    const data = JSON.parse(await file.text());
    if (!data || !Array.isArray(data.bladers)) throw new Error('This is not a Baeblade backup file.');
    for (const k of ['settings', 'questions', 'charq', 'liveq', 'match', 'tourney', 'challenges', 'teams', 'arena', 'bans', 'chaos']) if (data[k]) await Store.set(k, data[k]);
    if (Array.isArray(data.punters)) for (const p of data.punters) await Store.set('punter:' + p.id, p);
    if (data.bets) for (const [k, v] of Object.entries(data.bets)) await Store.set('bet:' + k, v);
    const keep = new Set(data.bladers.map(b => b.id));
    for (const b of bladers()) if (!keep.has(b.id)) await Store.del('blader:' + b.id);
    for (const b of data.bladers) await Store.set('blader:' + b.id, b);
    toast(`Restored ${data.bladers.length} Bladers`);
  } catch (e) { toast(e.message || 'Could not read that file.', 'bad'); }
}

/* ---------- LIVE TEAM QUIZ ---------- */
const liveQs = () => Store.state.liveq || [];
const live = () => Store.state.live || { status: 'idle', qIndex: 0, stamp: '' };
const curQ = () => liveQs()[live().qIndex];
const LETTERS = 'ABCDEF';
const seen = {};
function seenAt(stamp) { if (stamp && !seen[stamp]) seen[stamp] = Date.now(); return seen[stamp] || Date.now(); }
function timeLeft() { const l = live(), q = curQ(); if (l.status !== 'question' || !q) return 0; return Math.max(0, q.seconds - (Date.now() - seenAt(l.stamp)) / 1000); }
const answerOf = (qid, bid) => Store.state.answers[qid + ':' + bid];
const answersFor = qid => Object.entries(Store.state.answers).filter(([k]) => k.startsWith(qid + ':')).map(([k, v]) => ({ bid: k.slice(qid.length + 1), ...v }));
const pointsFor = (q, a) => (!a || a.o !== q.correct) ? 0 : Math.round(1000 - 500 * Math.min(1, a.ms / (q.seconds * 1000)));
const joinedIds = () => Object.keys(Store.state.joins).filter(id => Store.state.bladers[id]);
function scoreboard() {
  const byId = Object.fromEntries(liveQs().map(q => [q.id, q]));
  const map = {};
  for (const [k, a] of Object.entries(Store.state.answers)) {
    const i = k.indexOf(':'), q = byId[k.slice(0, i)]; if (!q) continue;
    const bid = k.slice(i + 1); map[bid] = (map[bid] || 0) + pointsFor(q, a);
  }
  const ts = teams().map(t => { const total = t.members.reduce((s, id) => s + (map[id] || 0), 0); return { ...t, total, avg: t.members.length ? Math.round(total / t.members.length) : 0 }; }).sort((a, b) => b.avg - a.avg);
  const players = Object.entries(map).map(([id, p]) => ({ b: Store.state.bladers[id], p })).filter(x => x.b).sort((a, b) => b.p - a.p);
  return { teams: ts, players, map };
}
const joinSent = {};
function markJoined() { const b = me(); if (b && !Store.state.joins[b.id] && !joinSent[b.id]) { joinSent[b.id] = 1; Store.set('join:' + b.id, { at: Date.now() }); } }

function viewLive() {
  const b = me();
  return `${topbar('live')}<main class="wrap narrow">${b ? livePhone(b) : viewPick('live')}</main>`;
}

function livePhone(b) {
  const l = live(), q = curQ(), t = teamOf(b.id), sb = scoreboard();
  const head = `<div class="live-me">${avatar(b)}<div style="min-width:0"><b>${esc(b.name)}</b><span class="team-meta">${t ? esc(t.name) : 'Team not set yet'}</span></div><span class="live-pts num">${sb.map[b.id] || 0}<small>pts</small></span></div>`;
  let body;
  if (l.status === 'idle' || l.status === 'lobby') {
    body = `<div class="verdict"><p class="eyebrow">${l.status === 'lobby' ? "You're in" : 'Team quiz'}</p><h1>${l.status === 'lobby' ? 'Watch the TV' : 'Starting soon'}</h1><p class="muted">Questions appear here when the host starts. Keep this page open.</p></div>
      ${!b.done ? `<a class="btn ghost small" href="#play">Do your Blader profile while you wait</a>` : ''}`;
  } else if (!q) {
    body = `<div class="verdict"><h1>Hang tight</h1></div>`;
  } else if (l.status === 'question') {
    const a = answerOf(q.id, b.id), left = timeLeft();
    if (a) body = `<div class="verdict"><p class="eyebrow">Locked in</p><h1>${LETTERS[a.o]}. ${esc(q.options[a.o])}</h1><p class="muted">Wait for the reveal on the TV.</p></div>`;
    else if (left <= 0) body = `<div class="verdict"><p class="eyebrow">Question ${pad(l.qIndex + 1)}</p><h1>Time's up</h1><p class="muted">No answer this round. Get ready for the next one.</p></div>`;
    else body = `<div class="row spread" style="margin-bottom:8px"><p class="q-count">Question ${pad(l.qIndex + 1)} / ${pad(liveQs().length)}</p><span class="cd-chip num" data-cd>${Math.ceil(left)}</span></div>
      <div class="progress"><span data-cdbar style="width:${left / q.seconds * 100}%"></span></div>
      <h1 class="q-text" style="font-size:clamp(28px,7vw,44px)">${esc(q.text)}</h1>
      <div class="options">${q.options.map((o, i) => `<button class="opt" data-act="live-answer" data-i="${i}"><b>${LETTERS[i]}</b><span>${esc(o)}</span></button>`).join('')}</div>`;
  } else if (l.status === 'reveal') {
    const a = answerOf(q.id, b.id), pts = pointsFor(q, a);
    body = `<div class="verdict ${pts ? 'win' : 'lose'}"><p class="eyebrow">Question ${pad(l.qIndex + 1)}</p><h1>${pts ? 'Correct! +' + pts : a ? 'Not this time' : 'No answer'}</h1><p class="muted">Answer: <b>${LETTERS[q.correct]}. ${esc(q.options[q.correct])}</b></p></div>`;
  } else {
    const rank = t ? sb.teams.findIndex(x => x.id === t.id) + 1 : 0;
    const prank = sb.players.findIndex(x => x.b.id === b.id) + 1;
    body = `<div class="verdict"><p class="eyebrow">${l.status === 'end' ? 'Final results' : 'Leaderboard'}</p><h1>${rank ? `${esc(t.name)} is ${ordinal(rank)} of ${sb.teams.length}` : `You're ${ordinal(prank || sb.players.length + 1)}`}</h1><p class="muted">You've scored ${sb.map[b.id] || 0} points${prank ? `, ${ordinal(prank)} overall` : ''}.</p></div>`;
  }
  return head + body + `<div class="row" style="margin-top:28px"><button class="btn ghost small" data-act="logout">Not ${esc(b.name)}? Switch</button></div>`;
}
const ordinal = n => n + (['th', 'st', 'nd', 'rd'][(n % 100 > 10 && n % 100 < 14) ? 0 : n % 10] || 'th');

function liveTV() {
  const l = live(), q = curQ(), qs = liveQs(), all = bladers();
  const joined = new Set(joinedIds());
  if (l.status === 'idle' || l.status === 'lobby' || !q) {
    const url = linkTo('live');
    return `<div class="join-wrap"><div class="qr-box">${qrSvg(url)}</div>
      <div class="join-copy"><p class="sub">Team quiz</p><div class="big">Scan to <em>join</em></div><p class="join-url">${esc(url.replace(/^https?:\/\//, ''))}</p>
      <p class="sub">${joined.size} of ${all.length} Bladers in</p>
      <div class="lobby-grid compact">${all.map(b => `<div class="tile ${joined.has(b.id) ? 'done' : ''}">${avatar(b)}<span>${esc(b.name)}</span></div>`).join('')}</div></div></div>`;
  }
  const n = `Question ${pad(l.qIndex + 1)} / ${pad(qs.length)}`;
  if (l.status === 'question') {
    const answered = answersFor(q.id).length, left = timeLeft();
    return `<div class="tvq"><div class="tvq-top"><span class="sub">${n}</span><span class="cd num" data-cd>${Math.ceil(left)}</span></div>
      <div class="cd-bar"><span data-cdbar style="width:${left / q.seconds * 100}%"></span></div>
      <h2 class="tvq-text">${esc(q.text)}</h2>
      <div class="tv-opts">${q.options.map((o, i) => `<div class="tv-opt"><b>${LETTERS[i]}</b><span>${esc(o)}</span></div>`).join('')}</div>
      <p class="sub">${answered} of ${joined.size || all.length} answered</p></div>`;
  }
  if (l.status === 'reveal') {
    const ans = answersFor(q.id), counts = q.options.map((_, i) => ans.filter(a => a.o === i).length), max = Math.max(1, ...counts);
    const fastest = ans.filter(a => a.o === q.correct).sort((x, y) => x.ms - y.ms)[0];
    const fb = fastest && Store.state.bladers[fastest.bid];
    return `<div class="tvq"><div class="tvq-top"><span class="sub">${n} · Answer</span></div><h2 class="tvq-text">${esc(q.text)}</h2>
      <div class="tv-opts">${q.options.map((o, i) => `<div class="tv-opt ${i === q.correct ? 'ok' : 'dim'}"><b>${LETTERS[i]}</b><span>${esc(o)}</span><i class="tv-count num">${counts[i]}</i><em class="tv-bar" style="width:${counts[i] / max * 100}%"></em></div>`).join('')}</div>
      <p class="sub">${fb ? `Fastest correct: ${esc(fb.name)} · ${(fastest.ms / 1000).toFixed(1)}s` : 'Nobody got that one'}</p></div>`;
  }
  const sb = scoreboard();
  const rows = sb.teams.length ? sb.teams.map(t => ({ name: t.name, v: t.avg, sub: t.members.map(id => (Store.state.bladers[id] || {}).name).filter(Boolean).join(' · ') }))
    : sb.players.map(x => ({ name: x.b.name, v: x.p, sub: x.b.exp }));
  const top = Math.max(1, ...rows.map(r => r.v));
  const board = `<div class="board">${rows.slice(0, 8).map((r, i) => `<div class="brow ${i === 0 ? 'lead' : ''}"><span class="brank num">${pad(i + 1)}</span><div class="bname"><b>${esc(r.name)}</b><small>${esc(r.sub)}</small><div class="bbar"><span style="width:${r.v / top * 100}%"></span></div></div><span class="bpts num">${r.v}</span></div>`).join('')}</div>`;
  if (l.status === 'end' && rows.length) {
    return `<div class="stage-inner"><p class="sub">Team quiz champions</p><div class="big"><em>${esc(rows[0].name)}</em></div><p class="sub">${esc(rows[0].sub)}</p>${board}</div>`;
  }
  return `<div class="stage-inner"><p class="sub">Leaderboard · after question ${pad(l.qIndex + 1)}${sb.teams.length ? ' · team average' : ''}</p>${board}</div>`;
}

function adminLive() {
  const l = live(), qs = liveQs(), q = curQ(), n = l.qIndex, last = n >= qs.length - 1;
  const joined = joinedIds().length, answered = q ? answersFor(q.id).length : 0;
  const next = last ? `<button class="btn" data-act="live-end">Final results</button>` : `<button class="btn" data-act="live-start" data-i="${n + 1}">Next question</button>`;
  const states = {
    idle: ['Not running', `<button class="btn primary" data-act="live-lobby" ${qs.length ? '' : 'disabled'}>Open quiz lobby on TV</button>`],
    lobby: [`Lobby open · ${joined} joined`, `<button class="btn primary" data-act="live-start" data-i="0">Start question 1</button>`],
    question: [`Question ${n + 1} of ${qs.length} · ${answered} of ${joined} answered`, `<button class="btn primary" data-act="live-reveal">Reveal answer</button>`],
    reveal: [`Question ${n + 1} answer showing`, `<button class="btn primary" data-act="live-board">Show leaderboard</button>${next}`],
    board: [`Leaderboard after question ${n + 1}`, next.replace('class="btn"', 'class="btn primary"')],
    end: ['Finished · champions on the TV', `<button class="btn" data-act="live-close">Close quiz</button>`],
  };
  const [label, ctl] = states[l.status] || states.idle;
  const checks = qs.filter(x => x.checkMe).length;
  return `<div class="section-head"><div><p class="eyebrow">Played live on the TV · guests scan to join</p><h2>Team quiz</h2></div><a class="btn ghost small" href="#arena" target="_blank" rel="noopener">Open arena screen</a></div>
  <div class="cards2" style="margin-bottom:22px">
    <div class="plate form"><span class="pill ${l.status !== 'idle' ? 'live' : ''}"><i></i>${esc(label)}</span><div class="row">${ctl}</div>
      ${l.status !== 'idle' ? `<div class="row"><button class="btn ghost small" data-act="live-close" data-confirm="Stop the quiz?">Stop quiz</button><button class="btn danger small" data-act="live-reset" data-confirm="Erase all quiz scores?">Reset scores</button></div>` : `<button class="btn danger small" data-act="live-reset" data-confirm="Erase all quiz scores?">Reset scores</button>`}
      <p class="muted" style="margin:0;font-size:14px">Run this from your phone: open Admin on it and use these buttons while the TV shows the arena screen.</p></div>
    <div class="plate form" style="grid-template-columns:110px 1fr;align-items:center"><div class="qr-mini">${qrSvg(linkTo('live'))}</div><div class="form" style="gap:8px"><span class="lbl">Join link</span><span class="num" style="word-break:break-all;font-size:14px">${esc(linkTo('live'))}</span><button class="btn small" data-act="copy-join">Copy link</button></div></div>
  </div>
  ${checks ? `<div class="note warn" style="margin-bottom:14px"><p>${checks} question${checks > 1 ? 's need' : ' needs'} the right answer set (marked "Check answer"). Open each one, pick the correct answer and save.</p></div>` : ''}
  <div class="section-head"><div><p class="eyebrow">${qs.length} questions · faster correct answers score more (500–1000)</p><h3 style="font-size:30px">Questions</h3></div>
    <div class="row"><button class="btn primary small" data-act="lq-new">Add question</button><button class="btn danger small" data-act="lq-restore" data-confirm="Replace all quiz questions?">Restore defaults</button></div></div>
  <div class="qlist">${qs.map((x, i) => `<div class="qitem"><span class="n">${pad(i + 1)}</span><div style="min-width:0"><p>${esc(x.text)} ${x.checkMe ? '<span class="chip warnchip">Check answer</span>' : ''}</p><div class="qopts">${x.options.map((o, j) => `<span class="${j === x.correct ? 'right' : ''}">${LETTERS[j]}. ${esc(o)}${j === x.correct ? ' ✓' : ''}</span>`).join('')}<span>${x.seconds}s</span></div></div>
    <div class="qactions"><button class="btn ghost small" data-act="lq-move" data-i="${i}" data-d="-1" ${i === 0 ? 'disabled' : ''} aria-label="Move up">↑</button><button class="btn ghost small" data-act="lq-move" data-i="${i}" data-d="1" ${i === qs.length - 1 ? 'disabled' : ''} aria-label="Move down">↓</button><button class="btn small" data-act="lq-edit" data-i="${i}">Edit</button><button class="btn danger small" data-act="lq-del" data-i="${i}" data-confirm="Delete?">Delete</button></div></div>`).join('') || '<p class="muted">No questions yet.</p>'}</div>`;
}

function modalLiveQ(m) {
  const d = m.draft;
  return `<h2>${m.index == null ? 'New quiz question' : 'Quiz question ' + pad(m.index + 1)}</h2>
  <div class="field"><label for="f-lqtext">Question</label><textarea id="f-lqtext" rows="2">${esc(d.text)}</textarea></div>
  <div class="field" style="max-width:160px"><label for="f-lqsec">Seconds to answer</label><input id="f-lqsec" type="number" min="5" max="120" value="${d.seconds}"></div>
  <span class="lbl">Answers · tick the correct one</span>
  ${d.options.map((o, i) => `<div class="optrow" style="grid-template-columns:auto 1fr auto;align-items:center"><label class="check" title="Correct answer"><input type="radio" name="lq-correct" id="lq-c-${i}" value="${i}" ${d.correct === i ? 'checked' : ''}> ${LETTERS[i]}</label><input id="lq-o-${i}" type="text" value="${esc(o)}" aria-label="Answer ${LETTERS[i]}">${d.options.length > 2 ? `<button class="btn danger small" data-act="lqopt-del" data-i="${i}">Remove</button>` : '<span></span>'}</div>`).join('')}
  ${d.options.length < 6 ? '<button class="btn ghost small" data-act="lqopt-add">Add answer</button>' : ''}
  <div class="modal-foot"><span></span><div class="row"><button class="btn ghost" data-act="modal-close">Cancel</button><button class="btn primary" data-act="lq-save">Save question</button></div></div>`;
}
function readLQForm() {
  const d = ui.modal.draft;
  d.text = $('#f-lqtext').value;
  d.seconds = Math.max(5, Math.min(120, +$('#f-lqsec').value || 20));
  d.options = d.options.map((_, i) => $('#lq-o-' + i).value);
  const c = document.querySelector('input[name="lq-correct"]:checked'); d.correct = c ? +c.value : 0;
}

setInterval(() => {
  const cds = document.querySelectorAll('[data-cd]'), bars = document.querySelectorAll('[data-cdbar]');
  const q = curQ(), l = live();
  if (!q || l.status !== 'question' || (!cds.length && !bars.length)) return;
  const left = timeLeft();
  cds.forEach(e => { e.textContent = Math.ceil(left); });
  bars.forEach(e => { e.style.width = (left / q.seconds * 100) + '%'; });
  if (left <= 0 && ui.timeUp !== l.stamp) { ui.timeUp = l.stamp; changed(); }
}, 200);

/* ---------- MATCHES (team vs team, rotating play order) ---------- */
// A match is Team A vs Team B, first to 7 points. Each battle pits the next Blader in each
// team's play order against each other: A1 vs B1, then A2 vs B2, A3 vs B3, A1 vs B1 again, and so on.
const FINISH = { spin: { name: 'Spin finish', pts: 1 }, burst: { name: 'Burst finish', pts: 2 }, over: { name: 'Over finish', pts: 2 }, xtreme: { name: 'Extreme finish', pts: 3 } };
const match = () => Store.state.match || defaultMatch();
const tourney = () => Store.state.tourney || defaultTourney();
const bl = id => Store.state.bladers[id] || { id, name: '?', exp: '', type: '' };
const tm = id => teams().find(t => t.id === id) || { id, name: 'TBC', members: [] };
const ago = t => Date.now() - (t || 0);
function scoreOf(cur) { const adj = cur.adj || {}, sc = { a: adj.a || 0, b: adj.b || 0 }; for (const e of cur.log || []) sc[e.side] += e.pts; return sc; }
function winnerOf(cur) { const sc = scoreOf(cur); return sc.a >= cur.target ? 'a' : sc.b >= cur.target ? 'b' : null; }
// who is launching right now for each side
function onDeck(cur, side, offset = 0) {
  const ord = (side === 'a' ? cur.ordA : cur.ordB) || tm(side === 'a' ? cur.ta : cur.tb).members, n = ord.length;
  return n ? bl(ord[((cur.log || []).length + offset) % n]) : null;
}
const ordOf = (cur, side) => (side === 'a' ? cur.ordA : cur.ordB) || tm(side === 'a' ? cur.ta : cur.tb).members;
// a side has finished a full rotation (everyone launched once more) and may reorder before the next one
const cycleDone = (cur, side) => { const n = ordOf(cur, side).length, len = (cur.log || []).length; return !cur.winner && n > 0 && len > 0 && len % n === 0; };
const reshuffleOpen = cur => !!(cur && cur.resh && cur.resh.open);
async function saveMatch(m) { await Store.set('match', m); }
function resultOf(cur) {
  const sc = scoreOf(cur), log = cur.log || [];
  return { id: cur.id, ta: cur.ta, tb: cur.tb, sa: sc.a, sb: sc.b, winner: cur.winner ? cur[cur.winner === 'a' ? 'ta' : 'tb'] : '', target: cur.target, round: cur.round || '', label: cur.label || '', wild: !!cur.wild, bribed: !!cur.bribed, dog: cur.dog || '', at: Date.now(),
    xt: log.some(e => e.kind === 'xtreme'), first: (log[0] || {}).kind || '', lose: Math.min(sc.a, sc.b) };
}
async function scorePoint(side, kind) {
  const m = match(), cur = m.cur; if (!cur || cur.winner || reshuffleOpen(cur)) return;
  const pa = onDeck(cur, 'a'), pb = onDeck(cur, 'b');
  const hexed = kind === 'spin' && (side === 'a' ? cur.hexA : cur.hexB);
  const next = { ...cur, log: (cur.log || []).concat({ side, kind, pts: hexed ? 0 : FINISH[kind].pts, hexed: !!hexed, at: Date.now(), pa: pa && pa.id, pb: pb && pb.id }) };
  next.winner = winnerOf(next); if (next.winner) next.wonAt = Date.now();
  if (!(cur.log || []).length && arena().screen === 'bets') await Store.set('arena', { ...arena(), screen: 'match' });
  await saveMatch({ ...m, cur: next, history: next.winner ? [resultOf(next)].concat(m.history || []).slice(0, 80) : (m.history || []) });
}
async function undoPoint() {
  const m = match(), cur = m.cur; if (!cur || !(cur.log || []).length) return;
  const next = { ...cur, log: cur.log.slice(0, -1) }; next.winner = winnerOf(next); if (!next.winner) next.wonAt = 0;
  await saveMatch({ ...m, cur: next, history: cur.winner && !next.winner ? (m.history || []).filter(h => h.id !== cur.id) : m.history });
}
async function startNext() {
  const m = match(), q = (m.queue || []).slice(); const nx = q.shift();
  if (!nx) { toast('Nothing queued. Generate a round or add a match.', 'bad'); return; }
  // snapshot launch orders, apply Shuffle / Hex chaos cards, note the underdog for betting
  const A = tm(nx.ta), B = tm(nx.tb), st = standings(), rank = id => st.findIndex(r => r.t.id === id);
  const ra = rank(A.id), rb = rank(B.id), wa = st[ra] ? st[ra].w : 0, wb = st[rb] ? st[rb].w : 0;
  const cur = { ...nx, target: nx.target || m.target, log: [], winner: null, startedAt: Date.now(),
    ordA: A.shuffled ? A.members.slice().reverse() : A.members.slice(), ordB: B.shuffled ? B.members.slice().reverse() : B.members.slice(),
    hexA: !!A.hexed, hexB: !!B.hexed, wild: !!(A.wildcard || B.wildcard), dog: wa === wb ? '' : wa < wb ? 'a' : 'b', bribed: !!nx.bribed };
  if (A.shuffled || B.shuffled || A.hexed || B.hexed) await Store.set('teams', teams().map(t => t.id === A.id || t.id === B.id ? { ...t, shuffled: false, hexed: false } : t));
  await saveMatch({ ...m, queue: q, cur });
  if (arena().screen !== 'match') await Store.set('arena', { ...arena(), screen: 'match' });
}
async function setTarget(t) {
  const m = match(); let history = m.history || [];
  const cur = m.cur ? { ...m.cur, target: t } : null;
  if (cur) {
    const was = cur.winner; cur.winner = winnerOf(cur);
    history = history.filter(h => h.id !== cur.id);
    if (cur.winner) { cur.wonAt = was ? cur.wonAt : Date.now(); history = [resultOf(cur)].concat(history); } else cur.wonAt = 0;
  }
  await saveMatch({ ...m, target: t, cur, history });
}

/* ---------- Swiss tournament ---------- */
const defaultTourney = () => ({ rounds: 3, made: 0, final: false });
function standings() {
  const rows = {}; for (const t of regTeams()) rows[t.id] = { t, p: 0, w: 0, l: 0, pf: 0, pa: 0, opp: [] };
  for (const h of match().history || []) {
    if (!h.round || h.round === 'Final') continue;
    for (const [me, op, f, a] of [[h.ta, h.tb, h.sa, h.sb], [h.tb, h.ta, h.sb, h.sa]]) {
      const r = rows[me]; if (!r) continue;
      r.p++; r.pf += f; r.pa += a; if (op) r.opp.push(op); if (h.winner === me) r.w++; else r.l++;
    }
  }
  return Object.values(rows).sort((x, y) => (y.w - x.w) || ((y.pf - y.pa) - (x.pf - x.pa)) || (y.pf - x.pf) || x.t.name.localeCompare(y.t.name));
}
const playedPair = (a, b) => (match().history || []).concat(match().queue || [], match().cur ? [match().cur] : []).some(h => h.round && h.round !== 'Final' && ((h.ta === a && h.tb === b) || (h.ta === b && h.tb === a)));
async function makeRound() {
  const t = tourney(), ts = regTeams(), m = match();
  if (ts.length < 2) { toast('Make at least two groups first.', 'bad'); return; }
  const open = (m.queue || []).some(x => x.round && x.round !== 'Final') || (m.cur && m.cur.round && m.cur.round !== 'Final' && !m.cur.winner);
  if (open) { toast('Finish this round\'s matches first.', 'bad'); return; }
  const n = t.made + 1;
  // round 1: random. later rounds: by standings, never a rematch
  let order = n === 1 ? ts.map(x => x.id).sort(() => Math.random() - .5) : standings().map(r => r.t.id);
  const pairs = [];
  const pool = order.slice();
  if (pool.length % 2) { // bye for the lowest team that hasn't had one
    const byes = new Set((m.history || []).filter(h => h.bye).map(h => h.ta));
    const i = [...pool].reverse().findIndex(id => !byes.has(id)); const idx = i < 0 ? pool.length - 1 : pool.length - 1 - i;
    pairs.push({ bye: pool.splice(idx, 1)[0] });
  }
  while (pool.length) {
    const a = pool.shift(); let j = pool.findIndex(b => !playedPair(a, b)); if (j < 0) j = 0;
    pairs.push({ a, b: pool.splice(j, 1)[0] });
  }
  const label = 'Round ' + n;
  const queue = (m.queue || []).concat(pairs.filter(p => !p.bye).map(p => ({ id: uid(), ta: p.a, tb: p.b, round: label, target: 7 })));
  const history = (m.history || []).concat(pairs.filter(p => p.bye).map(p => ({ id: uid(), ta: p.bye, tb: '', sa: 0, sb: 0, winner: p.bye, round: label, bye: true, target: 7, at: Date.now() })));
  await saveMatch({ ...m, queue, history });
  await Store.set('tourney', { ...t, made: n });
  toast(`${label} drawn · ${pairs.filter(p => !p.bye).length} matches queued`);
}
async function makeFinal() {
  const st = standings(); if (st.length < 2) return;
  const m = match();
  await saveMatch({ ...m, queue: (m.queue || []).concat({ id: uid(), ta: st[0].t.id, tb: st[1].t.id, round: 'Final', target: 7 }) });
  await Store.set('tourney', { ...tourney(), final: true });
  toast(`Final queued: ${st[0].t.name} vs ${st[1].t.name}, first to 7`);
}

function teamStrip(t, hot, ord) { return `<div class="tstrip">${(ord || t.members).map(id => bl(id)).map((b, i) => `<div class="ts ${hot && hot.id === b.id ? 'hot' : ''}">${avatar(b)}<span>${i + 1}. ${esc(b.name)}</span></div>`).join('')}</div>`; }

function reshPanel(cur, onTv) {
  if (!cur || cur.winner) return '';
  const len = (cur.log || []).length, sides = ['a', 'b'].filter(k => cycleDone(cur, k));
  if (!sides.length) return '';
  const r = cur.resh || {};
  if (!r.open && r.len === len) return `<div class="resh-panel done"><p><b>Launch order locked</b> for this rotation.</p></div>`;
  if (!r.open) return `<div class="resh-panel"><p><b>Rotation complete.</b> ${sides.map(k => esc(tm(k === 'a' ? cur.ta : cur.tb).name)).join(' and ')} may reshuffle their launch order before the next battle. The TV hides both orders while they choose.</p><div class="row"><button class="btn small primary" data-act="m-resh-open">Open reshuffle</button><button class="btn small ghost" data-act="m-resh-skip">Keep order</button></div></div>`;
  const list = k => { const t = tm(k === 'a' ? cur.ta : cur.tb), ord = ordOf(cur, k);
    return `<div class="resh-side"><b>${esc(t.name)}</b>${onTv ? '<p class="muted">Order hidden here because this screen is on the TV. Reorder in Admin → Tournament on your phone.</p>' : `<ol>${ord.map((id, i) => `<li><span>${esc(bl(id).name)}</span><button class="btn small ghost" data-act="m-ord-up" data-side="${k}" data-i="${i}" ${i ? '' : 'disabled'} aria-label="Move up">↑</button></li>`).join('')}</ol>`}</div>`; };
  return `<div class="resh-panel open"><p><b>Reshuffle open.</b> Each team tells you their new order privately. Scoring is paused until you lock it in.</p><div class="resh-sides">${sides.map(list).join('')}</div><button class="btn small primary" data-act="m-resh-lock">Lock &amp; reveal on TV</button></div>`;
}
function matchControls(onTv) {
  const m = match(), cur = m.cur, rOpen = reshuffleOpen(cur);
  const side = k => { const t = tm(cur[k === 'a' ? 'ta' : 'tb']), p = onDeck(cur, k); return `<div class="mc-side"><div class="who"><b>${esc(t.name)}</b><span class="mc-score num">${scoreOf(cur)[k]}</span></div>
    <p class="mc-now">${cur.winner ? 'Match over' : rOpen && onTv ? 'Launch order hidden' : p ? `Launching: <b>${esc(p.name)}</b>` : 'No Bladers in this team'}</p>
    ${!cur.winner && !(rOpen && onTv) && p && perkOf(p) ? `<p class="mc-perk">${p.perkUsed ? `Perk used: ${esc(perkOf(p).name)}` : `<button class="btn small perk-btn" data-act="perk-use" data-id="${esc(p.id)}" data-confirm="Play ${esc(perkOf(p).name)}?">Perk: ${esc(perkOf(p).name)}</button>`}</p>` : ''}
    <div class="mc-btns">${Object.entries(FINISH).map(([f, x]) => `<button class="btn small fin fin-${f}" data-act="m-score" data-side="${k}" data-kind="${f}" ${cur.winner || rOpen ? 'disabled' : ''}>${x.name.replace(' finish', '')} <b>+${x.pts}</b></button>`).join('')}<button class="btn small ghost" data-act="m-bonus" data-side="${k}" data-n="1" ${cur.winner ? 'disabled' : ''} title="Extra points from a perk">Perk <b>+1</b></button>${(cur.adj || {})[k] ? `<button class="btn small ghost" data-act="m-bonus" data-side="${k}" data-n="-1" title="Remove a perk point">−1</button>` : ''}</div></div>`; };
  return `<div class="mc">
    <div class="row spread"><span class="mc-round">Every match: first to 7</span>
    <div class="row">${cur && !cur.winner && !(cur.log || []).length ? (cur.betsClosed ? '<button class="btn small ghost" data-act="m-open-bets">Reopen bets</button>' : `<button class="btn small" data-act="m-close-bets">Close bets · ${betsFor(cur.id).length} in</button>`) : ''}<button class="btn small ghost" data-act="m-undo" ${cur && (cur.log || []).length ? '' : 'disabled'}>Undo last</button><button class="btn small ${cur && cur.winner || !cur ? 'primary' : ''}" data-act="m-next" ${(m.queue || []).length ? '' : 'disabled'}>${cur ? 'Next match' : 'Start next match'}</button></div></div>
    ${cur ? `<p class="mc-round">${esc(cur.label || cur.round || 'Match')}${cur.hexA || cur.hexB ? ' · Hex active' : ''}${cur.bribed ? ' · Bribed' : ''} · battle ${pad((cur.log || []).length + (cur.winner ? 0 : 1))}</p>${reshPanel(cur, onTv)}<div class="mc-sides">${side('a')}${side('b')}</div>${cur.winner ? `<p class="mc-win">🏆 ${esc(tm(cur[cur.winner === 'a' ? 'ta' : 'tb']).name)} wins ${scoreOf(cur)[cur.winner]}–${scoreOf(cur)[cur.winner === 'a' ? 'b' : 'a']}</p>` : ''}` : '<p class="muted" style="margin:0">No match running. Draw a round below, then press Start.</p>'}
  </div>`;
}

function adminMatches() {
  const m = match(), t = tourney(), q = m.queue || [], ts = teams(), st = standings();
  const opt = `<option value="">Choose team</option>${ts.map(x => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('')}`;
  const roundsDone = t.made >= t.rounds;
  const roundOpen = q.some(x => x.round && x.round !== 'Final') || (m.cur && m.cur.round && m.cur.round !== 'Final' && !m.cur.winner);
  return `<div class="section-head"><div><p class="eyebrow">Spin +1 · Burst +2 · Over +2 · Extreme +3 · Bladers rotate in play order</p><h2>Tournament</h2></div><a class="btn primary small" href="#arena" target="_blank" rel="noopener">Open arena screen</a></div>
  ${matchControls()}
  <div class="cards2" style="margin-top:18px">
    <div class="plate form"><h3 style="font-size:28px">Swiss rounds · ${t.made} of ${t.rounds} drawn</h3>
      <p class="muted" style="margin:0;font-size:14px">Round 1 is random. Each later round pairs teams with similar records and never repeats a matchup. After the last round, the top two play the final, first to 7.</p>
      <div class="row"><div class="seg">${[2, 3].map(n => `<button class="btn small" aria-pressed="${t.rounds === n}" data-act="t-rounds" data-n="${n}" ${t.made > n ? 'disabled' : ''}>${n} rounds</button>`).join('')}</div></div>
      <div class="row"><button class="btn primary small" data-act="t-round" ${roundsDone || roundOpen ? 'disabled' : ''}>Draw round ${Math.min(t.made + 1, t.rounds)}</button><button class="btn small" data-act="t-final" ${roundsDone && !roundOpen && !t.final ? '' : 'disabled'}>Queue the final</button><button class="btn small ghost" data-act="arena-screen" data-s="standings">Show standings on TV</button></div>
      <button class="btn danger small" data-act="t-reset" data-confirm="Erase all rounds and results?">Reset tournament</button></div>
    ${wildPanel()}
    <div class="plate form"><h3 style="font-size:28px">Standings</h3>
      <div class="tablewrap"><table><thead><tr><th>#</th><th>Team</th><th>P</th><th>W</th><th>L</th><th>+/−</th></tr></thead><tbody>${st.map((r, i) => `<tr><td class="num">${i + 1}</td><td>${esc(r.t.name)}</td><td class="num">${r.p}</td><td class="num">${r.w}</td><td class="num">${r.l}</td><td class="num">${r.pf - r.pa > 0 ? '+' : ''}${r.pf - r.pa}</td></tr>`).join('') || '<tr><td colspan="6" class="muted">Make groups first</td></tr>'}</tbody></table></div></div>
    <div class="plate form"><h3 style="font-size:28px">Up next · ${q.length}</h3>
      <ol class="mq">${q.map((x, i) => `<li><span>${x.round || x.label ? `<small class="k">${esc(x.label || x.round)}</small> ` : ''}${x.bribed ? '<small class="k">bribed</small> ' : ''}${esc(tm(x.ta).name)} <em>vs</em> ${esc(tm(x.tb).name)}</span><span class="row" style="gap:4px;flex-wrap:nowrap"><button class="btn small ghost" data-act="m-up" data-i="${i}" ${i ? '' : 'disabled'} aria-label="Move up">↑</button><button class="btn small danger" data-act="m-del" data-i="${i}" aria-label="Remove">✕</button></span></li>`).join('') || '<li class="muted">Empty</li>'}</ol>
      <details><summary class="lbl" style="cursor:pointer">Add a friendly match by hand</summary><div class="form" style="margin-top:10px"><div class="grid2"><div class="field"><label for="f-ma">Team</label><select id="f-ma">${opt}</select></div><div class="field"><label for="f-mb">vs</label><select id="f-mb">${opt}</select></div></div><button class="btn small" data-act="m-add">Add to queue</button></div></details></div>
    <div class="plate form"><h3 style="font-size:28px">Results</h3>
      <ol class="mq">${(m.history || []).slice(0, 20).map(h => h.bye ? `<li><span><b>${esc(tm(h.ta).name)}</b> has a bye</span><span class="k">${esc(h.round)}</span></li>` : `<li><span><b>${esc(tm(h.winner).name)}</b> beat ${esc(tm(h.winner === h.ta ? h.tb : h.ta).name)}</span><span class="num">${Math.max(h.sa, h.sb)}–${Math.min(h.sa, h.sb)} · ${esc(h.label || h.round || 'friendly')}</span></li>`).join('') || '<li class="muted">No results yet</li>'}</ol></div>
  </div>`;
}

function matchTV() {
  const m = match(), cur = m.cur, q = m.queue || [];
  const upNext = q.length ? `<div class="upnext"><span class="k">Up next</span>${q.slice(0, 3).map((x, i) => `<span class="un ${i ? '' : 'first'}">${esc(tm(x.ta).name)} <em>vs</em> ${esc(tm(x.tb).name)}</span>`).join('')}</div>` : '';
  if (!cur) {
    const nx = q[0];
    return `<div class="stage-inner"><p class="sub">${nx ? esc(nx.round || 'Next match') + ' · first to ' + (nx.target || m.target) : 'Tournament'}</p>${nx ? `<div class="big">${esc(tm(nx.ta).name)} <em>vs</em> ${esc(tm(nx.tb).name)}</div><div class="launch">Bladers, get ready</div>` : '<div class="big">Battles <em>soon</em></div>'}</div>${upNext}`;
  }
  const sc = scoreOf(cur), last = (cur.log || []).slice(-1)[0];
  const hide = reshuffleOpen(cur);
  const pane = k => { const t = tm(k === 'a' ? cur.ta : cur.tb), p = cur.winner || hide ? null : onDeck(cur, k); return `<div class="mp ${cur.winner === k ? 'won' : cur.winner ? 'lost' : ''} ${last && last.side === k && ago(last.at) < 3500 ? 'hit' : ''}">
      <div class="mp-name">${t.wildcard ? '<span class="wild-tag">Wildcards</span>' : ''}${esc(t.name)}${(k === 'a' ? cur.hexA : cur.hexB) ? ' <small class="hex-tag">Hexed</small>' : ''}</div>
      ${p ? `<div class="mp-now">${avatar(p, 'xl')}<div><span class="k">Now launching</span><b>${esc(p.name)}</b><span class="mp-meta t-${esc(p.type)}">${p.type ? esc(typeName(p.type)) : esc(p.exp)}</span></div></div>` : ''}
      <div class="mp-score num">${sc[k]}</div><div class="pips">${Array.from({ length: cur.target }, (_, i) => `<i class="${i < sc[k] ? 'on' : ''}"></i>`).join('')}</div>
      ${hide ? `<div class="resh-tv">${cycleDone(cur, k) ? 'Choosing a new launch order…' : 'Order unchanged'}</div>` : teamStrip(t, p, ordOf(cur, k))}</div>`; };
  const reveal = cur.resh && !cur.resh.open && cur.resh.at && ago(cur.resh.at) < 4000 ? `<div class="flash-wrap"><div class="finish-flash resh-flash">New launch order</div></div>` : '';
  const flash = hide ? `<div class="flash-wrap"><div class="finish-flash resh-flash">Reshuffle</div></div>` : reveal ? reveal : last && ago(last.at) < 3500 && !cur.winner ? `<div class="flash-wrap"><div class="finish-flash fin-${last.kind}">${last.hexed ? 'Hexed spin finish' : esc(FINISH[last.kind].name)} <b>+${last.pts}</b></div></div>` : '';
  const win = cur.winner ? (() => { const t = tm(cur[cur.winner === 'a' ? 'ta' : 'tb']); return `<div class="winner ${ago(cur.wonAt) < 8000 ? 'fresh' : ''} ${t.wildcard ? 'wildwin' : ''}"><div class="rays"></div><p class="sub">${t.wildcard ? 'The Wildcards strike' : cur.round === 'Final' ? 'Champions' : 'Match winners'}</p><div class="big">${esc(t.name)}</div>
      <div class="win-team">${t.members.map(id => bl(id)).map((b, i) => `<div style="animation-delay:${.3 + i * .18}s">${avatar(b, 'xl')}<b>${esc(b.name)}</b></div>`).join('')}</div><p class="sub">${sc[cur.winner]} – ${sc[cur.winner === 'a' ? 'b' : 'a']}</p>
      ${t.wildcard ? `<p class="ban-call">The Wildcards now ban one part from each of: ${tm(cur.winner === 'a' ? cur.tb : cur.ta).members.map(id => esc(bl(id).name)).join(', ')}</p>` : ''}
      ${payUpStrip(cur.id)}</div>`; })() : '';
  return `<div class="match-tv ${cur.wild ? 'wildmatch' : ''}"><p class="sub">${esc(cur.label || cur.round || 'Match')} · first to ${cur.target}${cur.bribed ? ' · bets doubled' : ''}</p><div class="mpanes">${pane('a')}<div class="vs">VS</div>${pane('b')}</div>${flash}${upNext}</div>${win}`;
}

function standingsTV() {
  const st = standings(), t = tourney(), m = match();
  return `<div class="stage-inner"><p class="sub">Standings · ${t.made ? 'after round ' + t.made : 'Swiss · ' + t.rounds + ' rounds'}</p>
    <div class="board">${st.map((r, i) => `<div class="brow ${i < 2 ? 'lead' : ''}"><span class="brank num">${pad(i + 1)}</span><div class="bname"><b>${esc(r.t.name)}</b><small>${r.t.members.map(id => bl(id).name).join(' · ')}</small></div><span class="bpts num">${r.w}–${r.l}<small class="bdiff"> ${r.pf - r.pa > 0 ? '+' : ''}${r.pf - r.pa}</small></span></div>`).join('')}</div>
    ${(m.queue || []).length ? `<div class="upnext"><span class="k">Up next</span>${m.queue.slice(0, 3).map((x, i) => `<span class="un ${i ? '' : 'first'}">${esc(tm(x.ta).name)} <em>vs</em> ${esc(tm(x.tb).name)}</span>`).join('')}</div>` : ''}</div>`;
}

/* ---------- AUDIENCE BETTING ---------- */
// Punters bet on the next match before its first point. Right winner: +2 (+3 if the underdog won).
// Side bet right: +2. Wildcard matches and Bribed matches double the points (both: x4). Wrong winner = take a shot.
const SIDE_QS = [
  { k: 'f-spin', q: 'Will the first point be a Spin finish?', yes: h => h.first === 'spin' },
  { k: 'f-burst', q: 'Will the first point be a Burst finish?', yes: h => h.first === 'burst' },
  { k: 'f-over', q: 'Will the first point be an Over finish?', yes: h => h.first === 'over' },
  { k: 'f-xt', q: 'Will the first point be an Extreme finish?', yes: h => h.first === 'xtreme' },
  { k: 'xt', q: 'Will there be an Extreme finish at any point?', yes: h => h.xt },
  { k: 'close', q: 'Will the losing team reach 4 points or more?', yes: h => h.lose >= 4 }
];
// each match gets its own random side question, fixed once the match is drawn (same for everyone)
const sideQ = (id, k) => SIDE_QS.find(x => x.k === k) || SIDE_QS[[...String(id)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % SIDE_QS.length];
// bets on a match close when the host presses Close bets or the first point is scored
const betsOpenFor = mid => { const cur = match().cur; return !(cur && cur.id === mid && (cur.winner || cur.betsClosed || (cur.log || []).length)); };
const betDraft = mid => { try { return JSON.parse(local.get('betdraft:' + mid) || '{}'); } catch { return {}; } };
const punters = () => Object.values(Store.state.punters).sort((a, b) => String(a.at).localeCompare(String(b.at)));
const betsFor = mid => Object.entries(Store.state.bets).filter(([k]) => k.startsWith(mid + ':')).map(([k, v]) => ({ pid: k.slice(mid.length + 1), ...v }));
const myBet = (mid, pid) => Store.state.bets[mid + ':' + pid];
function betOutcome(h, b) {
  if (!h || !h.winner || h.bye || !b) return null;
  const won = (b.win === 'a' ? h.ta : h.tb) === h.winner;
  const mult = (h.wild ? 2 : 1) * (h.bribed ? 2 : 1);
  let pts = won ? ((h.dog && b.win === h.dog) ? 3 : 2) : 0;
  const q = sideQ(h.id, b.sq), sideRight = b.side ? (b.side === 'yes') === !!q.yes(h) : null;
  if (sideRight) pts += 2;
  return { won, sideRight, pts: pts * mult, shot: !won };
}
function punterStats(pid) {
  let pts = 0, shots = 0, right = 0, n = 0;
  for (const h of match().history || []) { const o = betOutcome(h, myBet(h.id, pid)); if (!o) continue; n++; pts += o.pts; shots += o.shot ? 1 : 0; right += o.won ? 1 : 0; }
  return { pts, shots, right, n };
}
const podium = () => (S().podium && S().podium.length ? S().podium : ['1st place prize', '2nd place prize']);
const betCap = () => S().betCap > 0 ? S().betCap : 5;
const betsBy = pid => Object.entries(Store.state.bets).filter(([k, v]) => k.endsWith(':' + pid) && v && v.win).map(([k, v]) => ({ mid: k.slice(0, -(pid.length + 1)), ...v }));
// a Blader (Wildcards included) can't bet on a match their own team is playing
const playsIn = (p, x) => { const t = p && p.blader && teamOf(p.blader); return !!(t && x && (x.ta === t.id || x.tb === t.id)); };
function openBetMatch() {
  const m = match(), cur = m.cur;
  if (cur && betsOpenFor(cur.id)) return cur;
  return (m.queue || [])[0] || null;
}
function payUpStrip(mid) {
  const h = (match().history || []).find(x => x.id === mid); if (!h) return '';
  const losers = betsFor(mid).filter(b => { const o = betOutcome(h, b); return o && o.shot; }).map(b => (Store.state.punters[b.pid] || {}).name).filter(Boolean);
  return losers.length ? `<div class="payup"><span class="k">Pay up · wrong bets</span><b>${losers.map(esc).join(' · ')}</b></div>` : '';
}
// ranked by points only; equal points share a place (1, 1, 3…). Ties on a prize place are settled with a Beyblade match.
function leaderRows(n) {
  const rows = punters().map(p => ({ p, ...punterStats(p.id), used: betsBy(p.id).length })).sort((a, b) => b.pts - a.pts || a.p.name.localeCompare(b.p.name));
  rows.forEach((r, i) => { r.rank = i && rows[i - 1].pts === r.pts ? rows[i - 1].rank : i + 1; });
  const pz = podium();
  rows.forEach(r => { r.prize = r.pts > 0 && r.rank <= pz.length ? pz[r.rank - 1] : ''; r.tie = r.pts > 0 && rows.filter(x => x.pts === r.pts).length > 1 && r.rank <= pz.length; });
  return rows.slice(0, n);
}
function viewBet() {
  const pid = local.get('punter'), p = pid && Store.state.punters[pid];
  let body;
  if (!p) {
    const mine = me();
    body = `<div class="screen-head"><p class="eyebrow">Audience betting</p><h1>Place your bets</h1><p class="muted">Bet on every match. Get it right to earn points and win prizes. Get it wrong: take a shot.</p></div>
      <form class="plate form" data-form="punter"><div class="field"><label for="f-punter">Your name</label><input id="f-punter" type="text" maxlength="24" autocomplete="given-name" value="${esc(mine ? mine.name : '')}" required></div><button class="btn primary" type="submit">Start betting</button></form>`;
  } else {
    const st = punterStats(pid), pz = podium(), m = openBetMatch(), cur = match().cur, cap = betCap(), used = betsBy(pid).length;
    const lr = leaderRows(999), mine = lr.find(r => r.p.id === pid), ahead = mine && lr.filter(r => r.rank < mine.rank).pop();
    const last = (match().history || []).find(h => !h.bye && myBet(h.id, pid)), lo = last && betOutcome(last, myBet(last.id, pid));
    const tside = (x, k) => { const t = tm(k === 'a' ? x.ta : x.tb); return `<span class="bt-name">${t.wildcard ? '<small class="wild-tag">Wildcards</small>' : ''}${esc(t.name)}</span><span class="bt-m">${t.members.map(id => esc(bl(id).name)).join(' · ')}</span>`; };
    body = `<div class="live-me"><div class="avatar">${esc(initials(p.name))}</div><div style="min-width:0"><b>${esc(p.name)}</b><span class="team-meta">${st.right}/${st.n} right · ${st.shots} shot${st.shots === 1 ? '' : 's'}</span></div><span class="live-pts num">${st.pts}<small>pts</small></span></div>
      <div class="bet-standing"><div><span class="lbl">Your place</span><b>${mine && st.pts ? ordinal(mine.rank) + (mine.tie ? ' (tied)' : '') : '—'}</b><small>${mine && mine.prize ? esc(mine.prize) + (mine.tie ? ' · tie settled by a Beyblade match' : '') : ahead && st.pts ? `${ahead.pts - st.pts} pts behind ${ordinal(ahead.rank)}` : `Top ${pz.length} win prizes`}</small></div>
        <div><span class="lbl">Bets used</span><b class="num">${used}/${cap}</b><div class="cap-dots">${Array.from({ length: cap }, (_, i) => `<i class="${i < used ? 'on' : ''}"></i>`).join('')}</div></div></div>
      ${lo ? `<div class="verdict ${lo.won ? 'win' : 'lose'}" style="padding-block:6px 14px"><p class="eyebrow">Last bet · ${esc(tm(last.ta).name)} vs ${esc(tm(last.tb).name)}</p><h2 style="font-size:34px">${lo.won ? 'Winner! +' + lo.pts : 'Wrong. Take your shot.'}</h2>${!lo.won && lo.pts ? `<p class="muted" style="margin:0">Side bet still earned +${lo.pts}.</p>` : ''}</div>` : ''}
      ${m && playsIn(p, m) ? `<div class="verdict"><h1>You're playing</h1><p class="muted">You can't bet on a match your own team is in. Good luck out there.</p></div>`
      : m && !myBet(m.id, pid) && used >= cap ? `<div class="verdict"><h1>All ${cap} bets placed</h1><p class="muted">Everyone gets ${cap} bets. Sit back and watch them play out.</p></div>`
      : m ? (() => { const locked = myBet(m.id, pid), b = locked || betDraft(m.id), q = sideQ(m.id), tot = betsFor(m.id), na = tot.filter(x => x.win === 'a').length, tn = k => esc(tm(k === 'a' ? m.ta : m.tb).name);
        const head = `<p class="eyebrow">${m === cur ? 'About to start' : 'Next match'}${m.label ? ' · ' + esc(m.label) : ''}${(tm(m.ta).wildcard || tm(m.tb).wildcard) ? ' · double points' : ''}${m.bribed ? ' · bribed: double points' : ''}</p>`;
        const crowd = `${tot.length} bet${tot.length === 1 ? '' : 's'} locked in · ${tot.length ? Math.round(na / tot.length * 100) + '% on ' + tn('a') : 'be the first'}.`;
        if (locked) return `<div class="plate form bet-locked">${head}<span class="lbl">Locked in</span><h2 style="font-size:34px;margin:0">${tn(locked.win)} to win</h2><p style="margin:0">${esc(sideQ(m.id, locked.sq).q)} <b>${locked.side ? (locked.side === 'yes' ? 'Yes' : 'No') : 'No side bet'}</b></p><p class="muted" style="margin:0;font-size:14px">Locked bets can't be changed. ${crowd}</p></div>`;
        return `<div class="plate form">${head}
          <span class="lbl">Who wins?</span>
          <div class="bet-teams"><button class="opt ${b.win === 'a' ? 'picked' : ''}" data-act="bet-win" data-mid="${esc(m.id)}" data-w="a">${tside(m, 'a')}</button><button class="opt ${b.win === 'b' ? 'picked' : ''}" data-act="bet-win" data-mid="${esc(m.id)}" data-w="b">${tside(m, 'b')}</button></div>
          <span class="lbl">Side bet · +2 · ${esc(q.q)}</span>
          <div class="row"><button class="btn small ${b.side === 'yes' ? 'primary' : ''}" data-act="bet-side" data-mid="${esc(m.id)}" data-v="yes">Yes</button><button class="btn small ${b.side === 'no' ? 'primary' : ''}" data-act="bet-side" data-mid="${esc(m.id)}" data-v="no">No</button><button class="btn small ${b.side ? 'ghost' : 'primary'}" data-act="bet-side" data-mid="${esc(m.id)}" data-v="">Skip</button></div>
          <button class="btn primary" data-act="bet-lock" data-mid="${esc(m.id)}" ${b.win ? '' : 'disabled'}>${b.win ? `Lock in: ${tn(b.win)}${b.side ? ' · side ' + (b.side === 'yes' ? 'Yes' : 'No') : ''}` : 'Pick a winner to lock in'}</button>
          <p class="muted" style="margin:0;font-size:14px">Nothing counts until you lock it in, and a locked bet can't be changed. This uses 1 of your ${cap - used} bets left. Bets close when the host calls it or at the first point. ${crowd}</p></div>`; })()
      : cur && !cur.winner ? `<div class="verdict"><h1>Bets closed</h1><p class="muted">${myBet(cur.id, pid) ? 'Your bet is locked in. Good luck.' : 'A match is under way. The next one opens here.'}</p></div>` : `<div class="verdict"><h1>No match queued</h1><p class="muted">Bets open as soon as the next match is drawn.</p></div>`}
      <p class="muted" style="font-size:14px;margin-top:18px">${cap} bets each, so pick your matches · right winner +2 (underdog +3) · side bet +2 · Wildcard or bribed matches double · wrong winner: take a shot (non-alcoholic option on the table) · no betting on your own team's match · top ${pz.length} win prizes, ties settled by a Beyblade match.</p>
      <button class="btn ghost small" data-act="punter-out">Not ${esc(p.name)}? Switch</button>`;
  }
  return `${topbar('bet')}<main class="wrap narrow">${body}</main>`;
}
function betsTV() {
  const rows = leaderRows(8), pz = podium(), m = openBetMatch(), top = Math.max(1, ...rows.map(r => r.pts));
  return `<div class="bets-tv"><div class="bets-left"><p class="sub">Audience betting</p>
      ${m ? `<div class="big" style="font-size:clamp(40px,8vh,110px)">${esc(tm(m.ta).name)} <em>vs</em> ${esc(tm(m.tb).name)}</div><div class="launch">Bets open</div>` : '<div class="big">Bets <em>closed</em></div>'}
      <div class="qr-box" style="width:min(30vh,26vw)">${qrSvg(linkTo('bet'))}</div><p class="join-url">${esc(linkTo('bet').replace(/^https?:\/\//, ''))}</p></div>
    <div class="board">${rows.map((r, i) => `<div class="brow ${r.prize ? 'lead' : ''}"><span class="brank num">${pad(r.rank)}</span><div class="bname"><b>${esc(r.p.name)}${r.tie ? ' <small class="tie-tag">Tie</small>' : ''}</b><small>${r.right}/${r.n} right · ${r.used}/${betCap()} bets · ${r.shots} shots</small><div class="bbar"><span style="width:${r.pts / top * 100}%"></span></div></div><span class="bpts num">${r.pts}</span></div>`).join('') || '<p class="sub">No punters yet. Scan to join.</p>'}
      <p class="sub" style="font-size:clamp(12px,1.8vh,20px)">${pz.map((x, i) => `${ordinal(i + 1)}: ${esc(x)}`).join(' · ')} · ${betCap()} bets each · ties: Beyblade match</p></div></div>`;
}
function adminBetting() {
  const rows = leaderRows(200), pz = podium();
  return `<div class="section-head"><div><p class="eyebrow">Audience bets on every match · scored automatically</p><h2>Betting</h2></div><div class="row"><button class="btn small" data-act="copy-bet">Copy betting link</button><button class="btn small ghost" data-act="arena-screen" data-s="bets">Show on TV</button></div></div>
  <div class="cards2">
    <div class="plate form"><h3 style="font-size:28px">Rules</h3><p style="margin:0">Everyone gets <b>${betCap()} bets</b>, one per match. Punters pick a winner and a side bet, then <b>lock it in</b>; locked bets can't change. Press <b>Close bets</b> in the match controls before the first launch (the first point closes them too). Each match gets a random side question. Right winner <b>+2</b> (underdog <b>+3</b>) · side bet <b>+2</b> · Wildcard matches and Bribed matches <b>double</b> · wrong winner: <b>take a shot</b>. Bladers and Wildcards can bet, but not on their own team's match. Top ${pz.length} by points win; a tie on a prize place is settled with a Beyblade match.</p></div>
    <form class="plate form" data-form="prizes"><h3 style="font-size:28px">Prizes and cap</h3>
      ${[0, 1].map(i => `<div class="field"><label for="f-pz-n${i}">${ordinal(i + 1)} place</label><input id="f-pz-n${i}" type="text" value="${esc(pz[i] || '')}"></div>`).join('')}
      <div class="field"><label for="f-betcap">Bets per person</label><input id="f-betcap" type="number" min="1" max="20" value="${betCap()}"></div>
      <button class="btn primary small" type="submit">Save</button></form>
  </div>
  <div class="tablewrap" style="margin-top:14px"><table><thead><tr><th>#</th><th>Punter</th><th>Points</th><th>Bets</th><th>Right</th><th>Shots</th><th>Prize</th><th></th></tr></thead><tbody>
  ${rows.map(r => `<tr><td class="num">${r.rank}</td><td>${esc(r.p.name)}${r.p.blader ? ` <span class="chip">${isWild(r.p.blader) ? 'Wildcard' : 'Blader'}</span>` : ''}</td><td class="num">${r.pts}</td><td class="num">${r.used}/${betCap()}</td><td class="num">${r.right}/${r.n}</td><td class="num">${r.shots}</td><td>${r.prize ? esc(r.prize) + (r.tie ? ' · <b>tie: Beyblade match</b>' : '') : '—'}</td><td><button class="btn small danger" data-act="punter-del" data-id="${esc(r.p.id)}" data-confirm="Remove?">Remove</button></td></tr>`).join('') || '<tr><td colspan="8" class="muted">No punters yet. Share the betting link or show the QR on the TV.</td></tr>'}
  </tbody></table></div>`;
}

/* ---------- WILDCARDS ---------- */
const CHAOS = {
  shuffle: { name: 'Shuffle', uses: 2, target: 'team', text: 'Choose a team. In their next match they launch in reverse order.' },
  hex: { name: 'Hex', uses: 2, target: 'team', text: 'Choose a team. In their next match, their Spin finishes score 0.' },
  sabotage: { name: 'Sabotage', uses: 2, target: 'blader', part: true, text: 'Choose a Blader and name one part on their Bey. They must swap it for a different part before their next match.' },
  bribe: { name: 'Bribe', uses: 2, target: 'match', text: 'The next match pays double on every audience bet.' },
  sensory: { name: 'Sensory Interference', uses: 5, target: 'blader', text: 'Played during a match. The target Blader launches their battle with a Toxic Waste sweet in their mouth.' },
  retail: { name: "Retailer's Roulette", uses: 2, target: 'blader', text: 'The Wildcards build a Bey from any parts boxes. The target Blader must battle with it in their next battle. Parts go back afterwards.' },
  divine: { name: "Gambler's Divination", uses: 5, target: 'team', note: 'Outcome', outcomes: ['Silent Treatment', 'Locked In', 'No U', 'Toxic Toast', 'Swap Meet', 'Blind Build'], text: 'The Wildcards spin the pendulum. The target team must obey the outcome.' }
};
const usesOf = (c, k) => { const u = (c.used || {})[k]; return Array.isArray(u) ? u : u ? [u] : []; };const bans = () => Store.state.bans || [];
const chaos = () => Store.state.chaos || defaultChaos();
const bansOf = id => bans().filter(b => b.blader === id);
function wildPanel() {
  const w = wildTeam(); if (!w) return `<div class="plate form"><h3 style="font-size:28px">Wildcards</h3><p class="muted" style="margin:0">No Wildcard team yet. Set one in the Teams tab.</p></div>`;
  const c = chaos(), m = match(), others = regTeams(), last = (m.history || []).find(h => h.wild && !h.bye);
  const beaten = last && last.winner === w.id ? tm(last.ta === w.id ? last.tb : last.ta) : null;
  const tOpt = `<option value="">Choose</option>${others.map(t => `<option value="${esc(t.id)}">${esc(t.name)}</option>`).join('')}`;
  const bOpt = `<option value="">Choose Blader</option>${bladers().filter(b => !isWild(b.id)).map(b => `<option value="${esc(b.id)}">${esc(b.name)}</option>`).join('')}`;
  return `<div class="plate form wildplate"><h3 style="font-size:28px">Wildcards · ${esc(w.name)}</h3>
    <div class="row"><div class="field" style="min-width:150px"><label for="f-wvs">Challenge</label><select id="f-wvs">${tOpt}</select></div><button class="btn small primary" data-act="w-challenge">Play next</button></div>
    ${beaten ? `<div class="note warn"><p>${esc(w.name)} beat ${esc(beaten.name)}. Ban one part for each of them:</p>${beaten.members.map(id => `<div class="row" style="flex-wrap:nowrap"><span style="min-width:80px">${esc(bl(id).name)}</span><input type="text" id="f-ban-${esc(id)}" placeholder="Part name" value=""><button class="btn small" data-act="w-ban" data-id="${esc(id)}">Ban</button></div>`).join('')}</div>` : ''}
    <span class="lbl">Chaos cards · each box is one use</span>
    <div class="chaos-list">${Object.entries(CHAOS).map(([k, x]) => { const u = usesOf(c, k), left = x.uses - u.length;
      return `<div class="chaos-item ${left ? '' : 'used'}"><div class="row spread" style="flex-wrap:nowrap"><b>${esc(x.name)}</b><span class="uses" aria-label="${u.length} of ${x.uses} used">${Array.from({ length: x.uses }, (_, i) => `<i class="${i < u.length ? 'on' : ''}"></i>`).join('')}</span></div><span>${esc(x.text)}</span>
      ${u.length ? `<span class="chaos-log">${u.map(e => esc(e.label || '—')).join(' · ')}</span>` : ''}
      <div class="row chaos-ctl">${left ? `${x.target === 'team' ? `<select id="f-ch-${k}" aria-label="Target team">${tOpt}</select>` : x.target === 'blader' ? `<select id="f-ch-${k}" aria-label="Target Blader">${bOpt}</select>` : ''}${x.part ? `<input type="text" id="f-chp-${k}" placeholder="Part" style="max-width:110px">` : ''}${x.outcomes ? `<select id="f-chp-${k}" aria-label="${esc(x.note)}"><option value="">Wheel landed on…</option>${x.outcomes.map(o => `<option>${esc(o)}</option>`).join('')}</select>` : x.note ? `<input type="text" id="f-chp-${k}" placeholder="${esc(x.note)}" style="max-width:130px">` : ''}<button class="btn small" data-act="w-play" data-k="${k}">Play</button>` : '<span class="chip">All used</span>'}${u.length ? `<button class="btn small ghost" data-act="w-unuse" data-k="${k}">Undo last</button>` : ''}</div></div>`; }).join('')}</div>
    <span class="lbl">Banned parts today · ${bans().length}</span>
    <ol class="mq">${bans().map(b => `<li><span><b>${esc(bl(b.blader).name)}</b> can't use ${esc(b.part)}</span><button class="btn small danger" data-act="w-unban" data-id="${esc(b.id)}" aria-label="Lift ban">✕</button></li>`).join('') || '<li class="muted">None yet</li>'}</ol>
    <div class="row" style="flex-wrap:nowrap"><select id="f-ban-any" aria-label="Blader">${bOpt}</select><input type="text" id="f-ban-anyp" placeholder="Part"><button class="btn small" data-act="w-ban-any">Add ban</button></div></div>`;
}
async function playChaos(k) {
  const x = CHAOS[k], sel = $('#f-ch-' + k), c = chaos();
  if (usesOf(c, k).length >= x.uses) { toast(`${x.name} is used up.`, 'bad'); return; }
  let label = '', target = '';
  if (x.target === 'team') {
    target = sel.value; if (!target) { toast('Choose a team first.', 'bad'); return; }
    label = tm(target).name;
    if (k === 'divine') { const o = ($('#f-chp-' + k) || {}).value; if (o && o.trim()) label += ': ' + o.trim(); }
    if (k === 'shuffle' || k === 'hex') await Store.set('teams', teams().map(t => t.id === target ? { ...t, [k === 'shuffle' ? 'shuffled' : 'hexed']: true } : t));
  } else if (x.target === 'blader') {
    target = sel.value; const part = x.part ? $('#f-chp-' + k).value.trim() : '';
    if (!target) { toast('Choose a Blader first.', 'bad'); return; }
    label = bl(target).name + (part ? ': ' + part : '');
  } else {
    const m = match();
    if (m.cur && !m.cur.winner && !(m.cur.log || []).length) { await saveMatch({ ...m, cur: { ...m.cur, bribed: true } }); label = tm(m.cur.ta).name + ' vs ' + tm(m.cur.tb).name; }
    else if ((m.queue || []).length) { const q = m.queue.slice(); q[0] = { ...q[0], bribed: true }; await saveMatch({ ...m, queue: q }); label = tm(q[0].ta).name + ' vs ' + tm(q[0].tb).name; }
    else { toast('Queue a match first.', 'bad'); return; }
  }
  await Store.set('chaos', { used: { ...c.used, [k]: usesOf(c, k).concat({ label, at: Date.now() }) }, show: { k, label, at: Date.now() } });
  toast(`${x.name} played on ${label}`);
}
function perkOverlay() {
  const b = bladers().filter(x => x.perkUsed && ago(x.perkUsed.at) < 8000).sort((x, y) => y.perkUsed.at - x.perkUsed.at)[0];
  const pk = perkOf(b); if (!pk) return '';
  return `<div class="chaos-show perk-show"><p class="sub">${esc(b.name)} plays a perk</p><div class="big">${esc(pk.name)}</div><p class="chaos-text">${esc(pk.text)}</p></div>`;
}
function chaosOverlay() {
  const sh = chaos().show; if (!sh || ago(sh.at) > 9000 || !CHAOS[sh.k]) return '';
  const x = CHAOS[sh.k];
  return `<div class="chaos-show"><p class="sub">Wildcard interference</p><div class="big">${esc(x.name)}</div><p class="chaos-target">${esc(sh.label)}</p><p class="chaos-text">${esc(x.text)}</p></div>`;
}

/* ---------- CHALLENGES ---------- */
const challenges = () => Store.state.challenges || [];
function adminChallenges() {
  const cs = challenges(), ts = teams();
  return `<div class="section-head"><div><p class="eyebrow">Optional · any time except during a match · winner only</p><h2>Challenges</h2></div><button class="btn danger small" data-act="ch-restore" data-confirm="Replace with the defaults?">Restore defaults</button></div>
  <div class="note" style="margin-bottom:14px"><p><b>Reward:</b> every member of the winning team swaps one part from that challenge's box. They're minigames, not Beyblade battles, so anyone can win them.</p></div>
  <div class="chs">${cs.map((c, i) => `<div class="ch t-${esc(c.box)}"><span class="type-badge">${esc(typeName(c.box))} box</span><h3>${esc(c.title)}</h3><p>${esc(c.how)}</p>
    <p class="ch-reward">Win: each team member swaps <b>one part from the ${esc(typeName(c.box))} box</b>.</p>
    <div class="row spread"><div class="field" style="min-width:160px"><label for="f-chw-${i}">Won by</label><select id="f-chw-${i}" data-change="ch-winner" data-i="${i}"><option value="">Not played yet</option>${ts.map(t => `<option value="${esc(t.id)}" ${c.winner === t.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select></div><button class="btn small ghost" data-act="ch-edit" data-i="${i}">Edit</button></div></div>`).join('')}</div>`;
}
function modalChallenge(m) {
  const d = m.draft;
  return `<h2>Edit challenge</h2>
  <div class="field"><label for="f-cht">Name</label><input id="f-cht" type="text" value="${esc(d.title)}"></div>
  <div class="field"><label for="f-chb">Box</label><select id="f-chb">${STATS.map(s => `<option value="${s.k}" ${d.box === s.k ? 'selected' : ''}>${s.name}</option>`).join('')}</select></div>
  <div class="field"><label for="f-chh">How it works</label><textarea id="f-chh" rows="5">${esc(d.how)}</textarea></div>
  <div class="modal-foot"><span></span><div class="row"><button class="btn ghost" data-act="modal-close">Cancel</button><button class="btn primary" data-act="ch-save">Save</button></div></div>`;
}

/* ---------- ARENA (TV) ---------- */
function viewArena() {
  const a = Store.state.arena || defaultArena();
  const all = bladers(), done = all.filter(b => b.done).length, ts = teams();
  let stage;
  if (a.screen === 'match') {
    stage = matchTV();
  } else if (a.screen === 'bets') {
    stage = betsTV();
  } else if (a.screen === 'standings') {
    stage = standingsTV();
  } else if (a.screen === 'live') {
    stage = liveTV();
  } else if (a.screen === 'teams') {
    const shown = ts.slice(0, a.revealed);
    stage = shown.length ? `<div class="reveal-grid">${shown.map((t, i) => `<div class="rteam ${i === shown.length - 1 ? 'fresh' : ''}"><h3>${esc(t.name)}</h3>${t.members.map(id => Store.state.bladers[id]).filter(Boolean).map(b => `<div class="m">${avatar(b)}<div><b>${esc(b.name)}</b><small class="t-${b.type}">${b.type ? typeName(b.type) + ' type' : esc(b.exp)}</small></div></div>`).join('')}</div>`).join('')}</div>`
      : `<div class="stage-inner"><p class="sub">Team reveal</p><div class="big">Teams <em>incoming</em></div></div>`;
  } else if (a.screen === 'battle') {
    const side = id => { const t = ts.find(x => x.id === id); return `<div class="side"><h3>${esc(t ? t.name : 'TBC')}</h3><div class="names-row">${t ? t.members.map(m => Store.state.bladers[m]).filter(Boolean).map(b => `<span>${esc(b.name)}</span>`).join('') : ''}</div></div>`; };
    stage = `<div class="stage-inner"><p class="sub">${esc(a.battle.label)}</p><div class="versus">${side(a.battle.a)}<div class="vs">VS</div>${side(a.battle.b)}</div>${a.battle.note ? `<div class="launch">${esc(a.battle.note)}</div>` : ''}</div>`;
  } else if (a.screen === 'message') {
    stage = `<div class="stage-inner"><div class="big">${esc(a.message.big)}</div>${a.message.small ? `<p class="sub">${esc(a.message.small)}</p>` : ''}</div>`;
  } else {
    stage = `<div class="stage-inner"><p class="sub">${esc(S().tagline)}</p><div class="counters"><div><span class="k">Registered</span><b>${all.length}</b></div><div><span class="k">Assessed</span><b style="color:var(--x)">${done}</b></div></div>
      <div class="lobby-grid">${all.map(b => `<div class="tile ${b.done ? 'done' : ''}">${avatar(b)}<span>${esc(b.name)}</span></div>`).join('')}</div></div>
      <div class="corner-qr"><div class="qr-mini">${qrSvg(linkTo('play'))}</div><span class="k">Scan to do<br>your Blader profile</span></div>`;
  }
  const host = adminOk() && a.screen === 'match' && local.get('hideCtl') !== '1';
  return `<div class="arena ${host ? 'with-ctl' : ''}"><div class="arena-top"><a class="brand" href="#" aria-label="Home">${LOGO}<b>${esc(S().eventName)}</b></a><span class="k">${Store.mode === 'live' ? 'Live' : 'This device'}</span></div><div class="stage">${stage}</div>${chaosOverlay()}${perkOverlay()}
    ${host ? `<div class="arena-ctl">${matchControls(true)}</div>` : ''}
    <div class="arena-tools"><button class="btn small ghost" data-act="fullscreen">Full screen</button>${adminOk() && a.screen === 'match' ? `<button class="btn small ghost" data-act="toggle-ctl">${host ? 'Hide controls' : 'Show controls'}</button>` : ''}${adminOk() ? `<select class="scr-pick" data-change="arena-scr" aria-label="TV screen">${[['lobby', 'Lobby'], ['match', 'Match'], ['standings', 'Standings'], ['bets', 'Betting'], ['teams', 'Team reveal'], ['live', 'Team quiz'], ['battle', 'Battle'], ['message', 'Message']].map(([k, l]) => `<option value="${k}" ${a.screen === k ? 'selected' : ''}>${l}</option>`).join('')}</select>` : ''}<a class="btn small ghost" href="#admin">Admin</a></div></div>`;
}
let arenaTimer = null;
function scheduleArenaRefresh() {
  clearTimeout(arenaTimer);
  const cur = match().cur || { log: [] };
  const last = (cur.log || []).slice(-1)[0];
  const sh = chaos().show;
  const pu = bladers().map(x => x.perkUsed && x.perkUsed.at || 0).reduce((a, c) => Math.max(a, c), 0);
  const ra = cur.resh && cur.resh.at || 0;
  const waits = [ra ? 4100 - ago(ra) : -1, pu ? 8100 - ago(pu) : -1, last ? 3600 - ago(last.at) : -1, cur.wonAt ? 8100 - ago(cur.wonAt) : -1, sh ? 9100 - ago(sh.at) : -1].filter(x => x > 0);
  if (waits.length) arenaTimer = setTimeout(() => { if (route() === 'arena') changed(); }, Math.min(...waits));
}
let wake = null;
async function keepAwake() { try { if (!wake && navigator.wakeLock) { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => { wake = null; }); } } catch {} }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && route() === 'arena') keepAwake(); });

/* ---------- confirm-by-second-tap ---------- */
function needsConfirm(el) {
  if (!el.dataset.confirm || el.classList.contains('armed')) return false;
  el.dataset.label = el.textContent; el.textContent = el.dataset.confirm; el.classList.add('armed');
  setTimeout(() => { if (el.isConnected && el.classList.contains('armed')) { el.classList.remove('armed'); el.textContent = el.dataset.label; } }, 4000);
  return true;
}

/* ---------- events ---------- */
const arena = () => Store.state.arena || defaultArena();
const actions = {
  'pick': el => {
    if (el.dataset.mode === 'live' || S().requirePin === false) { signIn(el.dataset.id); return; }
    ui.pinFor = el.dataset.id; ui.pin = ''; render();
  },
  'pin-key': el => pinKey(el.dataset.k),
  'pin-cancel': () => { ui.pinFor = null; ui.pin = ''; render(); },
  'answer': el => answer(+el.dataset.i),
  'answer-skip': () => answer(''),
  'q-back': () => { ui.qIndex = Math.max(0, ui.qIndex - 1); render(); },
  'logout': () => { local.set('me', null); ui.draft = {}; ui.qIndex = 0; render(); },

  'tab': el => { ui.adminTab = el.dataset.tab; render(); window.scrollTo(0, 0); },
  'admin-logout': () => { local.set('admin', null); render(); },
  'toggle-pins': () => { ui.showPins = !ui.showPins; render(); },
  'blader-new': () => openModal({ type: 'blader', id: null, draft: { name: '', exp: 'Beginner', pin: newPin(), img: '', type: '', stats: null } }),
  'blader-edit': el => { const b = Store.state.bladers[el.dataset.id]; openModal({ type: 'blader', id: b.id, draft: { name: b.name, exp: b.exp, pin: b.pin, img: b.img || '', type: b.type || '', stats: b.stats ? { ...b.stats } : null } }); },
  'img-clear': () => { readBladerForm(); ui.modal.draft.img = ''; drawModal(); },
  'blader-save': async () => {
    readBladerForm(); const d = ui.modal.draft;
    if (!d.name.trim()) { toast('Give the Blader a name.', 'bad'); return; }
    if (!/^\d{4}$/.test(d.pin)) { toast('The PIN must be exactly 4 digits.', 'bad'); return; }
    const clash = bladers().find(b => b.pin === d.pin && b.id !== ui.modal.id);
    if (clash) { toast(`${clash.name} already uses that PIN.`, 'bad'); return; }
    if (!ui.modal.id) { const b = await addBlader(d.name, d.exp, d.pin); if (d.img) await Store.set('blader:' + b.id, { ...b, img: d.img }); closeModal(); toast(`Added ${d.name} as ${b.id}`); return; }
    const b = Store.state.bladers[ui.modal.id];
    let type = d.type, stats = d.stats;
    if (stats && !type) { type = 'bal'; for (const s of STATS) if (stats[s.k] > stats[type]) type = s.k; }
    if (!stats && b.done) stats = b.stats;
    await Store.set('blader:' + b.id, { ...b, name: d.name.trim(), exp: d.exp, pin: d.pin, img: d.img, stats, type: stats ? (type || b.type) : '', typeLocked: !!d.type });
    closeModal(); toast('Saved');
  },
  'blader-reset': async () => { const b = Store.state.bladers[ui.modal.id]; await Store.set('blader:' + b.id, { ...b, answers: {}, stats: null, type: '', topType: '', typeLocked: false, arch: '', perkUsed: null, done: false }); closeModal(); toast(`${b.name} can retake the assessment`); },
  'blader-del': async () => {
    const id = ui.modal.id, name = Store.state.bladers[id].name;
    const ts = teams(); if (ts.some(t => t.members.includes(id))) await Store.set('teams', ts.map(t => ({ ...t, members: t.members.filter(m => m !== id) })));
    await Store.del('blader:' + id); closeModal(); toast(`Deleted ${name}`);
  },
  'import-open': () => openModal({ type: 'import' }),
  'import-run': runImport,
  'export-csv': exportCSV,
  'invite-copy': el => { const b = Store.state.bladers[el.dataset.id]; copyText(`Hi ${b.name}! Do your Blader profile before the party: ${inviteLink(b)}`, `Invite for ${b.name} copied`); },
  'invite-all': () => copyText(bladers().map(b => `${b.name}: ${inviteLink(b)}`).join('\n'), 'All invite links copied'),

  'q-new': () => openModal({ type: 'q', index: null, draft: { text: '', options: STATS.map(s => ({ text: '', fx: { [s.k]: 3 } })) } }),
  'q-edit': el => { const i = +el.dataset.i, q = questions()[i]; openModal({ type: 'q', index: i, draft: JSON.parse(JSON.stringify(q)) }); },
  'opt-add': () => { readQForm(); ui.modal.draft.options.push({ text: '', fx: {} }); drawModal(); },
  'opt-del': el => { readQForm(); ui.modal.draft.options.splice(+el.dataset.i, 1); drawModal(); },
  'q-save': async () => {
    readQForm(); const d = ui.modal.draft;
    if (!d.text.trim()) { toast('Write the question first.', 'bad'); return; }
    if (d.options.some(o => !o.text.trim())) { toast('Every answer needs text.', 'bad'); return; }
    const qs = questions().slice();
    if (ui.modal.index == null) qs.push({ id: uid(), ...d }); else qs[ui.modal.index] = d;
    await Store.set('questions', qs); closeModal(); toast('Question saved');
  },
  'q-move': async el => { const i = +el.dataset.i, j = i + +el.dataset.d, qs = questions().slice(); [qs[i], qs[j]] = [qs[j], qs[i]]; await Store.set('questions', qs); },
  'q-del': async el => { const qs = questions().slice(); qs.splice(+el.dataset.i, 1); await Store.set('questions', qs); toast('Question deleted'); },
  'cq-new': () => openModal({ type: 'cq', index: null, draft: { text: '', options: [{ text: '', look: '' }, { text: '', look: '' }, { text: '', look: '' }] } }),
  'cq-edit': el => { const i = +el.dataset.i; openModal({ type: 'cq', index: i, draft: JSON.parse(JSON.stringify(charQs()[i])) }); },
  'cqopt-add': () => { readCQForm(); (ui.modal.draft.options = ui.modal.draft.options || []).push({ text: '', look: '' }); drawModal(); },
  'cqopt-del': el => { readCQForm(); ui.modal.draft.options.splice(+el.dataset.i, 1); drawModal(); },
  'cq-save': async () => {
    readCQForm(); const d = ui.modal.draft;
    if (!d.text.trim()) { toast('Write the question first.', 'bad'); return; }
    let item;
    if (d.type === 'text') {
      item = { id: d.id || 'c' + uid(), text: d.text.trim(), slot: d.slot, type: 'text', placeholder: d.placeholder.trim(), look: d.look.includes('{answer}') ? d.look.trim() : (d.look.trim() + ' {answer}').trim(), options: [] };
    } else {
      if (!d.options.length || d.options.some(o => !o.text.trim())) { toast('Every answer needs text.', 'bad'); return; }
      item = { id: d.id || 'c' + uid(), text: d.text.trim(), slot: d.slot, options: d.options.map(o => ({ text: o.text.trim(), look: o.look.trim() })) };
    }
    const cs = charQs().slice();
    if (ui.modal.index == null) cs.push(item); else cs[ui.modal.index] = item;
    await Store.set('charq', cs); closeModal(); toast('Character question saved');
  },
  'cq-move': async el => { const i = +el.dataset.i, j = i + +el.dataset.d, cs = charQs().slice(); [cs[i], cs[j]] = [cs[j], cs[i]]; await Store.set('charq', cs); },
  'cq-del': async el => { const cs = charQs().slice(); cs.splice(+el.dataset.i, 1); await Store.set('charq', cs); toast('Question deleted'); },
  'cq-restore': async () => { await Store.set('charq', defaultCharQ()); toast('Default character questions restored'); },
  'brief-copy': el => { const b = Store.state.bladers[el.dataset.id]; copyText(briefOf(b), `${b.name}'s character description copied`); },
  'q-restore': async () => { await Store.set('questions', defaultQuestions()); toast('Default questions restored'); },

  'teams-gen': generateTeams,
  'types-reapply': reapplyTypes,

  'live-answer': async el => {
    const b = me(), l = live(), q = curQ();
    if (!b || !q || l.status !== 'question' || answerOf(q.id, b.id) || timeLeft() <= 0) return;
    await Store.set(`ans:${q.id}:${b.id}`, { o: +el.dataset.i, ms: Date.now() - seenAt(l.stamp) });
  },
  'live-lobby': async () => { await Store.set('live', { status: 'lobby', qIndex: 0, stamp: '' }); await Store.set('arena', { ...arena(), screen: 'live' }); toast('Quiz lobby is on the TV'); },
  'live-start': async el => { await Store.set('live', { status: 'question', qIndex: +el.dataset.i, stamp: uid() }); if (arena().screen !== 'live') await Store.set('arena', { ...arena(), screen: 'live' }); },
  'live-reveal': () => Store.set('live', { ...live(), status: 'reveal' }),
  'live-board': () => Store.set('live', { ...live(), status: 'board' }),
  'live-end': () => Store.set('live', { ...live(), status: 'end' }),
  'live-close': async () => { await Store.set('live', { status: 'idle', qIndex: 0, stamp: '' }); await Store.set('arena', { ...arena(), screen: 'lobby' }); },
  'live-reset': async () => { for (const k of Object.keys(Store.state.answers)) await Store.del('ans:' + k); if (live().status !== 'idle') await Store.set('live', { status: 'lobby', qIndex: 0, stamp: '' }); toast('Quiz scores cleared'); },
  'copy-join': () => copyText(linkTo('live'), 'Join link copied'),
  'lq-new': () => openModal({ type: 'lq', index: null, draft: { text: '', options: ['', '', '', ''], correct: 0, seconds: 20 } }),
  'lq-edit': el => { const i = +el.dataset.i; openModal({ type: 'lq', index: i, draft: JSON.parse(JSON.stringify(liveQs()[i])) }); },
  'lqopt-add': () => { readLQForm(); ui.modal.draft.options.push(''); drawModal(); },
  'lqopt-del': el => { readLQForm(); const d = ui.modal.draft, i = +el.dataset.i; d.options.splice(i, 1); if (d.correct === i) d.correct = 0; else if (d.correct > i) d.correct--; drawModal(); },
  'lq-save': async () => {
    readLQForm(); const d = ui.modal.draft;
    if (!d.text.trim()) { toast('Write the question first.', 'bad'); return; }
    if (d.options.some(o => !o.trim())) { toast('Every answer needs text.', 'bad'); return; }
    const qs = liveQs().slice(), item = { id: d.id || uid(), text: d.text.trim(), options: d.options.map(o => o.trim()), correct: d.correct, seconds: d.seconds, checkMe: false };
    if (ui.modal.index == null) qs.push(item); else qs[ui.modal.index] = item;
    await Store.set('liveq', qs); closeModal(); toast('Quiz question saved');
  },
  'lq-move': async el => { const i = +el.dataset.i, j = i + +el.dataset.d, qs = liveQs().slice(); [qs[i], qs[j]] = [qs[j], qs[i]]; await Store.set('liveq', qs); },
  'lq-del': async el => { const qs = liveQs().slice(); qs.splice(+el.dataset.i, 1); await Store.set('liveq', qs); toast('Question deleted'); },
  'lq-restore': async () => { await Store.set('liveq', defaultLiveQ()); toast('Default quiz questions restored'); },
  'team-add': async () => { const ts = teams(); await Store.set('teams', ts.concat({ id: uid(), name: 'Team ' + pad(ts.length + 1), members: [] })); },
  'team-del': async el => { await Store.set('teams', teams().filter(t => t.id !== el.dataset.id)); },

  'arena-screen': el => Store.set('arena', { ...arena(), screen: el.dataset.s }),
  'reveal-next': () => Store.set('arena', { ...arena(), screen: 'teams', revealed: Math.min(teams().length, (arena().revealed || 0) + 1) }),
  'reveal-all': () => Store.set('arena', { ...arena(), screen: 'teams', revealed: teams().length }),
  'reveal-reset': () => Store.set('arena', { ...arena(), revealed: 0 }),
  'battle-show': () => { Store.set('arena', { ...arena(), screen: 'battle', battle: { label: $('#f-blabel').value, a: $('#f-ba').value, b: $('#f-bb').value, note: $('#f-bnote').value } }); toast('Battle is on the TV'); },
  'message-show': () => { Store.set('arena', { ...arena(), screen: 'message', message: { big: $('#f-mbig').value, small: $('#f-msmall').value } }); toast('Message is on the TV'); },
  'm-score': el => scorePoint(el.dataset.side, el.dataset.kind),
  'm-undo': undoPoint,
  'm-next': startNext,
  'm-target': el => setTarget(+el.dataset.t),
  'm-add': async () => {
    const a = $('#f-ma').value, b = $('#f-mb').value;
    if (!a || !b || a === b) { toast('Pick two different teams.', 'bad'); return; }
    const m = match(); await saveMatch({ ...m, queue: (m.queue || []).concat({ id: uid(), ta: a, tb: b, round: '', target: m.target }) }); toast(`${tm(a).name} vs ${tm(b).name} queued`);
  },
  'm-del': async el => { const m = match(), q = (m.queue || []).slice(); q.splice(+el.dataset.i, 1); await saveMatch({ ...m, queue: q }); },
  'm-up': async el => { const m = match(), q = (m.queue || []).slice(), i = +el.dataset.i; [q[i - 1], q[i]] = [q[i], q[i - 1]]; await saveMatch({ ...m, queue: q }); },
  'ch-edit': el => { const i = +el.dataset.i; openModal({ type: 'ch', index: i, draft: { ...challenges()[i] } }); },
  'ch-save': async () => { const cs = challenges().slice(), i = ui.modal.index; cs[i] = { ...cs[i], title: $('#f-cht').value.trim() || cs[i].title, box: $('#f-chb').value, how: $('#f-chh').value.trim() }; await Store.set('challenges', cs); closeModal(); toast('Challenge saved'); },
  'ch-restore': async () => { await Store.set('challenges', defaultChallenges()); toast('Default challenges restored'); },
  'team-wild': async el => { const id = el.dataset.id; await Store.set('teams', teams().map(t => ({ ...t, wildcard: t.id === id ? !t.wildcard : false }))); },
  'w-challenge': async () => {
    const w = wildTeam(), id = $('#f-wvs').value; if (!w || !id) { toast('Choose a team to challenge.', 'bad'); return; }
    const m = match(); await saveMatch({ ...m, queue: [{ id: uid(), ta: w.id, tb: id, round: '', label: 'Wildcard challenge', target: 7 }].concat(m.queue || []) });
    toast(`${w.name} challenge ${tm(id).name}: queued next`);
  },
  'w-ban': async el => { const id = el.dataset.id, part = $('#f-ban-' + id).value.trim(); if (!part) { toast('Type the part to ban.', 'bad'); return; } await Store.set('bans', bans().concat({ id: uid(), blader: id, part, at: Date.now() })); toast(`${bl(id).name} can't use ${part} today`); },
  'w-ban-any': async () => { const id = $('#f-ban-any').value, part = $('#f-ban-anyp').value.trim(); if (!id || !part) { toast('Choose a Blader and type the part.', 'bad'); return; } await Store.set('bans', bans().concat({ id: uid(), blader: id, part, at: Date.now() })); },
  'w-unban': async el => Store.set('bans', bans().filter(b => b.id !== el.dataset.id)),
  'w-play': el => playChaos(el.dataset.k),
  'w-unuse': async el => { const c = chaos(), k = el.dataset.k; await Store.set('chaos', { ...c, used: { ...c.used, [k]: usesOf(c, k).slice(0, -1) } }); },
  'bet-win': el => { const mid = el.dataset.mid; if (!local.get('punter') || myBet(mid, local.get('punter'))) return; local.set('betdraft:' + mid, JSON.stringify({ ...betDraft(mid), win: el.dataset.w })); render(); },
  'bet-side': el => { const mid = el.dataset.mid; if (!local.get('punter') || myBet(mid, local.get('punter'))) return; local.set('betdraft:' + mid, JSON.stringify({ ...betDraft(mid), side: el.dataset.v })); render(); },
  'bet-lock': async el => { const pid = local.get('punter'), mid = el.dataset.mid, cur = match().cur, d = betDraft(mid); if (!pid || !d.win) return;
    if (!betsOpenFor(mid)) { toast('Bets are closed for this match.', 'bad'); return; }
    if (myBet(mid, pid)) { toast('Already locked in.', 'bad'); return; }
    const x = mid === (cur || {}).id ? cur : (match().queue || []).find(q => q.id === mid);
    if (!x) { toast('That match is no longer open.', 'bad'); return; }
    if (playsIn(Store.state.punters[pid], x)) { toast("You can't bet on your own team's match.", 'bad'); return; }
    if (betsBy(pid).length >= betCap()) { toast(`You've used all ${betCap()} bets.`, 'bad'); return; }
    await Store.set(`bet:${mid}:${pid}`, { win: d.win, side: d.side || '', sq: sideQ(mid).k, locked: Date.now(), at: Date.now() });
    local.set('betdraft:' + mid, null); toast('Bet locked in'); },
  'm-close-bets': async () => { const m = match(), cur = m.cur; if (!cur) return; await saveMatch({ ...m, cur: { ...cur, betsClosed: true } }); if (arena().screen === 'bets') await Store.set('arena', { ...arena(), screen: 'match' }); toast('Bets closed'); },
  'm-open-bets': async () => { const m = match(), cur = m.cur; if (!cur || (cur.log || []).length) return; await saveMatch({ ...m, cur: { ...cur, betsClosed: false } }); toast('Bets reopened'); },
  'punter-out': () => { local.set('punter', null); render(); },
  'punter-del': async el => { const id = el.dataset.id; for (const k of Object.keys(Store.state.bets)) if (k.endsWith(':' + id)) await Store.del('bet:' + k); await Store.del('punter:' + id); },
  'copy-bet': () => copyText(linkTo('bet'), 'Betting link copied'),
  't-round': makeRound,
  't-final': makeFinal,
  't-rounds': el => Store.set('tourney', { ...tourney(), rounds: +el.dataset.n }),
  't-reset': async () => { await saveMatch(defaultMatch()); await Store.set('tourney', defaultTourney()); toast('Tournament reset'); },
  'm-resh-open': async () => { const m = match(), cur = m.cur; if (!cur) return; await saveMatch({ ...m, cur: { ...cur, resh: { open: true, len: (cur.log || []).length } } }); },
  'm-resh-skip': async () => { const m = match(), cur = m.cur; if (!cur) return; await saveMatch({ ...m, cur: { ...cur, resh: { open: false, len: (cur.log || []).length } } }); },
  'm-resh-lock': async () => { const m = match(), cur = m.cur; if (!cur) return; await saveMatch({ ...m, cur: { ...cur, resh: { open: false, len: (cur.log || []).length, at: Date.now() }, reshuffles: (cur.reshuffles || 0) + 1 } }); toast('New order is on the TV'); },
  'm-ord-up': async el => { const m = match(), cur = m.cur, k = el.dataset.side, i = +el.dataset.i; if (!cur || !reshuffleOpen(cur) || !cycleDone(cur, k) || i < 1) return;
    const ord = ordOf(cur, k).slice(); [ord[i - 1], ord[i]] = [ord[i], ord[i - 1]]; await saveMatch({ ...m, cur: { ...cur, [k === 'a' ? 'ordA' : 'ordB']: ord } }); },
  'perk-use': async el => { const b = bl(el.dataset.id), pk = perkOf(b); if (!b || !pk || b.perkUsed) return; await Store.set('blader:' + b.id, { ...b, perkUsed: { at: Date.now(), match: (match().cur || {}).id || '' } }); toast(`${b.name} played ${pk.name}`); },
  'perk-reset': async el => { const b = bl(el.dataset.id); if (!b) return; await Store.set('blader:' + b.id, { ...b, perkUsed: null }); toast(`${b.name}'s perk is ready again`); },
  'm-bonus': async el => { const m = match(), cur = m.cur; if (!cur) return; const k = el.dataset.side, adj = { ...(cur.adj || {}) }; adj[k] = Math.max(0, (adj[k] || 0) + Number(el.dataset.n));
    const next = { ...cur, adj }; next.winner = winnerOf(next); next.wonAt = next.winner ? (cur.winner === next.winner ? cur.wonAt : Date.now()) : 0;
    let history = (m.history || []).filter(h => h.id !== cur.id); if (next.winner) history = [resultOf(next)].concat(history).slice(0, 80);
    await saveMatch({ ...m, cur: next, history }); },
  'mem-up': async el => { const id = el.dataset.id; await Store.set('teams', teams().map(t => { const i = t.members.indexOf(id); if (i < 1) return t; const mm = t.members.slice(); [mm[i - 1], mm[i]] = [mm[i], mm[i - 1]]; return { ...t, members: mm }; })); },
  'toggle-ctl': () => { local.set('hideCtl', local.get('hideCtl') === '1' ? null : '1'); render(); },
  'fullscreen': () => { try { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {}); } catch {} },

  'backup': () => download('Baeblade_Backup_' + new Date().toISOString().slice(0, 10) + '.json', JSON.stringify({ app: 'baeblade-academy', savedAt: new Date().toISOString(), settings: S(), questions: questions(), charq: charQs(), liveq: liveQs(), match: match(), tourney: tourney(), challenges: challenges(), bans: bans(), chaos: chaos(), punters: punters(), bets: Store.state.bets, teams: teams(), arena: arena(), bladers: bladers() }, null, 2), 'application/json'),
  'wipe': async () => { for (const b of bladers()) await Store.del('blader:' + b.id); for (const k of Object.keys(Store.state.answers)) await Store.del('ans:' + k); for (const k of Object.keys(Store.state.joins)) await Store.del('join:' + k); await Store.set('teams', []); await Store.set('arena', defaultArena()); await Store.set('match', defaultMatch()); await Store.set('tourney', defaultTourney()); await Store.set('bans', []); await Store.set('chaos', defaultChaos()); toast('Roster and teams cleared'); },

  'modal-close': () => closeModal(),
  'modal-bg': (el, e) => { if (e.target === el) closeModal(); },
};

document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  if (el.dataset.act === 'modal-bg' && e.target !== el) return;
  if (el.disabled) return;
  if (needsConfirm(el)) return;
  const fn = actions[el.dataset.act]; if (fn) { e.preventDefault(); fn(el, e); }
});

document.addEventListener('input', e => {
  if (e.target.id === 'pick-search') {
    ui.pickQuery = e.target.value;
    const pos = e.target.selectionStart; render();
    const s = $('#pick-search'); if (s) { s.focus(); s.setSelectionRange(pos, pos); }
  }
});

document.addEventListener('change', async e => {
  const el = e.target, k = el.dataset.change; if (!k) return;
  if (k === 'move') {
    const id = el.dataset.id, to = el.value;
    await Store.set('teams', teams().map(t => ({ ...t, members: t.id === to ? t.members.filter(m => m !== id).concat(id) : t.members.filter(m => m !== id) })));
  } else if (k === 'team-name') {
    await Store.set('teams', teams().map(t => t.id === el.dataset.id ? { ...t, name: el.value.trim() || t.name } : t));
  } else if (k === 'cqtype') {
    readCQForm(); ui.modal.draft.type = el.value === 'text' ? 'text' : ''; if (ui.modal.draft.type === 'text') { ui.modal.draft.look = ui.modal.draft.look || '{answer}'; ui.modal.draft.placeholder = ui.modal.draft.placeholder || ''; } else ui.modal.draft.options = ui.modal.draft.options && ui.modal.draft.options.length ? ui.modal.draft.options : [{ text: '', look: '' }, { text: '', look: '' }]; drawModal();
  } else if (k === 'ch-winner') {
    const cs = challenges().slice(); cs[+el.dataset.i] = { ...cs[+el.dataset.i], winner: el.value }; await Store.set('challenges', cs);
  } else if (k === 'typecap') {
    const v = el.value.trim(); await Store.set('settings', { ...S(), typeCaps: { ...(S().typeCaps || {}), [el.dataset.k]: v === '' ? '' : Math.max(0, parseInt(v, 10) || 0) } });
  } else if (k === 'arena-scr') {
    await Store.set('arena', { ...arena(), screen: el.value });
  } else if (k === 'teamsize') {
    await Store.set('settings', { ...S(), teamSize: Math.max(2, Math.min(8, +el.value || 3)) });
  } else if (k === 'showteams') {
    await Store.set('settings', { ...S(), showTeams: el.checked });
  } else if (k === 'img') {
    const f = el.files[0]; if (!f) return;
    try { readBladerForm(); ui.modal.draft.img = await resizeImage(f); drawModal(); } catch (err) { toast(err.message, 'bad'); }
  } else if (k === 'myphoto') {
    const f = el.files[0], b = me(); if (!f || !b) return;
    try { const img = await resizeImage(f); await Store.set('blader:' + b.id, { ...Store.state.bladers[b.id], img }); toast('Photo saved'); } catch (err) { toast(err.message, 'bad'); }
    el.value = '';
  } else if (k === 'csvfile') {
    const f = el.files[0]; if (f) $('#f-csv').value = await f.text();
  } else if (k === 'restore') {
    const f = el.files[0]; if (f) await restoreBackup(f); el.value = '';
  }
});

document.addEventListener('submit', async e => {
  const f = e.target.dataset.form; if (!f) return;
  e.preventDefault();
  if (f === 'admin-login') {
    const v = $('#f-adminpin').value.trim();
    if (v === S().adminPin) { local.set('admin', v); render(); } else { toast('Wrong admin PIN.', 'bad'); $('#f-adminpin').value = ''; }
  } else if (f === 'text-answer') {
    const v = clean($('#f-typed').value); document.activeElement.blur(); await answer(v);
  } else if (f === 'punter') {
    const name = clean($('#f-punter').value).slice(0, 24); if (!name) return;
    // one betting identity per person: the same name picks up the existing one
    const same = punters().find(x => x.name.toLowerCase() === name.toLowerCase());
    const meB = me(), named = bladers().find(b => b.name.toLowerCase() === name.toLowerCase()), blader = (meB && meB.done ? meB : named || {}).id || '';
    let id = same && same.id;
    if (same) { if (blader && !same.blader) await Store.set('punter:' + id, { ...same, blader }); toast(`Welcome back, ${same.name}`); }
    else { id = 'P' + uid(); await Store.set('punter:' + id, { id, name, blader, at: new Date().toISOString() }); }
    local.set('punter', id); document.activeElement.blur(); render();
  } else if (f === 'prizes') {
    const list = [0, 1].map(i => $('#f-pz-n' + i).value.trim()).filter(Boolean);
    const cap = Math.max(1, Math.min(20, parseInt($('#f-betcap').value, 10) || 5));
    await Store.set('settings', { ...S(), podium: list, betCap: cap }); document.activeElement.blur(); toast('Saved');
  } else if (f === 'selfjoin') {
    const name = $('#f-selfname').value.trim(); if (!name) return;
    const dup = bladers().find(b => b.name.toLowerCase() === name.toLowerCase());
    if (dup) { toast(`${dup.name} is already on the list. Tap the name above.`, 'bad'); return; }
    const b = await addBlader(name, 'Beginner');
    document.activeElement.blur(); signIn(b.id); toast(`Welcome, ${b.name}. You're ${b.id}.`);
  } else if (f === 'settings') {
    const pin = $('#f-apin').value.trim();
    if (pin.length < 4) { toast('Use at least 4 characters for the admin PIN.', 'bad'); return; }
    await Store.set('settings', { ...S(), eventName: $('#f-ename').value.trim() || 'Baeblade Academy', tagline: $('#f-tag').value.trim(), adminPin: pin, siteUrl: $('#f-site').value.trim(), requirePin: $('#f-reqpin').checked, selfJoin: $('#f-selfjoin').checked });
    local.set('admin', pin); document.activeElement.blur(); render(); toast('Settings saved');
  }
});

document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && ui.modal) closeModal();
  if (route() === 'play' && ui.pinFor && !e.target.closest('input,textarea')) {
    if (/^\d$/.test(e.key)) pinKey(e.key); else if (e.key === 'Backspace') pinKey('back');
  }
});

/* ---------- new-version check: pages left open keep running old code, so look for a newer deploy ---------- */
const MY_V = (String((document.currentScript || {}).src || '').match(/[?&]v=(\d+)/) || [])[1];
async function checkVersion() {
  if (!MY_V || location.protocol === 'file:') return;
  try {
    const html = await (await fetch('./?_=' + Date.now(), { cache: 'no-store' })).text();
    const v = (html.match(/app\.js\?v=(\d+)/) || [])[1];
    if (!v || v === MY_V) return;
    if (route() === 'arena') { location.reload(); return; }   // the TV just updates itself
    if (!$('#upd')) document.body.insertAdjacentHTML('beforeend', `<div id="upd" class="upd" role="status"><span>A newer version of the site is ready.</span><button class="btn small primary" onclick="location.reload()">Reload</button></div>`);
  } catch {}
}
setInterval(checkVersion, 90000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkVersion(); });
setTimeout(checkVersion, 5000);

/* ---------- start ---------- */
Store.init().then(() => {
  const b = me(); if (b) ui.draft = JSON.parse(local.get('draft:' + b.id) || '{}');
  render();
}).catch(e => { $('#app').innerHTML = `<p class="boot">Couldn't start: ${esc(e.message)}</p>`; });
})();
