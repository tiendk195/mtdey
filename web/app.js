'use strict';

/* ================= CONFIGURATION ================= */
const CFG = {
  perPage: 24,
  heroCount: 5,
  heroRotate: 8000,
  providers: [
    { id: 'kk', base: 'https://phimapi.com' },        // primary provider
    { id: 'ng', base: 'https://phim.nguonc.com' }     // fallback provider
  ],
  playTimeout: 12000,
  speeds: [0.5, 0.75, 1, 1.25, 1.5, 2],
  skipIntroSec: 85,
  nextCountdown: 10
};

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

/* ================= UTILITIES ================= */
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const deaccent = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
const stripHtml = (s) => String(s || '').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').replace(/\n{3,}/g, '\n\n').trim();
const qs = (o) => Object.keys(o).filter(k => o[k] !== '' && o[k] != null).map(k => k + '=' + encodeURIComponent(o[k])).join('&');
const initial = (n) => (String(n || '?').trim()[0] || '?').toUpperCase();
const CDN = 'https://phimimg.com';
const RO_PROXY = 'https://minhtiendey-proxy.onrender.com';
const RO_BASES = ['/ro', RO_PROXY]; // static rewrite first (fast), proxy service second (survives domain moves)
let roBaseGood = '/ro';
async function jgetRO(path) {
  let lastErr;
  for (const b of [...new Set([roBaseGood, ...RO_BASES])]) {
    try { const j = await jget(b + path); roBaseGood = b; return j; } catch (e) { lastErr = e; }
  }
  throw lastErr;
}
async function fetchTextRO(path) {
  let lastErr;
  for (const b of [...new Set([roBaseGood, ...RO_BASES])]) {
    try { const t = await fetchText(b + path); roBaseGood = b; return t; } catch (e) { lastErr = e; }
  }
  throw lastErr;
}
const RO_EMBED = 'https://api.clubc.org/embed/';
const img = (u) => {
  if (!u) return '';
  u = String(u).trim();
  if (/^https?:\/\//i.test(u)) return u;
  return CDN + (u.startsWith('/') ? u : '/' + u);
};

function setHash(h) { if (location.hash !== h) location.hash = h; }

async function jget(url, opt) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 14000);
  try {
    const r = await fetch(url, Object.assign({ signal: ctl.signal, headers: { 'Accept': 'application/json' } }, opt || {}));
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const j = await r.json();
    if (j && (j.status === false || j.status === 'error')) throw new Error(j.msg || 'api error');
    return j;
  } finally { clearTimeout(t); }
}

async function fetchText(url) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 14000);
  try {
    const r = await fetch(url, { signal: ctl.signal });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return await r.text();
  } finally { clearTimeout(t); }
}

/* ================= DATA NORMALIZATION ================= */
function normKK(it) {
  return {
    slug: it.slug,
    name: it.name,
    origin: it.origin_name || '',
    poster: img(it.poster_url || it.thumb_url),
    thumb: img(it.thumb_url || it.poster_url),
    year: it.year || '',
    quality: it.quality || '',
    lang: it.lang || '',
    epCur: it.episode_current || '',
    epTotal: it.episode_total || '',
    type: it.type || '',
    cinema: !!it.chieurap,
    cats: (it.category || []).map(c => ({ name: c.name, slug: c.slug })),
    countries: (it.country || []).map(c => ({ name: c.name, slug: c.slug })),
    modified: (it.modified && it.modified.time) || '',
    rating: (it.tmdb && it.tmdb.vote_average) || (it.imdb && it.imdb.vote_average) || 0
  };
}

function normNG(it) {
  return {
    slug: it.slug,
    name: it.name,
    origin: it.original_name || '',
    poster: img(it.poster_url || it.thumb_url),
    thumb: img(it.thumb_url || it.poster_url),
    year: it.year || '',
    quality: it.quality || '',
    lang: it.language || '',
    epCur: it.current_episode || '',
    epTotal: it.total_episodes || '',
    type: '',
    cinema: /chiếu rạp|chieu-rap/i.test(it.category ? JSON.stringify(it.category) : ''),
    cats: (Array.isArray(it.category) ? it.category : []).map(c => ({ name: c.name || c.group?.name || '', slug: c.slug || '' })),
    countries: [],
    modified: it.modified || '',
    rating: (it.tmdb && it.tmdb.vote_average) || (it.imdb && it.imdb.vote_average) || 0
  };
}

function normRO(it) {
  return {
    slug: 'ro:' + it.slug,
    name: it.name,
    origin: it.origin_name || '',
    poster: it.poster || it.thumbnail || '',
    thumb: it.thumbnail || it.poster || '',
    year: it.publish_year || '',
    quality: it.quality || '',
    lang: it.language || '',
    epCur: it.episode_current || '',
    epTotal: it.episode_total || '',
    type: '',
    cinema: false,
    cats: (it.categories || []).map(c => ({ name: c.name, slug: c.slug })),
    countries: (it.regions || []).map(c => ({ name: c.name, slug: c.slug })),
    modified: it.updatedAt || '',
    rating: Number(it.rating_star || it.imdb_rating || 0)
  };
}

function normDetailKK(j) {
  const m = j.movie || {};
  const base = normKK(m);
  return {
    ...base,
    content: stripHtml(m.content || ''),
    actors: (m.actor || []).filter(Boolean),
    directors: (m.director || []).filter(Boolean),
    time: m.time || '',
    status: m.status || '',
    trailer: m.trailer_url || '',
    episodes: (j.episodes || []).map(s => ({
      name: s.server_name || 'Nguồn',
      data: (s.server_data || []).map(e => ({
        name: e.name || '',
        m3u8: e.link_m3u8 || '',
        embed: e.link_embed || ''
      }))
    })).filter(s => s.data.length)
  };
}

function normDetailNG(j) {
  const m = j.movie || {};
  const base = normNG(m);
  const eps = (m.episodes || []).map(s => ({
    name: s.server_name || 'Nguồn',
    data: (s.items || []).map(e => ({ name: e.name || '', m3u8: e.m3u8 || '', embed: e.embed || '' }))
  })).filter(s => s.data.length);
  return {
    ...base,
    content: stripHtml(m.description || ''),
    actors: (m.casts || []).map(x => (x && x.name) || x).filter(Boolean),
    directors: (m.director || []).filter(Boolean),
    time: m.time || '',
    status: m.current_episode || '',
    trailer: '',
    episodes: eps
  };
}

function normDetailRO(movie, eps) {
  const base = normRO(movie);
  const groups = [];
  (eps || []).forEach(e => {
    const name = e.server || 'Nguồn';
    const g = groups.find(x => x.name === name);
    if (g) g.data.push(e); else groups.push({ name, data: [e] });
  });
  return {
    ...base,
    content: stripHtml(movie.description || ''),
    actors: (movie.actors || []).map(x => (x && x.name) || x).filter(Boolean),
    directors: (movie.directors || []).map(x => (x && x.name) || x).filter(Boolean),
    time: movie.episode_time ? movie.episode_time + "'" : '',
    status: movie.episode_current || '',
    trailer: movie.trailer_url || '',
    type: movie.type === 'series' ? 'series' : 'single',
    episodes: groups.map(g => ({
      name: g.name,
      data: g.data.map(e => ({ name: e.name || '', embed: RO_EMBED + e.id, clubcId: e.id }))
    }))
  };
}

/* ================= API LAYER (automatic provider failover) ================= */
const API = {
  async list({ type = 'phim-chieu-rap', page = 1, country = '', category = '', year = '', sort = 'new' } = {}) {
    try {
      const b = CFG.providers[0].base;
      const [sf, st] = ({ 'year-desc': ['year', 'desc'], 'year-asc': ['year', 'asc'] })[sort] || ['modified.time', 'desc'];
      const url = `${b}/v1/api/danh-sach/${type}?${qs({ page, country, category, year, sort_field: sf, sort_type: st })}`;
      const j = await jget(url);
      const d = j.data || {};
      if (!d.items) throw new Error('empty');
      return { items: d.items.map(normKK), pagination: d.params?.pagination || {} };
    } catch (e) { /* fall through to the backup provider */ }

    // The backup provider has no country/category/year filters and no dedicated
    // cinema list. Serve the closest list it has and flag the result so the
    // catalog can tell the user the filters were not applied.
    const b = CFG.providers[1].base;
    let data = null, generic = false;
    try {
      data = await jget(`${b}/api/films/danh-sach/${type}?page=${page}`);
    } catch (e2) {
      data = await jget(`${b}/api/films/phim-moi-cap-nhat?page=${page}`);
      generic = true;
    }
    return {
      items: (data.items || []).map(normNG),
      pagination: { totalItems: data.paginate?.total_items || 0, totalPages: data.paginate?.total_page || 1, currentPage: page },
      degraded: generic || !!(country || category || year)
    };
  },

  async search(q, page = 1) {
    try {
      const b = CFG.providers[0].base;
      const j = await jget(`${b}/v1/api/tim-kiem?${qs({ keyword: q, page })}`);
      const d = j.data || {};
      if (!d.items) throw new Error('empty');
      return { items: d.items.map(normKK), pagination: d.params?.pagination || {} };
    } catch (e) { /* fall through to the backup provider */ }
    const j = await jget(`${CFG.providers[1].base}/api/films/search?keyword=${encodeURIComponent(q)}`);
    return { items: (j.items || []).map(normNG), pagination: { totalPages: 1, currentPage: 1 } };
  },

  async detail(slug) {
    try {
      const j = await jget(`${CFG.providers[0].base}/phim/${encodeURIComponent(slug)}`);
      if (j.movie) return normDetailKK(j);
    } catch (e) { /* fall through to the backup provider */ }
    const j = await jget(`${CFG.providers[1].base}/api/film/${encodeURIComponent(slug)}`);
    return normDetailNG(j);
  },

  async taxa(kind) { // kind: 'the-loai' (genres) | 'quoc-gia' (countries)
    const j = await jget(`${CFG.providers[0].base}/v1/api/${kind}`);
    const items = ((j.data && j.data.items) || []).map(x => ({ name: x.name, slug: x.slug }));
    if (!items.length) throw new Error('empty');
    return items;
  }
};

/* ================= ROPHIM (relay-friendly source) ================= */
// Pull the first JSON object starting at `start` out of a string.
function jsonAt(s, start) {
  if (s[start] !== '{') return null;
  let depth = 0, instr = false, esc = false;
  for (let j = start; j < s.length; j++) {
    const c = s[j];
    if (instr) {
      if (esc) esc = false;
      else if (c === '\\') esc = true;
      else if (c === '"') instr = false;
    } else if (c === '"') instr = true;
    else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) {
      try { return JSON.parse(s.slice(start, j + 1)); } catch (e) { return null; }
    }
  }
  return null;
}

// The movie page is a Next.js RSC document: the flight payload is pushed as
// escaped JSON string chunks. Concatenate them and pick the "movie" object
// whose slug matches.
function rscMovie(html, slug) {
  const flight = Array.from(html.matchAll(/self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g))
    .map(m => { try { return JSON.parse(m[1]); } catch (e) { return ''; } }).join('');
  let from = 0;
  while (true) {
    const i = flight.indexOf('"movie":', from);
    if (i < 0) return null;
    const obj = jsonAt(flight, flight.indexOf('{', i));
    if (obj && obj.slug === slug) return obj;
    from = i + 8;
  }
}

const RO = {
  async search(q) {
    const j = await jgetRO(`/baseapi/api/v1/movies/search?keyword=${encodeURIComponent(q)}`);
    return (j.result || []).map(normRO);
  },
  async home() {
    const [hot, lists, weekly] = await Promise.allSettled([
      jgetRO('/baseapi/api/v1/movies/hot'),
      jgetRO('/baseapi/api/v1/lists/homepageLists?page=1&limit=6'),
      jgetRO('/baseapi/api/v1/movies/view-weekly')
    ]);
    const sections = [];
    if (hot.status === 'fulfilled') sections.push({ title: 'Phim đang hot', items: (hot.value.result || []).map(normRO) });
    if (lists.status === 'fulfilled') {
      const cols = (lists.value.result && lists.value.result.collections) || [];
      cols.forEach(c => sections.push({ title: c.name, items: (c.movies || []).map(normRO) }));
    }
    if (weekly.status === 'fulfilled') sections.push({ title: 'Xem nhiều tuần này', items: (weekly.value.result || []).map(normRO) });
    return sections.filter(s => s.items.length);
  },
  async detail(slug) {
    const movie = rscMovie(await fetchTextRO(`/phim/${encodeURIComponent(slug)}`), slug);
    if (!movie) throw new Error('not found');
    let eps = [];
    try { eps = await jgetRO(`/baseapi/api/v1/episodes/by-idMovie/${movie.id}`); } catch (e) { /* no episodes */ }
    return normDetailRO(movie, eps);
  }
};

/* ================= WATCH HISTORY (Continue watching) ================= */
const HIST = {
  KEY: 'mtdey_continue_v1',
  MAX: 60,

  all() {
    try {
      const a = JSON.parse(localStorage.getItem(this.KEY) || '[]');
      return Array.isArray(a) ? a.filter(x => x && x.slug).sort((x, y) => (y.updated || 0) - (x.updated || 0)) : [];
    } catch (e) { return []; }
  },

  write(list) {
    try { localStorage.setItem(this.KEY, JSON.stringify(list.slice(0, this.MAX))); } catch (e) { }
  },

  get(slug) { return this.all().find(x => x.slug === slug) || null; },

  save(m, sIdx, eIdx, time, duration) {
    if (!m || !m.slug) return;
    if (!time || time < 5 || !isFinite(time)) return;

    const servers = m.episodes || [];
    const server = servers[sIdx];
    const totalEp = server ? server.data.length : 1;
    const isMovie = TOTAL_EPS(m) <= 1;
    const nearEnd = duration > 60 && time / duration > 0.97;

    // single film watched near the end -> considered finished, drop from history
    if (isMovie && nearEnd) { this.remove(m.slug); return; }

    let outS = sIdx || 0, outE = eIdx || 0, outTime = Math.round(time);
    // series: episode finished -> advance the stored pointer to the next episode
    if (!isMovie && nearEnd && server && eIdx < server.data.length - 1) {
      outE = eIdx + 1; outTime = 0;
    }

    const ep = server && server.data[outE];
    const list = this.all().filter(x => x.slug !== m.slug);
    list.unshift({
      slug: m.slug,
      name: m.name || '',
      origin: m.origin || '',
      poster: m.poster || m.thumb || '',
      year: m.year || '',
      sIdx: outS,
      eIdx: outE,
      epName: (ep && ep.name) || '',
      serverName: (server && server.name) || '',
      epTotal: totalEp,
      time: outTime,
      duration: Math.round(duration || 0),
      updated: Date.now()
    });
    this.write(list);
  },

  remove(slug) { this.write(this.all().filter(x => x.slug !== slug)); },

  clear() { try { localStorage.removeItem(this.KEY); } catch (e) { } }
};

/* ================= FAVORITES ================= */
const FAV = {
  KEY: 'mtdey_fav_v1',
  MAX: 100,

  all() {
    try {
      const a = JSON.parse(localStorage.getItem(this.KEY) || '[]');
      return Array.isArray(a) ? a.filter(x => x && x.slug).sort((x, y) => (y.savedAt || 0) - (x.savedAt || 0)) : [];
    } catch (e) { return []; }
  },

  write(list) {
    try { localStorage.setItem(this.KEY, JSON.stringify(list.slice(0, this.MAX))); } catch (e) { }
  },

  has(slug) { return this.all().some(x => x.slug === slug); },

  toggle(item) {
    const on = !this.has(item.slug);
    if (on) this.write([Object.assign({}, item, { savedAt: Date.now() })].concat(this.all().filter(x => x.slug !== item.slug)));
    else this.remove(item.slug);
    return on;
  },

  remove(slug) { this.write(this.all().filter(x => x.slug !== slug)); },

  clear() { try { localStorage.removeItem(this.KEY); } catch (e) { } }
};

/* ================= THEME ================= */
const THEME = {
  KEY: 'mtdey_theme',
  current() { return document.documentElement.dataset.theme === 'light' ? 'light' : 'dark'; },
  apply(t) {
    if (t === 'light') document.documentElement.dataset.theme = 'light';
    else delete document.documentElement.dataset.theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = t === 'light' ? '#f6f4ee' : '#0a0a0d';
    const btn = $('#themeBtn');
    if (btn) btn.setAttribute('aria-pressed', t === 'light' ? 'true' : 'false');
    try { localStorage.setItem(this.KEY, t); } catch (e) { }
  },
  toggle() { this.apply(this.current() === 'light' ? 'dark' : 'light'); }
};

/* ================= TOAST ================= */
let toastTimer = null;
function toast(msg) {
  const el = $('#toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('on');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('on'), 2400);
}

function shareMovie(m, slug) {
  const url = location.origin + location.pathname + '#/phim/' + slug;
  const data = { title: m.name + ' — MTDEY', text: m.origin || '', url };
  const fallback = () => {
    const ta = document.createElement('textarea');
    ta.value = url; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); toast('Đã copy link phim'); } catch (e2) { toast('Không copy được link'); }
    ta.remove();
  };
  if (navigator.share) {
    navigator.share(data).catch(e => { if (!e || e.name !== 'AbortError') fallback(); });
    return;
  }
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(url).then(() => toast('Đã copy link phim')).catch(fallback);
    return;
  }
  fallback();
}

function TOTAL_EPS(m) {
  return (m.episodes || []).reduce((n, s) => Math.max(n, (s.data || []).length), 0) || 0;
}

function fmtClock(s) {
  s = Math.max(0, Math.round(s || 0));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  const mm = h ? String(m).padStart(2, '0') : String(m);
  return (h ? h + ':' : '') + mm + ':' + String(sec).padStart(2, '0');
}

function epLabel(name, i) {
  const raw = String(name || '').trim();
  if (!raw) return 'Tập ' + (i + 1);
  return /^(tập|tap|ep)\b/i.test(raw) ? raw : 'Tập ' + raw;
}

function histEps(h) {
  if (!h) return '';
  const raw = String(h.epName || '').trim();
  // single film / only episode -> no "Episode 1" label needed
  if ((h.epTotal || 0) <= 1 && (!raw || /^(full|1|tập 1|tap 1)$/i.test(raw))) return '';
  return epLabel(h.epName, h.eIdx || 0);
}

function histLeft(h) {
  if (!h || !h.duration || !h.time) return '';
  const left = Math.max(0, h.duration - h.time);
  if (left < 60) return 'còn < 1 phút';
  const m = Math.round(left / 60);
  if (m < 60) return `còn ${m} phút`;
  const hh = Math.floor(m / 60), mm = m % 60;
  return `còn ${hh}h${mm ? mm + 'p' : ''}`;
}

function histCardHTML(h) {
  const pct = h.duration ? Math.min(100, Math.max(2, Math.round(h.time / h.duration * 100))) : 0;
  const sub = [histEps(h), h.year, histLeft(h)].filter(Boolean).join(' · ');
  return `<a class="card hist-card" href="#/phim/${esc(h.slug)}" data-slug="${esc(h.slug)}">
    <div class="card-poster" data-ph="${esc(h.name)}">
      <img src="${esc(h.poster)}" alt="${esc(h.name)}" loading="lazy" decoding="async" referrerpolicy="no-referrer"
           onerror="this.closest('.card-poster').classList.add('noimg');this.remove()">
      <div class="card-ph"><span>${esc(h.name)}</span></div>
      <div class="card-top"><span class="badge gold">Xem tiếp</span></div>
      <div class="card-shade"></div>
      <div class="card-play"><span>▶</span></div>
      <div class="hist-bar"><i style="width:${pct}%"></i></div>
      <span class="hist-del" data-del="${esc(h.slug)}" role="button" title="Xoá khỏi lịch sử" aria-label="Xoá khỏi lịch sử">✕</span>
    </div>
    <div class="card-info">
      <h3 class="card-title">${esc(h.name)}</h3>
      <p class="card-sub">${esc(sub)}</p>
    </div>
  </a>`;
}

function renderContinueRail() {
  const wrap = $('#continueWrap'), rail = $('#continueRail');
  if (!wrap || !rail) return;
  const list = HIST.all();
  if (!list.length) { wrap.hidden = true; rail.innerHTML = ''; return; }
  wrap.hidden = false;
  // the home rail is a teaser; the full list lives on the history page
  rail.innerHTML = list.slice(0, 12).map(histCardHTML).join('');
  $$('#continueRail .hist-del').forEach(b => b.onclick = (e) => {
    e.preventDefault(); e.stopPropagation();
    HIST.remove(b.dataset.del);
    renderContinueRail();
  });
}

function favCardHTML(f) {
  return `<a class="card" href="#/phim/${esc(f.slug)}" data-slug="${esc(f.slug)}">
    <div class="card-poster" data-ph="${esc(f.name)}">
      <img src="${esc(f.poster)}" alt="${esc(f.name)}" loading="lazy" decoding="async" referrerpolicy="no-referrer"
           onerror="this.closest('.card-poster').classList.add('noimg');this.remove()">
      <div class="card-ph"><span>${esc(f.name)}</span></div>
      <div class="card-shade"></div>
      <div class="card-play"><span>▶</span></div>
      <span class="hist-del" data-fdel="${esc(f.slug)}" role="button" title="Bỏ yêu thích" aria-label="Bỏ yêu thích">✕</span>
    </div>
    <div class="card-info">
      <h3 class="card-title">${esc(f.name)}</h3>
      <p class="card-sub">${esc([f.year, f.quality].filter(Boolean).join(' · '))}</p>
    </div>
  </a>`;
}

function renderFavRail() {
  const wrap = $('#favWrap'), rail = $('#favRail');
  if (!wrap || !rail) return;
  const list = FAV.all();
  if (!list.length) { wrap.hidden = true; rail.innerHTML = ''; return; }
  wrap.hidden = false;
  rail.innerHTML = list.map(favCardHTML).join('');
  $$('#favRail .hist-del').forEach(b => b.onclick = (e) => {
    e.preventDefault(); e.stopPropagation();
    FAV.remove(b.dataset.fdel);
    renderFavRail();
  });
  const clear = $('#favClear');
  if (clear) clear.onclick = () => {
    if (confirm('Xoá toàn bộ danh sách yêu thích trên máy này?')) { FAV.clear(); renderFavRail(); toast('Đã xoá yêu thích'); }
  };
}

function renderHistory() {
  const list = HIST.all();
  const sub = $('#hSub'), clear = $('#histClear');
  sub.textContent = list.length ? `${list.length} phim · lưu trên máy này` : '';
  clear.hidden = !list.length;
  clear.onclick = () => {
    if (confirm('Xoá toàn bộ lịch sử xem trên máy này?')) { HIST.clear(); renderHistory(); }
  };
  $('#histGrid').innerHTML = list.map(histCardHTML).join('');
  $('#histEmpty').hidden = !!list.length;
  $$('#histGrid .hist-del').forEach(b => b.onclick = (e) => {
    e.preventDefault(); e.stopPropagation();
    HIST.remove(b.dataset.del);
    renderHistory();
  });
}

/* ================= OFFLINE DOWNLOADS (PWA) ================= */
// Saves an episode's HLS playlist, key(s) and segments in the Cache API so the
// custom hls.js loader can play it back without network. Native HLS (Safari)
// cannot read from the Cache API, so offline playback needs the hls.js path.
const OFFLINE = {
  CACHE: 'mtdey-offline-v1',
  KEY: 'mtdey_offline_v1',
  MAX: 20,

  all() {
    try {
      const a = JSON.parse(localStorage.getItem(this.KEY) || '[]');
      return Array.isArray(a) ? a.filter(x => x && x.url) : [];
    } catch (e) { return []; }
  },

  write(list) {
    try { localStorage.setItem(this.KEY, JSON.stringify(list.slice(0, this.MAX))); } catch (e) { }
  },

  has(url) { return this.all().some(x => x.url === url); },

  get(url) { return this.all().find(x => x.url === url) || null; },

  async remove(url) {
    const list = this.all();
    const entry = list.find(x => x.url === url);
    if (entry && entry.keys && 'caches' in window) {
      const cache = await caches.open(this.CACHE);
      await Promise.all(entry.keys.map(k => cache.delete(k)));
    }
    this.write(list.filter(x => x.url !== url));
  },

  async download(entry, onProgress) {
    if (!('caches' in window)) throw new Error('Trình duyệt không hỗ trợ lưu offline');
    const cache = await caches.open(this.CACHE);
    const keys = [];
    const get = (u) => {
      const c = new AbortController();
      const t = setTimeout(() => c.abort(), 30000);
      return fetch(u, { mode: 'cors', signal: c.signal }).finally(() => clearTimeout(t));
    };
    const fetchText = async (u) => {
      const r = await get(u);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      await cache.put(u, r.clone());
      keys.push(u);
      return r.text();
    };

    const master = await fetchText(entry.url);
    if (!master.startsWith('#EXTM3U')) throw new Error('Nguồn không phải HLS');
    let mediaUrl = entry.url, media = master;
    if (master.includes('#EXT-X-STREAM-INF')) {
      let best = null, bw = -1, pending = null;
      for (const l of master.split('\n').map(x => x.trim())) {
        if (l.startsWith('#EXT-X-STREAM-INF')) { const m = l.match(/BANDWIDTH=(\d+)/); pending = m ? +m[1] : 0; }
        else if (l && !l.startsWith('#') && pending != null) { if (pending > bw) { bw = pending; best = l; } pending = null; }
      }
      if (!best) throw new Error('Playlist rỗng');
      mediaUrl = new URL(best, entry.url).href;
      media = await fetchText(mediaUrl);
    }

    const uris = [];
    for (const l of media.split('\n').map(x => x.trim())) {
      if (!l) continue;
      if (l.startsWith('#')) { const m = l.match(/URI="([^"]+)"/); if (m) uris.push(m[1]); }
      else uris.push(l);
    }
    const all = [...new Set(uris.map(u => new URL(u, mediaUrl).href))];
    if (!all.length) throw new Error('Playlist rỗng');

    let done = 0;
    for (const u of all) {
      const r = await get(u);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      await cache.put(u, r.clone());
      keys.push(u);
      done++;
      if (onProgress) onProgress(done / all.length);
    }

    const list = this.all().filter(x => x.url !== entry.url);
    list.unshift(Object.assign({}, entry, { keys, savedAt: Date.now() }));
    this.write(list);
  }
};

// hls.js loader that serves any request already saved in the offline cache
function offlineLoader(Hls) {
  const Base = Hls.DefaultConfig.loader;
  return class OfflineLoader extends Base {
    load(context, config, callbacks) {
      const fallback = () => super.load(context, config, callbacks);
      if (!('caches' in window) || !context.url) return fallback();
      caches.open(OFFLINE.CACHE).then(c => c.match(context.url)).then(hit => {
        if (!hit) return fallback();
        const isText = /\.m3u8(\?|$)/i.test(context.url);
        (isText ? hit.text() : hit.arrayBuffer()).then(data => {
          const now = performance.now();
          const len = typeof data === 'string' ? data.length : data.byteLength;
          callbacks.onSuccess({ url: context.url, data },
            { aborted: false, loaded: len, retry: 0, total: len, chunkCount: 0, bwEstimate: 0, trequest: now, tfirst: now, tload: now }, context);
        });
      }).catch(fallback);
    }
  };
}

function updateDlBtn(ep) {
  const b = $('#dlBtn');
  if (!b) return;
  b.onclick = null;
  if (!ep || !ep.m3u8 || !('caches' in window)) { b.hidden = true; return; }
  b.hidden = false;
  const entry = OFFLINE.get(ep.m3u8);
  if (entry) {
    b.textContent = 'Đã tải ✓ (xoá)';
    b.onclick = async () => {
      await OFFLINE.remove(ep.m3u8);
      updateDlBtn(ep);
      toast('Đã xoá bản tải offline');
    };
  } else {
    b.textContent = '⤓ Tải offline';
    b.onclick = async () => {
      if (b.disabled) return;
      b.disabled = true;
      try {
        await OFFLINE.download({ url: ep.m3u8, slug: PL.movie.slug, name: PL.movie.name, poster: PL.movie.poster || PL.movie.thumb || '', sIdx: PL.sIdx, eIdx: PL.eIdx, epName: ep.name || '' },
          p => { b.textContent = `Đang tải ${Math.round(p * 100)}%`; });
        toast('Đã tải xong tập này, xem được khi mất mạng');
        updateDlBtn(ep);
      } catch (e) {
        b.textContent = '⤓ Tải offline';
        toast('Tải thất bại: ' + (e.message || 'lỗi mạng'));
      } finally { b.disabled = false; }
    };
  }
}

/* ================= MOVIE CARDS ================= */
function langBadge(it) {
  const l = (it.lang || '').toLowerCase();
  if (l.includes('vietsub')) return `<span class="badge sub">Vietsub</span>`;
  if (l.includes('thuyết minh') || l.includes('thuyet minh')) return `<span class="badge line-gold">Thuyết minh</span>`;
  if (l.includes('lồng tiếng') || l.includes('long tieng')) return `<span class="badge">Lồng tiếng</span>`;
  if (it.lang) return `<span class="badge">${esc(it.lang)}</span>`;
  return '';
}

function cardHTML(it, i = 0) {
  const sub = [it.year, it.countries && it.countries[0] ? it.countries[0].name : ''].filter(Boolean).join(' · ');
  return `<a class="card" href="#/phim/${esc(it.slug)}" data-slug="${esc(it.slug)}">
    <div class="card-poster" data-ph="${esc(it.name)}">
      <img src="${esc(it.thumb || it.poster)}" alt="${esc(it.name)}" loading="lazy" decoding="async" referrerpolicy="no-referrer"
           onerror="this.closest('.card-poster').classList.add('noimg');this.remove()">
      <div class="card-ph"><span>${esc(it.name)}</span></div>
      <div class="card-top">
        ${langBadge(it)}
        ${it.cinema ? '<span class="badge gold">Chiếu rạp</span>' : ''}
      </div>
      <div class="card-shade"></div>
      <div class="card-play"><span>▶</span></div>
      <div class="card-bot">${it.quality ? `<span class="badge">${esc(it.quality)}</span>` : ''}</div>
    </div>
    <div class="card-info">
      <h3 class="card-title">${esc(it.name)}</h3>
      <p class="card-sub">${esc(sub)}${it.epCur ? `<span class="dot"></span><span>${esc(it.epCur)}</span>` : ''}</p>
    </div>
  </a>`;
}

function railHTML(title, items, moreHref) {
  if (!items.length) return '';
  return `<section class="rail-block">
    <div class="rail-head"><h2>${esc(title)}</h2>${moreHref ? `<a href="${esc(moreHref)}">Xem tất cả →</a>` : ''}</div>
    <div class="rail">${items.map(cardHTML).join('')}</div>
  </section>`;
}

/* ================= HOME ================= */
const HOME_RAILS = [
  { title: 'Phim chiếu rạp mới', q: { type: 'phim-chieu-rap' }, href: '#/ds?type=phim-chieu-rap' },
  { title: 'Phim lẻ mới cập nhật', q: { type: 'phim-le' }, href: '#/ds?type=phim-le' },
  { title: 'Phim bộ mới', q: { type: 'phim-bo' }, href: '#/ds?type=phim-bo' },
  { title: 'Phim Việt Nam', q: { type: 'phim-le', country: 'viet-nam' }, href: '#/ds?type=phim-le&country=viet-nam' },
  { title: 'Hàn Quốc', q: { type: 'phim-bo', country: 'han-quoc' }, href: '#/ds?type=phim-bo&country=han-quoc' },
  { title: 'Âu Mỹ', q: { type: 'phim-le', country: 'au-my' }, href: '#/ds?type=phim-le&country=au-my' },
  { title: 'Nhật Bản', q: { type: 'phim-le', country: 'nhat-ban' }, href: '#/ds?type=phim-le&country=nhat-ban' },
  { title: 'Trung Quốc', q: { type: 'phim-bo', country: 'trung-quoc' }, href: '#/ds?type=phim-bo&country=trung-quoc' },
  { title: 'Thái Lan', q: { type: 'phim-le', country: 'thai-lan' }, href: '#/ds?type=phim-le&country=thai-lan' },
  { title: 'Hoạt hình', q: { type: 'hoat-hinh' }, href: '#/ds?type=hoat-hinh' }
];

const TYPE_CHIPS = [
  ['phim-chieu-rap', 'Chiếu rạp'], ['phim-le', 'Phim lẻ'], ['phim-bo', 'Phim bộ'],
  ['hoat-hinh', 'Hoạt hình'], ['tv-shows', 'TV Shows']
];
const COUNTRY_CHIPS = [
  ['viet-nam', 'Việt Nam'], ['au-my', 'Âu Mỹ'], ['han-quoc', 'Hàn Quốc'], ['nhat-ban', 'Nhật Bản'],
  ['trung-quoc', 'Trung Quốc'], ['thai-lan', 'Thái Lan'], ['an-do', 'Ấn Độ'], ['hong-kong', 'Hồng Kông'],
  ['dai-loan', 'Đài Loan'], ['phap', 'Pháp'], ['anh', 'Anh'], ['philippines', 'Philippines']
];

let heroTimer = null, heroData = [];
let navSeq = 0; // incremented on every navigation; async renders discard stale results

function stopHero() {
  if (heroTimer) { clearInterval(heroTimer); heroTimer = null; }
}

async function renderHome() {
  const seq = navSeq;
  const heroEl = $('#hero'), railsEl = $('#rails');
  railsEl.innerHTML = HOME_RAILS.map(r => `<section class="rail-block"><div class="rail-head"><h2>${esc(r.title)}</h2></div><div class="rail">${'<div class="card"><div class="card-poster skel"></div></div>'.repeat(7)}</div></section>`).join('');

  renderChips();

  // hero
  try {
    const top = await API.list({ type: 'phim-chieu-rap', page: 1 });
    if (seq !== navSeq) return; // user navigated away while loading
    heroData = top.items.filter(x => x.thumb || x.poster).slice(0, CFG.heroCount);
    paintHero(0);
    stopHero();
    if (heroData.length > 1) {
      let i = 0;
      heroTimer = setInterval(() => { i = (i + 1) % heroData.length; paintHero(i); }, CFG.heroRotate);
    }
  } catch (e) {
    if (seq !== navSeq) return;
    heroEl.innerHTML = '';
  }

  // rails
  const blocks = await Promise.all(HOME_RAILS.map(async r => {
    try {
      const res = await API.list(Object.assign({ page: 1 }, r.q));
      return railHTML(r.title, res.items.slice(0, 18), r.href);
    } catch (e) { return ''; }
  }));
  if (seq !== navSeq) return; // user navigated away while loading
  railsEl.innerHTML = blocks.filter(Boolean).join('') || `<div class="empty"><p>Chưa tải được danh sách phim, thử tải lại trang.</p></div>`;
  renderContinueRail();
  renderFavRail();
}

function paintHero(i) {
  const it = heroData[i];
  if (!it) return;
  const heroEl = $('#hero');
  const meta = [
    it.year ? `<span class="badge">${esc(it.year)}</span>` : '',
    it.quality ? `<span class="badge">${esc(it.quality)}</span>` : '',
    langBadge(it),
    it.countries[0] ? `<span class="badge">${esc(it.countries[0].name)}</span>` : '',
    it.cats[0] ? `<span class="badge">${esc(it.cats[0].name)}</span>` : '',
    it.rating ? `<span class="badge gold">★ ${Number(it.rating).toFixed(1)}</span>` : ''
  ].filter(Boolean).join('');

  heroEl.innerHTML = `<div class="hero-card">
    <img class="hero-bg" src="${esc(it.thumb || it.poster)}" alt="" referrerpolicy="no-referrer" fetchpriority="high" decoding="async" onerror="this.style.display='none'">
    <div class="hero-shade"></div>
    <div class="hero-in">
      <span class="hero-tag">● Phim chiếu rạp · Phụ đề Việt</span>
      <h1 class="hero-title">${esc(it.name)}</h1>
      ${it.origin ? `<p class="hero-origin">${esc(it.origin)}</p>` : ''}
      <div class="hero-meta">${meta}</div>
      <div class="hero-actions">
        <a class="btn solid" href="#/phim/${esc(it.slug)}">▶ Xem ngay</a>
        <a class="btn ghost" href="#/phim/${esc(it.slug)}">Chi tiết phim</a>
      </div>
    </div>
    <div class="hero-dots">${heroData.map((_, k) => `<button data-k="${k}" class="${k === i ? 'on' : ''}" aria-label="Phim ${k + 1}"></button>`).join('')}</div>
  </div>`;

  $$('#hero .hero-dots button').forEach(b => b.onclick = () => {
    paintHero(+b.dataset.k);
    if (heroTimer) clearInterval(heroTimer);
  });
}

function renderChips() {
  $('#typeChips').innerHTML = TYPE_CHIPS.map(([s, n]) => `<button class="chip" data-type="${s}">${n}</button>`).join('');
  $('#countryChips').innerHTML = COUNTRY_CHIPS.map(([s, n]) => `<button class="chip" data-country="${s}">${n}</button>`).join('');
  $$('#typeChips .chip').forEach(b => b.onclick = () => setHash('#/ds?type=' + b.dataset.type));
  $$('#countryChips .chip').forEach(b => b.onclick = () => setHash('#/ds?type=phim-le&country=' + b.dataset.country));
}

/* ================= CATALOG / FILTERS ================= */
const catState = { type: 'phim-chieu-rap', country: '', category: '', catname: '', year: '', sort: 'new', page: 1, totalPages: 1, loading: false, first: true, reqId: 0 };

async function renderCatalog(params) {
  catState.type = params.get('type') || 'phim-chieu-rap';
  catState.country = params.get('country') || '';
  catState.category = params.get('category') || '';
  catState.year = params.get('year') || '';
  catState.sort = params.get('sort') || 'new';
  catState.catname = params.get('catname') || '';
  catState.page = 1; catState.first = true;

  // Coming Back/Forward to a catalog we already rendered: restore the loaded
  // pages instantly instead of refetching from page 1.
  const snap = navKind !== 'fresh' ? getSnap(curHash, 'catalog') : null;
  if (snap) {
    catState.page = snap.page; catState.totalPages = snap.totalPages;
    catState.first = false; catState.loading = false; catState.reqId++;
    $('#catTitle').textContent = snap.title;
    $('#catSub').innerHTML = snap.sub;
    $('#catGrid').innerHTML = snap.grid;
    $('#catEmpty').hidden = snap.emptyHidden;
    $('#loadMore').hidden = snap.loadHidden;
    $('#loadMore').textContent = 'Tải thêm';
    renderFilters();
    return;
  }

  const typeName = (TYPE_CHIPS.find(t => t[0] === catState.type) || [, 'Phim'])[1];
  const cName = (COUNTRY_CHIPS.find(c => c[0] === catState.country) || [, ''])[1];
  const gName = params.get('catname') || '';
  $('#catTitle').textContent = [gName || typeName, cName].filter(Boolean).join(' · ');
  $('#catSub').textContent = 'Đang tải…';
  $('#catGrid').innerHTML = '';
  $('#catEmpty').hidden = true;
  $('#loadMore').hidden = true;

  renderFilters();
  await loadCatalogPage(true);
}

// Genre list is fetched once from phimapi taxa and cached for the session:
// renderFilters stays synchronous, the #fGenre row fills in when it arrives.
let genreCache = null, genrePromise = null;
function ensureGenres() {
  if (genreCache) return Promise.resolve(genreCache);
  if (!genrePromise) {
    genrePromise = API.taxa('the-loai').then(items => { genreCache = items; return items; }).catch(() => { genreCache = []; return []; });
  }
  return genrePromise;
}
function genreChipsHTML() {
  return `<span class="sep">Thể loại:</span>`
    + `<button class="chip ${!catState.category ? 'on' : ''}" data-k="category" data-v="" data-name="">Tất cả thể loại</button>`
    + (genreCache || []).map(g => `<button class="chip ${catState.category === g.slug ? 'on' : ''}" data-k="category" data-v="${esc(g.slug)}" data-name="${esc(g.name)}">${esc(g.name)}</button>`).join('');
}

function renderFilters() {
  const y = new Date().getFullYear();
  const years = [y, y - 1, y - 2, y - 3, y - 4];
  $('#filters').innerHTML = `
    <div class="chips" id="fType">${TYPE_CHIPS.map(([s, n]) => `<button class="chip ${s === catState.type ? 'on' : ''}" data-k="type" data-v="${s}">${n}</button>`).join('')}</div>
    <div class="chips" id="fCountry"><button class="chip ${!catState.country ? 'on' : ''}" data-k="country" data-v="">Tất cả quốc gia</button>${COUNTRY_CHIPS.map(([s, n]) => `<button class="chip ${s === catState.country ? 'on' : ''}" data-k="country" data-v="${s}">${n}</button>`).join('')}</div>
    <div class="chips" id="fGenre">${genreChipsHTML()}</div>
    <div class="chips" id="fYear"><button class="chip ${!catState.year ? 'on' : ''}" data-k="year" data-v="">Mọi năm</button>${years.map(v => `<button class="chip ${String(v) === catState.year ? 'on' : ''}" data-k="year" data-v="${v}">${v}</button>`).join('')}</div>
    <div class="chips" id="fSort"><span class="sep">Sắp xếp:</span>${[['new', 'Mới nhất'], ['year-desc', 'Năm ↓'], ['year-asc', 'Năm ↑']].map(([s, n]) => `<button class="chip ${s === catState.sort ? 'on' : ''}" data-k="sort" data-v="${s}">${n}</button>`).join('')}</div>`;
  // delegated clicks: survive the async genre-row refill without rebinding
  $('#filters').onclick = e => {
    const b = e.target.closest && e.target.closest('.chip');
    if (!b) return;
    const q = { type: catState.type, country: catState.country, category: catState.category, year: catState.year, sort: catState.sort, catname: catState.catname };
    q[b.dataset.k] = b.dataset.v;
    if (b.dataset.k === 'type' && catState.country) q.country = catState.country;
    if (b.dataset.k === 'category') q.catname = b.dataset.name || '';
    setHash('#/ds?' + qs(q));
  };
  ensureGenres().then(() => {
    const el = $('#fGenre');
    if (!el || $('#view-catalog').hidden) return;
    el.innerHTML = genreChipsHTML();
    const on = el.querySelector('.chip.on');
    if (on) on.scrollIntoView({ inline: 'center', block: 'nearest' });
  });
}

async function loadCatalogPage(force) {
  if (catState.loading && !force) return;
  const req = ++catState.reqId; // token: any newer request invalidates this one
  catState.loading = true;
  const btn = $('#loadMore');
  btn.textContent = 'Đang tải…';
  try {
    const res = await API.list({ type: catState.type, country: catState.country, category: catState.category, year: catState.year, sort: catState.sort, page: catState.page });
    if (req !== catState.reqId) return; // stale response, a newer filter change won
    const items = res.items.filter(x => x.slug);
    if (catState.first) $('#catGrid').innerHTML = '';
    $('#catGrid').insertAdjacentHTML('beforeend', items.map(cardHTML).join(''));
    catState.totalPages = res.pagination?.totalPages || 1;
    const total = res.pagination?.totalItems || items.length;
    $('#catSub').textContent = `${Number(total).toLocaleString('vi-VN')} phim · trang ${catState.page}/${catState.totalPages}`;
    if (res.degraded) $('#catSub').textContent += ' · nguồn phụ: bộ lọc quốc gia/thể loại/năm không áp dụng';
    $('#catEmpty').hidden = !(catState.first && !items.length);
    btn.hidden = catState.page >= catState.totalPages || !catState.totalPages;
    btn.textContent = 'Tải thêm';
  } catch (e) {
    if (req !== catState.reqId) return;
    $('#catSub').textContent = 'Không tải được dữ liệu. Thử lại sau ít phút.';
  } finally {
    catState.first = false;
    if (req === catState.reqId) catState.loading = false;
  }
}

/* ================= SEARCH ================= */
const searchState = { q: '', page: 1, total: 1, reqId: 0, loading: false };

async function renderSearch(params) {
  const q = (params.get('q') || '').trim();
  searchState.q = q; searchState.page = 1;
  $('#search').value = q;
  $('#sTitle').textContent = `Kết quả cho “${q}”`;
  $('#sSub').textContent = 'Đang tìm…';
  $('#sGrid').innerHTML = '';
  $('#sMore').hidden = true;
  if (!q) { $('#sSub').textContent = ''; $('#sGrid').innerHTML = ''; $('#sMore').hidden = true; return; }
  const snapS = navKind !== 'fresh' ? getSnap(curHash, 'search') : null;
  if (snapS) {
    searchState.page = snapS.page; searchState.reqId++; searchState.loading = false;
    $('#sTitle').textContent = snapS.title;
    $('#sSub').innerHTML = snapS.sub;
    $('#sGrid').innerHTML = snapS.grid;
    $('#sMore').hidden = snapS.moreHidden;
    return;
  }
  fetchSearch(true, true);
}

async function fetchSearch(reset, force) {
  if (searchState.loading && !force) return;
  const req = ++searchState.reqId; // token: any newer request invalidates this one
  searchState.loading = true;
  try {
    let res = await API.search(searchState.q, searchState.page);
    let approxQ = '';
    if (reset && !res.items.length) {
      // typo/diacritic fallback: "dau la dai luc" should still find "Đấu La Đại Lục"
      const alt = deaccent(searchState.q).replace(/\s+/g, ' ').trim();
      if (alt && alt !== searchState.q) {
        try {
          const r2 = await API.search(alt, 1);
          if (r2.items.length) { res = r2; approxQ = alt; }
        } catch (e) { /* keep the empty result */ }
      }
    }
    if (req !== searchState.reqId) return; // stale response, a newer search won
    const items = res.items.filter(x => x.slug);
    if (reset) $('#sGrid').innerHTML = '';
    if (!items.length && reset) {
      $('#sGrid').innerHTML = `<div class="empty" style="grid-column:1/-1">
        <p>Không tìm thấy phim cho “${esc(searchState.q)}”.</p>
        <p class="muted sm">Thử từ khoá ngắn hơn, hoặc duyệt danh sách phim.</p>
        <a class="btn ghost" href="#/ds?type=phim-chieu-rap">Xem phim chiếu rạp</a>
      </div>`;
    } else {
      $('#sGrid').insertAdjacentHTML('beforeend', items.map(cardHTML).join(''));
    }
    const total = res.pagination?.totalItems ?? items.length;
    $('#sSub').textContent = items.length ? `${total ? Number(total).toLocaleString('vi-VN') + ' kết quả' : items.length + ' kết quả'}` : 'Không có phim nào khớp từ khoá này.';
    if (approxQ) {
      $('#sTitle').textContent = `Kết quả gần đúng cho “${approxQ}”`;
      $('#sSub').textContent = `Không có kết quả chính xác cho “${searchState.q}” · ` + $('#sSub').textContent;
    }
    const tp = res.pagination?.totalPages || 1;
    $('#sMore').hidden = searchState.page >= tp;
  } catch (e) {
    if (req !== searchState.reqId) return;
    $('#sSub').textContent = 'Lỗi tải dữ liệu, thử lại giúp mình nhé.';
  } finally {
    if (req === searchState.reqId) searchState.loading = false;
  }
}

/* ================= PAGE META (Open Graph / Twitter / JSON-LD) ================= */
const META_DEFAULT = {
  title: document.title,
  desc: ($('meta[name="description"]') || {}).content || ''
};

function absUrl(u) {
  if (!u) return '';
  try { return new URL(u, location.href).href; } catch (e) { return u; }
}

function setMeta(sel, val) {
  const el = $(sel);
  if (el && val) el.setAttribute('content', val);
}

// The static meta uses relative URLs; social crawlers require absolute ones.
function upgradeMetaUrls() {
  [['meta[property="og:image"]', 'content'],
   ['meta[name="twitter:image"]', 'content'],
   ['meta[property="og:url"]', 'content'],
   ['link[rel="canonical"]', 'href']].forEach(([sel, attr]) => {
    const el = $(sel);
    if (el) el.setAttribute(attr, absUrl(el.getAttribute(attr) || ''));
  });
}

function updateMeta(m) {
  const title = m.name ? `${m.name}${m.origin ? ' (' + m.origin + ')' : ''} — MTDEY` : META_DEFAULT.title;
  const desc = (m.content || '').slice(0, 160) || META_DEFAULT.desc;
  const image = absUrl(m.poster || m.thumb || 'og-image.png');

  setMeta('meta[property="og:title"]', title);
  setMeta('meta[property="og:description"]', desc);
  setMeta('meta[property="og:type"]', 'video.movie');
  setMeta('meta[property="og:image"]', image);
  setMeta('meta[name="twitter:title"]', title);
  setMeta('meta[name="twitter:description"]', desc);
  setMeta('meta[name="twitter:image"]', image);

  let ld = $('#ldjson-movie');
  if (!ld) {
    ld = document.createElement('script');
    ld.type = 'application/ld+json';
    ld.id = 'ldjson-movie';
    document.head.appendChild(ld);
  }
  // JSON.stringify drops undefined fields, so absent data is simply omitted
  ld.textContent = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'Movie',
    name: m.name,
    alternateName: m.origin || undefined,
    description: (m.content || '').slice(0, 300) || undefined,
    image: image || undefined,
    datePublished: m.year || undefined,
    genre: (m.cats || []).length ? m.cats.map(c => c.name) : undefined,
    countryOfOrigin: (m.countries || []).length ? m.countries.map(c => c.name) : undefined,
    inLanguage: 'vi'
  });
}

/* ================= DETAIL ================= */
async function renderDetail(slug) {
  const seq = navSeq;
  const box = $('#detailBody');
  box.innerHTML = `<div class="detail-hero"><div class="detail-in"><div class="detail-poster skel"></div><div class="detail-main"><h1>Đang tải…</h1></div></div></div>`;

  let m;
  try { m = slug.startsWith('ro:') ? await RO.detail(slug.slice(3)) : await API.detail(slug); }
  catch (e) {
    if (seq !== navSeq) return; // user navigated away while loading
    box.innerHTML = `<div class="page-head"><h1>Không tìm thấy phim</h1><p class="muted">Phim này có thể đã bị nguồn gỡ. <a href="#/" style="color:var(--gold)">Về trang chủ</a></p></div>`;
    document.title = 'Không tìm thấy phim — MTDEY';
    return;
  }
  if (seq !== navSeq) return; // user navigated away while loading

  document.title = m.name + ' — MTDEY';
  updateMeta(m);

  const meta = [
    m.year ? `<span class="badge">${esc(m.year)}</span>` : '',
    m.quality ? `<span class="badge">${esc(m.quality)}</span>` : '',
    langBadge(m),
    m.time ? `<span class="badge">${esc(m.time)}</span>` : '',
    m.epTotal ? `<span class="badge">${esc(m.epTotal)} tập</span>` : '',
    m.cinema ? `<span class="badge gold">Chiếu rạp</span>` : '',
    m.rating ? `<span class="badge gold">★ ${Number(m.rating).toFixed(1)}</span>` : '',
    ...m.countries.slice(0, 2).map(c => `<span class="badge">${esc(c.name)}</span>`)
  ].filter(Boolean).join('');

  const typeSlug = ({ single: 'phim-le', series: 'phim-bo', hoathinh: 'hoat-hinh', tvshows: 'tv-shows' })[m.type] || 'phim-le';
  const servers = m.episodes || [];
  const hasEps = servers.length > 0;
  const hs = hasEps ? HIST.get(slug) : null;
  const resume = hs ? {
    sIdx: Math.min(Math.max(0, hs.sIdx || 0), servers.length - 1),
    eIdx: 0,
    time: hs.time || 0
  } : null;
  if (resume) resume.eIdx = Math.min(Math.max(0, hs.eIdx || 0), servers[resume.sIdx].data.length - 1);
  const startSi = resume ? resume.sIdx : 0;

  box.innerHTML = `
  <div class="detail-hero">
    <img class="detail-bg" src="${esc(m.thumb || m.poster)}" alt="" referrerpolicy="no-referrer" onerror="this.style.display='none'">
    <div class="detail-in">
      <div class="detail-poster">${m.poster ? `<img src="${esc(m.poster)}" alt="${esc(m.name)}" referrerpolicy="no-referrer" onerror="this.style.display='none'">` : `<div class="card-ph" style="display:grid">${esc(m.name)}</div>`}</div>
      <div class="detail-main">
        <h1>${esc(m.name)}</h1>
        ${m.origin ? `<p class="detail-origin">${esc(m.origin)}</p>` : ''}
        <div class="dmeta">${meta}</div>
        <div class="dactions">
          ${hasEps ? `<button class="btn solid" id="watchBtn">▶ ${resume ? `Xem tiếp${histEps(hs) ? ' ' + esc(histEps(hs)) : ''}` : 'Xem phim'}</button>` : `<span class="badge line-gold">Nguồn chưa có tập phim</span>`}
          ${hasEps && resume ? `<button class="btn ghost" id="watchStart">↺ Xem từ đầu</button>` : ''}
          ${m.trailer ? `<a class="btn ghost" href="${esc(m.trailer)}" target="_blank" rel="noopener">Xem trailer</a>` : ''}
          <button class="btn ghost fav-btn${FAV.has(slug) ? ' on' : ''}" id="favBtn">${FAV.has(slug) ? '♥ Đã yêu thích' : '♡ Yêu thích'}</button>
          <button class="btn ghost" id="shareBtn">⧉ Chia sẻ</button>
        </div>
        ${resume ? `<p class="resume-note">Bạn đang xem dở ${histEps(hs) ? `<b>${esc(histEps(hs))}</b> ` : ''}· ${esc(fmtClock(hs.time))}${histLeft(hs) ? ' · ' + esc(histLeft(hs)) : ''}</p>` : ''}
      </div>
    </div>
  </div>

  <div class="detail-body">
    <div class="main-col">
      ${m.content ? `<section class="section"><h2>Nội dung phim</h2>
        <p class="desc clamp" id="descText">${esc(m.content)}</p>
        <button class="desc-more" id="descMore" hidden>Xem thêm ▾</button></section>` : ''}

      ${hasEps ? `<section class="section episodes">
        <h2>Tập phim</h2>
        <div class="server-tabs" id="dServerTabs">${servers.map((s, i) => `<button class="chip ${i === startSi ? 'on' : ''}" data-s="${i}">${esc(s.name)} · ${s.data.length} tập</button>`).join('')}</div>
        <div class="epwrap" id="dEps"></div>
      </section>` : ''}

      ${m.actors.length ? `<section class="section"><h2>Diễn viên</h2>
        <div class="people">${m.actors.slice(0, 24).map(a => `<span class="person"><i>${esc(initial(a))}</i>${esc(a)}</span>`).join('')}</div></section>` : ''}
    </div>

    <aside class="side-col">
      <div class="sidebox" style="margin-bottom:16px">
        <h3>Thông tin</h3>
        ${m.directors.length ? `<div class="kv"><span>Đạo diễn</span><span>${esc(m.directors.slice(0, 3).join(', '))}</span></div>` : ''}
        ${m.year ? `<div class="kv"><span>Năm</span><span>${esc(m.year)}</span></div>` : ''}
        ${m.time ? `<div class="kv"><span>Thời lượng</span><span>${esc(m.time)}</span></div>` : ''}
        ${m.quality ? `<div class="kv"><span>Chất lượng</span><span>${esc(m.quality)}</span></div>` : ''}
        ${m.lang ? `<div class="kv"><span>Ngôn ngữ</span><span>${esc(m.lang)}</span></div>` : ''}
        ${m.epCur ? `<div class="kv"><span>Tình trạng</span><span>${esc(m.epCur)}</span></div>` : ''}
        <div class="kv"><span>Phụ đề</span><span>Tiếng Việt</span></div>
      </div>
      ${m.cats.length ? `<div class="sidebox" style="margin-bottom:16px"><h3>Thể loại</h3><div class="tags">${m.cats.map(c => `<a class="tag" href="#/ds?type=${typeSlug}&category=${encodeURIComponent(c.slug)}&catname=${encodeURIComponent(c.name)}">${esc(c.name)}</a>`).join('')}</div></div>` : ''}
      ${m.countries.length ? `<div class="sidebox"><h3>Quốc gia</h3><div class="tags">${m.countries.map(c => `<a class="tag" href="#/ds?type=${typeSlug}&country=${encodeURIComponent(c.slug)}">${esc(c.name)}</a>`).join('')}</div></div>` : ''}
    </aside>
  </div>

  <div class="related-wrap"><section class="section" id="relatedBox"></section></div>`;

  // long description toggle
  const dt = $('#descText'), dm = $('#descMore');
  if (dt && dm) {
    requestAnimationFrame(() => {
      if (dt.scrollHeight > dt.clientHeight + 8) {
        dm.hidden = false;
        dm.onclick = () => {
          const open = dt.classList.toggle('clamp');
          dm.textContent = open ? 'Xem thêm ▾' : 'Thu gọn ▴';
        };
      }
    });
  }

  // episodes
  if (hasEps) {
    const paintEps = (si) => {
      const s = servers[si];
      // mark the episode the viewer is on (or will resume) so it stands out
      $('#dEps').innerHTML = s.data.map((e, i) => `<button class="ep${hs && hs.sIdx === si && hs.eIdx === i ? ' on' : ''}" data-s="${si}" data-e="${i}">${esc(e.name || ('Tập ' + (i + 1)))}${e.m3u8 && OFFLINE.has(e.m3u8) ? ' ⤓' : ''}</button>`).join('');
      $$('#dEps .ep').forEach(b => b.onclick = () => openPlayer(m, +b.dataset.s, +b.dataset.e));
      const on = $('#dEps .ep.on');
      if (on) on.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    };
    paintEps(startSi);
    $$('#dServerTabs .chip').forEach(b => b.onclick = () => {
      $$('#dServerTabs .chip').forEach(x => x.classList.remove('on'));
      b.classList.add('on');
      paintEps(+b.dataset.s);
    });
    $('#watchBtn').onclick = () => openPlayer(m, resume ? resume.sIdx : 0, resume ? resume.eIdx : 0, resume ? resume.time : 0);
    const ws = $('#watchStart');
    if (ws) ws.onclick = () => openPlayer(m, 0, 0, 0);
  }

  const favBtn = $('#favBtn');
  if (favBtn) favBtn.onclick = () => {
    const on = FAV.toggle({ slug, name: m.name, poster: m.poster || m.thumb || '', year: m.year || '', quality: m.quality || '' });
    favBtn.textContent = on ? '♥ Đã yêu thích' : '♡ Yêu thích';
    favBtn.classList.toggle('on', on);
    toast(on ? 'Đã thêm vào yêu thích' : 'Đã bỏ yêu thích');
    renderFavRail();
  };
  const shareBtn = $('#shareBtn');
  if (shareBtn) shareBtn.onclick = () => shareMovie(m, slug);

  // related movies
  const relCat = m.cats[0]?.slug;
  if (relCat) {
    try {
      const r = await API.list({ type: 'phim-le', category: relCat, page: 1 });
      if (seq !== navSeq) return; // user navigated away while loading
      const items = r.items.filter(x => x.slug !== m.slug).slice(0, 12);
      if (items.length) {
        $('#relatedBox').innerHTML = `<h2>Phim cùng thể loại</h2><div class="grid" style="padding:0">${items.map(cardHTML).join('')}</div>`;
      }
    } catch (e) { /* ignore */ }
  }

  window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
}

function renderRoPhim() {
  const seq = navSeq;
  const wrap = $('#roSections');
  const input = $('#roSearch'), btn = $('#roSearchBtn');
  if (input && btn) {
    btn.onclick = () => { const q = input.value.trim(); q ? renderRoPhimSearch(q) : renderRoPhim(); };
    input.onkeydown = (e) => { if (e.key === 'Enter') btn.click(); };
  }
  const snapR = navKind !== 'fresh' ? getSnap(curHash, 'rophim') : null;
  if (snapR) {
    $('#roSub').textContent = snapR.sub;
    wrap.innerHTML = snapR.html;
    const back = $('#roBack');
    if (back) back.onclick = (e) => { e.preventDefault(); if (input) input.value = ''; renderRoPhim(); };
    return;
  }
  wrap.innerHTML = '<p class="muted">Đang tải RoPhim…</p>';
  RO.home().then(sections => {
    if (seq !== navSeq) return; // user navigated away while loading
    const seen = new Set();
    let total = 0;
    wrap.innerHTML = sections.map(s => {
      const items = s.items.filter(it => {
        if (!it.slug || seen.has(it.slug)) return false;
        seen.add(it.slug); total++;
        return true;
      });
      if (!items.length) return '';
      return `<section class="section"><div class="rail-head"><h2>${esc(s.title)}</h2></div><div class="grid">${items.map(cardHTML).join('')}</div></section>`;
    }).join('') || '<p class="muted">Chưa có phim.</p>';
    $('#roSub').textContent = `${total} phim · nguồn RoPhim · xem được qua iCloud Private Relay`;
  }).catch(() => {
    if (seq !== navSeq) return;
    wrap.innerHTML = '<div class="empty"><p>Không tải được RoPhim.</p><button class="btn ghost" id="roRetry">Thử lại</button></div>';
    $('#roRetry').onclick = renderRoPhim;
  });
}

function renderRoPhimSearch(q) {
  const seq = navSeq;
  const wrap = $('#roSections');
  wrap.innerHTML = '<p class="muted">Đang tìm trên RoPhim…</p>';
  RO.search(q).then(items => {
    if (seq !== navSeq) return;
    const list = items.filter(x => x.slug);
    $('#roSub').textContent = `${list.length} phim · nguồn RoPhim`;
    wrap.innerHTML = `<section class="section">
      <div class="rail-head"><h2>Kết quả cho “${esc(q)}”</h2><a href="#" id="roBack">← Về RoPhim</a></div>
      <div class="grid">${list.map(cardHTML).join('') || '<p class="muted" style="grid-column:1/-1">Không có phim nào khớp.</p>'}</div>
    </section>`;
    $('#roBack').onclick = (e) => {
      e.preventDefault();
      $('#roSearch').value = '';
      renderRoPhim();
    };
  }).catch(() => {
    if (seq !== navSeq) return;
    wrap.innerHTML = '<div class="empty"><p>Không tìm được trên RoPhim.</p></div>';
  });
}

/* ================= PLAYER ================= */
const PL = {
  movie: null, servers: [], sIdx: 0, eIdx: 0, resume: 0,
  dead: new Set(), hls: null, timer: null, embedMode: false,
  rate: 1, nextTimer: null, skipUsed: false,
  onCanplay: null,
  session: null, historyPushed: false, closing: false, closeTimer: null
};

function openPlayer(movie, sIdx, eIdx, resumeAt, opts) {
  PL.movie = movie;
  PL.servers = movie.episodes || [];
  PL.dead = new Set();
  PL.resume = Math.max(0, Number(resumeAt) || 0);
  if (!PL.servers.length) return;
  // Remember where the detail page was scrolled to and push a player history
  // entry (same URL) so the browser/Android Back button closes the player
  // and lands back on this movie page instead of leaving it.
  saveScrollFor(curHash);
  PL.session = { movie, sIdx: Math.min(Math.max(0, sIdx || 0), PL.servers.length - 1), eIdx: eIdx || 0, time: PL.resume };
  PL.closing = false;
  if (opts && opts.fromHistory) {
    PL.historyPushed = true;
  } else {
    try {
      history.pushState({ mtdey: 'player', slug: movie.slug }, '', location.href);
      PL.historyPushed = true;
    } catch (e) { PL.historyPushed = false; }
  }
  $('#player').hidden = false;
  document.body.style.overflow = 'hidden';
  $('#pTitle').textContent = movie.name;
  $('#video').poster = movie.poster || movie.thumb || '';
  $('#toolRow').hidden = false;
  PL.skipUsed = false;
  buildSpeedChips();
  $('#pipBtn').hidden = !(document.pictureInPictureEnabled && $('#video').requestPictureInPicture);
  buildServerChips();
  playAt(Math.min(sIdx, PL.servers.length - 1), eIdx, true);
}

function buildServerChips() {
  $('#serverChips').innerHTML = PL.servers.map((s, i) =>
    `<button class="chip ${i === PL.sIdx ? 'on' : ''}" data-s="${i}">${esc(s.name)}${PL.dead.has('s' + i) ? ' ✕' : ''}</button>`).join('');
  $$('#serverChips .chip').forEach(b => b.onclick = () => {
    const i = +b.dataset.s;
    const max = PL.servers[i].data.length - 1;
    playAt(i, Math.min(PL.eIdx, max));
  });
}

function buildEpChips() {
  const s = PL.servers[PL.sIdx];
  if (!s) return;
  $('#epChips').innerHTML = s.data.map((e, i) =>
    `<button class="ep ${i === PL.eIdx ? 'on' : ''}" data-e="${i}">${esc(e.name || ('Tập ' + (i + 1)))}</button>`).join('');
  $$('#epChips .ep').forEach(b => b.onclick = () => playAt(PL.sIdx, +b.dataset.e));
  const on = $(`#epChips .ep[data-e="${PL.eIdx}"]`);
  if (on) on.scrollIntoView({ inline: 'center', block: 'nearest' });
}

function buildSpeedChips() {
  $('#speedChips').innerHTML = CFG.speeds.map(r =>
    `<button class="chip ${r === PL.rate ? 'on' : ''}" data-r="${r}">${r}×</button>`).join('');
  $$('#speedChips .chip').forEach(b => b.onclick = () => {
    PL.rate = +b.dataset.r;
    $('#video').playbackRate = PL.rate;
    $$('#speedChips .chip').forEach(c => c.classList.toggle('on', +c.dataset.r === PL.rate));
  });
}

function buildQualChips(hls) {
  const wrap = $('#qualChips');
  const byHeight = new Map();
  (hls.levels || []).forEach((l, i) => {
    if (l.height > 0 && !byHeight.has(l.height)) byHeight.set(l.height, i);
  });
  if (!byHeight.size) { wrap.innerHTML = ''; return; }
  const heights = [...byHeight.keys()].sort((a, b) => b - a);
  wrap.innerHTML = '<button class="chip on" data-q="-1">Auto</button>' +
    heights.map(h => `<button class="chip" data-q="${h}">${h}p</button>`).join('');
  const sync = q => $$('#qualChips .chip').forEach(c => c.classList.toggle('on', +c.dataset.q === q));
  $$('#qualChips .chip').forEach(b => b.onclick = () => {
    const q = +b.dataset.q;
    hls.currentLevel = q === -1 ? -1 : (byHeight.get(q) ?? -1);
    sync(q);
  });
}

function showNextUp() {
  if ($('#player').hidden || PL.embedMode) return;
  const s = PL.servers[PL.sIdx];
  if (!s || PL.eIdx >= s.data.length - 1) return;
  const next = s.data[PL.eIdx + 1];
  if (!next || (!next.m3u8 && !next.embed)) return;
  let left = CFG.nextCountdown;
  $('#nextUpCount').textContent = left;
  $('#nextUp').hidden = false;
  PL.nextTimer = setInterval(() => {
    left--;
    if (left <= 0) { cancelNextUp(); playAt(PL.sIdx, PL.eIdx + 1); return; }
    $('#nextUpCount').textContent = left;
  }, 1000);
}

function cancelNextUp() {
  if (PL.nextTimer) { clearInterval(PL.nextTimer); PL.nextTimer = null; }
  $('#nextUp').hidden = true;
}

function toggleFullscreen() {
  const stage = $('#stage');
  if (document.fullscreenElement) {
    document.exitFullscreen().catch(() => { });
  } else if (stage.requestFullscreen) {
    stage.requestFullscreen().catch(() => { });
  }
}

function stageReset() {
  const v = $('#video'), em = $('#embed');
  v.pause(); v.removeAttribute('src'); v.load(); v.onerror = null; v.hidden = false;
  em.hidden = true; em.removeAttribute('src');
  $('#pError').hidden = true;
  cancelNextUp();
  $('#skipIntro').hidden = true;
  $('#dlBtn').hidden = true;
  $('#qualChips').innerHTML = '';
  if (PL.hls) { PL.hls.destroy(); PL.hls = null; }
  if (PL.timer) { clearTimeout(PL.timer); PL.timer = null; }
}

function status(text, show = true) {
  $('#pStatusText').textContent = text;
  $('#pStatus').style.display = show ? 'flex' : 'none';
}

function playAt(sIdx, eIdx, keepResume) {
  PL.sIdx = sIdx; PL.eIdx = eIdx;
  if (!keepResume) PL.resume = 0;
  PL.embedMode = false;
  const server = PL.servers[sIdx];
  const ep = server && server.data[eIdx];
  if (!ep) return;
  PL.session = { movie: PL.movie, sIdx, eIdx, time: keepResume ? PL.resume : 0 };

  stageReset();
  buildServerChips();
  buildEpChips();
  const rawName = String(ep.name || '').trim();
  const epName = !rawName ? '' : (server.data.length > 1
      ? (/^(tập|tap|ep)\b/i.test(rawName) ? rawName : `Tập ${rawName}`)
      : rawName);
  $('#pEp').textContent = [server.name, epName, PL.movie.year].filter(Boolean).join(' · ');
  status('Đang kết nối nguồn phim…');
  updateDlBtn(ep);

  if (ep.m3u8 && !PL.dead.has('s' + sIdx)) {
    startHls(ep.m3u8, sIdx, eIdx);
  } else if (ep.clubcId && !ep.m3u8) {
    // RoPhim episodes: resolve the stream URL through the proxy and play it
    // natively; the clubc embed player fails when embedded outside RoPhim.
    jget(RO_PROXY + '/clubc/' + ep.clubcId).then(r => {
      if ($('#player').hidden || PL.embedMode || PL.sIdx !== sIdx || PL.eIdx !== eIdx || !r || !r.m3u8) {
        throw new Error('stale');
      }
      ep.m3u8 = r.m3u8;
      updateDlBtn(ep);
      startHls(ep.m3u8, sIdx, eIdx);
    }).catch(() => {
      if ($('#player').hidden || PL.embedMode || PL.sIdx !== sIdx || PL.eIdx !== eIdx) return;
      if (ep.embed) startEmbed(ep.embed);
      else fail('Nguồn này không có đường dẫn phát.', sIdx, eIdx);
    });
  } else if (ep.embed) {
    startEmbed(ep.embed);
  } else {
    fail('Nguồn này không có đường dẫn phát.', sIdx, eIdx);
  }
}

function seekResume(v) {
  const t = PL.resume;
  if (!t || t < 5) return;
  if (isFinite(v.duration) && v.duration > 0 && t >= v.duration - 8) { PL.resume = 0; return; }
  try {
    v.currentTime = t;
    status('Đang xem tiếp từ ' + fmtClock(t) + '…', true);
    setTimeout(() => { if (v.readyState >= 2) status('', false); }, 1800);
  } catch (e) { }
  PL.resume = 0;
}

// hls.js is only fetched the first time a non-native HLS source needs it
let hlsLoading = null;
function loadHls() {
  if (window.Hls) return Promise.resolve(window.Hls);
  if (!hlsLoading) {
    hlsLoading = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'hls.min.js';
      s.onload = () => resolve(window.Hls);
      s.onerror = () => { hlsLoading = null; reject(new Error('hls.js failed to load')); };
      document.head.appendChild(s);
    });
  }
  return hlsLoading;
}

function startHls(url, sIdx, eIdx, retried, mode) {
  const v = $('#video');
  v.hidden = false; $('#embed').hidden = true;
  let settled = false;

  if (PL.resume) {
    v.addEventListener('loadedmetadata', () => seekResume(v), { once: true });
    v.addEventListener('canplay', () => { if (PL.resume) seekResume(v); }, { once: true });
  }

  const markPlay = () => {
    if (settled) return;
    settled = true;
    if (PL.timer) { clearTimeout(PL.timer); PL.timer = null; }
    v.playbackRate = PL.rate;
    status('', false);
  };

  const onFail = () => {
    if (settled) return;
    settled = true;
    if (PL.timer) { clearTimeout(PL.timer); PL.timer = null; }
    // Retry once with a cache-busting query (CDNs sometimes answer with a
    // cached/edge 404) and the other playback path (native <-> hls.js).
    if (!retried) {
      const bust = url + (url.includes('?') ? '&' : '?') + '_r=' + Date.now();
      if (PL.hls) { PL.hls.destroy(); PL.hls = null; }
      v.pause(); v.removeAttribute('src'); v.load();
      setTimeout(() => startHls(bust, sIdx, eIdx, true, useNative ? 'hls' : 'native'), 400);
      return;
    }
    fail('Không phát được nguồn này.', sIdx, eIdx, url);
  };

  PL.timer = setTimeout(() => { if (v.readyState < 2) onFail(); }, CFG.playTimeout);

  // Safari, iOS and Chrome for Android play HLS natively, while Chromium
  // desktop needs hls.js; some WebViews answer "maybe" to canPlayType without
  // really demuxing HLS. So try the advertised path first and, if it fails,
  // retry once with the other one.
  const canNative = !!v.canPlayType('application/vnd.apple.mpegurl');
  const useNative = mode ? mode === 'native' : canNative;
  const nativePlay = () => {
    v.src = url;
    v.play().catch(() => { });
    v.onerror = onFail;
    // native HLS in Safari can reject the first play() while metadata loads
    v.addEventListener('loadedmetadata', () => { v.play().catch(() => { }); }, { once: true });
  };
  if (!useNative && /\.m3u8(\?|$)/i.test(url)) {
    loadHls().then(Hls => {
      if (settled || PL.embedMode || PL.sIdx !== sIdx || PL.eIdx !== eIdx) return;
      if (!Hls || !Hls.isSupported()) { nativePlay(); return; }
      const hls = new Hls({
        loader: offlineLoader(Hls),
        maxBufferLength: 30,
        manifestLoadingTimeOut: 9000,
        manifestLoadingMaxRetry: 1,
        fragLoadingMaxRetry: 2
      });
      PL.hls = hls;
      hls.loadSource(url);
      hls.attachMedia(v);
      hls.on(Hls.Events.MANIFEST_PARSED, () => { buildQualChips(hls); v.play().catch(() => { }); });
      hls.on(Hls.Events.ERROR, (_, d) => {
        if (!d.fatal) return;
        if (d.type === Hls.ErrorTypes.MEDIA_ERROR) { try { hls.recoverMediaError(); return; } catch (e) { } }
        onFail();
      });
    }).catch(() => { if (!settled) nativePlay(); });
  } else {
    nativePlay();
  }
  v.addEventListener('playing', markPlay, { once: true });
  // replace (not stack) the canplay listener so it does not accumulate per episode
  if (PL.onCanplay) v.removeEventListener('canplay', PL.onCanplay);
  PL.onCanplay = () => { if (v.readyState >= 2) markPlay(); };
  v.addEventListener('canplay', PL.onCanplay);
}

function startEmbed(url) {
  PL.embedMode = true;
  const v = $('#video'), em = $('#embed');
  v.pause(); v.hidden = true;
  em.hidden = false;
  em.src = url;
  $('#toolRow').hidden = true;
  status('', false);
}

function fail(msg, sIdx, eIdx, failedUrl) {
  const server = PL.servers[sIdx];
  const ep = server && server.data[eIdx];
  // try another server for the same movie
  const nextServer = PL.servers.findIndex((s, i) => i !== sIdx && s.data[eIdx] && (s.data[eIdx].m3u8 || s.data[eIdx].embed) && !PL.dead.has('s' + i));
  if (nextServer > -1) {
    status('Đang chuyển nguồn khác…');
    setTimeout(() => playAt(nextServer, Math.min(eIdx, PL.servers[nextServer].data.length - 1)), 350);
    return;
  }
  status('', false);
  $('#pError').hidden = false;
  $('#pErrorText').textContent = msg + ' Thử đổi nguồn hoặc mở lại sau ít phút. Nếu đang bật VPN hoặc iCloud Private Relay, hãy tắt cho trang này rồi bấm Thử lại.';
  const alt = $('#pAlt');
  if (ep && ep.embed && !PL.embedMode) {
    alt.hidden = false;
    alt.onclick = () => startEmbed(ep.embed);
  } else {
    alt.hidden = true;
  }
  $('#pRetry').onclick = () => { PL.dead.delete('s' + sIdx); playAt(sIdx, eIdx); };
  $('#pOther').onclick = () => {
    let i = (sIdx + 1) % PL.servers.length;
    let turns = 0;
    while (turns < PL.servers.length && !PL.servers[i].data[eIdx]) { i = (i + 1) % PL.servers.length; turns++; }
    PL.dead.delete('s' + i);
    playAt(i, Math.min(eIdx, PL.servers[i].data.length - 1));
  };
}

// After watching, refresh the (still open) detail page in place: watch button
// label/resume target, resume note and the highlighted episode. No refetch and
// no scrolling of the main page.
function refreshDetailAfterWatch() {
  const sess = PL.session;
  if (!sess || !sess.movie || $('#view-detail').hidden) return;
  const slug = sess.movie.slug;
  const seg = ((location.hash || '').slice(2).split('?')[0]).split('/').filter(Boolean);
  if (seg[0] !== 'phim' || decodeURIComponent(seg[1] || '') !== slug) return;
  const m = sess.movie;
  const servers = m.episodes || [];
  if (!servers.length) return;
  const hs = HIST.get(slug);
  let si = Math.min(Math.max(0, hs ? (hs.sIdx || 0) : (sess.sIdx || 0)), servers.length - 1);
  let ei = Math.min(Math.max(0, hs ? (hs.eIdx || 0) : (sess.eIdx || 0)), Math.max(0, (servers[si].data || []).length - 1));

  const wb = $('#watchBtn');
  if (wb) {
    wb.textContent = '▶ ' + (hs ? ('Xem tiếp' + (histEps(hs) ? ' ' + histEps(hs) : '')) : 'Xem phim');
    wb.onclick = () => openPlayer(m, hs ? si : 0, hs ? ei : 0, hs ? (hs.time || 0) : 0);
  }
  const wsOld = $('#watchStart');
  if (hs && !wsOld && wb) {
    const ws = document.createElement('button');
    ws.className = 'btn ghost';
    ws.id = 'watchStart';
    ws.textContent = '↺ Xem từ đầu';
    ws.onclick = () => openPlayer(m, 0, 0, 0);
    wb.after(ws);
  } else if (!hs && wsOld) {
    wsOld.remove();
  }

  const da = document.querySelector('.dactions');
  let note = document.querySelector('.resume-note');
  if (hs && da) {
    if (!note) {
      note = document.createElement('p');
      note.className = 'resume-note';
      da.after(note);
    }
    note.innerHTML = `Bạn đang xem dở ${histEps(hs) ? `<b>${esc(histEps(hs))}</b> ` : ''}· ${esc(fmtClock(hs.time))}${histLeft(hs) ? ' · ' + esc(histLeft(hs)) : ''}`;
  } else if (!hs && note) {
    note.remove();
  }

  $$('#dServerTabs .chip').forEach(c => c.classList.toggle('on', +c.dataset.s === si));
  const box = $('#dEps'), s = servers[si];
  if (box && s) {
    box.innerHTML = s.data.map((e, i) => `<button class="ep${hs && i === ei ? ' on' : ''}" data-s="${si}" data-e="${i}">${esc(e.name || ('Tập ' + (i + 1)))}${e.m3u8 && typeof OFFLINE !== 'undefined' && OFFLINE.has(e.m3u8) ? ' ⤓' : ''}</button>`).join('');
    $$('#dEps .ep').forEach(b => b.onclick = () => openPlayer(m, +b.dataset.s, +b.dataset.e));
  }
}

function teardownPlayer() {
  if (PL.closeTimer) { clearTimeout(PL.closeTimer); PL.closeTimer = null; }
  PL.closing = false;
  PL.historyPushed = false;
  const v = $('#video');
  if (PL.movie) {
    PL.session = { movie: PL.movie, sIdx: PL.sIdx, eIdx: PL.eIdx, time: v.currentTime || 0 };
    HIST.save(PL.movie, PL.sIdx, PL.eIdx, v.currentTime, v.duration);
  }
  $('#player').hidden = true;
  document.body.style.overflow = '';
  $('#toolRow').hidden = true;
  // Full teardown: pause, drop src, destroy hls.js. A reopened player always
  // loads fresh, so seeking keeps working (never reuse a dead stage).
  stageReset();
  PL.movie = null;
  refreshDetailAfterWatch();
  if (!$('#view-home').hidden) renderContinueRail();
  const y = scrollMem.get(curHash);
  if (y != null && Math.abs(window.scrollY - y) > 2) {
    restoringScroll = true;
    window.scrollTo({ top: y, left: 0, behavior: 'instant' });
    setTimeout(() => { restoringScroll = false; }, 60);
  }
}

// Close via the UI buttons: go back through history when we pushed the player
// entry, so Back/Forward stay consistent; teardown then happens in popstate.
function requestClosePlayer() {
  if ($('#player').hidden || PL.closing) return;
  PL.closing = true;
  if (PL.historyPushed) {
    PL.closeTimer = setTimeout(() => { if (!$('#player').hidden && PL.closing) teardownPlayer(); }, 600);
    try { history.back(); } catch (e) { teardownPlayer(); }
  } else {
    teardownPlayer();
  }
}

// Browser/Android Back while the player is open closes it (back to the movie
// page); Forward reopens it at the saved episode/position.
function bindPlayerHistory() {
  window.addEventListener('popstate', (e) => {
    const isEntry = !!(e.state && e.state.mtdey === 'player');
    const open = !$('#player').hidden;
    if (open && !isEntry) { teardownPlayer(); return; }
    if (!open && isEntry && PL.session && PL.session.movie) {
      openPlayer(PL.session.movie, PL.session.sIdx || 0, PL.session.eIdx || 0, PL.session.time || 0, { fromHistory: true });
    }
  });
}

/* ================= GLOBAL BINDINGS ================= */
function bindChrome() {
  const v = $('#video');
  const saveNow = () => {
    if (!PL.movie) return;
    HIST.save(PL.movie, PL.sIdx, PL.eIdx, v.currentTime, v.duration);
  };
  v.addEventListener('timeupdate', () => {
    if (!PL.movie) return;
    const now = Date.now();
    if (now - (PL.lastSave || 0) < 5000) return;
    PL.lastSave = now;
    saveNow();
  });
  v.addEventListener('pause', saveNow);
  v.addEventListener('ended', () => { saveNow(); showNextUp(); });

  // Skip-intro button appears only during the opening minutes of long episodes
  v.addEventListener('timeupdate', () => {
    const skip = $('#skipIntro');
    if (PL.skipUsed || PL.embedMode || !PL.movie || !isFinite(v.duration) || v.duration <= 300) {
      skip.hidden = true;
      return;
    }
    skip.hidden = !(v.currentTime > 5 && v.currentTime < CFG.skipIntroSec + 10);
  });
  $('#skipIntro').onclick = () => {
    PL.skipUsed = true;
    $('#skipIntro').hidden = true;
    v.currentTime = Math.min(v.currentTime + CFG.skipIntroSec, Math.max(0, (v.duration || 0) - 1));
  };

  const cc = $('#contClear');
  if (cc) cc.onclick = () => {
    if (confirm('Xoá toàn bộ lịch sử xem trên máy này?')) { HIST.clear(); renderContinueRail(); }
  };

  $('#pClose').onclick = requestClosePlayer;
  $('#player').addEventListener('click', e => { if (e.target.id === 'player') requestClosePlayer(); });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      if (!$('#player').hidden) requestClosePlayer();
      return;
    }
    if ($('#player').hidden || PL.embedMode) return;
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return;
    switch (e.key) {
      case 'ArrowRight':
        if (isFinite(v.duration)) v.currentTime = Math.min(v.currentTime + 5, v.duration - 1);
        break;
      case 'ArrowLeft':
        v.currentTime = Math.max(0, v.currentTime - 5);
        break;
      case ' ':
        e.preventDefault();
        if (v.paused) v.play().catch(() => { }); else v.pause();
        break;
      case 'f': case 'F':
        toggleFullscreen();
        break;
      case 'n': case 'N':
        $('#pNext').click();
        break;
      case 'p': case 'P':
        $('#pPrev').click();
        break;
    }
  });

  $('#nextUpGo').onclick = () => { cancelNextUp(); playAt(PL.sIdx, PL.eIdx + 1); };
  $('#nextUpCancel').onclick = cancelNextUp;

  $('#pipBtn').onclick = async () => {
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else await $('#video').requestPictureInPicture();
    } catch (e) { }
  };
  $('#pPrev').onclick = () => { if (PL.eIdx > 0) playAt(PL.sIdx, PL.eIdx - 1); };
  $('#pNext').onclick = () => {
    const s = PL.servers[PL.sIdx];
    if (s && PL.eIdx < s.data.length - 1) playAt(PL.sIdx, PL.eIdx + 1);
  };

  const input = $('#search');
  const go = () => {
    const q = input.value.trim();
    if (q) { setHash('#/tim-kiem?q=' + encodeURIComponent(q)); input.blur(); }
  };
  $('#searchBtn').onclick = go;
  input.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });

  $('#burger').onclick = () => $('#mainnav').classList.toggle('open');

  $('#loadMore').onclick = () => { catState.page++; loadCatalogPage(); };
  $('#sMore').onclick = () => { searchState.page++; fetchSearch(false); };
}

function markNav(name) {
  $$('.mainnav a').forEach(a => a.classList.toggle('active', a.dataset.nav === name));
}

/* ================= NAVIGATION MEMORY (Back / Forward) ================= */
// Scroll positions and list snapshots per hash, so Back/Forward land where the
// user left off instead of reloading the top of the page. The player gets its
// own history entry (see openPlayer), so Back first closes the player and
// stays on the movie page; only a second Back leaves the page.
const scrollMem = new Map();
const snapMem = new Map();
let navStack = [location.hash || '#/'];
let navIndex = 0;
let curHash = navStack[0];
let navKind = 'fresh'; // 'fresh' | 'back' | 'forward' for the route() in flight
let pendingRestoreY = null;
let restoringScroll = false;

function saveScrollFor(hash) {
  try {
    scrollMem.set(hash, window.scrollY || 0);
    while (scrollMem.size > 30) scrollMem.delete(scrollMem.keys().next().value);
  } catch (e) { }
}

function setSnap(hash, snap) {
  if (snapMem.has(hash)) snapMem.delete(hash);
  snapMem.set(hash, snap);
  while (snapMem.size > 8) snapMem.delete(snapMem.keys().next().value);
}

function getSnap(hash, kind) {
  const s = snapMem.get(hash);
  return s && s.kind === kind ? s : null;
}

// Capture the rendered list for a hash we are leaving, so coming Back to it
// can restore the exact page (loaded pages included) without refetching.
function saveSnapshotFor(hash) {
  const path = String(hash).split('?')[0];
  if (path === '#/ds') {
    const grid = $('#catGrid');
    if (grid && grid.children.length) {
      setSnap(hash, {
        kind: 'catalog', grid: grid.innerHTML,
        title: $('#catTitle').textContent, sub: $('#catSub').innerHTML,
        page: catState.page, totalPages: catState.totalPages,
        loadHidden: $('#loadMore').hidden, emptyHidden: $('#catEmpty').hidden
      });
    }
  } else if (path === '#/tim-kiem') {
    const grid = $('#sGrid');
    if (grid && grid.children.length) {
      setSnap(hash, {
        kind: 'search', grid: grid.innerHTML,
        title: $('#sTitle').textContent, sub: $('#sSub').innerHTML,
        page: searchState.page, total: searchState.total,
        moreHidden: $('#sMore').hidden
      });
    }
  } else if (path === '#/rophim') {
    const wrap = $('#roSections');
    if (wrap && wrap.children.length && !wrap.innerHTML.includes('Đang tải')) {
      setSnap(hash, { kind: 'rophim', html: wrap.innerHTML, sub: $('#roSub').textContent, hasBack: !!$('#roBack') });
    }
  }
}

function applyPendingScroll() {
  if (pendingRestoreY == null) return;
  const y = pendingRestoreY;
  pendingRestoreY = null;
  restoringScroll = true;
  window.scrollTo({ top: y, left: 0, behavior: 'instant' });
  requestAnimationFrame(() => {
    window.scrollTo({ top: y, left: 0, behavior: 'instant' });
    setTimeout(() => { restoringScroll = false; saveScrollFor(curHash); }, 60);
  });
}

async function onHashNav() {
  const newHash = location.hash || '#/';
  saveScrollFor(curHash);
  saveSnapshotFor(curHash);
  let kind = 'fresh';
  if (navIndex > 0 && newHash === navStack[navIndex - 1]) { kind = 'back'; navIndex--; }
  else if (navIndex < navStack.length - 1 && newHash === navStack[navIndex + 1]) { kind = 'forward'; navIndex++; }
  else { navStack.length = navIndex + 1; navStack.push(newHash); navIndex++; }
  curHash = newHash;
  navKind = kind;
  pendingRestoreY = kind !== 'fresh' && scrollMem.has(newHash) ? scrollMem.get(newHash) : null;
  try { await route(); } finally { navKind = 'fresh'; }
  applyPendingScroll();
}

/* ================= ROUTER ================= */
const BASE_TITLE = document.title;

async function route() {
  navSeq++;
  stopHero();
  document.title = BASE_TITLE;
  const h = location.hash || '#/';
  const [path, query] = h.slice(2).split('?');
  const params = new URLSearchParams(query || '');
  const seg = path.split('/').filter(Boolean);

  // hide all views
  ['home', 'catalog', 'search', 'detail', 'history', 'rophim'].forEach(v => $('#view-' + v).hidden = true);
  $('#mainnav').classList.remove('open');

  if (seg[0] === 'phim' && seg[1]) {
    $('#view-detail').hidden = false;
    markNav('');
    await renderDetail(decodeURIComponent(seg[1]));
    return;
  }
  if (seg[0] === 'ds') {
    $('#view-catalog').hidden = false;
    markNav(params.get('type') === 'phim-le' ? 'le' : params.get('type') === 'phim-bo' ? 'bo' : params.get('type') === 'hoat-hinh' ? 'hh' : 'rap');
    await renderCatalog(params);
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    return;
  }
  if (seg[0] === 'tim-kiem') {
    $('#view-search').hidden = false;
    markNav('');
    await renderSearch(params);
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    return;
  }
  if (seg[0] === 'rophim') {
    $('#view-rophim').hidden = false;
    markNav('ro');
    renderRoPhim();
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    return;
  }
  if (seg[0] === 'lich-su') {
    $('#view-history').hidden = false;
    markNav('hist');
    renderHistory();
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    return;
  }
  $('#view-home').hidden = false;
  markNav('home');
  renderContinueRail();
  if (!$('#rails').children.length) await renderHome();
}

/* ================= BOOTSTRAP ================= */
(async function init() {
  // do not let the browser restore a stale horizontal offset on reload
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  bindChrome();
  upgradeMetaUrls();
  const tb = $('#themeBtn');
  if (tb) tb.onclick = () => THEME.toggle();
  renderFavRail();
  // PWA: cache the app shell so repeat visits open instantly
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => { });
  fetch(RO_PROXY + '/healthz', { mode: 'no-cors', cache: 'no-store' }).catch(() => { }); // wake the proxy early (free tier sleeps when idle)
  bindPlayerHistory();
  let scrollTimer = null;
  window.addEventListener('scroll', () => {
    if (restoringScroll || scrollTimer) return;
    scrollTimer = setTimeout(() => { scrollTimer = null; if (!restoringScroll) saveScrollFor(curHash); }, 120);
  }, { passive: true });
  window.addEventListener('pagehide', () => saveScrollFor(curHash));
  window.addEventListener('hashchange', onHashNav);
  await route();

  // footer taxonomy links; fall back to the static chip lists when the API is down
  try {
    const [cats, countries] = await Promise.all([API.taxa('the-loai'), API.taxa('quoc-gia')]);
    $('#footCats').innerHTML = cats.slice(0, 14).map(c => `<a href="#/ds?type=phim-le&category=${encodeURIComponent(c.slug)}&catname=${encodeURIComponent(c.name)}">${esc(c.name)}</a>`).join('');
    $('#footCountries').innerHTML = countries.slice(0, 14).map(c => `<a href="#/ds?type=phim-le&country=${encodeURIComponent(c.slug)}">${esc(c.name)}</a>`).join('');
  } catch (e) {
    $('#footCats').innerHTML = TYPE_CHIPS.map(([s, n]) => `<a href="#/ds?type=${encodeURIComponent(s)}">${esc(n)}</a>`).join('');
    $('#footCountries').innerHTML = COUNTRY_CHIPS.map(([s, n]) => `<a href="#/ds?type=phim-le&country=${encodeURIComponent(s)}">${esc(n)}</a>`).join('');
  }
})();
