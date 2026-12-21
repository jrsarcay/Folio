/* Folio · Lectura rápida — núcleo (sin interfaz ni acceso al navegador)
 * Adaptado de ReadMaster: motor PPM, índice de palabras, limpieza de PDF,
 * lector de TXT, preguntas de comprensión y resumen. Todo se calcula en el dispositivo. */

/* ---------- Texto e índice ---------- */
export const VIRTUAL_PAGE_WORDS = 300;
const isWs = c => c === 32 || (c >= 9 && c <= 13) || c === 160 || c === 0x1680 || (c >= 0x2000 && c <= 0x200a) || c === 0x2028 || c === 0x2029 || c === 0x202f || c === 0x205f || c === 0x3000 || c === 0xfeff;
export function countWords(s) {
  let n = 0, inW = false;
  for (let i = 0; i < s.length; i++) { if (isWs(s.charCodeAt(i))) inW = false; else if (!inW) { inW = true; n++; } }
  return n;
}
const CLOSERS = '"\'”’»)]}', OPENERS = /^["'“‘«(\[¿¡—–-]+/;
const ABBREV = new Set(['sr.', 'sra.', 'srta.', 'dr.', 'dra.', 'd.', 'dña.', 'ud.', 'uds.', 'vd.', 'etc.', 'pág.', 'p.', 'núm.', 'nº.', 'art.', 'cap.', 'ej.', 'mr.', 'mrs.', 'ms.', 'st.', 'vol.', 'fig.', 'aprox.', 'a.', 'b.', 'c.', 'e.', 'i.', 'j.', 'm.', 's.', 'av.', 'avda.', 'tel.', 'prof.', 'lic.', 'ing.']);

/** Búsqueda binaria: último índice con arr[i] <= v (o -1). */
export function lastLE(arr, v, get = x => x) {
  let lo = 0, hi = arr.length - 1, ans = -1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (get(arr[m]) <= v) { ans = m; lo = m + 1; } else hi = m - 1; }
  return ans;
}

/** Índice compacto: un solo texto (un párrafo por línea) y las posiciones de cada palabra. */
export class TextIndex {
  constructor(text) {
    this.text = text;
    let cap = Math.max(16, (text.length / 4) | 0), ws = new Int32Array(cap), we = new Int32Array(cap);
    const ps = []; let n = 0, i = 0, np = true; const len = text.length;
    while (i < len) {
      const c = text.charCodeAt(i);
      if (c === 10) { np = true; i++; continue; }
      if (isWs(c)) { i++; continue; }
      const s = i; while (i < len && !isWs(text.charCodeAt(i))) i++;
      if (n === cap) { cap *= 2; const a = new Int32Array(cap), b = new Int32Array(cap); a.set(ws); b.set(we); ws = a; we = b; }
      ws[n] = s; we[n] = i; if (np) { ps.push(n); np = false; } n++;
    }
    this.ws = ws.slice(0, n); this.we = we.slice(0, n); this.para = ps; this.size = n;
  }
  word(i) { return this.text.slice(this.ws[i], this.we[i]); }
  words(from, count) { const e = Math.min(this.size, from + count), o = []; for (let i = from; i < e; i++) o.push(this.word(i)); return o.join(' '); }
  /** Texto original de un tramo, conservando los párrafos (necesario para separar bien las frases). */
  slice(from, to) { return from >= to ? '' : this.text.slice(this.ws[from], this.we[Math.min(to, this.size) - 1]); }
  paraOf(w) { return Math.max(0, lastLE(this.para, w)); }
  paraEnd(p) { return p + 1 < this.para.length ? this.para[p + 1] : this.size; }
  isParaStart(i) { return this.para[this.paraOf(i)] === i; }
  isSentenceEnd(i) {
    if (i < 0 || i >= this.size) return false;
    const s = this.ws[i]; let e = this.we[i] - 1;
    while (e > s && CLOSERS.includes(this.text[e])) e--;
    const c = this.text[e];
    if (!'.!?…:;'.includes(c)) return false;
    return !(c === '.' && ABBREV.has(this.text.slice(s, e + 1).toLowerCase().replace(OPENERS, '')));
  }
  sentenceStart(i) {
    let j = Math.max(0, Math.min(i, this.size - 1)); const p = this.para[this.paraOf(j)] || 0;
    while (j > p && !this.isSentenceEnd(j - 1)) j--; return j;
  }
  nextSentence(i) {
    let j = i; const e = this.paraEnd(this.paraOf(i));
    while (j < e - 1 && !this.isSentenceEnd(j)) j++; return Math.min(this.size, j + 1);
  }
  prevSentence(i) { const c = this.sentenceStart(i); return i - c <= 1 && c > 0 ? this.sentenceStart(c - 1) : c; }
  wordAtChar(c) { return Math.max(0, lastLE(this.ws, c)); }
}

/* Documento de lectura: {idx, chapters:[{title,w}], pages:[primera palabra de cada página]} */
export function addChapter(list, title, w) {
  const t = String(title || '').replace(/\s+/g, ' ').trim().slice(0, 120); if (!t) return;
  if (list.length && list[list.length - 1].w === w) list[list.length - 1] = { title: t, w }; else list.push({ title: t, w });
}
export const chapterAt = (ch, w) => lastLE(ch, w, c => c.w);

/** Secciones para preguntas y resúmenes: capítulos o bloques de unas 2000 palabras. */
export function sectionsOf(chapters, size, chunk = 2000) {
  const out = [], ch = chapters.filter(c => c.w >= 0 && c.w < size).sort((a, b) => a.w - b.w);
  if (ch.length >= 2) {
    if (ch[0].w > 50) out.push({ title: 'Inicio', start: 0, end: ch[0].w });
    ch.forEach((c, i) => { const end = i + 1 < ch.length ? ch[i + 1].w : size; if (end > c.w) out.push({ title: c.title, start: c.w, end }); });
  } else {
    for (let s = 0, n = 1; s < size; n++) { let e = Math.min(size, s + chunk); if (size - e < chunk / 3) e = size; out.push({ title: 'Sección ' + n, start: s, end: e }); s = e; }
  }
  return out;
}

/* ---------- Motor de lectura (PPM) ----------
 * Intervalo por palabra = 60 000 / PPM. Cada palabra se programa desde el instante teórico
 * de la anterior, así los retrasos del navegador no se acumulan. */
export const MIN_WPM = 50, MAX_WPM = 1500;
const realTicker = () => { let id = 0; return { now: () => performance.now(), schedule(ms, f) { clearTimeout(id); id = setTimeout(f, ms); }, cancel() { clearTimeout(id); } }; };
export class Engine {
  constructor(idx, { pos = 0, wpm = 300, ticker = realTicker() } = {}) {
    this.idx = idx; this.t = ticker; this.pos = this.cl(pos); this.wpm = Math.max(MIN_WPM, Math.min(MAX_WPM, wpm));
    this.chunk = 1; this.pauses = false; this.playing = false; this.activeMs = 0; this.wordsRead = 0; this.shownAt = 0; this.t0 = 0;
    this.onWord = this.onState = this.onFinish = () => {};
  }
  cl(p) { return Math.max(0, Math.min(p | 0, Math.max(0, this.idx.size - 1))); }
  get size() { return this.idx.size; }
  get interval() { return 60000 / this.wpm; }
  play() {
    if (this.playing || !this.size) return;
    if (this.pos >= this.size - 1) this.pos = 0;
    this.playing = true; this.t0 = this.shownAt = this.t.now();
    this.onState(true); this.onWord(this.pos); this.next();
  }
  pause() { if (!this.playing) return; this.playing = false; this.t.cancel(); this.activeMs += this.t.now() - this.t0; this.onState(false); }
  toggle() { this.playing ? this.pause() : this.play(); }
  setWpm(v) { v = Math.max(MIN_WPM, Math.min(MAX_WPM, Math.round(v))); if (v === this.wpm) return; this.wpm = v; if (this.playing) { this.t.cancel(); this.next(); } }
  seek(p) { this.pos = this.cl(p); if (this.playing) { this.t.cancel(); this.shownAt = this.t.now(); } this.onWord(this.pos); if (this.playing) this.next(); }
  back() { this.seek(this.idx.prevSentence(this.pos)); }
  fwd() { this.seek(this.idx.nextSentence(this.pos)); }
  backPara() { const p = this.idx.paraOf(this.pos), s = this.idx.para[p]; this.seek(this.pos - s <= 1 && p > 0 ? this.idx.para[p - 1] : s); }
  fwdPara() { this.seek(this.idx.paraEnd(this.idx.paraOf(this.pos))); }
  slots() {
    let s = 1;
    if (this.pauses) { const l = Math.min(this.size - 1, this.pos + this.chunk - 1); if (this.idx.isSentenceEnd(l) || (l + 1 < this.size && this.idx.isParaStart(l + 1))) s = 2; }
    return s * this.chunk;
  }
  next() { this.nextAt = this.shownAt + this.slots() * this.interval; this.t.schedule(Math.max(0, this.nextAt - this.t.now()), () => this.tick()); }
  tick() {
    if (!this.playing) return;
    const n = this.pos + this.chunk;
    if (n >= this.size) {
      this.wordsRead += Math.max(0, this.size - 1 - this.pos); this.pos = this.size - 1; this.playing = false;
      this.activeMs += this.t.now() - this.t0; this.onState(false); this.onFinish(); return;
    }
    this.wordsRead += this.chunk; this.pos = n;
    const now = this.t.now(); this.shownAt = now - this.nextAt > 500 ? now : this.nextAt;
    this.onWord(n); if (this.playing) this.next();
  }
  activeNow() { return this.activeMs + (this.playing ? this.t.now() - this.t0 : 0); }
  remainingMs() { return Math.max(0, this.size - this.pos) * this.interval; }
}
/** Punto óptimo de reconocimiento: letra en la que se fija la vista. */
export function orpIndex(w) {
  const L = /[\p{L}\p{N}]/u; let s = 0, e = w.length;
  while (s < w.length && !L.test(w[s])) s++;
  while (e > s && !L.test(w[e - 1])) e--;
  const n = e - s, off = n <= 1 ? 0 : n <= 5 ? 1 : n <= 9 ? 2 : n <= 13 ? 3 : 4;
  return Math.max(0, Math.min(s + off, w.length - 1));
}

/* ---------- TXT ---------- */
export function decodeText(buf) {
  const b = new Uint8Array(buf), dec = (enc, from = 0, fatal = false) => new TextDecoder(enc, { fatal }).decode(b.subarray(from));
  if (b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf) return dec('utf-8', 3);
  if (b[0] === 0xff && b[1] === 0xfe) return dec('utf-16le', 2);
  if (b[0] === 0xfe && b[1] === 0xff) return dec('utf-16be', 2);
  if (b.length > 64) {
    let ev = 0, od = 0; const lim = Math.min(b.length, 4000);
    for (let i = 0; i < lim; i++) if (!b[i]) { if (i % 2) od++; else ev++; }
    if (od > lim / 4 && ev < lim / 50) return dec('utf-16le');
    if (ev > lim / 4 && od < lim / 50) return dec('utf-16be');
  }
  try { return dec('utf-8', 0, true); } catch (e) { return dec('windows-1252'); }
}
const TXT_CHAP = /^\s*(cap[ií]tulo|chapter|parte|part|libro|book|pr[oó]logo|ep[ií]logo|prologue|epilogue|introducci[oó]n|introduction|acto|escena)(?![\p{L}\p{N}_]).{0,80}$/iu;
export function isChapterTitle(l) { const t = l.trim(); return !!t && t.length <= 90 && (TXT_CHAP.test(t) || /^[IVXLCDM]{1,7}\.?$/.test(t) || /^\d{1,3}\.?$/.test(t)); }
/** Devuelve bloques {h:true|false, text}. Une las líneas cortadas (estilo Gutenberg). */
export function parseTxt(raw) {
  const lines = raw.replace(/\r\n?/g, '\n').replace(/\f/g, '\n\n').split('\n').map(l => l.trimEnd());
  let non = 0, len = 0; for (const l of lines) if (l.trim()) { non++; len += l.length; }
  const blank = lines.length - non, avg = non ? len / non : 0, wrapped = blank > 0 && non > blank * 1.6 && avg >= 30 && avg <= 95;
  const out = []; let p = '', prevBlank = true;
  const flush = () => { if (p.trim()) out.push({ h: false, text: p.trim() }); p = ''; };
  lines.forEach((l, i) => {
    if (!l.trim()) { flush(); prevBlank = true; return; }
    const nextBlank = i + 1 >= lines.length || !lines[i + 1].trim();
    if (prevBlank && nextBlank && isChapterTitle(l)) { flush(); out.push({ h: true, text: l.trim() }); prevBlank = false; return; }
    if (wrapped) { if (p) { if (p.endsWith('-') && /^\p{Ll}/u.test(l)) p = p.slice(0, -1); else p += ' '; } p += l.trim(); }
    else { flush(); p = l.trim(); }
    prevBlank = false;
  });
  flush(); return out;
}

/* ---------- PDF: fragmentos → líneas → párrafos ---------- */
const r1 = v => Math.round(v * 10) / 10;
/** items de pdf.js + matriz de la vista (escala 1) → líneas {t,x,y,w,h} con origen arriba a la izquierda. */
export function pdfLines(items, m) {
  const out = []; let c = null;
  const push = () => { if (c && c.t.trim()) out.push({ t: c.t.replace(/\s+/g, ' ').trim(), x: r1(c.x), y: r1(c.base - c.h), w: r1(c.end - c.x), h: r1(c.h) }); };
  for (const it of items) {
    if (typeof it.str !== 'string') continue;
    if (!it.str.length) { if (it.hasEOL && c) c.eol = true; continue; }
    const q = it.transform, h = Math.hypot(m[0] * q[2] + m[2] * q[3], m[1] * q[2] + m[3] * q[3]) || Math.abs(it.height) || 10;
    const x = m[0] * q[4] + m[2] * q[5] + m[4], base = m[1] * q[4] + m[3] * q[5] + m[5], w = Math.abs(it.width);
    if (!(c && !c.eol && Math.abs(base - c.base) <= Math.max(c.h, h) * .5 && x > c.x - h)) { push(); c = { t: '', x, base, end: x, h, eol: false }; }
    if (c.t && !/\s$/.test(c.t) && !/^\s/.test(it.str) && x - c.end > h * .18) c.t += ' ';
    c.t += it.str; c.end = Math.max(c.end, x + w); c.h = Math.max(c.h, h); if (it.hasEOL) c.eol = true;
  }
  push(); return out;
}
const PAGE_NUM = /^[\s\-–—|·•]*(p[aá]g(ina|e)?\.?\s*)?(\d{1,4}|[ivxlcdm]{1,7})(\s*(de|of|\/)\s*\d{1,4})?[\s\-–—|·•]*$/i;
const PDF_CHAP = /^(cap[ií]tulo|chapter|parte|part|libro|pr[oó]logo|ep[ií]logo|introducci[oó]n)(?![\p{L}\p{N}_]).{0,70}$/iu;
const normLine = s => s.toLowerCase().replace(/\d+/g, '#').replace(/\s+/g, ' ').trim();
export const isPageNumber = s => PAGE_NUM.test(s.trim());
const endsSentence = s => /[.!?…:]$/.test(s.trimEnd().replace(/["'”’»)]+$/, ''));

/** pages:[{w,h,ocr,lines}], outline:[{title,page}] → {text, chapters, pages, removed}.
 *  Quita cabeceras, pies y números de página y reconstruye los párrafos. */
export function buildPdf(pages, outline = []) {
  const n = pages.length, gone = pages.map(() => new Set()), cand = new Map();
  const inZone = (p, l) => { const h = p.h > 0 ? p.h : Math.max(...p.lines.map(q => q.y + q.h)); return l.y < h * .12 || l.y + l.h > h * .88; };
  pages.forEach((p, pi) => p.lines.forEach((l, li) => {
    if (!inZone(p, l)) return;
    if (isPageNumber(l.t)) gone[pi].add(li); else { const k = normLine(l.t); if (!cand.has(k)) cand.set(k, new Set()); cand.get(k).add(pi); }
  }));
  const th = Math.max(3, Math.floor(n * .3)), rep = new Set([...cand].filter(([k, v]) => v.size >= th && k.length >= 2).map(x => x[0]));
  if (rep.size) pages.forEach((p, pi) => p.lines.forEach((l, li) => { if (inZone(p, l) && rep.has(normLine(l.t))) gone[pi].add(li); }));
  const hs = pages.flatMap(p => p.lines.map(l => l.h)).filter(h => h > 0).sort((a, b) => a - b), medH = hs.length ? hs[hs.length >> 1] : 10;
  const byPage = new Map(); for (const o of outline) if (o.page >= 0 && o.page < n) { if (!byPage.has(o.page)) byPage.set(o.page, []); byPage.get(o.page).push(o.title); }
  const useOut = outline.length >= 2;

  const paras = [], starts = [], chapters = []; let words = 0, para = '', head = '', removed = 0;
  const add = t => { t = t.replace(/[\s\u200b]+/g, ' ').trim(); if (t) { paras.push(t); words += countWords(t); } };
  const flush = () => { if (para) add(para); para = ''; };
  const flushHead = () => { if (!head) return; const t = head; head = ''; if (!useOut) addChapter(chapters, t, words); add(t); };
  const append = t => { t = t.trim(); if (!t) return; if (!para) para = t; else if (/\p{L}-$/u.test(para) && /^\p{Ll}/u.test(t)) para = para.slice(0, -1) + t; else para += ' ' + t; };

  pages.forEach((p, pi) => {
    const kept = p.lines.filter((l, li) => { if (gone[pi].has(li)) { removed++; return false; } return true; });
    const first = kept.length ? kept[0].t.trim() : '';
    if (!(para && !endsSentence(para) && first && /^(\p{Ll}|\P{L})/u.test(first))) flush();
    flushHead();
    const here = () => words + (para ? countWords(para) : 0);
    starts.push(here());
    // Capítulos del índice del PDF: se busca la línea del título; si no aparece, el principio de la página.
    const marks = useOut ? (byPage.get(pi) || []).map(t => ({ t, k: normLine(t) })) : [];
    const lineFor = marks.map(m => kept.findIndex(l => { const k = normLine(l.t); return k.length > 2 && (k === m.k || k.startsWith(m.k) || (m.k.startsWith(k) && k.length > 6)); }));
    marks.forEach((m, i) => { if (lineFor[i] < 0) addChapter(chapters, m.t, here()); });
    if (!kept.length) return;
    const gaps = []; for (let i = 1; i < kept.length; i++) { const g = kept[i].y - kept[i - 1].y; if (g > 0) gaps.push(g); }
    gaps.sort((a, b) => a - b); const medGap = gaps.length ? gaps[gaps.length >> 1] : medH * 1.3;
    const ws = kept.map(l => l.w).sort((a, b) => a - b), medW = ws[ws.length >> 1]; let minX = Infinity; for (const l of kept) minX = Math.min(minX, l.x);
    kept.forEach((l, i) => {
      const t = l.t.trim(); if (!t) return;
      const prev = i ? kept[i - 1] : null, big = l.h > medH * 1.35 && t.length < 90 && countWords(t) <= 14;
      marks.forEach((m, j) => { if (lineFor[j] === i) { flush(); flushHead(); addChapter(chapters, m.t, words); } });
      if ((big || (PDF_CHAP.test(t) && t.length < 80)) && !p.ocr) {
        flush();
        if (!(head && prev && prev.h > medH * 1.35 && l.y - prev.y < l.h * 2.2)) flushHead();
        head = head ? head + ' ' + t : t; return;
      }
      flushHead();
      if (prev && para) {
        const g = l.y - prev.y;
        if (g > medGap * 1.45 || g < 0 || (l.x - minX > Math.max(l.h * .9, 6) && endsSentence(para)) || (prev.w < medW * .75 && endsSentence(para))) flush();
      }
      append(t);
    });
  });
  flush(); flushHead();
  chapters.sort((a, b) => a.w - b.w);
  return { text: paras.join('\n'), chapters, pages: starts, removed };
}

/* ---------- Comprensión ---------- */
export const KINDS = { test: 'Tipo test', vf: 'Verdadero o falso', gen: 'Comprensión general' };
const STOP = new Set('a al algo algún alguna algunas alguno algunos ante antes aquel aquella aquellas aquello aquellos aquí así aun aunque bajo bien cada casi como con contra cual cuales cualquier cuando cuanto de del desde donde dos durante e el ella ellas ello ellos en entre era eran eres es esa esas ese eso esos esta estaba estaban estado estamos estar estas este esto estos estoy fue fueron fui gran ha había habían haber hace hacia han has hasta hay he la las le les lo los más me mi mis mismo mucho muy nada ni no nos nosotros nuestra nuestro o os otra otras otro otros para pero poco por porque pues que qué quien quienes se sea según ser si sí sido siempre sin sino sobre solo sólo son su sus también tan tanto te tenía tiene tienen todo todos tras tu tus un una unas uno unos usted ustedes ya yo él éste ésta cómo dónde cuándo será sería tenía puede pueden podía hacer dijo the of and to in is was that it for on with as by at be this are from or an not his her they she we you'.split(' '));
const SPLIT = /([.!?…]["'”’»)]*)\s+(?=["'“‘«(¿¡—–-]?\p{Lu})/gu;
const WORD = /[\p{L}\p{N}]+(?:[-'][\p{L}]+)*/gu;
export const sentences = t => t.split('\n').flatMap(p => p.trim().replace(SPLIT, '$1\n').split('\n')).map(s => s.trim()).filter(Boolean);
export function wordFreq(t) { const m = new Map(); for (const x of t.matchAll(WORD)) { const w = x[0].toLowerCase(); if (w.length < 3 || STOP.has(w) || /^\d+$/.test(w)) continue; m.set(w, (m.get(w) || 0) + 1); } return m; }
export const keywords = (t, n) => [...wordFreq(t)].map(([w, c]) => [w, c * Math.log(1 + w.length)]).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, n).map(x => x[0]);

export function summary(t, max = 6) {
  const ss = sentences(t).filter(s => { const n = countWords(s); return n >= 5 && n <= 60; });
  if (ss.length <= max) return ss;
  const f = wordFreq(t); let mf = 1; for (const v of f.values()) mf = Math.max(mf, v);
  const sc = ss.map((s, i) => { let v = 0; for (const x of s.matchAll(WORD)) v += (f.get(x[0].toLowerCase()) || 0) / mf; v /= Math.sqrt(countWords(s)); return { i, s, v: i < 2 ? v * 1.25 : v }; });
  return sc.sort((a, b) => b.v - a.v).slice(0, Math.min(max, Math.max(3, Math.floor(ss.length / 8)))).sort((a, b) => a.i - b.i).map(x => x.s);
}
const suffix = w => /[cs]ión$/.test(w) ? 'ción' : /mente$/.test(w) ? 'mente' : /(ando|iendo)$/.test(w) ? 'ndo' : /(ado|ido)$/.test(w) ? 'do' : /[aei]r$/.test(w) ? 'r' : /s$/.test(w) ? 's' : /a$/.test(w) ? 'a' : /o$/.test(w) ? 'o' : '';
function classify(w, first) {
  if (/^\d+$/.test(w)) return w.length <= 4 ? 'num' : null;
  if (STOP.has(w.toLowerCase()) || w.length < 4) return null;
  if (/^\p{Lu}/u.test(w) && !first && /\p{Ll}/u.test(w.slice(1))) return 'prop';
  return w.length >= 6 && /^\p{L}+$/u.test(w) ? 'cont' : null;
}
/** Preguntas sobre `text`; `others` (otros capítulos) da alternativas a la de tema principal. */
export function makeQuestions(text, others = [], count = 8, rnd = Math.random) {
  const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const ss = [...new Set(sentences(text))].filter(s => { const n = countWords(s); return n >= 7 && n <= 45; });
  if (ss.length < 3) return [];
  const pool = { prop: new Set(), num: new Set(), cont: new Set() }, tg = [], freq = wordFreq(text);
  for (const s of ss) [...s.matchAll(WORD)].forEach((m, i) => {
    const c = classify(m[0], i === 0); if (!c) return; pool[c].add(c === 'cont' ? m[0].toLowerCase() : m[0]);
    const f = freq.get(m[0].toLowerCase()) || 1;
    tg.push({ s, w: m[0], at: m.index, c, v: (c === 'prop' ? 3 : c === 'num' ? 2.5 : 1 + Math.min(2, m[0].length / 6)) / Math.sqrt(f) + rnd() * .4 });
  });
  tg.sort((a, b) => b.v - a.v);
  function distract(t, n) {
    const out = new Set(), low = t.s.toLowerCase(), take = l => { for (const x of l) if (out.size < n) out.add(x); };
    if (t.c === 'num') {
      const v = +t.w; if (v >= 1000 && v <= 2100) take(shuffle([v - 3, v + 2, v + 7, v - 12, v + 15]).map(String));
      take(shuffle([...[...pool.num].map(Number), v + 1, v - 1, v + 10, v * 2, v + 5, v - 10, v + 100].filter(x => x !== v && x >= 0)).map(String));
    } else if (t.c === 'prop') take(shuffle([...pool.prop].filter(x => x !== t.w && !low.includes(x.toLowerCase()))));
    else {
      const w = t.w.toLowerCase(), sf = suffix(w), ok = [...pool.cont].filter(x => x !== w && !low.includes(x)), cs = x => /^\p{Lu}/u.test(t.w) ? x[0].toUpperCase() + x.slice(1) : x;
      take(shuffle(ok.filter(x => suffix(x) === sf && Math.abs(x.length - w.length) <= 4)).map(cs)); take(shuffle(ok).map(cs));
    }
    return out.size >= n ? [...out] : null;
  }
  const used = new Set(), qs = [];
  const target = () => { for (const t of tg) { if (used.has(t.s)) continue; const d = distract(t, 3); if (!d) continue; used.add(t.s); return [t, d]; } return null; };
  const put = (t, w) => t.s.slice(0, t.at) + w + t.s.slice(t.at + t.w.length);
  const cloze = () => { const x = target(); if (!x) return false; const [t, d] = x, o = shuffle([...d, t.w]); qs.push({ kind: 'test', q: 'Completa la frase del texto:', cite: put(t, '_____'), options: o, correct: o.indexOf(t.w), why: `En el texto: «${t.s}»` }); return true; };
  const nT = Math.floor((count * 3 + 7) / 8), nG = count - 2 * nT;
  for (let i = 0; i < nT; i++) cloze();
  for (let i = 0; i < nT; i++) { const x = target(); if (!x) break; const [t, d] = x, ok = rnd() < .5; qs.push({ kind: 'vf', q: 'Según el texto, ¿es verdadera esta afirmación?', cite: ok ? t.s : put(t, d[0]), options: ['Verdadero', 'Falso'], correct: ok ? 0 : 1, why: ok ? 'Es literal del texto.' : `El texto dice «${t.w}», no «${d[0]}»: «${t.s}»` }); }
  let g = 0; const kw = keywords(text, 3), key = a => [...a].sort().join('|');
  if (g < nG && kw.length === 3) {
    const seen = new Set(), ot = shuffle(others.map(o => keywords(o, 3)).filter(o => o.length === 3 && !o.some(x => kw.includes(x)) && !seen.has(key(o)) && seen.add(key(o))));
    const rest = keywords(text, 30).slice(8), fb = []; for (let i = 0; i + 3 <= rest.length; i += 3) fb.push(rest.slice(i, i + 3));
    const d = [...ot, ...shuffle(fb)].slice(0, 3);
    if (d.length === 3) { const c = kw.join(', '), o = shuffle([...d.map(x => x.join(', ')), c]); if (new Set(o).size === 4) { qs.push({ kind: 'gen', q: '¿Qué grupo de conceptos resume mejor el tema principal del fragmento?', options: o, correct: o.indexOf(c), why: `Son los términos más relevantes del fragmento: ${c}.` }); g++; } }
  }
  const cs = ss.map((s, i) => ({ s, i })).filter(x => x.s.length >= 40 && x.s.length <= 220), pairs = new Set(), short = s => s.length <= 140 ? s : s.slice(0, 140).replace(/\s+\S*$/, '') + '…';
  for (let k = 0; g < nG && k < 20 && cs.length > 1; k++) {
    const a = cs[Math.floor(rnd() * cs.length)], far = cs.filter(x => Math.abs(x.i - a.i) >= 2); if (!far.length) continue;
    const b = far[Math.floor(rnd() * far.length)], id = key([a.i, b.i]); if (pairs.has(id)) continue; pairs.add(id);
    const f = a.i < b.i ? a : b, o = shuffle([a, b]);
    qs.push({ kind: 'gen', q: '¿Cuál de estas dos ideas aparece antes en el texto?', options: o.map(x => `«${short(x.s)}»`), correct: o.indexOf(f), why: `Aparece antes: «${short(f.s)}»` }); g++;
  }
  while (qs.length < count && cloze());
  return qs;
}

/* ---------- Formatos y color ---------- */
export const fmt = {
  n: v => String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'),
  clock(ms) { const t = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), s = String(t % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`; },
  dur(ms) { const m = Math.floor(ms / 60000); return ms <= 0 ? '0 min' : m < 1 ? '< 1 min' : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`; }
};
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
export function luminance(h) { const [r, g, b] = rgb(h).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; }
export function contrast(a, b) { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); }
export function blend(a, b, t) { t = Math.max(0, Math.min(1, t)); const x = rgb(a), y = rgb(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join(''); }
