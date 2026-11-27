/* IQFoil Tools : carnet de matos IQFoil.
 * Tout est stocké sur le téléphone (localStorage). Pense à faire un export de sauvegarde de temps en temps.
 * Pour ajouter un module plus tard : ajoute une entrée dans MODULES, une fonction viewXxx() et sa route dans route().
 */
'use strict';

// ---------- Config ----------
const STORE_KEY = 'iqft.data.v2';

const CATEGORIES = [
  { id: 'aile-avant', label: 'Ailes avant', one: 'Aile avant' },
  { id: 'stab', label: 'Stabilisateurs', one: 'Stabilisateur' },
  { id: 'mat-foil', label: 'Shafts', one: 'Shaft' },
  { id: 'fuselage', label: 'Fuselages', one: 'Fuselage' },
  { id: 'voile', label: 'Voiles', one: 'Voile' },
  { id: 'mat-voile', label: 'Mâts de voile', one: 'Mât de voile' },
  { id: 'wishbone', label: 'Wishbones', one: 'Wishbone' },
  { id: 'planche', label: 'Planches', one: 'Planche' },
  { id: 'autre', label: 'Autre', one: 'Autre' }
];
const catById = (id) => CATEGORIES.find((c) => c.id === id) || CATEGORIES[CATEGORIES.length - 1];

// Statuts repris du Google Sheet « Materiel ».
const STATUSES = [
  { id: 'reference', label: 'Référence', tone: 'ref' },
  { id: 'a-tester', label: 'À tester', tone: 'todo' },
  { id: 'a-retester', label: 'À retester', tone: 'todo' },
  { id: '', label: 'Sans statut', tone: '' },
  { id: 'vendu', label: 'Vendu / HS', tone: 'off' }
];
const statusById = (id) => STATUSES.find((s) => s.id === (id || '')) || STATUSES[3];
const STATUS_ORDER = ['reference', 'a-tester', 'a-retester', '', 'vendu'];

// Inventaire de départ (optionnel) : data/inventaire.csv, chargé au premier lancement s'il existe.
// Ce fichier reste en local (il n'est pas publié sur GitHub).
const SEED_URL = 'data/inventaire.csv';

const MODULES = [
  {
    id: 'matos', title: 'Matos', ready: true, route: '#/matos',
    desc: 'Inventaire et ressentis',
    icon: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 15c4-1 8-1 18 0"/><path d="M12 4v11"/><path d="M8 20h8"/><path d="M12 15v5"/></svg>'
  },
  {
    id: 'journal', title: 'Journal de séance', ready: false,
    desc: 'Débrief vocal après la nav, analysé par l\'IA',
    icon: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0"/><path d="M12 18v3"/></svg>'
  }
];

// ---------- Données ----------
let DB = { version: 2, gear: [] };
function save() { localStorage.setItem(STORE_KEY, JSON.stringify(DB)); }
function load() {
  const raw = localStorage.getItem(STORE_KEY);
  if (raw) {
    try {
      const d = JSON.parse(raw);
      if (d && Array.isArray(d.gear)) { DB = d; return; }
    } catch (e) { /* données illisibles : on recharge l'inventaire initial */ }
  }
  DB = { version: 2, gear: [] };
  save();
  // Premier lancement : on charge l'inventaire de départ s'il est présent.
  fetch(SEED_URL, { cache: 'no-store' })
    .then((r) => (r.ok ? r.text() : ''))
    .then((t) => { if (t && !DB.gear.length) { importCSV(t, null, 'Inventaire'); route(); } })
    .catch(() => {});
}

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const getGear = (id) => DB.gear.find((g) => g.id === id);

// ---------- Utilitaires ----------
const $view = document.getElementById('view');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const score = (n) => (n ? `<span class="score">${n}<i>/5</i></span>` : '');
const fmtDate = (iso) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
const today = () => new Date().toISOString().slice(0, 10);
const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[’'`´"«»()\[\],;:!?./\_-]/g, ' ').replace(/\s+/g, ' ').trim();
const gearTitle = (g) => g.name || [g.size, g.brand, g.model].filter(Boolean).join(' ') || catById(g.category).one;
const statusTag = (g) => {
  const s = statusById(g.status);
  return s.id ? `<span class="status ${s.tone}">${esc(s.label)}</span>` : '';
};

function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove('show'), 2400);
}

// Logo : monogramme « iQ » souligné de bleu (même dessin que l'icône de l'appli).
const LOGO_MARK = '<span class="logo-mark" aria-hidden="true">iQ</span>';
const LOGO = `<span class="logo">${LOGO_MARK}<span class="logo-word">IQFoil<b>Tools</b></span></span>`;

function setHeader(title, { back = null, action = null, logo = false } = {}) {
  const h = document.getElementById('title');
  if (logo) h.innerHTML = LOGO; else h.textContent = title;
  const b = document.getElementById('backBtn');
  b.hidden = !back;
  b.onclick = back ? () => { location.hash = back; } : null;
  const a = document.getElementById('actionBtn');
  a.hidden = !action;
  a.innerHTML = action ? action.icon : '';
  a.setAttribute('aria-label', action ? action.label : '');
  a.onclick = action ? action.onClick : null;
}

const ICON_DATA = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><ellipse cx="12" cy="6" rx="7" ry="3"/><path d="M5 6v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3"/></svg>';
const ICON_PLUS = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>';
const ICON_CHEV = '<svg class="chev" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M9 5l7 7-7 7"/></svg>';
const ICON_MIC = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';
const ICON_SHARE = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7 8l5-5 5 5"/><path d="M5 13v7h14v-7"/></svg>';
const ICON_EDIT = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16v4z"/></svg>';

// ---------- Dictée vocale ----------
// Utilise la reconnaissance vocale du navigateur si dispo (Safari iOS, Chrome).
// Sinon, on rappelle d'utiliser le micro du clavier iPhone, qui marche partout.
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let activeRec = null;
const MIC_LABEL = 'Dicter le ressenti';

function attachMic(btn, textarea, label = MIC_LABEL) {
  if (!SR) {
    btn.addEventListener('click', () => {
      textarea.focus();
      toast('Utilise le micro du clavier pour dicter');
    });
    return;
  }
  btn.addEventListener('click', () => {
    if (activeRec) { activeRec.stop(); return; }
    const rec = new SR();
    rec.lang = 'fr-FR';
    rec.continuous = true;
    rec.interimResults = true;
    const base = textarea.value ? textarea.value.replace(/\s*$/, ' ') : '';
    rec.onresult = (ev) => { textarea.value = base + transcriptOf(ev.results); };
    rec.onerror = (ev) => {
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') toast('Micro refusé : autorise-le, ou utilise le micro du clavier');
      else if (ev.error !== 'aborted' && ev.error !== 'no-speech') toast('Dictée interrompue (' + ev.error + ')');
    };
    rec.onend = () => {
      activeRec = null;
      textarea.value = textarea.value.trim();
      btn.classList.remove('rec');
      btn.querySelector('span').textContent = label;
    };
    try {
      rec.start();
      activeRec = rec;
      btn.classList.add('rec');
      btn.querySelector('span').textContent = 'Écoute en cours · toucher pour arrêter';
    } catch (e) {
      toast('Dictée indisponible : utilise le micro du clavier');
    }
  });
}
function stopMic() { if (activeRec) activeRec.stop(); }

// Texte complet dicté. Safari iOS renvoie parfois des résultats cumulés (« souple », « souple et rapide ») :
// on garde seulement la version la plus longue de chaque morceau pour éviter les doublons.
function transcriptOf(results) {
  const out = [];
  for (const r of results) {
    const t = r[0].transcript.trim();
    if (!t) continue;
    const last = out[out.length - 1];
    if (last && t.toLowerCase().startsWith(last.toLowerCase())) out[out.length - 1] = t;
    else if (!(last && last.toLowerCase().startsWith(t.toLowerCase()))) out.push(t);
  }
  return out.join(' ');
}

// N° de série dicté : chiffres en lettres → chiffres, « tiret » → « - », lettres épelées regroupées, majuscules.
const DIGIT_WORDS = { zero: '0', 'zéro': '0', un: '1', une: '1', deux: '2', trois: '3', quatre: '4', cinq: '5', six: '6', sept: '7', huit: '8', neuf: '9' };
function formatSerial(t) {
  let v = ' ' + t.toLowerCase() + ' ';
  v = v.replace(/\s(tiret|trait d.union|moins)\s/g, '-').replace(/\s(slash|barre)\s/g, '/').replace(/\s(espace)\s/g, ' ');
  v = v.replace(/[\p{L}]+/gu, (w) => DIGIT_WORDS[w] ?? w);
  v = v.replace(/[.,;:!?]/g, ' ').replace(/\s+/g, ' ').trim().toUpperCase();
  v = v.replace(/\b([A-Z])(?: (?=[A-Z]\b))/g, '$1'); // « S C 044 » → « SC 044 »
  v = v.replace(/\b(\d)(?: (?=\d\b))/g, '$1'); // chiffres épelés un par un : « 0 4 4 » → « 044 »
  return v.replace(/\s*-\s*/g, '-');
}

// Dictée dans un champ précis (une phrase courte, puis arrêt automatique).
function dictateInto(input, { format = (t) => t, append = false } = {}) {
  if (!SR) { input.focus(); toast('Utilise le micro du clavier pour dicter'); return; }
  if (activeRec) {
    const same = activeRec._input === input;
    activeRec.abort();
    activeRec = null;
    if (same) return; // re-toucher le micro du même champ = arrêter
  }
  const wrap = input.closest('.field');
  const rec = new SR();
  rec.lang = 'fr-FR';
  rec.continuous = false;
  rec.interimResults = true;
  const base = append && input.value.trim() ? input.value.trim() + ' ' : '';
  rec.onresult = (ev) => { input.value = base + format(transcriptOf(ev.results)); input.dispatchEvent(new Event('input')); };
  rec.onerror = (ev) => {
    if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') toast('Micro refusé : autorise-le dans Réglages › Safari, ou utilise le micro du clavier');
    else if (ev.error === 'no-speech') toast('Rien entendu, réessaie');
    else if (ev.error !== 'aborted') toast('Dictée interrompue (' + ev.error + ')');
  };
  rec._input = input;
  rec.onend = () => { if (activeRec === rec) activeRec = null; wrap && wrap.classList.remove('listening'); };
  try {
    rec.start();
    activeRec = rec;
    wrap && wrap.classList.add('listening');
  } catch (e) {
    toast('Dictée indisponible : utilise le micro du clavier');
  }
}

const MIC_FIELD = (name) => `<button type="button" class="field-mic" data-mic="${name}" aria-label="Dicter"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg></button>`;
const MIC_BTN = `<button type="button" class="mic" id="micBtn"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg><span>${MIC_LABEL}</span></button>`;

// ---------- Accueil ----------
// Photo d'accueil : img/hero-default.jpg si présente (non publiée), remplaçable depuis le téléphone.
const NAME_KEY = 'iqft.name';
const PHOTO_KEY = 'iqft.photo';
const DEFAULT_PHOTO = 'img/hero-default.jpg';
const ICON_CAM = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>';

// Réduit la photo choisie (max 1400 px, JPEG) pour qu'elle tienne dans le stockage du téléphone.
function resizePhoto(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, 1400 / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('image illisible')); };
    img.src = url;
  });
}

async function setPhotoFromFile(file) {
  if (!file) return;
  try {
    const data = await resizePhoto(file);
    localStorage.setItem(PHOTO_KEY, data);
    toast('Photo mise à jour');
  } catch (err) {
    toast(err.name === 'QuotaExceededError' ? 'Photo trop lourde pour le stockage' : 'Photo impossible : ' + err.message);
  }
  route();
}
function viewHome() {
  setHeader('IQFoil Tools', { logo: true, action: { icon: ICON_DATA, label: 'Données', onClick: () => { location.hash = '#/donnees'; } } });
  $view.innerHTML = `
    <div class="banner">
      <img class="hero-art" src="${localStorage.getItem(PHOTO_KEY) || DEFAULT_PHOTO}" alt="" onerror="this.remove()">
      <label class="photo-btn">${ICON_CAM}<span>Photo</span><input type="file" id="photoIn" accept="image/*" hidden></label>
      <div class="banner-txt">
        <h2>${esc(localStorage.getItem(NAME_KEY) || 'Mon matos IQFoil')}</h2>
      </div>
    </div>
    <div class="eyebrow" style="margin-bottom:8px">Modules</div>
    <div class="modules">
      ${MODULES.map((m) => `
        <${m.ready ? 'a href="' + m.route + '"' : 'div'} class="module ${m.ready ? '' : 'soon'}">
          <div class="ico">${m.icon}</div>
          <div><h3>${esc(m.title)}${m.ready ? '' : '<span class="tag">Bientôt</span>'}</h3><p>${esc(m.desc)}</p></div>
          ${m.ready ? ICON_CHEV : ''}
        </${m.ready ? 'a' : 'div'}>`).join('')}
    </div>
    ${backupHtml()}
    ${recentHtml()}
    <button class="link-btn" id="shareApp">${ICON_SHARE}Partager l'appli</button>`;
  document.getElementById('photoIn').onchange = (e) => setPhotoFromFile(e.target.files[0]);
  document.getElementById('bkBtn').onclick = saveBackup;
  document.getElementById('shareApp').onclick = shareApp;
}

// Bloc « Sauvegarde » de l'accueil, avec rappel après 7 jours (ou si jamais sauvegardé alors qu'il y a du matos).
function backupHtml() {
  const a = backupAge();
  const stale = DB.gear.length > 0 && (a === null || a >= BACKUP_DAYS);
  return `<div class="backup ${stale ? 'stale' : ''}">
    <div>
      <div class="eyebrow">Sauvegarde iCloud</div>
      <div class="backup-when">${esc(backupLabel())}${stale ? ' · pense à sauvegarder' : ''}</div>
    </div>
    <button class="small-btn ${stale ? 'primary' : ''}" id="bkBtn">Sauvegarder</button>
  </div>`;
}

// Les 3 derniers ressentis, toutes pièces confondues.
function recentHtml() {
  const recent = DB.gear.flatMap((g) => (g.notes || []).map((n) => ({ g, n })))
    .sort((a, b) => b.n.date.localeCompare(a.n.date)).slice(0, 3);
  if (!recent.length) return '';
  return `<div class="eyebrow" style="margin:24px 0 8px">Derniers ressentis</div>
    <div class="list-box">${recent.map(({ g, n }) => `
      <a class="card" href="#/matos/${g.id}">
        <div class="card-main">
          <div class="name">${esc(gearTitle(g))} <span class="serial">· ${esc(catById(g.category).one)}</span></div>
          <div class="last">${esc(n.text)}</div>
        </div>
        <div class="card-side"><span class="serial">${esc(n.source || new Date(n.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }))}</span>${score(n.rating)}</div>
      </a>`).join('')}</div>`;
}

// ---------- Liste du matos ----------
let listState = { q: '', cat: 'tout', status: 'tout' };

function viewList() {
  setHeader('Matos', { back: '#/' });
  const usedCats = CATEGORIES.filter((c) => DB.gear.some((g) => g.category === c.id));
  const statusChips = [
    { id: 'tout', label: 'Tous statuts' },
    { id: 'reference', label: 'Référence' },
    { id: 'test', label: 'À tester' },
    ...(DB.gear.some((g) => g.status === 'vendu') ? [{ id: 'vendu', label: 'Vendu / HS' }] : [])
  ];
  const count = (st) => DB.gear.filter((g) => (g.status || '') === st).length;
  $view.innerHTML = `
    <div class="stats">
      <div><b>${DB.gear.filter((g) => g.status !== 'vendu').length}</b><span>Pièces</span></div>
      <div><b>${count('reference')}</b><span>Références</span></div>
      <div><b>${count('a-tester') + count('a-retester')}</b><span>À tester</span></div>
    </div>
    <div class="search-wrap">
      <input class="search" id="q" type="search" inputmode="search" enterkeyhint="search" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" placeholder="Rechercher un nom, un n° de série, un ressenti" value="${esc(listState.q)}">
      <button type="button" class="search-clear" id="qClear" aria-label="Effacer" ${listState.q ? '' : 'hidden'}>×</button>
    </div>
    <div class="chips" id="chips">
      <button class="chip ${listState.cat === 'tout' ? 'on' : ''}" data-cat="tout">Tout</button>
      ${usedCats.map((c) => `<button class="chip ${listState.cat === c.id ? 'on' : ''}" data-cat="${c.id}">${esc(c.label)}</button>`).join('')}
    </div>
    <div class="chips sub" id="schips">
      ${statusChips.map((s) => `<button class="chip ${listState.status === s.id ? 'on' : ''}" data-st="${s.id}">${esc(s.label)}</button>`).join('')}
    </div>
    <div id="list"></div>
    <div class="fab-row">
      <button class="fab" id="fab" aria-label="Ajouter du matos">${ICON_PLUS}Ajouter</button>
    </div>`;

  const renderList = () => {
    const q = norm(listState.q);
    // Pendant une recherche, on cherche dans tout le matos (les filtres sont ignorés).
    document.getElementById('chips').classList.toggle('dim', !!q);
    document.getElementById('schips').classList.toggle('dim', !!q);
    document.getElementById('qClear').hidden = !listState.q;
    const items = DB.gear.filter((g) => {
      const st = g.status || '';
      if (q) {
        const hay = norm([g.name, g.serial, g.qr, serialDateLabel(g), g.brand, g.model, g.size, g.year, g.remark, catById(g.category).one, catById(g.category).label, statusById(g.status).label,
          ...(g.specs || []).map((s) => s.k + ' ' + s.v), ...(g.notes || []).map((n) => n.text + ' ' + (n.spot || '') + ' ' + (n.wind || ''))].join(' '));
        const hayTight = hay.replace(/\s+/g, '');
        return q.split(' ').every((w) => hay.includes(w) || hayTight.includes(w));
      }
      if (listState.status === 'tout' && st === 'vendu') return false;
      if (listState.status === 'reference' && st !== 'reference') return false;
      if (listState.status === 'test' && st !== 'a-tester' && st !== 'a-retester') return false;
      if (listState.status === 'vendu' && st !== 'vendu') return false;
      if (listState.cat !== 'tout' && g.category !== listState.cat) return false;
      return true;
    });
    const el = document.getElementById('list');
    if (!DB.gear.length) {
      el.innerHTML = `<div class="empty"><p>Aucun matos enregistré.</p><a class="btn" href="#/donnees">Importer un CSV</a></div>`;
      return;
    }
    if (!items.length) { el.innerHTML = `<div class="empty">Aucun résultat pour « ${esc(listState.q.trim())} ».</div>`; return; }
    el.innerHTML = (q ? `<div class="result-count">${items.length} résultat${items.length > 1 ? 's' : ''}</div>` : '') + CATEGORIES.map((c) => {
      const inCat = items.filter((g) => g.category === c.id).sort((a, b) =>
        STATUS_ORDER.indexOf(a.status || '') - STATUS_ORDER.indexOf(b.status || '') || gearTitle(a).localeCompare(gearTitle(b), 'fr', { numeric: true }));
      if (!inCat.length) return '';
      return `<div class="group-title eyebrow"><span>${esc(c.label)}</span><span>${inCat.length}</span></div><div class="list-box">${inCat.map(cardHtml).join('')}</div>`;
    }).join('');
  };

  const qIn = document.getElementById('q');
  qIn.addEventListener('input', () => { listState.q = qIn.value; renderList(); });
  qIn.addEventListener('search', () => { listState.q = qIn.value; renderList(); });
  qIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') qIn.blur(); });
  document.getElementById('qClear').onclick = () => { qIn.value = ''; listState.q = ''; renderList(); qIn.focus(); };
  document.getElementById('chips').addEventListener('click', (e) => {
    const b = e.target.closest('.chip'); if (!b) return;
    listState.cat = b.dataset.cat; viewList();
  });
  document.getElementById('schips').addEventListener('click', (e) => {
    const b = e.target.closest('.chip'); if (!b) return;
    listState.status = b.dataset.st; viewList();
  });
  document.getElementById('list').addEventListener('click', (e) => {
    const c = e.target.closest('.card');
    if (c) location.hash = '#/matos/' + c.dataset.id;
  });
  document.getElementById('fab').onclick = () => {
    location.hash = '#/matos/nouveau' + (listState.cat !== 'tout' ? '?cat=' + listState.cat : '');
  };
  renderList();
}

// Cherche un bloc de 6 chiffres AAMMJJ dans le n° de série (puis le QR code) : « ABC 001 240315 » → 15 mars 2024.
function serialDate(g) {
  // AAMMJJ → Date, ou null si ce n'est pas une vraie date.
  const parse = (six) => {
    const y = 2000 + Number(six.slice(0, 2)); const mo = Number(six.slice(2, 4)); const d = Number(six.slice(4, 6));
    if (mo < 1 || mo > 12 || d < 1 || d > 31 || y > new Date().getFullYear() + 1) return null;
    const dt = new Date(y, mo - 1, d);
    if (dt.getMonth() !== mo - 1) return null;
    dt.code = six; // le code tel qu'écrit dans le n° de série (ex. 240304)
    return dt;
  };
  for (const src of [g.serial, g.qr]) {
    const str = String(src || '');
    // 1) Les 6 derniers chiffres du numéro, quels que soient les espaces : « ABC 12 345 240315 », « ABC12345240315 », « … 24 03 15 ».
    const digits = str.replace(/\D/g, '');
    if (digits.length >= 6) { const dt = parse(digits.slice(-6)); if (dt) return dt; }
    // 2) Sinon, un bloc isolé de 6 chiffres ailleurs dans le numéro.
    for (const m of str.matchAll(/(?<!\d)\d{6}(?!\d)/g)) { const dt = parse(m[0]); if (dt) return dt; }
  }
  return null;
}
const serialDateLabel = (g) => {
  const d = serialDate(g);
  return d ? d.code : ''; // affiché tel quel, ex. « 240304 »
};
const titleDate = (g) => (serialDateLabel(g) ? `<span class="title-date">${esc(serialDateLabel(g))}</span>` : '');

function cardHtml(g) {
  const last = (g.notes || [])[0];
  return `<button class="card" data-id="${g.id}">
    <div class="card-main">
      <div class="name">${esc(gearTitle(g))}${titleDate(g)}</div>
      ${g.serial ? `<div class="serial">${esc(g.serial)}</div>` : ''}
      <div class="last">${last ? esc(last.text) : 'Aucun ressenti'}</div>
    </div>
    <div class="card-side">${statusTag(g)}${last ? score(last.rating) : ''}</div>
  </button>`;
}

// ---------- Fiche ----------
function viewDetail(id) {
  const g = getGear(id);
  if (!g) { location.hash = '#/matos'; return; }
  const c = catById(g.category);
  setHeader(c.one, { back: '#/matos', action: { icon: ICON_EDIT, label: 'Modifier', onClick: () => { location.hash = '#/matos/' + id + '/modifier'; } } });
  const specs = [
    ['N° de série', g.serial], ['QR code', g.qr], ['Date (AAMMJJ)', serialDateLabel(g)], ['Taille', g.size], ['Marque', g.brand], ['Modèle', g.model], ['Année', g.year],
    ...(g.specs || []).map((s) => [s.k, s.v])
  ].filter(([, v]) => v);
  const notes = g.notes || [];
  $view.innerHTML = `
    <div class="sheet">
      <div class="eyebrow">${esc(c.one)}</div>
      <div class="top">
        <h2>${esc(gearTitle(g))}${titleDate(g)}</h2>
        ${statusTag(g)}
      </div>
      ${specs.length ? `<dl class="specs">${specs.map(([k, v]) => `<dt>${esc(k)}</dt><dd class="${k === 'N° de série' || k === 'QR code' ? 'mono' : k === 'Date (AAMMJJ)' ? 'mono date-code' : ''}">${esc(v)}</dd>`).join('')}</dl>` : ''}
      ${g.remark ? `<div class="remark">${esc(g.remark)}</div>` : ''}
    </div>
    <div class="section-h"><span class="eyebrow">Ressentis · ${notes.length}</span><button class="small-btn" id="addNote">Ajouter un ressenti</button></div>
    <div id="notes">
      ${notes.length ? '<div class="list-box">' + notes.map((n) => `
        <div class="note">
          <div class="head"><span>${esc([n.source || fmtDate(n.date), n.wind, n.spot].filter(Boolean).join(' · '))}${score(n.rating)}</span><button class="del" data-del="${n.id}">Supprimer</button></div>
          <div class="txt">${esc(n.text)}</div>
        </div>`).join('') + '</div>' : '<div class="empty">Aucun ressenti pour ce matos.</div>'}
    </div>`;
  document.getElementById('addNote').onclick = () => { location.hash = '#/matos/' + id + '/note'; };
  document.getElementById('notes').addEventListener('click', (e) => {
    const d = e.target.closest('[data-del]');
    if (!d) return;
    if (d.dataset.confirm) {
      g.notes = g.notes.filter((n) => n.id !== d.dataset.del);
      save(); viewDetail(id); toast('Ressenti supprimé');
    } else {
      d.dataset.confirm = '1'; d.textContent = 'Confirmer'; d.style.color = 'var(--rec)';
    }
  });
}

function ratingHtml(val) {
  return `<div class="rating">${[1, 2, 3, 4, 5].map((i) => `<button type="button" data-v="${i}" class="${val === i ? 'on' : ''}">${i}</button>`).join('')}</div>`;
}
function bindRating(form, initial) {
  const r = form.querySelector('.rating');
  r.dataset.val = initial || 0;
  r.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const v = Number(b.dataset.v) === Number(r.dataset.val) ? 0 : Number(b.dataset.v);
    r.dataset.val = v;
    r.querySelectorAll('button').forEach((x) => x.classList.toggle('on', Number(x.dataset.v) === v));
  });
}

// ---------- Ajout d'un ressenti ----------
function viewNote(id) {
  const g = getGear(id);
  if (!g) { location.hash = '#/matos'; return; }
  setHeader(gearTitle(g), { back: '#/matos/' + id });
  const lastSpot = (g.notes || []).find((n) => n.spot)?.spot || '';
  $view.innerHTML = `
    <form id="f">
      ${MIC_BTN}
      <p class="hint">Sensations, vitesse, décollage, contrôle, confort…</p>
      <div class="field"><label>Ressenti</label><textarea name="text" id="txt" placeholder="Décolle tôt, bonne vitesse au près, un peu instable dans le clapot…" required></textarea></div>
      <div class="grid2">
        <div class="field"><label>Date</label><input type="date" name="date" value="${today()}"></div>
        <div class="field"><label>Vent</label><input name="wind" placeholder="12-15 nds"></div>
      </div>
      <div class="field"><label>Spot</label><input name="spot" value="${esc(lastSpot)}" placeholder="Brest"></div>
      <div class="field"><label>Note sur 5</label>${ratingHtml(0)}</div>
      <button class="btn primary" type="submit">Enregistrer</button>
    </form>`;
  const f = document.getElementById('f');
  attachMic(document.getElementById('micBtn'), document.getElementById('txt'));
  bindRating(f, 0);
  f.onsubmit = (e) => {
    e.preventDefault();
    stopMic();
    const fd = new FormData(f);
    const text = String(fd.get('text') || '').trim();
    if (!text) { toast('Ressenti vide'); return; }
    const d = fd.get('date');
    const date = !d || d === today() ? new Date().toISOString() : new Date(d + 'T12:00:00').toISOString();
    g.notes = g.notes || [];
    g.notes.push({ id: uid(), date, text, wind: String(fd.get('wind') || '').trim(), spot: String(fd.get('spot') || '').trim(), rating: Number(f.querySelector('.rating').dataset.val || 0) });
    g.notes.sort((a, b) => b.date.localeCompare(a.date));
    save();
    toast('Ressenti enregistré');
    location.hash = '#/matos/' + id;
  };
}

// ---------- Ajout / modification d'une pièce ----------
function viewEdit(id, params) {
  const isNew = !id;
  const g = isNew ? { category: params.get('cat') || 'aile-avant', status: '', specs: [], notes: [] } : getGear(id);
  if (!g) { location.hash = '#/matos'; return; }
  setHeader(isNew ? 'Nouvelle pièce' : 'Modifier', { back: isNew ? '#/matos' : '#/matos/' + id });
  const specRow = (s = { k: '', v: '' }) => `<div class="grid2 spec"><div class="field"><input placeholder="Caractéristique" value="${esc(s.k)}" data-k></div><div class="field"><input placeholder="Valeur" value="${esc(s.v)}" data-v></div></div>`;
  $view.innerHTML = `
    <form id="f">
      <div class="grid2">
        <div class="field"><label>Catégorie</label>
          <select name="category">${CATEGORIES.map((c) => `<option value="${c.id}" ${g.category === c.id ? 'selected' : ''}>${esc(c.one)}</option>`).join('')}</select>
        </div>
        <div class="field"><label>Statut</label>
          <select name="status">${STATUSES.map((s) => `<option value="${s.id}" ${(g.status || '') === s.id ? 'selected' : ''}>${esc(s.label)}</option>`).join('')}</select>
        </div>
      </div>
      <div class="field"><label>N° de série</label><div class="input-mic"><input name="serial" value="${esc(g.serial)}" placeholder="SC 123 456" autocapitalize="characters" autocomplete="off" autocorrect="off" spellcheck="false">${MIC_FIELD('serial')}</div><div class="date-hint" id="sdHint"></div></div>
      <div class="field"><label>QR code</label><div class="input-mic"><input name="qr" value="${esc(g.qr)}" placeholder="Code inscrit sous le QR" autocapitalize="characters" autocomplete="off" autocorrect="off" spellcheck="false">${MIC_FIELD('qr')}</div></div>
      <div class="field"><label>Nom / repère</label><div class="input-mic"><input name="name" value="${esc(g.name)}" placeholder="REF stb, Pat 1…" autocorrect="off">${MIC_FIELD('name')}</div></div>
      <div class="field"><label>Notes</label><div class="input-mic"><input name="remark" value="${esc(g.remark)}" placeholder="Neuve 09, pour l'Europe">${MIC_FIELD('remark')}</div></div>
      ${isNew ? `<div class="field"><label>Sensations (premier ressenti)</label><div class="input-mic"><textarea name="note" placeholder="Souple, décolle tôt…" style="min-height:90px"></textarea>${MIC_FIELD('note')}</div></div>` : ''}
      <div class="eyebrow" style="margin:22px 0 10px">Détails (optionnel)</div>
      <div class="grid2">
        <div class="field"><label>Taille</label><input name="size" value="${esc(g.size)}" placeholder="900"></div>
        <div class="field"><label>Année</label><input name="year" value="${esc(g.year)}" inputmode="numeric" placeholder="2026"></div>
      </div>
      <div class="grid2">
        <div class="field"><label>Marque</label><input name="brand" value="${esc(g.brand)}" placeholder="Starboard"></div>
        <div class="field"><label>Modèle</label><input name="model" value="${esc(g.model)}"></div>
      </div>
      <div id="specs">${(g.specs || []).map(specRow).join('')}</div>
      <button type="button" class="small-btn" id="addSpec" style="margin:0 0 20px">Ajouter une caractéristique</button>
      <button class="btn primary" type="submit">${isNew ? 'Ajouter' : 'Enregistrer'}</button>
      ${isNew ? '' : '<button type="button" class="btn danger" id="del">Supprimer cette pièce</button>'}
    </form>`;
  const f = document.getElementById('f');
  // Micros des champs : la dictée ne démarre que si on touche le micro (on peut toujours écrire au clavier).
  const micOpts = { serial: { format: formatSerial }, qr: { format: formatSerial }, name: {}, remark: { append: true }, note: { append: true } };
  f.querySelectorAll('[data-mic]').forEach((b) => {
    b.onclick = () => dictateInto(f.elements[b.dataset.mic], micOpts[b.dataset.mic]);
  });
  // Aperçu de la date lue dans le n° de série (6 derniers chiffres, AAMMJJ).
  const sdHint = document.getElementById('sdHint');
  const showDate = () => {
    const lbl = serialDateLabel({ serial: f.elements.serial.value, qr: f.elements.qr.value });
    sdHint.textContent = lbl ? 'Date détectée : ' + lbl : '';
  };
  f.elements.serial.addEventListener('input', showDate);
  f.elements.qr.addEventListener('input', showDate);
  showDate();
  document.getElementById('addSpec').onclick = () => document.getElementById('specs').insertAdjacentHTML('beforeend', specRow());
  f.onsubmit = (e) => {
    e.preventDefault();
    const fd = new FormData(f);
    const val = (k) => String(fd.get(k) || '').trim();
    const data = {
      category: fd.get('category'), status: fd.get('status') || '',
      name: val('name'), serial: val('serial'), qr: val('qr'), remark: val('remark'),
      size: val('size'), year: val('year'), brand: val('brand'), model: val('model'),
      specs: [...f.querySelectorAll('.spec')].map((r) => ({ k: r.querySelector('[data-k]').value.trim(), v: r.querySelector('[data-v]').value.trim() })).filter((s) => s.k || s.v)
    };
    if (!data.name && !data.serial && !data.qr && !data.size && !data.model) { toast('Indique au moins un nom ou un n° de série'); return; }
    if (isNew) {
      const first = val('note');
      const ng = { id: uid(), createdAt: new Date().toISOString(), notes: first ? [{ id: uid(), date: new Date().toISOString(), text: first, wind: '', spot: '', rating: 0 }] : [], ...data };
      DB.gear.push(ng); save(); toast('Pièce ajoutée');
      location.hash = '#/matos/' + ng.id;
    } else {
      Object.assign(g, data); save(); toast('Modifications enregistrées');
      location.hash = '#/matos/' + id;
    }
  };
  const del = document.getElementById('del');
  if (del) del.onclick = () => {
    if (!del.dataset.confirm) { del.dataset.confirm = '1'; del.textContent = 'Toucher encore pour supprimer définitivement'; return; }
    DB.gear = DB.gear.filter((x) => x.id !== id); save(); toast('Pièce supprimée');
    location.hash = '#/matos';
  };
}

// ---------- Sauvegarde iCloud / Fichiers ----------
// Un fichier .json contenant tout (matos, ressentis, nom, photo), envoyé via le menu de partage de l'iPhone
// (« Enregistrer dans Fichiers » › iCloud Drive). Une appli web ne peut pas écrire seule dans iCloud.
const BACKUP_KEY = 'iqft.lastBackup';
const BACKUP_DAYS = 7; // rappel après 7 jours sans sauvegarde

function backupPayload() {
  return {
    app: 'iqfoil-tools', format: 3, savedAt: new Date().toISOString(),
    data: DB,
    profile: { name: localStorage.getItem(NAME_KEY) || '', photo: localStorage.getItem(PHOTO_KEY) || '' }
  };
}

async function saveBackup() {
  const name = 'iqfoil-tools-' + today() + '.json';
  const json = JSON.stringify(backupPayload());
  const file = new File([json], name, { type: 'application/json' });
  const done = () => { localStorage.setItem(BACKUP_KEY, new Date().toISOString()); toast('Sauvegarde prête'); route(); };
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'Sauvegarde IQFoil Tools' });
      done();
    } catch (err) {
      if (err.name !== 'AbortError') { download(name, json, 'application/json'); done(); }
    }
  } else {
    download(name, json, 'application/json');
    done();
  }
}

// Restaure une sauvegarde (nouveau format, ou ancien format sans photo ni nom).
async function restoreBackup(file) {
  const d = JSON.parse(await file.text());
  const data = d && d.data && Array.isArray(d.data.gear) ? d.data : (d && Array.isArray(d.gear) ? d : null);
  if (!data) throw new Error('fichier non reconnu');
  localStorage.setItem('iqft.beforeRestore', JSON.stringify(backupPayload())); // filet de sécurité
  DB = data; save();
  if (d.profile) {
    if (d.profile.name) localStorage.setItem(NAME_KEY, d.profile.name);
    if (d.profile.photo) { try { localStorage.setItem(PHOTO_KEY, d.profile.photo); } catch (e) { /* photo trop lourde : ignorée */ } }
  }
  localStorage.setItem(BACKUP_KEY, d.savedAt || new Date().toISOString());
  return DB.gear.length;
}

function backupAge() {
  const last = localStorage.getItem(BACKUP_KEY);
  if (!last) return null;
  return Math.floor((Date.now() - new Date(last).getTime()) / 86400000);
}
function backupLabel() {
  const a = backupAge();
  if (a === null) return 'Jamais sauvegardé';
  if (a === 0) return 'Sauvegardé aujourd\'hui';
  if (a === 1) return 'Sauvegardé hier';
  return 'Sauvegardé il y a ' + a + ' jours';
}

// Partage le lien de l'appli (sans aucune donnée : chacun a son propre matos sur son téléphone).
async function shareApp() {
  const url = location.origin + location.pathname;
  const text = 'IQFoil Tools : le carnet de matos IQFoil. Ouvre le lien dans Safari, puis Partager › Sur l\'écran d\'accueil.';
  if (navigator.share) {
    try { await navigator.share({ title: 'IQFoil Tools', text, url }); } catch (e) { /* partage annulé */ }
  } else {
    try { await navigator.clipboard.writeText(url); toast('Lien copié'); } catch (e) { toast(url); }
  }
}

// ---------- Import / export ----------
function download(name, content, type) {
  const blob = new Blob([content], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function parseCSV(text) {
  text = text.replace(/^﻿/, '');
  const firstLine = text.split(/\r?\n/)[0] || '';
  const sep = (firstLine.match(/;/g) || []).length > (firstLine.match(/,/g) || []).length ? ';' : (firstLine.includes('\t') ? '\t' : ',');
  const rows = []; let row = []; let cell = ''; let q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') q = false;
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === sep) { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim()));
}

function guessCategory(s) {
  const n = norm(s);
  if (!n) return null;
  if (/stab|arriere/.test(n)) return 'stab';
  if (/fuse/.test(n)) return 'fuselage';
  if (/shaft|(mat|mast).*foil|foil.*(mat|mast)/.test(n)) return 'mat-foil';
  if (/(mat|mast)/.test(n)) return 'mat-voile';
  if (/aile|wing|front/.test(n)) return 'aile-avant';
  if (/voile|sail/.test(n)) return 'voile';
  if (/wish|boom/.test(n)) return 'wishbone';
  if (/planche|board|flotteur/.test(n)) return 'planche';
  return null;
}

function guessStatus(s) {
  const n = norm(s);
  if (!n) return '';
  if (/vend|hs|casse/.test(n)) return 'vendu';
  if (/retest/.test(n)) return 'a-retester';
  if (/test/.test(n)) return 'a-tester';
  if (/ref/.test(n)) return 'reference';
  return '';
}

// Importe un CSV (Google Sheet : Fichier › Télécharger › CSV).
// Colonnes reconnues : Catégorie, Nom / repère, N° de série, Statut, Sensations, Dernier test, Notes,
// Taille, Marque, Modèle, Année. Les autres deviennent des caractéristiques.
function importCSV(text, fallbackCat, source) {
  const rows = parseCSV(text);
  if (rows.length < 2) throw new Error('CSV vide ou sans en-tête');
  const head = rows[0].map((h) => h.trim());
  const role = head.map((h) => {
    const n = norm(h);
    if (/^(categorie|type|element|piece|matos|materiel)/.test(n)) return 'category';
    if (/^(qr|code qr)/.test(n)) return 'qr';
    if (/^(n.{0,3}de serie|n.{0,2}serie|serie|serial|sn$)/.test(n)) return 'serial';
    if (/^(nom|name|surnom|designation|repere)/.test(n)) return 'name';
    if (/^(etat|statut|status)/.test(n)) return 'status';
    if (/^(sensation|ressenti|feeling|avis)/.test(n)) return 'note';
    if (/^(dernier test|date)/.test(n)) return 'testDate';
    if (/^(notes?|remarques?|commentaires?)$/.test(n)) return 'remark';
    if (/^(taille|surface|size|cm2|longueur|dimension)/.test(n)) return 'size';
    if (/^(marque|brand)/.test(n)) return 'brand';
    if (/^(modele|model)/.test(n)) return 'model';
    if (/^(annee|year|millesime)/.test(n)) return 'year';
    return 'spec';
  });
  let added = 0;
  let currentCat = fallbackCat;
  for (const r of rows.slice(1)) {
    const nonEmpty = r.filter((c) => c.trim());
    // Ligne « titre de section » (ex : juste « Ailes avant ») : sert de catégorie aux lignes suivantes.
    if (nonEmpty.length === 1 && guessCategory(nonEmpty[0])) { currentCat = guessCategory(nonEmpty[0]); continue; }
    const g = { id: uid(), createdAt: new Date().toISOString(), category: null, status: '', specs: [], notes: [] };
    let noteText = ''; let testDate = '';
    r.forEach((raw, i) => {
      const v = (raw || '').trim();
      if (!v) return;
      const k = role[i];
      if (k === 'category') g.category = guessCategory(v) || 'autre';
      else if (k === 'status') g.status = guessStatus(v);
      else if (k === 'note') noteText = noteText ? noteText + '\n' + v : v;
      else if (k === 'testDate') testDate = v;
      else if (k === 'spec') g.specs.push({ k: head[i] || 'Info', v });
      else g[k] = v;
    });
    if (![g.name, g.serial, g.qr, g.size, g.model, g.brand].some(Boolean) && !noteText) continue;
    if (!g.category) g.category = guessCategory(g.name) || currentCat || 'autre';
    if (noteText) {
      const parsed = parseFrDate(testDate);
      g.notes.push({ id: uid(), date: parsed || new Date().toISOString(), source: parsed ? '' : (source || 'Import'), text: noteText, wind: '', spot: '', rating: 0 });
    } else if (testDate) g.specs.push({ k: 'Dernier test', v: testDate });
    DB.gear.push(g); added++;
  }
  save();
  return added;
}

function parseFrDate(s) {
  const m = String(s || '').match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/);
  if (m) { const y = m[3].length === 2 ? '20' + m[3] : m[3]; return new Date(`${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}T12:00:00`).toISOString(); }
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return new Date(s.slice(0, 10) + 'T12:00:00').toISOString();
  return '';
}

function viewSettings() {
  setHeader('Données', { back: '#/' });
  const nNotes = DB.gear.reduce((s, g) => s + (g.notes || []).length, 0);
  $view.innerHTML = `
    <div class="panel">
      <h3>Importer depuis Google Sheets</h3>
      <p>Dans le Sheet : Fichier › Télécharger › CSV, puis choisis le fichier. Les pièces sont ajoutées à l'inventaire existant.</p>
      <label class="btn primary">Choisir un CSV<input type="file" id="csv" accept=".csv,text/csv,text/plain" hidden></label>
    </div>
    <div class="panel">
      <h3>Sauvegarde iCloud</h3>
      <p>${esc(backupLabel())}. Les données sont sur ce téléphone (${DB.gear.length} pièce${DB.gear.length > 1 ? 's' : ''}, ${nNotes} ressenti${nNotes > 1 ? 's' : ''}). « Sauvegarder » ouvre le menu de partage : choisis « Enregistrer dans Fichiers » › iCloud Drive. Le fichier contient aussi ta photo et ton nom.</p>
      <button class="btn primary" id="exp">Sauvegarder</button>
      <label class="btn">Restaurer une sauvegarde<input type="file" id="imp" accept=".json,application/json" hidden></label>
      <button class="btn" id="expCsv">Exporter en tableau (.csv)</button>
    </div>
    <div class="panel">
      <h3>Partager l'appli</h3>
      <p>Envoie le lien à un coéquipier : il aura sa propre appli, vide, sans aucune de tes données.</p>
      <button class="btn" id="shareApp2">Partager le lien</button>
    </div>
    <div class="panel">
      <h3>Accueil</h3>
      <div class="field"><label>Nom affiché sur la photo</label><input id="nameIn" value="${esc(localStorage.getItem(NAME_KEY) || '')}" placeholder="Prénom Nom" autocomplete="name"></div>
      <p>Choisis une photo de ta galerie, ou reviens à la photo par défaut.</p>
      <label class="btn">Choisir une photo<input type="file" id="photoIn2" accept="image/*" hidden></label>
      <button class="btn" id="photoReset">Remettre la photo par défaut</button>
    </div>
    <div class="panel">
      <h3>Installer sur l'iPhone</h3>
      <p>Ouvre l'appli dans Safari › Partager › « Sur l'écran d'accueil ». Elle s'ouvre ensuite en plein écran, même hors réseau.</p>
    </div>
    <p class="hint" style="text-align:center">IQFoil Tools · v1.2</p>`;

  document.getElementById('csv').onchange = async (e) => {
    const file = e.target.files[0]; if (!file) return;
    try {
      const n = importCSV(await file.text(), null, 'Import');
      toast(n + ' pièce' + (n > 1 ? 's' : '') + ' importée' + (n > 1 ? 's' : ''));
      location.hash = '#/matos';
    } catch (err) { toast('Import impossible : ' + err.message); }
  };
  document.getElementById('nameIn').onchange = (e) => {
    const v = e.target.value.trim();
    if (v) localStorage.setItem(NAME_KEY, v); else localStorage.removeItem(NAME_KEY);
    toast('Nom enregistré');
  };
  document.getElementById('photoIn2').onchange = (e) => setPhotoFromFile(e.target.files[0]);
  document.getElementById('photoReset').onclick = () => { localStorage.removeItem(PHOTO_KEY); toast('Photo par défaut remise'); };
  document.getElementById('exp').onclick = saveBackup;
  document.getElementById('shareApp2').onclick = shareApp;
  document.getElementById('expCsv').onclick = () => {
    const cell = (v) => '"' + String(v ?? '').replace(/"/g, '""') + '"';
    const lines = [['Catégorie', 'Nom / repère', 'N° de série', 'QR code', 'Statut', 'Sensations', 'Dernier test', 'Notes', 'Taille', 'Marque', 'Modèle', 'Année'].map(cell).join(',')];
    DB.gear.forEach((g) => {
      const last = (g.notes || [])[0];
      lines.push([
        catById(g.category).one, g.name, g.serial, g.qr, statusById(g.status).id ? statusById(g.status).label : '',
        last?.text || '', last && !last.source ? new Date(last.date).toLocaleDateString('fr-FR') : '', g.remark,
        g.size, g.brand, g.model, g.year
      ].map(cell).join(','));
    });
    download('iqfoil-matos-' + today() + '.csv', '﻿' + lines.join('\n'), 'text/csv');
  };
  document.getElementById('imp').onchange = async (e) => {
    const file = e.target.files[0]; if (!file) return;
    try {
      const n = await restoreBackup(file);
      toast('Sauvegarde restaurée : ' + n + ' pièce' + (n > 1 ? 's' : ''));
      viewSettings();
    } catch (err) { toast('Restauration impossible : ' + err.message); }
  };
}

// ---------- Routeur ----------
function route() {
  stopMic();
  const [path, qs] = (location.hash || '#/').slice(1).split('?');
  const params = new URLSearchParams(qs || '');
  const p = path.split('/').filter(Boolean);
  window.scrollTo(0, 0);
  if (!p.length) return viewHome();
  if (p[0] === 'donnees') return viewSettings();
  if (p[0] === 'matos') {
    if (!p[1]) return viewList();
    if (p[1] === 'nouveau') return viewEdit(null, params);
    if (p[2] === 'modifier') return viewEdit(p[1], params);
    if (p[2] === 'note') return viewNote(p[1]);
    return viewDetail(p[1]);
  }
  viewHome();
}

load();
window.addEventListener('hashchange', route);
route();

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
