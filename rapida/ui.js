/* Folio · Lectura rápida — interfaz: lector palabra a palabra, texto guiado, ajustes, comprensión y estadísticas. */
import { TextIndex, Engine, addChapter, chapterAt, sectionsOf, lastLE, orpIndex, pdfLines, buildPdf, makeQuestions, summary, keywords, KINDS, fmt, luminance, contrast, blend, MIN_WPM, MAX_WPM } from './nucleo.js';

const HERE = new URL('.', import.meta.url).href;
const ic = (d, extra = '') => `<svg class="i" viewBox="0 0 24 24" ${extra}>${d}</svg>`;
const I = {
  back: ic('<path d="M15 6l-6 6 6 6"/>'), x: ic('<path d="M6 6l12 12M18 6L6 18"/>'),
  word: ic('<path d="M3 5h18M3 19h18M7 12h10"/>'), text: ic('<path d="M4 6h16M4 10h16M4 14h16M4 18h9"/>'),
  night: ic('<path d="M20 14.5A8 8 0 019.5 4a8 8 0 1010.5 10.5z"/>'), tune: ic('<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>'),
  minus: ic('<path d="M5 12h14"/>'), plus: ic('<path d="M12 5v14M5 12h14"/>'), restart: ic('<path d="M4 5v5h5"/><path d="M4.6 10A8 8 0 1112 20a8 8 0 01-7.4-5"/>'),
  rew: ic('<path d="M11 6l-6 6 6 6M19 6l-6 6 6 6"/>'), fwd: ic('<path d="M13 6l6 6-6 6M5 6l6 6-6 6"/>'), jump: ic('<path d="M4 6h10M4 12h7M4 18h10M16 8l4 4-4 4M20 12h-6"/>'),
  play: ic('<path d="M8 5.5v13l11-6.5z"/>'), pause: ic('<path d="M8 6v12M16 6v12" stroke-width="4"/>'),
  check: ic('<path d="M4 12.5l5 5L20 6.5"/>'), search: ic('<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>')
};
const PRESETS = [100, 150, 200, 250, 300, 350, 400, 500];
const FONTS = {
  sys: ['Sistema', 'system-ui,Roboto,sans-serif'], garamond: ['EB Garamond', '"EB Garamond",Georgia,serif'], arimo: ['Arial (Arimo)', 'Arimo,Arial,sans-serif'], open: ['Open Sans', '"Open Sans",sans-serif'],
  lexend: ['Lexend', 'Lexend,sans-serif'], atkinson: ['Atkinson Hyperlegible', '"Atkinson Hyperlegible",sans-serif'], merri: ['Merriweather', 'Merriweather,serif'], lora: ['Lora', 'Lora,serif'],
  dys: ['OpenDyslexic', 'OpenDyslexic,sans-serif'], serif: ['Serif del sistema', 'serif'], mono: ['Monoespaciada', 'ui-monospace,monospace']
};
// fondo, texto, resalte, subrayado de la palabra
const THEMES = {
  folio: ['Papel de Folio', '#f3ead7', '#2a241d', '#b5341f', '#e6cc8c'], claro: ['Claro', '#ffffff', '#1a1a1a', '#e53935', '#ffe58f'], oscuro: ['Oscuro', '#121212', '#ededed', '#ff6b6b', '#3a3a70'],
  sepia: ['Sepia', '#f4ecd8', '#3b2f2f', '#c0392b', '#e8d5a6'], alto: ['Alto contraste', '#000000', '#ffffff', '#ffd600', '#0044aa'], ambar: ['Noche ámbar', '#1b1410', '#ffb86b', '#ff6e40', '#4a3020'], propio: ['Personalizado']
};
const FOLIO_NIGHT = ['', '#1d1915', '#d9cfbf', '#e58a5f', '#54412a'];
const DEF = { wpm: 300, chunk: 1, pauses: false, mode: 'dyn', size: 40, sizeText: 20, font: 'sys', weight: 400, line: 1.5, theme: 'folio', cBg: '#ffffff', cText: '#1a1a1a', cAcc: '#e53935', contrast: 0, orp: true, guides: true, stats: true, awake: true, autoQuiz: false, ocr: true, langs: 'spa' };
const READING = ['wpm', 'chunk', 'pauses', 'mode', 'size', 'sizeText', 'font', 'weight', 'line', 'theme', 'cBg', 'cText', 'cAcc', 'contrast', 'orp', 'guides', 'stats'];
const SAMPLE = new TextIndex('La lectura rápida consiste en mostrar las palabras de una en una, en el centro de la pantalla, para que la vista no tenga que desplazarse. Elige la velocidad, el tamaño y los colores que te resulten más cómodos.');

export function initRapida(api) {
  const { store, esc, toast, modal, DB } = api;
  let S = { ...DEF, ...store.get('rapida', {}) };
  const save = () => store.set('rapida', S);
  let doc = null, eng = null, bookId = null, seq = 0, finished = false;
  const docs = new WeakMap();

  /* ---------- Estructura ---------- */
  const root = document.createElement('section'); root.id = 'rapida'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', 'Lectura rápida');
  const b = (id, icon, label, cls = '') => `<button class="ib ${cls}" id="${id}" title="${label}" aria-label="${label}">${I[icon]}</button>`;
  root.innerHTML = `
    <div class="rp-top">${b('rpBack', 'back', 'Volver al libro')}<div class="ttl" id="rpTtl"></div>${b('rpMode', 'text', 'Cambiar de modo')}${b('rpNight', 'night', 'Modo claro u oscuro')}${b('rpSet', 'tune', 'Ajustes de lectura rápida')}</div>
    <div class="rp-stats dim" id="rpStats"></div>
    <div class="rp-main">
      <div class="rp-dyn" id="rpDyn"><canvas id="rpCv" role="img" aria-label="Palabra actual. Toca para iniciar o pausar"></canvas><div class="rp-ctx" id="rpCtx"></div></div>
      <div class="rp-txt" id="rpTxt" hidden></div>
    </div>
    <div class="rp-foot">
      <div class="line"><input type="range" id="rpScrub" min="0" max="1000" value="0" aria-label="Posición en el libro"></div>
      <div class="rp-pos" id="rpPos"></div>
      <div class="line dim">${b('rpSlow', 'minus', 'Menos velocidad')}<input type="range" id="rpSpeed" min="50" max="1000" step="5" aria-label="Velocidad en palabras por minuto">${b('rpFast', 'plus', 'Más velocidad')}<button class="rp-wpm" id="rpWpm" title="Elegir velocidad"></button></div>
      <div class="rp-ctrl">${b('rpRestart', 'restart', 'Volver al principio', 'dim')}${b('rpRew', 'rew', 'Frase anterior (mantén pulsado: párrafo)', 'dim')}<button class="rp-play" id="rpPlay"></button>${b('rpFwd', 'fwd', 'Frase siguiente (mantén pulsado: párrafo)', 'dim')}${b('rpJump', 'jump', 'Saltar a capítulo o página', 'dim')}</div>
      <div class="rp-links dim"><button id="rpQuiz">${I.check}Comprensión</button><button id="rpFind">${I.search}Buscar</button></div>
    </div>
    <div class="rp-wait" id="rpWait" role="status"><div class="m"></div><div class="b"><i></i></div><button>Cancelar</button></div>
    <aside class="panel rp-sheet" id="rpSheet" aria-label="Ajustes de lectura rápida"><header>Lectura rápida<button class="ib" id="rpSheetX" title="Cerrar" aria-label="Cerrar">${I.x}</button></header>
      <div class="rp-prev"><canvas id="rpPrev"></canvas><p id="rpPrevT">El texto completo se desplaza solo y se resalta la <mark>palabra</mark> que estás leyendo.</p></div><div class="body" id="rpForm"></div></aside>`;
  const page = document.createElement('section'); page.id = 'rpPage'; page.setAttribute('role', 'dialog');
  page.innerHTML = `<header><button class="ib" id="rpPageX" title="Volver" aria-label="Volver">${I.back}</button><span></span></header><div class="in"><div></div></div>`;
  document.body.append(root, page);
  const $ = s => root.querySelector(s), P = page.querySelector('.in>div');

  /* ---------- Colores y tipografía ---------- */
  function colors() {
    let [, bg, tx, ac, hi] = S.theme === 'folio' && api.night() ? FOLIO_NIGHT : THEMES[S.theme] || THEMES.folio;
    if (S.theme === 'propio') { bg = S.cBg; tx = S.cText; ac = S.cAcc; hi = blend(bg, ac, .3); }
    const raw = tx, k = S.contrast;
    if (k < 0) tx = blend(tx, bg, -k / 100 * 1.1); else if (k > 0) tx = blend(tx, luminance(bg) > .5 ? '#000000' : '#ffffff', k / 50);
    return { bg, tx, ac, hi, raw, dark: luminance(bg) < .4 };
  }
  const family = () => (FONTS[S.font] || FONTS.sys)[1];

  /* ---------- Vista dinámica (una palabra alineada por su punto de fijación) ---------- */
  function drawWord(cv, word, size) {
    const w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return;
    const d = Math.min(3, devicePixelRatio || 1), W = Math.round(w * d), H = Math.round(h * d);
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    const g = cv.getContext('2d'), c = colors(), cx = w / 2, cy = h / 2, pad = w * .04;
    g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h);
    size = Math.min(size, h / 2.2);
    if (S.guides) {
      g.strokeStyle = blend(c.bg, c.tx, .2); const gy = size * .95, lo = gy * .75;
      g.lineWidth = Math.max(1, size / 32); g.beginPath(); g.moveTo(pad, cy - gy); g.lineTo(w - pad, cy - gy); g.moveTo(pad, cy + lo); g.lineTo(w - pad, cy + lo); g.stroke();
      g.lineWidth = Math.max(2, size / 16); g.beginPath(); g.moveTo(cx, cy - gy); g.lineTo(cx, cy - gy + size * .28); g.moveTo(cx, cy + lo); g.lineTo(cx, cy + lo - size * .24); g.stroke();
    }
    if (!word) return;
    const font = s => `${S.weight} ${s}px ${family()}`;
    g.font = font(size); let tot = g.measureText(word).width; const av = w - 2 * pad;
    if (tot > av) { size *= av / tot; g.font = font(size); tot = g.measureText(word).width; }
    g.textBaseline = 'alphabetic'; const y = cy + size * .3; g.fillStyle = c.tx;
    if (S.chunk > 1 || !S.orp) { g.fillText(word, cx - tot / 2, y); return; }
    const o = orpIndex(word), A = word.slice(0, o), F = word[o], Z = word.slice(o + 1), wa = g.measureText(A).width, wf = g.measureText(F).width;
    let x = cx - wa - wf / 2; if (x < pad) x = pad; if (x + tot > w - pad) x = w - pad - tot;
    g.fillText(A, x, y); g.fillText(Z, x + wa + wf, y); g.fillStyle = c.ac; g.fillText(F, x + wa, y);
  }

  /* ---------- Vista tradicional (texto completo) ---------- */
  let txtFor = null, actP = -1, userScroll = 0;
  const T = $('#rpTxt');
  const paraText = p => doc.idx.slice(doc.idx.para[p], doc.idx.paraEnd(p));
  function buildText() {
    if (txtFor === doc) return; txtFor = doc; actP = -1;
    const heads = new Set(doc.heads), fr = document.createDocumentFragment();
    for (let p = 0; p < doc.idx.para.length; p++) { const e = document.createElement('p'); e.textContent = paraText(p); if (heads.has(doc.idx.para[p])) e.className = 'h'; fr.append(e); }
    T.replaceChildren(fr);
  }
  function highlight(force) {
    const ix = doc.idx, pos = eng.pos, p = ix.paraOf(pos);
    if (actP >= 0 && actP !== p && T.children[actP]) T.children[actP].textContent = paraText(actP);
    actP = p; const el = T.children[p]; if (!el) return;
    const p0 = ix.ws[ix.para[p]], tx = paraText(p), end = ix.paraEnd(p);
    const a = ix.ws[ix.sentenceStart(pos)] - p0, z = ix.we[Math.min(ix.nextSentence(pos), end) - 1] - p0;
    const w0 = ix.ws[pos] - p0, w1 = ix.we[Math.min(pos + eng.chunk, end) - 1] - p0;
    const s = document.createElement('span'), w = document.createElement('span'); s.className = 's'; w.className = 'w';
    w.textContent = tx.slice(w0, w1); s.append(tx.slice(a, w0), w, tx.slice(w1, Math.max(z, w1)));
    el.replaceChildren(tx.slice(0, a), s, tx.slice(Math.max(z, w1)));
    if (!force && performance.now() < userScroll) return;
    const d = w.getBoundingClientRect().top - T.getBoundingClientRect().top - T.clientHeight * .28;
    if (force) T.scrollTop += d; else if (Math.abs(d) > S.sizeText * S.line * .6) T.scrollTo({ top: T.scrollTop + d, behavior: Math.abs(d) < T.clientHeight * 1.5 && matchMedia('(prefers-reduced-motion:no-preference)').matches ? 'smooth' : 'auto' });
  }
  for (const ev of ['touchmove', 'wheel']) T.addEventListener(ev, () => { userScroll = performance.now() + 4000; }, { passive: true });
  T.onclick = e => {
    const el = e.target.closest('p'); if (!el || !eng) return;
    const r = document.caretPositionFromPoint ? (q => q && [q.offsetNode, q.offset])(document.caretPositionFromPoint(e.clientX, e.clientY)) : (q => q && [q.startContainer, q.startOffset])(document.caretRangeFromPoint?.(e.clientX, e.clientY));
    if (!r || !el.contains(r[0])) return;
    const g = document.createRange(); g.setStart(el, 0); g.setEnd(r[0], r[1]);
    userScroll = 0; eng.seek(doc.idx.wordAtChar(doc.idx.ws[doc.idx.para[[...T.children].indexOf(el)]] + g.toString().length)); persist();
  };

  /* ---------- Texto de cada libro ---------- */
  /** EPUB, TXT y libro de muestra: se toma de las páginas ya maquetadas, así cada palabra conoce su página. */
  function docFromPages(bk) {
    const paras = [], pages = [], heads = [], chapters = []; let n = 0, cur = null, key = null;
    const close = () => { if (cur && cur.length) paras.push(cur.join(' ')); cur = null; key = null; };
    if (bk.kind === 'demo') {
      let drop = '';
      for (const p of bk.pages) { pages.push(n); for (const it of p.items) {
        if (it.t === 'chap') { close(); const t = `${it.label}. ${it.title}`; chapters.push({ title: it.label, w: n }); heads.push(n); paras.push(t); n += t.split(/\s+/).length; }
        else if (it.t === 'drop') drop = it.ch;
        else if (it.t === 'line') { cur ||= []; it.words.forEach((w, i) => { cur.push(i === 0 && drop ? drop + w : w); n++; }); drop = ''; if (!it.just) close(); }
      } }
    } else {
      for (const p of bk.pages) { pages.push(n); for (const it of p.items) { if (it.t !== 'tl') continue;
        if (it.p !== key) { close(); key = it.p; cur = []; if (it.hd) heads.push(n); }
        for (const w of it.words) if (!w.skip) { cur.push(w.pieces.map(x => x.text).join('')); n++; }
      } }
      for (const c of bk.chapters) addChapter(chapters, c.title, Math.min(c.w ?? pages[c.page] ?? 0, Math.max(0, n - 1)));
      chapters.sort((a, c) => a.w - c.w);
    }
    close(); return { idx: new TextIndex(paras.join('\n')), chapters, pages, heads };
  }
  const wait = (msg, p) => { const w = $('#rpWait'); w.classList.toggle('on', !!msg); if (msg) { w.querySelector('.m').textContent = msg; w.querySelector('i').style.width = Math.round((p || 0) * 100) + '%'; } };
  const yieldUI = () => new Promise(r => setTimeout(r, 0));
  const topLevel = ch => { const top = ch.filter(c => !(c.level > 0)); return (top.length >= 2 ? top : ch).map(c => ({ title: c.title, page: c.page })); };
  const pdfDoc = (raw, bk) => { const o = buildPdf(raw.pages, topLevel(bk.chapters)); return { idx: new TextIndex(o.text), chapters: o.chapters, pages: o.pages, heads: o.chapters.map(c => c.w), pend: raw.pend.length }; };
  let rawPdf = null;   // {id, pages, pend:[páginas sin texto]}
  async function docFromPdf(bk, my, askOcr) {
    let raw = null; try { raw = await DB.get('texts', bk.id); } catch (e) {}
    if (!raw || raw.v !== 1 || raw.pages.length !== bk.n) {
      raw = { id: bk.id, v: 1, pages: [], pend: [] }; let t = 0;
      for (let i = 1; i <= bk.n; i++) {
        if (my !== seq) return null;
        if (performance.now() - t > 120) { wait(`Preparando el texto… página ${i} de ${bk.n}`, i / bk.n); await yieldUI(); t = performance.now(); }
        const pg = await bk.doc.getPage(i), vp = pg.getViewport({ scale: 1 }), tc = await pg.getTextContent(), lines = pdfLines(tc.items, vp.transform);
        if (lines.reduce((a, l) => a + l.t.replace(/\s/g, '').length, 0) < 20) raw.pend.push(i - 1);
        raw.pages.push({ w: vp.width, h: vp.height, ocr: false, lines });
      }
      try { await DB.put('texts', raw); } catch (e) { console.warn(e); }
    }
    if (my !== seq) return null;
    rawPdf = raw; let d = pdfDoc(raw, bk);
    // Se ofrece el OCR cuando buena parte del documento es imagen; en un libro normal, las páginas sin texto suelen ser portadas o láminas.
    if (askOcr || (S.ocr && raw.pend.length && !raw.asked && (raw.pend.length > bk.n * .2 || d.idx.size < 50))) {
      wait('Este PDF tiene páginas escaneadas');
      const n = raw.pend.length, go = askOcr || await ask(`<div class="m-t">Reconocer texto escaneado</div><div class="m-s">${n === 1 ? '1 página es una imagen' : `${fmt.n(n)} de ${fmt.n(bk.n)} páginas son imágenes`} sin texto. Folio puede reconocerlo en este dispositivo, sin enviar nada.${api.native ? '' : ` La primera vez necesita conexión para descargar el reconocedor (unos ${S.langs === 'spa' ? 6 : S.langs === 'eng' ? 7 : 9} MB).`}</div>
        <div class="m-row"><button data-act="x">${d.idx.size ? 'Leer sin ellas' : 'Cancelar'}</button><button class="pri" data-act="go">Reconocer</button></div>`);
      if (my !== seq) return null;
      if (go) { await runOcr(raw, bk, my); if (my !== seq) return null; d = pdfDoc(raw, bk); }
      else if (d.idx.size) { raw.asked = true; DB.put('texts', raw).catch(() => {}); }
    }
    return d;
  }
  const ask = html => new Promise(res => { modal(html, a => res(a === 'go')); const m = document.querySelector('#modal'), ob = new MutationObserver(() => { if (!m.classList.contains('on')) { ob.disconnect(); setTimeout(() => res(false), 0); } }); ob.observe(m, { attributes: true, attributeFilter: ['class'] }); });

  /* ---------- OCR (tesseract.js, en el dispositivo) ---------- */
  const simd = () => { try { return WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11])); } catch (e) { return false; } };
  let stopOcr = false;
  async function runOcr(raw, bk, my) {
    let wk = null; stopOcr = false; const btn = $('#rpWait button'), total = raw.pend.length; let done = 0;
    btn.textContent = 'Detener y leer lo reconocido'; btn.onclick = () => { stopOcr = true; btn.textContent = 'Deteniendo…'; };
    try {
      wait('Preparando el reconocimiento de texto…');
      if (!window.Tesseract) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = HERE + 'ocr/tesseract.min.js'; s.onload = ok; s.onerror = () => { s.remove(); no(new Error('sin conexión')); }; document.head.append(s); });
      wk = await window.Tesseract.createWorker(S.langs, 1, { workerPath: HERE + 'ocr/worker.min.js', corePath: HERE + `ocr/tesseract-core-${simd() ? 'simd-' : ''}lstm.wasm.js`, langPath: HERE + 'ocr', workerBlobURL: false, cacheMethod: 'none', gzip: false, legacyCore: false, legacyLang: false, errorHandler: e => console.warn('OCR', e) });
      const t0 = performance.now();
      while (raw.pend.length && !stopOcr && my === seq) {
        const i = raw.pend[0], left = done ? (performance.now() - t0) / done * (total - done) : 0;
        wait(`Reconociendo página ${done + 1} de ${total}${left > 60000 ? ` · quedan unos ${fmt.dur(left)}` : ''}`, done / total);
        const pg = await bk.doc.getPage(i + 1), v1 = pg.getViewport({ scale: 1 }), sc = Math.min(3, Math.max(1.5, 2200 / Math.max(v1.width, v1.height))), vp = pg.getViewport({ scale: sc });
        const cv = document.createElement('canvas'); cv.width = Math.floor(vp.width); cv.height = Math.floor(vp.height);
        const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height);
        await pg.render({ canvasContext: g, viewport: vp }).promise;
        const r = await wk.recognize(cv); cv.width = cv.height = 1;
        const lines = (r.data.lines || []).filter(l => l.confidence >= 35 && l.text.trim()).map(l => ({ t: l.text.replace(/\s+/g, ' ').trim(), x: l.bbox.x0 / sc, y: l.bbox.y0 / sc, w: (l.bbox.x1 - l.bbox.x0) / sc, h: (l.bbox.y1 - l.bbox.y0) / sc }));
        raw.pages[i] = { w: v1.width, h: v1.height, ocr: true, lines }; raw.pend.shift(); done++;
        if (done % 5 === 0) await DB.put('texts', raw).catch(() => {});
      }
      raw.asked = true;
    } catch (e) { console.warn(e); toast(navigator.onLine ? 'No se pudo reconocer el texto de este PDF' : 'Conéctate a Internet la primera vez para descargar el reconocedor de texto'); }
    finally { try { await wk?.terminate(); } catch (e) {} await DB.put('texts', raw).catch(() => {}); resetWait(); }
  }
  const resetWait = () => { const x = $('#rpWait button'); x.textContent = 'Cancelar'; x.onclick = () => close(); };

  /* ---------- Abrir y cerrar ---------- */
  const pageOf = w => Math.max(0, lastLE(doc.pages, w));
  /** Palabra por la que empezar según las páginas visibles del libro 3D. */
  function startWord() {
    const v = api.visiblePages(), size = doc.idx.size; if (!v) return 0;
    const a = Math.min(doc.pages[v[0]] ?? 0, size - 1), z = doc.pages[v[1] + 1] ?? size, rw = api.state(bookId).rw;
    return rw != null && rw >= a && rw < Math.max(z, a + 1) ? rw : a;
  }
  async function prepare(askOcr) {
    const bk = api.book(), my = ++seq; let d = askOcr ? null : docs.get(bk);
    if (!d) { wait('Preparando el texto…'); await yieldUI(); d = bk.kind === 'pdf' ? await docFromPdf(bk, my, askOcr) : docFromPages(bk); }
    if (my !== seq || !d) return false;
    if (!d.idx.size) { toast('Este libro no tiene texto que se pueda leer'); return false; }
    docs.set(bk, d); doc = d; bookId = bk.id; return true;
  }
  async function open() {
    const bk = api.book(); if (!bk || root.classList.contains('on')) return;
    root.classList.add('on'); document.body.classList.add('rp-on'); resetWait(); applyColors();
    $('#rpTtl').innerHTML = esc(bk.title) + '<small></small>';
    let ok = false; try { ok = await prepare(); } catch (e) { console.warn(e); toast('No se pudo preparar el texto de este libro'); }
    if (!ok) { if (root.classList.contains('on') && api.book() === bk) hide(); return; }
    wait(false); finished = false; mkEngine(startWord()); $('#rpPlay').focus({ preventScroll: true });
  }
  function mkEngine(pos) {
    eng = new Engine(doc.idx, { pos, wpm: S.wpm }); lastCh = chapterAt(doc.chapters, eng.pos); recW = recMs = 0; sesStart = Date.now();
    eng.onWord = onWord; eng.onState = onState; eng.onFinish = onFinish;
    apply(); onState(false);
  }
  function hide() { seq++; wait(false); closeSheet(); root.classList.remove('on', 'playing'); document.body.classList.remove('rp-on'); }
  function close() {
    if (eng) { eng.pause(); record(); const w = eng.pos, p = pageOf(w); persist(); eng = null; hide(); api.goto(p, finished); api.patch(bookId, { rw: w }); }
    else hide();
  }

  /* ---------- Motor → pantalla ---------- */
  let lastStats = 0, lastSave = 0, lastCh = -1, recW = 0, recMs = 0, sesStart = 0, lock = null, scrubbing = false;
  function onWord(pos) {
    const now = performance.now();
    if (S.mode === 'dyn') {
      drawWord($('#rpCv'), doc.idx.words(pos, eng.chunk), S.size);
      if (!eng.playing) { const a = doc.idx.sentenceStart(pos), z = Math.min(doc.idx.nextSentence(pos), pos + 30), from = Math.max(a, pos - 10); $('#rpCtx').innerHTML = `${from > a ? '… ' : ''}${esc(doc.idx.words(from, pos - from))} <b>${esc(doc.idx.words(pos, eng.chunk))}</b> ${esc(doc.idx.words(pos + eng.chunk, z - pos - eng.chunk))}`; }
    } else highlight(false);
    if (!eng.playing || now - lastStats > 250) { lastStats = now; stats(); }
    if (eng.playing) { finished = false; if (now - lastSave > 5000) { lastSave = now; persist(); } }
    const ch = chapterAt(doc.chapters, pos);
    if (ch !== lastCh) {
      const pr = lastCh; lastCh = ch;
      if (eng.playing && S.autoQuiz && ch === pr + 1 && pr >= 0) {
        eng.pause(); const c = doc.chapters[pr];
        modal(`<div class="m-t">Fin de «${esc(c.title)}»</div><div class="m-s">¿Quieres comprobar tu comprensión de este capítulo?</div><div class="m-row"><button data-act="go">Seguir leyendo</button><button class="pri" data-act="quiz">Hacer el test</button></div>`, a => a === 'quiz' ? quiz(c.w) : eng?.play());
      }
    }
  }
  function onState(pl) {
    root.classList.toggle('playing', pl); const p = $('#rpPlay'); p.innerHTML = pl ? I.pause : I.play;
    p.title = pl ? 'Pausar' : eng.pos > 0 && eng.pos < eng.size - 1 ? 'Continuar' : 'Iniciar'; p.setAttribute('aria-label', p.title);
    if (pl && S.awake) navigator.wakeLock?.request('screen').then(l => { if (eng?.playing) lock = l; else l.release(); }).catch(() => {}); else if (!pl) { lock?.release().catch(() => {}); lock = null; }
    onWord(eng.pos); if (!pl) persist();
  }
  function onFinish() {
    finished = true; persist(); record();
    const ss = store.get('sesiones', []).filter(s => s.d === bookId), w = ss.reduce((a, s) => a + s.w, 0), ms = ss.reduce((a, s) => a + s.ms, 0);
    modal(`<div class="m-t">Has terminado el libro</div><div class="m-s">${esc(api.book().title)}</div><div class="m-info"><span>Palabras leídas</span><span>${fmt.n(w)}</span><span>Tiempo de lectura</span><span>${fmt.dur(ms)}</span><span>Velocidad media</span><span>${ms > 0 ? Math.round(w * 60000 / ms) : eng.wpm} PPM</span></div>
      <button class="m-b" data-act="quiz">Hacer un test de comprensión</button><button class="m-b" data-act="lib">Volver a la biblioteca</button><button class="m-b ghost" data-act="x">Cerrar</button>`, a => { if (a === 'quiz') quiz(); if (a === 'lib') { close(); api.closeReader(); } });
  }
  const where = w => { const c = chapterAt(doc.chapters, w); return `Página ${fmt.n(pageOf(w) + 1)}${c >= 0 ? ' · ' + doc.chapters[c].title : ''}`; };
  const setRange = (el, v) => { el.value = v; el.style.setProperty('--v', (v - el.min) / (el.max - el.min) * 100 + '%'); };
  function stats() {
    const n = eng.size, p = eng.pos, pct = n <= 1 ? 100 : Math.floor(p * 100 / (n - 1)), c = chapterAt(doc.chapters, p);
    $('#rpStats').innerHTML = `Leídas ${fmt.n(p)} · Restantes ${fmt.n(n - p)} · ${pct} %<br>${fmt.clock(eng.activeNow())} leyendo · Faltan ${fmt.dur(eng.remainingMs())} · Pág. ${fmt.n(pageOf(p) + 1)}/${fmt.n(doc.pages.length)}`;
    $('#rpTtl small').textContent = c >= 0 ? doc.chapters[c].title : `${fmt.n(n)} palabras`;
    if (!scrubbing) { setRange($('#rpScrub'), n <= 1 ? 0 : p * 1000 / (n - 1)); $('#rpPos').textContent = where(p); }
  }
  /** Guarda el punto exacto (palabra) y también la página del libro 3D. */
  function persist() { if (eng) api.savePos(bookId, eng.pos, pageOf(eng.pos), finished); }
  function record() {
    if (!eng) return; const w = eng.wordsRead - recW, ms = Math.round(eng.activeNow() - recMs); if (w <= 0) return;
    recW = eng.wordsRead; recMs = eng.activeNow(); let L = store.get('sesiones', []);
    L.push({ d: bookId, s: sesStart, e: Date.now(), w, ms, v: eng.wpm }); sesStart = Date.now();
    if (L.length > 1500) { // las sesiones más antiguas se agrupan por libro para no crecer sin límite
      const old = new Map(); for (const s of L.slice(0, 1000)) { const o = old.get(s.d); if (o) { o.w += s.w; o.ms += s.ms; o.e = Math.max(o.e, s.e); } else old.set(s.d, { ...s }); }
      L = [...old.values(), ...L.slice(1000)];
    }
    store.set('sesiones', L);
  }

  /* ---------- Controles ---------- */
  function setWpm(v, fromSlider) { S.wpm = Math.max(MIN_WPM, Math.min(MAX_WPM, Math.round(v))); save(); eng?.setWpm(S.wpm); prev?.setWpm(S.wpm); speedUI(fromSlider); if (eng) stats(); }
  function speedUI(keep) { $('#rpWpm').textContent = S.wpm + ' PPM'; const r = $('#rpSpeed'); if (!keep) r.value = Math.min(1000, S.wpm); r.style.setProperty('--v', (Math.min(1000, S.wpm) - 50) / 9.5 + '%'); }
  const on = (id, f) => { $(id).onclick = () => { if (eng) f(); }; };
  const hold = (id, tap, long) => {
    const el = $(id); let t = 0, did = false;
    el.addEventListener('pointerdown', () => { did = false; t = setTimeout(() => { did = true; if (eng) { long(); persist(); } }, 500); });
    for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) el.addEventListener(ev, () => clearTimeout(t));
    el.oncontextmenu = e => e.preventDefault();
    el.onclick = () => { if (did) { did = false; return; } if (eng) { tap(); persist(); } };
  };
  $('#rpBack').onclick = close;
  on('#rpPlay', () => eng.toggle()); on('#rpSlow', () => setWpm(S.wpm - 10)); on('#rpFast', () => setWpm(S.wpm + 10));
  $('#rpSpeed').oninput = e => setWpm(+e.target.value, true);
  hold('#rpRew', () => eng.back(), () => eng.backPara()); hold('#rpFwd', () => eng.fwd(), () => eng.fwdPara());
  on('#rpRestart', () => { if (!eng.pos) return; const was = eng.playing; eng.pause(); modal('<div class="m-t">¿Volver al principio?</div><div class="m-s">Se pierde el punto de lectura actual de este libro.</div><div class="m-row"><button data-act="x">Cancelar</button><button class="pri" data-act="go">Volver al principio</button></div>', a => { if (a !== 'go' || !eng) return; eng.seek(0); persist(); if (was) eng.play(); }); });
  on('#rpMode', () => { S.mode = S.mode === 'dyn' ? 'txt' : 'dyn'; save(); apply(); });
  on('#rpNight', toggleNight); on('#rpJump', jump); on('#rpFind', () => jump(true)); on('#rpQuiz', () => quiz());
  $('#rpSet').onclick = openSheet; $('#rpSheetX').onclick = closeSheet;
  on('#rpWpm', () => {
    modal(`<div class="m-t">Velocidad de lectura</div><div class="m-s">Palabras por minuto (PPM)</div><div class="rp-ch">${PRESETS.map(p => `<button data-act="${p}" class="${p === S.wpm ? 'on' : ''}">${p}</button>`).join('')}</div>
      <label for="rpOwn" style="margin-top:16px">Otra velocidad, de ${MIN_WPM} a ${MAX_WPM}</label><div class="goto"><input id="rpOwn" type="number" inputmode="numeric" min="${MIN_WPM}" max="${MAX_WPM}" value="${S.wpm}"><button class="pri" data-act="own">Usar</button></div>`,
      a => { const v = a === 'own' ? +document.querySelector('#rpOwn').value : +a; if (v) setWpm(v); });
  });
  const sc = $('#rpScrub'), target = () => Math.round((eng.size - 1) * sc.value / 1000);
  sc.oninput = () => { if (!eng) return; scrubbing = true; sc.style.setProperty('--v', sc.value / 10 + '%'); $('#rpPos').textContent = where(target()); };
  sc.onchange = () => { scrubbing = false; if (eng) { userScroll = 0; eng.seek(target()); persist(); } };
  // tocar = iniciar o pausar; deslizar = frase anterior o siguiente
  let px = null; const D = $('#rpDyn');
  D.addEventListener('pointerdown', e => { px = [e.clientX, e.clientY]; });
  D.addEventListener('pointerup', e => { if (!px || !eng) return; const dx = e.clientX - px[0], dy = e.clientY - px[1]; px = null; if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) { dx < 0 ? eng.fwd() : eng.back(); persist(); } else if (Math.hypot(dx, dy) < 12) eng.toggle(); });
  D.addEventListener('pointercancel', () => { px = null; });

  function toggleNight() {
    if (S.theme === 'folio') api.setNight(!api.night()); else { S.theme = colors().dark ? 'claro' : 'oscuro'; save(); }
    apply();
  }
  function seekTo(w, msg) { userScroll = 0; eng.seek(w); persist(); if (S.mode === 'txt') highlight(true); if (msg) toast(msg); }
  function jump(find) {
    eng.pause(); const n = doc.pages.length, cur = chapterAt(doc.chapters, eng.pos);
    const box = (id, lab, type, ph, act, go) => `<label for="${id}">${lab}</label><div class="goto"><input id="${id}" type="${type}" ${type === 'number' ? 'inputmode="numeric"' : 'enterkeyhint="search"'} placeholder="${ph}"><button data-act="${act}">${go}</button></div>`;
    const search = box('rpQ', 'Buscar en el texto', 'text', 'Palabra o frase', 'q', 'Buscar');
    modal(`<div class="m-t" style="margin-bottom:10px">${find === true ? 'Buscar' : 'Saltar a…'}</div>${find === true ? search : (doc.chapters.length ? `<div class="rp-list">${doc.chapters.map((c, i) => `<button class="m-b ${i === cur ? 'cur' : ''}" data-act="c${i}"><span>${esc(c.title)}</span><span>${pageOf(c.w) + 1}</span></button>`).join('')}</div>` : '') + box('rpPg', `Página, de 1 a ${fmt.n(n)}`, 'number', pageOf(eng.pos) + 1, 'pg', 'Ir') + box('rpPc', 'Porcentaje del libro', 'number', '0–100', 'pc', 'Ir') + search}`,
      a => {
        const val = i => document.querySelector(i).value.trim(); if (!eng) return;
        if (a[0] === 'c') { lastCh = +a.slice(1); return seekTo(doc.chapters[lastCh].w); }
        if (a === 'pg') { const v = +val('#rpPg'); if (v >= 1 && v <= n) seekTo(doc.pages[v - 1]); else toast(`Escribe un número entre 1 y ${n}`); return; }
        if (a === 'pc') { const v = val('#rpPc'); if (v !== '' && +v >= 0 && +v <= 100) seekTo(Math.floor((eng.size - 1) * v / 100)); else toast('Escribe un número entre 0 y 100'); return; }
        const q = val('#rpQ'); if (!q) return; lastQ = q; findText(q);
      }, () => {
        const L = document.querySelector('.rp-list .cur'); if (L) L.parentNode.scrollTop = L.offsetTop - L.parentNode.offsetTop - 60;
        const q = document.querySelector('#rpQ'); if (find === true) { q.value = lastQ; q.focus(); q.select(); }
        document.querySelectorAll('#modal .goto input').forEach(i => i.addEventListener('keydown', e => { if (e.key === 'Enter') { e.stopPropagation(); i.nextElementSibling.click(); } }));
      });
  }
  let lastQ = '';
  function findText(q) { // sin distinguir mayúsculas ni tildes; continúa desde la palabra actual y da la vuelta
    const V = { a: 'aáàäâ', e: 'eéèëê', i: 'iíìïî', o: 'oóòöô', u: 'uúùüû' };
    const re = new RegExp([...q.normalize('NFC')].map(c => { const v = V[c.normalize('NFD')[0].toLowerCase()]; return /\s/.test(c) ? '\\s' : v ? `[${v}]` : /[\p{L}\p{N}]/u.test(c) ? c : '\\u{' + c.codePointAt(0).toString(16) + '}'; }).join('').replace(/(\\s)+/g, '\\s+'), 'giu');
    re.lastIndex = doc.idx.we[eng.pos]; let m = re.exec(doc.idx.text), again = false; if (!m) { re.lastIndex = 0; m = re.exec(doc.idx.text); again = true; }
    if (!m) return toast(`No aparece «${q}»`);
    seekTo(doc.idx.wordAtChar(m.index), again ? 'Primera aparición desde el principio' : 'Encontrado. Vuelve a buscar para ir a la siguiente');
  }

  /* ---------- Aplicar ajustes ---------- */
  function applyColors() {
    const c = colors(), v = { '--rb': c.bg, '--rt': c.tx, '--ra': c.ac, '--rh': c.hi, '--rs': blend(c.tx, c.bg, .32), '--rl': blend(c.bg, c.tx, .2), '--rp': luminance(c.ac) > .3 ? '#141210' : '#ffffff' };
    for (const k in v) root.style.setProperty(k, v[k]);
  }
  function apply() {
    applyColors(); speedUI(); const dyn = S.mode === 'dyn';
    $('#rpStats').hidden = !S.stats; D.hidden = !dyn; D.style.display = dyn ? '' : 'none'; T.hidden = dyn;
    const m = $('#rpMode'); m.innerHTML = dyn ? I.text : I.word; m.title = dyn ? 'Ver el texto completo' : 'Ver palabra a palabra'; m.setAttribute('aria-label', m.title);
    Object.assign(T.style, { fontFamily: family(), fontWeight: S.weight, fontSize: S.sizeText + 'px', lineHeight: S.line }); $('#rpCtx').style.fontFamily = family();
    if (eng) { eng.chunk = S.chunk; eng.pauses = S.pauses; eng.setWpm(S.wpm); if (!dyn) { buildText(); highlight(true); } onWord(eng.pos); }
    document.fonts.load(`${S.weight} 40px ${family()}`, 'áñ').then(() => { if (eng && S.mode === 'dyn') drawWord($('#rpCv'), doc.idx.words(eng.pos, eng.chunk), S.size); }).catch(() => {});
  }

  /* ---------- Panel de ajustes con vista previa en movimiento ---------- */
  let prev = null;
  function openSheet() { eng?.pause(); form(); $('#rpSheet').classList.add('open'); prev = new Engine(SAMPLE, { wpm: S.wpm }); prev.onWord = preview; prev.onFinish = () => { if (prev) { prev.pos = 0; prev.play(); } }; syncPrev(); prev.play(); $('#rpSheetX').focus({ preventScroll: true }); }
  function closeSheet() { if (!prev) return; prev.pause(); prev = null; $('#rpSheet').classList.remove('open'); if (eng) apply(); }
  function preview() { if (prev) drawWord($('#rpPrev'), SAMPLE.words(prev.pos, prev.chunk), Math.min(S.size, 50)); }
  function syncPrev() {
    if (!prev) return; prev.chunk = S.chunk; prev.pauses = S.pauses; prev.setWpm(S.wpm); applyColors(); const dyn = S.mode === 'dyn'; $('#rpPrev').style.display = dyn ? '' : 'none';
    Object.assign($('#rpPrevT').style, { display: dyn ? 'none' : '', fontFamily: family(), fontWeight: S.weight, fontSize: S.sizeText + 'px', lineHeight: S.line }); preview();
    const c = colors(), r = contrast(c.tx, c.bg), el = $('#rpCon'); if (el) el.textContent = `Relación de contraste ${r.toFixed(1).replace('.', ',')}:1, ${r >= 7 ? 'excelente' : r >= 4.5 ? 'buena' : 'baja: puede cansar la vista'}.`;
  }
  const SL = { wpm: [50, 1000, 5, v => `${v} PPM · ${Math.round(60000 / v)} ms por palabra`], size: [14, 72, 1, v => v + ' px'], sizeText: [14, 72, 1, v => v + ' px'], line: [1, 2.5, .05, v => (+v).toFixed(2).replace('.', ',')], contrast: [-50, 50, 1, v => v == 0 ? 'Normal' : v > 0 ? '+' + v : '−' + -v] };
  function form() {
    const c = colors(), chips = (k, o) => `<div class="rp-ch" data-k="${k}">${o.map(([v, l, st]) => `<button data-v="${v}" class="${String(S[k]) === String(v) ? 'on' : ''}" ${st ? `style='${st}'` : ''}>${l}</button>`).join('')}</div>`;
    const slide = (k, l) => { const [a, z, st, f] = SL[k], v = Math.min(z, S[k]); return `<div class="row"><label for="rf-${k}">${l} <span>${f(S[k])}</span></label><input type="range" id="rf-${k}" data-s="${k}" min="${a}" max="${z}" step="${st}" value="${v}" style="width:100%;--v:${(v - a) / (z - a) * 100}%"></div>`; };
    const sw = (k, l, s) => `<button class="rp-tg" data-t="${k}" role="switch" aria-checked="${S[k]}"><span>${l}${s ? `<small>${s}</small>` : ''}</span><span class="sw ${S[k] ? 'on' : ''}"></span></button>`;
    const col = (k, l, v) => `<label class="rp-col">${l}<input type="color" data-c="${k}" value="${v}"></label>`, row = (l, h) => `<div class="row"><label>${l}</label>${h}</div>`;
    const top = $('#rpForm').scrollTop;
    $('#rpForm').innerHTML = `<h3>Velocidad</h3>${chips('wpm', PRESETS.map(p => [p, p]))}${slide('wpm', 'Palabras por minuto')}
      ${row('Palabras a la vez', chips('chunk', [[1, '1'], [2, '2'], [3, '3']]))}${sw('pauses', 'Pausa al final de cada frase', 'Da un respiro en puntos y párrafos; baja algo la velocidad real')}
      <h3>Modo</h3>${chips('mode', [['dyn', 'Palabra a palabra'], ['txt', 'Texto completo']])}
      <h3>Texto</h3>${slide('size', 'Tamaño, palabra a palabra')}${slide('sizeText', 'Tamaño, texto completo')}${row('Tipo de letra', chips('font', Object.entries(FONTS).map(([k, f]) => [k, f[0], `font-family:${f[1]}`])))}
      ${row('Grosor', chips('weight', [[300, 'Fina'], [400, 'Normal'], [600, 'Seminegrita'], [700, 'Negrita']]))}${slide('line', 'Espacio entre líneas')}
      <h3>Colores</h3>${chips('theme', Object.entries(THEMES).map(([k, t]) => [k, t[0]]))}<div style="height:8px"></div>${col('cText', 'Texto', c.raw)}${col('cBg', 'Fondo', c.bg)}${col('cAcc', 'Letra central y resalte', c.ac)}${slide('contrast', 'Contraste')}<p class="rp-hlp" id="rpCon"></p>
      <h3>Ayudas</h3>${sw('orp', 'Resaltar la letra central', 'Fija la vista en el punto óptimo de cada palabra')}${sw('guides', 'Líneas guía')}${sw('stats', 'Mostrar datos durante la lectura')}${sw('awake', 'Mantener la pantalla encendida')}${sw('autoQuiz', 'Ofrecer un test al terminar cada capítulo')}
      <h3>PDF escaneados</h3>${sw('ocr', 'Ofrecer reconocimiento de texto', 'Cuando gran parte del PDF son imágenes')}${row('Idioma del documento', chips('langs', [['spa', 'Español'], ['eng', 'Inglés'], ['spa+eng', 'Los dos']]))}${doc?.pend ? `<button class="rp-lnk" data-ocr>Reconocer ahora ${doc.pend === 1 ? 'la página' : `las ${fmt.n(doc.pend)} páginas`} sin texto de este PDF</button>` : ''}
      <h3></h3><button class="rp-lnk" data-reset>Restablecer los ajustes de lectura</button>`;
    $('#rpForm').scrollTop = top; syncPrev();
  }
  const own = () => { if (S.theme !== 'propio') { const c = colors(); Object.assign(S, { cBg: c.bg, cText: c.raw, cAcc: c.ac, theme: 'propio' }); } };
  const F = $('#rpForm');
  F.onclick = e => {
    const v = e.target.closest('[data-v]'), t = e.target.closest('[data-t]');
    if (v) { const k = v.parentNode.dataset.k, x = v.dataset.v; if (k === 'theme' && x === 'propio') own(); else S[k] = typeof DEF[k] === 'number' ? +x : x; }
    else if (t) S[t.dataset.t] = !S[t.dataset.t];
    else if (e.target.closest('[data-reset]')) { for (const k of READING) S[k] = DEF[k]; toast('Ajustes restablecidos'); }
    else if (e.target.closest('[data-ocr]')) return ocrNow();
    else return; save(); speedUI(); form();
  };
  F.oninput = e => {
    const s = e.target.dataset.s, c = e.target.dataset.c;
    if (s) { S[s] = +e.target.value; e.target.style.setProperty('--v', (S[s] - SL[s][0]) / (SL[s][1] - SL[s][0]) * 100 + '%'); e.target.previousElementSibling.querySelector('span').textContent = SL[s][3](S[s]); if (s === 'wpm') { speedUI(); F.querySelectorAll('[data-k=wpm] button').forEach(q => q.classList.toggle('on', +q.dataset.v === S.wpm)); } }
    else if (c) { own(); S[c] = e.target.value; F.querySelectorAll('[data-k=theme] button').forEach(q => q.classList.toggle('on', q.dataset.v === 'propio')); }
    else return; save(); syncPrev();
  };
  async function ocrNow() { closeSheet(); record(); const pg = pageOf(eng.pos); eng = null; const ok = await prepare(true).catch(() => false); if (!root.classList.contains('on')) return; wait(false); if (!ok) return hide(); mkEngine(Math.min(doc.pages[pg] ?? 0, doc.idx.size - 1)); }

  /* ---------- Comprensión ---------- */
  let Q = null;
  function showPage(title) { page.querySelector('header span').textContent = title; page.setAttribute('aria-label', title); page.classList.add('on'); document.body.classList.add('rp-on'); page.querySelector('.in').scrollTop = 0; page.querySelector('#rpPageX').focus({ preventScroll: true }); }
  function hidePage() { page.classList.remove('on'); if (!root.classList.contains('on')) document.body.classList.remove('rp-on'); }
  page.querySelector('#rpPageX').onclick = hidePage;
  function quiz(at = eng.pos) {
    eng.pause(); persist(); const secs = sectionsOf(doc.chapters, doc.idx.size); let i = Math.max(0, lastLE(secs, at, s => s.start));
    if (i > 0 && at - secs[i].start < (secs[i].end - secs[i].start) / 5 && at === eng.pos) i--; // recién empezada: se evalúa la anterior
    Q = { doc, id: bookId, secs, i, sum: false }; showPage('Comprensión lectora'); newQuiz();
  }
  const secText = i => Q.doc.idx.slice(Q.secs[i].start, Q.secs[i].end);
  function newQuiz() { const near = Q.secs.map((_, i) => i).filter(i => i !== Q.i).sort(() => Math.random() - .5).slice(0, 6); Q.qs = makeQuestions(secText(Q.i).slice(0, 60000), near.map(i => secText(i).slice(0, 20000)), 8); Q.n = 0; Q.ok = 0; Q.saved = false; drawQuiz(); }
  function drawQuiz() {
    const s = Q.secs[Q.i]; let h = `<button class="rp-sec" data-a="sec">${esc(s.title)}<small>${fmt.n(s.end - s.start)} palabras · toca para cambiar de fragmento</small></button><div class="rp-ch"><button data-a="qs" class="${Q.sum ? '' : 'on'}">Preguntas</button><button data-a="sum" class="${Q.sum ? 'on' : ''}">Resumen</button></div>`;
    if (Q.sum) {
      const t = secText(Q.i), L = summary(t.slice(0, 80000), 6), k = keywords(t, 8);
      h += L.length ? `<p class="rp-qn">Frases clave del texto, elegidas automáticamente y en su orden original.</p><ul class="rp-sum">${L.map(x => `<li>${esc(x)}</li>`).join('')}</ul><p class="rp-qn">Conceptos clave</p><div>${esc(k.join(', '))}</div>` : '<p class="rp-q">No hay texto suficiente para resumir.</p>';
    } else if (!Q.qs.length) h += '<p class="rp-q">Este fragmento es demasiado corto para generar preguntas. Elige otro o consulta el resumen.</p>';
    else if (Q.n >= Q.qs.length) {
      const pct = Math.floor(Q.ok * 100 / Q.qs.length);
      if (!Q.saved) { Q.saved = true; store.set('tests', [...store.get('tests', []), { d: Q.id, t: Date.now(), s: s.title, ok: Q.ok, n: Q.qs.length }].slice(-1000)); }
      h += `<div class="rp-pct">${pct} %</div><p class="rp-q">${Q.ok} de ${Q.qs.length} respuestas correctas. ${pct >= 85 ? 'Comprensión excelente: puedes probar a subir la velocidad.' : pct >= 70 ? 'Buena comprensión a esta velocidad.' : pct >= 50 ? 'Comprensión aceptable. Prueba a bajar un poco la velocidad.' : 'Conviene bajar la velocidad o releer el fragmento.'}</p><button class="rp-go" data-a="new">Repetir con otras preguntas</button><button class="rp-go alt" data-a="sum">Ver resumen</button>`;
    } else { const q = Q.qs[Q.n]; h += `<p class="rp-qn">Pregunta ${Q.n + 1} de ${Q.qs.length} · ${KINDS[q.kind]}</p><div class="bar" style="width:100%"><i style="width:${Q.n / Q.qs.length * 100}%"></i></div><p class="rp-q">${esc(q.q)}</p>${q.cite ? `<p class="rp-cite">«${esc(q.cite)}»</p>` : ''}${q.options.map((o, i) => `<button class="rp-op" data-o="${i}">${esc(o)}</button>`).join('')}<div class="rp-fb" id="rpFb" role="status"></div>`; }
    P.innerHTML = h;
  }
  P.onclick = e => {
    const o = e.target.closest('[data-o]'), a = e.target.closest('[data-a]')?.dataset.a;
    if (o && !o.disabled) {
      const q = Q.qs[Q.n], i = +o.dataset.o, ok = i === q.correct, L = P.querySelectorAll('.rp-op'); L.forEach(x => { x.disabled = true; }); L[q.correct].classList.add('ok'); if (ok) Q.ok++; else o.classList.add('no');
      const f = P.querySelector('#rpFb'); f.innerHTML = `<b>${ok ? 'Correcto' : 'No es correcto'}</b>${esc(q.why)}<br><button class="rp-go" data-a="next">${Q.n + 1 < Q.qs.length ? 'Siguiente' : 'Ver resultado'}</button>`; f.scrollIntoView({ block: 'nearest' }); return;
    }
    if (a === 'next') { Q.n++; drawQuiz(); page.querySelector('.in').scrollTop = 0; } if (a === 'new') newQuiz(); if (a === 'qs' || a === 'sum') { Q.sum = a === 'sum'; drawQuiz(); }
    if (a === 'sec') modal(`<div class="m-t">Elige el fragmento</div><div class="rp-list">${Q.secs.map((s, i) => `<button class="m-b ${i === Q.i ? 'cur' : ''}" data-act="${i}"><span>${esc(s.title)}</span><span>${fmt.n(s.end - s.start)}</span></button>`).join('')}</div>`, x => { Q.i = +x; newQuiz(); });
    if (a === 'wipe') modal('<div class="m-t">¿Borrar las estadísticas?</div><div class="m-s">Se borran las sesiones de lectura rápida y los resultados de los tests. Tus libros y su progreso no cambian.</div><div class="m-row"><button data-act="x">Cancelar</button><button class="pri" data-act="go" style="background:#ef8d76">Borrar</button></div>', x => { if (x === 'go') { store.set('sesiones', []); store.set('tests', []); statsPage(); } });
  };

  /* ---------- Estadísticas ---------- */
  function statsPage() {
    const ses = store.get('sesiones', []), qz = store.get('tests', []), lib = api.library(), sum = (l, k) => l.reduce((a, x) => a + x[k], 0), qp = l => Math.floor(sum(l, 'ok') * 100 / Math.max(1, sum(l, 'n')));
    const w = sum(ses, 'w'), ms = sum(ses, 'ms'), done = lib.filter(x => (x.pct || 0) >= 100).length, day = t => { const d = new Date(t); return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5); }, today = day(Date.now());
    const D14 = Array(14).fill(0); for (const s of ses) { const k = today - day(s.e); if (k >= 0 && k < 14) D14[13 - k] += s.w; } const mx = Math.max(...D14);
    const tile = (v, l) => `<div><b>${v}</b><span>${l}</span></div>`, date = t => new Date(t).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });
    const bars = D14.map((v, i) => { const d = new Date(); d.setDate(d.getDate() - 13 + i); return `<div class="${i === 13 ? 't' : ''}" title="${date(d)}: ${fmt.n(v)} palabras">${v && v === mx ? fmt.n(v) : ''}<i style="height:${mx ? Math.round(v / mx * 100) : 0}px"></i>${i === 13 ? 'hoy' : i % 3 === 1 ? d.getDate() + '/' + (d.getMonth() + 1) : '&nbsp;'}</div>`; }).join('');
    const per = lib.map(k => { const s = ses.filter(x => x.d === k.id), q = qz.filter(x => x.d === k.id); return { k, s, q }; }).filter(x => x.s.length || x.q.length).sort((a, z) => (z.s.at(-1)?.e || 0) - (a.s.at(-1)?.e || 0));
    P.innerHTML = `<h2 class="sec">Lectura rápida</h2><div class="rp-tiles">${tile(fmt.n(w), 'palabras leídas')}${tile(fmt.dur(ms), 'de lectura')}${tile(ms > 60000 ? Math.round(w * 60000 / ms) : '—', 'PPM de media')}${tile(qz.length ? qp(qz) + ' %' : '—', qz.length ? `de comprensión en ${qz.length} ${qz.length === 1 ? 'test' : 'tests'}` : 'sin tests todavía')}${tile(`${done} de ${lib.length}`, 'libros terminados')}</div>`
      + (ses.length ? `<h2 class="sec">Palabras por día, últimos 14 días</h2><div class="rp-bars">${bars}</div><h2 class="sec">Por libro</h2>${per.map(({ k, s, q }) => { const a = sum(s, 'w'), t = sum(s, 'ms'); return `<div class="rp-dl"><b>${esc(k.title)}</b>${k.pct || 0} % leído · ${fmt.n(a)} palabras en ${fmt.dur(t)}${t > 60000 ? ` · ${Math.round(a * 60000 / t)} PPM` : ''}${q.length ? `<br>Comprensión: ${qp(q)} % en ${q.length} ${q.length === 1 ? 'test' : 'tests'}` : ''}</div>`; }).join('')}
      <h2 class="sec">Sesiones recientes</h2>${[...ses].sort((a, z) => z.e - a.e).slice(0, 15).map(s => `<div class="rp-dl">${date(s.e)}, ${new Date(s.e).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })} · ${esc(lib.find(x => x.id === s.d)?.title || '(libro eliminado)')}<br>${fmt.n(s.w)} palabras · ${fmt.clock(s.ms)} · ${s.v} PPM</div>`).join('')}<button class="rp-lnk" data-a="wipe">Borrar estadísticas</button>` : '<p class="rp-q">Abre un libro y pulsa el rayo de la barra superior. Tus sesiones aparecerán aquí.</p>');
    showPage('Estadísticas');
  }

  /* ---------- Teclado, segundo plano y tamaño ---------- */
  addEventListener('keydown', e => {
    if (!document.body.classList.contains('rp-on') || document.querySelector('#modal').classList.contains('on')) return;
    if (e.key === 'Escape') { api.back(); return; }
    if (!eng || prev || page.classList.contains('on') || e.target.tagName === 'INPUT') return;
    const k = { ' ': () => eng.toggle(), ArrowLeft: () => eng.back(), ArrowRight: () => eng.fwd(), ArrowUp: () => setWpm(S.wpm + 25), ArrowDown: () => setWpm(S.wpm - 25) }[e.key];
    if (k) { e.preventDefault(); k(); }
  });
  const leave = () => { if (eng) { eng.pause(); persist(); record(); } prev?.pause(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) leave(); else prev?.play(); }); addEventListener('pagehide', leave);
  new ResizeObserver(() => { if (eng && root.classList.contains('on')) { if (S.mode === 'dyn') drawWord($('#rpCv'), doc.idx.words(eng.pos, eng.chunk), S.size); else highlight(true); } }).observe($('.rp-main'));

  const out = {
    open, stats: statsPage, close,
    /** Botón Atrás de Android: cierra lo que esté encima. Devuelve false si no había nada abierto. */
    back() { if (page.classList.contains('on')) hidePage(); else if (prev) closeSheet(); else if (root.classList.contains('on')) close(); else return false; return true; },
    async quiz() { await open(); if (eng) quiz(); },
    snapshot: () => ({ sesiones: store.get('sesiones', []), tests: store.get('tests', []) }),
    /** Restaurar una copia: une las estadísticas sin duplicarlas. ids: id de la copia → id local. */
    merge(o, ids) { for (const [k, t] of [['sesiones', 'e'], ['tests', 't']]) { const m = new Map(); for (const x of [...store.get(k, []), ...(o?.[k] || []).map(y => ({ ...y, d: ids.get(y.d) || y.d }))]) m.set(x.d + '|' + x[t], x); store.set(k, [...m.values()].sort((a, z) => a[t] - z[t])); } },
    reload() { S = { ...DEF, ...store.get('rapida', {}) }; },
    get _() { return { eng, doc, S }; }
  };
  api.back = out.back;
  return out;
}
