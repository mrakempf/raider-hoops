import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { BookOpen, Upload, Search, ListTree, Bookmark, BookmarkPlus, ChevronLeft, ChevronRight, ZoomIn, ZoomOut, Trash2, X, ExternalLink, Loader2, ScrollText, ChevronDown } from 'lucide-react';
import { useData, update, uid } from '../store';
import { PageHead, Seg, toast, todayISO, confirmAction } from '../ui';
import { putBlob, getBlob, deleteBlob } from '../idb';
import type { RuleDoc } from '../types';

// pdf.js is large: load it only when the rule book is opened.
type PdfJs = typeof import('pdfjs-dist');
let pdfjsP: Promise<PdfJs> | null = null;
function pdfjs() {
  if (!pdfjsP)
    pdfjsP = Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')]).then(([lib, w]) => {
      lib.GlobalWorkerOptions.workerSrc = w.default;
      return lib;
    });
  return pdfjsP;
}

interface TocItem { title: string; page: number; depth: number; children: TocItem[] }

/** Pull plain text from every page. Lines are kept so headings can be detected. */
async function extractText(pdf: PDFDocumentProxy, onProgress: (n: number) => void) {
  const out: string[] = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const tc = await page.getTextContent();
    let s = '';
    for (const it of tc.items) {
      if (!('str' in it)) continue;
      s += it.str;
      s += it.hasEOL ? '\n' : it.str && !it.str.endsWith(' ') ? ' ' : '';
    }
    out.push(s.replace(/[ \t]+/g, ' '));
    page.cleanup();
    if (i % 5 === 0) onProgress(i);
  }
  return out;
}

async function outlineToc(pdf: PDFDocumentProxy): Promise<TocItem[]> {
  const ol = await pdf.getOutline();
  if (!ol || !ol.length) return [];
  const walk = async (items: typeof ol, depth: number): Promise<TocItem[]> => {
    const res: TocItem[] = [];
    for (const it of items) {
      let page = 0;
      try {
        const dest = typeof it.dest === 'string' ? await pdf.getDestination(it.dest) : it.dest;
        if (dest && dest[0]) page = typeof dest[0] === 'number' ? dest[0] + 1 : (await pdf.getPageIndex(dest[0])) + 1;
      } catch { /* unresolved destination */ }
      res.push({ title: it.title.trim(), page, depth, children: it.items?.length ? await walk(it.items, depth + 1) : [] });
    }
    return res;
  };
  return walk(ol, 0);
}

/** Heading text on the same line, or the next line if it looks like a heading (short, all caps). */
const headName = (same?: string, next?: string) => (same?.trim() || (next && next.length <= 48 && /[A-Z]/.test(next) && next === next.toUpperCase() ? next : ''));

/** No bookmarks in the PDF: find "RULE n" and "SECTION n" headings in the text. */
function headingToc(texts: string[]): TocItem[] {
  const rules: TocItem[] = [];
  const seenRule = new Set<number>();
  let cur: TocItem | null = null;
  let seenSec = new Set<number>();
  texts.forEach((t, pi) => {
    const lines = t.split('\n').map((l) => l.trim()).filter(Boolean);
    lines.forEach((l, li) => {
      const r = /^RULE\s+(\d{1,2})\b\s*[-–—:.]?\s*(.*)$/i.exec(l);
      if (r && l.length < 80) {
        const n = +r[1];
        if (seenRule.has(n) || (rules.length && n < (parseInt(rules[rules.length - 1].title.split(' ')[1]) || 0))) return;
        seenRule.add(n);
        const name = headName(r[2], lines[li + 1]).replace(/\s+/g, ' ').slice(0, 50);
        cur = { title: `Rule ${n}${name ? ` · ${name}` : ''}`, page: pi + 1, depth: 0, children: [] };
        seenSec = new Set();
        rules.push(cur);
        return;
      }
      const s = /^SECTION\s+(\d{1,2})\b\s*[-–—:.]?\s*(.*)$/i.exec(l);
      if (s && cur && l.length < 80) {
        const n = +s[1];
        if (seenSec.has(n)) return;
        seenSec.add(n);
        const name = headName(s[2], lines[li + 1]).replace(/\s+/g, ' ').slice(0, 44);
        (cur as TocItem).children.push({ title: `Section ${n}${name ? ` · ${name}` : ''}`, page: pi + 1, depth: 1, children: [] });
      }
    });
  });
  return rules;
}

interface Hit { page: number; before: string; match: string; after: string }
function searchTexts(texts: string[], q: string, limit = 300): Hit[] {
  const needle = q.trim().toLowerCase();
  if (needle.length < 2) return [];
  const hits: Hit[] = [];
  for (let p = 0; p < texts.length && hits.length < limit; p++) {
    const flat = texts[p].replace(/\s+/g, ' ');
    const low = flat.toLowerCase();
    let i = low.indexOf(needle);
    while (i >= 0 && hits.length < limit) {
      hits.push({ page: p + 1, before: flat.slice(Math.max(0, i - 50), i), match: flat.slice(i, i + needle.length), after: flat.slice(i + needle.length, i + needle.length + 70) });
      i = low.indexOf(needle, i + needle.length);
    }
  }
  return hits;
}

export default function Rulebook() {
  const docs = useData((d) => d.docs) || [];
  const [tab, setTab] = useState<'book' | 'quick'>(docs.length ? 'book' : 'quick');
  const [active, setActive] = useState<string | undefined>(docs[0]?.id);
  const [busy, setBusy] = useState('');
  const doc = docs.find((d) => d.id === active) || docs[0];

  const addFile = async (f?: File | null) => {
    if (!f) return;
    if (!/pdf$/i.test(f.type) && !/\.pdf$/i.test(f.name)) return toast('Choose a PDF file');
    setBusy('Reading PDF…');
    try {
      const lib = await pdfjs();
      const buf = await f.arrayBuffer();
      const pdf = await lib.getDocument({ data: buf.slice(0) }).promise;
      const key = `doc-${uid()}`;
      await putBlob(key, f);
      const id = uid();
      const title = f.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').trim();
      update((d) => { (d.docs ||= []).push({ id, title, fileName: f.name, pages: pdf.numPages, key, added: todayISO(), pins: [] }); });
      await pdf.destroy();
      setActive(id);
      setTab('book');
      toast(`${title} added`);
    } catch (e) {
      console.error(e);
      toast('Could not open that PDF');
    } finally {
      setBusy('');
    }
  };

  const remove = async (d: RuleDoc) => {
    if (!confirmAction(`Remove "${d.title}" from this device?`)) return;
    await deleteBlob(d.key);
    await deleteBlob(`${d.key}:text`);
    update((x) => { x.docs = (x.docs || []).filter((y) => y.id !== d.id); });
    setActive(undefined);
  };

  return (
    <div className="page rb-page" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); addFile(e.dataTransfer.files[0]); }}>
      <PageHead eyebrow="Michigan HS · MHSAA plays NFHS rules" title={<>Rule <span className="gold-text">Book</span></>}>
        <Seg value={tab} onChange={setTab} options={[{ v: 'book', label: <><BookOpen size={14} /> Rule books</> }, { v: 'quick', label: <><ScrollText size={14} /> Quick reference</> }]} />
        <label className="btn gold">
          {busy ? <Loader2 className="spin" /> : <Upload />} {busy || 'Add PDF'}
          <input type="file" accept="application/pdf,.pdf" hidden onChange={(e) => { addFile(e.target.files?.[0]); e.target.value = ''; }} />
        </label>
      </PageHead>

      {tab === 'quick' ? (
        <QuickRef />
      ) : !doc ? (
        <section className="hero rb-empty">
          <BookOpen size={56} strokeWidth={1.2} color="var(--gold)" />
          <div className="display" style={{ fontSize: 40, marginTop: 10 }}>Bring your rule book</div>
          <p className="muted" style={{ maxWidth: 620, margin: '8px auto 0', lineHeight: 1.6 }}>
            Drop in the PDF of the current <b>NFHS Basketball Rules Book</b> (or case book, officials manual, or the MHSAA basketball guide).
            It gets a tap-to-jump table of contents and full-text search, and it stays on this device. The NFHS book is copyrighted, so the app doesn't ship a copy; yours comes from the NFHS store or your athletic director.
          </p>
          <label className="btn gold lg" style={{ marginTop: 18 }}>
            <Upload /> Choose a PDF
            <input type="file" accept="application/pdf,.pdf" hidden onChange={(e) => { addFile(e.target.files?.[0]); e.target.value = ''; }} />
          </label>
          <div className="faint" style={{ fontSize: 12, marginTop: 12 }}>or drag it anywhere onto this page</div>
        </section>
      ) : (
        <>
          {docs.length > 1 && (
            <div className="row rb-docs">
              {docs.map((d) => (
                <button key={d.id} className={`chip btnish ${d.id === doc.id ? 'on' : ''}`} onClick={() => setActive(d.id)}>{d.title}</button>
              ))}
            </div>
          )}
          <Viewer key={doc.id} doc={doc} onRemove={() => remove(doc)} />
        </>
      )}
    </div>
  );
}

function Viewer({ doc, onRemove }: { doc: RuleDoc; onRemove: () => void }) {
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [err, setErr] = useState('');
  const [texts, setTexts] = useState<string[] | null>(null);
  const [indexed, setIndexed] = useState(0);
  const [toc, setToc] = useState<TocItem[] | null>(null);
  const [tocAuto, setTocAuto] = useState(false);
  const [page, setPage] = useState(doc.lastPage || 1);
  const [zoom, setZoom] = useState(1);
  const [side, setSide] = useState<'toc' | 'search' | 'pins'>('toc');
  const [q, setQ] = useState('');
  const [dq, setDq] = useState('');
  const [hitIdx, setHitIdx] = useState(-1);
  const mut = (fn: (d: RuleDoc) => void) => update((x) => { const d = (x.docs || []).find((y) => y.id === doc.id); if (d) fn(d); });

  // open the PDF
  useEffect(() => {
    let dead = false;
    let opened: PDFDocumentProxy | null = null;
    (async () => {
      try {
        const blob = await getBlob(doc.key);
        if (!blob) throw new Error('missing');
        const lib = await pdfjs();
        opened = await lib.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise;
        if (dead) return opened.destroy();
        setPdf(opened);
        const t = await outlineToc(opened);
        if (!dead && t.length) setToc(t);
        // cached text?
        const cached = await getBlob(`${doc.key}:text`);
        let tx: string[];
        if (cached) tx = JSON.parse(await cached.text());
        else {
          tx = await extractText(opened, (n) => !dead && setIndexed(n));
          await putBlob(`${doc.key}:text`, new Blob([JSON.stringify(tx)], { type: 'application/json' }));
        }
        if (dead) return;
        setTexts(tx);
        if (!t.length) { setToc(headingToc(tx)); setTocAuto(true); }
      } catch (e) {
        console.error(e);
        if (!dead) setErr('This PDF is no longer stored on this device. Remove it and add it again.');
      }
    })();
    return () => { dead = true; opened?.destroy(); };
  }, [doc.key]);

  // debounce search
  useEffect(() => { const t = setTimeout(() => setDq(q), 180); return () => clearTimeout(t); }, [q]);
  const hits = useMemo(() => (texts ? searchTexts(texts, dq) : []), [texts, dq]);
  const hitPages = useMemo(() => new Set(hits.map((h) => h.page)).size, [hits]);
  useEffect(() => setHitIdx(-1), [dq]);

  // remember last page
  useEffect(() => { const t = setTimeout(() => mut((d) => { d.lastPage = page; }), 600); return () => clearTimeout(t); }, [page]);

  const n = pdf?.numPages || doc.pages;
  const goPage = (p: number) => setPage(Math.max(1, Math.min(n, p)));

  // keyboard
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA') {
        if (e.key === 'Enter' && t.classList.contains('rb-search') && hits.length) {
          const i = (hitIdx + (e.shiftKey ? -1 : 1) + hits.length) % hits.length;
          setHitIdx(i);
          goPage(hits[i].page);
        }
        return;
      }
      if (e.key === 'ArrowRight' || e.key === 'PageDown') goPage(page + 1);
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') goPage(page - 1);
      else if (e.key === '/') { e.preventDefault(); setSide('search'); document.querySelector<HTMLInputElement>('.rb-search')?.focus(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // where are we in the TOC?
  const [flat, crumbs] = useMemo(() => { const out: TocItem[] = []; const cr = new Map<TocItem, string>(); const w = (l: TocItem[], pre: string) => l.forEach((i) => { out.push(i); const c = pre ? `${pre} › ${i.title}` : i.title; cr.set(i, c); w(i.children, c); }); w(toc || [], ''); return [out, cr] as const; }, [toc]);
  const here = useMemo(() => [...flat].filter((i) => i.page && i.page <= page).sort((a, b) => b.page - a.page || b.depth - a.depth)[0], [flat, page]);
  const pinned = doc.pins.some((p) => p.page === page);

  return (
    <div className="rb">
      <aside className="rb-side card">
        <div className="rb-search-wrap">
          <Search size={16} />
          <input className="rb-search" placeholder={texts ? 'Search the book…  ( / )' : `Indexing… ${Math.round((indexed / n) * 100)}%`} value={q}
            onChange={(e) => { setQ(e.target.value); if (e.target.value) setSide('search'); }} />
          {q && <button className="btn icon sm ghost" onClick={() => { setQ(''); setSide('toc'); }}><X size={14} /></button>}
        </div>
        <div className="seg rb-tabs">
          <button className={side === 'toc' ? 'on' : ''} onClick={() => setSide('toc')}><ListTree size={14} /> Contents</button>
          <button className={side === 'search' ? 'on' : ''} onClick={() => setSide('search')}><Search size={14} /> Results{dq && texts ? ` ${hits.length}` : ''}</button>
          <button className={side === 'pins' ? 'on' : ''} onClick={() => setSide('pins')}><Bookmark size={14} /> Pins {doc.pins.length || ''}</button>
        </div>
        <div className="rb-list">
          {side === 'toc' && (
            toc === null ? <div className="faint rb-note"><Loader2 className="spin" size={14} /> Reading contents…</div>
              : toc.length === 0 ? <div className="faint rb-note">No table of contents found in this PDF. Use search, or pin pages as you go.</div>
                : <>
                  {tocAuto && <div className="faint rb-note">Built from the rule and section headings in the text.</div>}
                  {toc.map((t, i) => <TocNode key={i} t={t} cur={here} onGo={goPage} />)}
                </>
          )}
          {side === 'search' && (
            !texts ? <div className="faint rb-note"><Loader2 className="spin" size={14} /> Indexing page {indexed} of {n}. Search will be ready in a moment.</div>
              : dq.trim().length < 2 ? <div className="faint rb-note">Type a word or phrase: <i>closely guarded</i>, <i>throw-in</i>, <i>9-2</i>, <i>bonus</i>…</div>
                : hits.length === 0 ? <div className="faint rb-note">No matches for “{dq}”.</div>
                  : <>
                    <div className="faint rb-note">{hits.length}{hits.length >= 300 ? '+' : ''} matches on {hitPages} pages · Enter for next</div>
                    {hits.map((h, i) => (
                      <button key={i} className={`rb-hit ${i === hitIdx ? 'on' : ''} ${h.page === page ? 'here' : ''}`} onClick={() => { setHitIdx(i); goPage(h.page); }}>
                        <span className="rb-pg">p.{h.page}</span>
                        <span className="rb-snip">…{h.before}<mark>{h.match}</mark>{h.after}…</span>
                      </button>
                    ))}
                  </>
          )}
          {side === 'pins' && (
            doc.pins.length === 0 ? <div className="faint rb-note">Pin pages you look up a lot (the bonus rule, the coaching box, technical fouls) with the bookmark button above the page.</div>
              : [...doc.pins].sort((a, b) => a.page - b.page).map((p) => (
                <div key={p.page} className={`rb-pin ${p.page === page ? 'here' : ''}`}>
                  <button className="rb-pg" onClick={() => goPage(p.page)}>p.{p.page}</button>
                  <input className="input bare" value={p.label} onChange={(e) => mut((d) => { const x = d.pins.find((y) => y.page === p.page); if (x) x.label = e.target.value; })} onFocus={() => goPage(p.page)} />
                  <button className="btn icon sm ghost" onClick={() => mut((d) => { d.pins = d.pins.filter((y) => y.page !== p.page); })}><X size={14} /></button>
                </div>
              ))
          )}
        </div>
        <div className="rb-foot">
          <input className="input bare rb-title" value={doc.title} onChange={(e) => mut((d) => { d.title = e.target.value; })} />
          <button className="btn icon sm ghost" title="Remove from this device" onClick={onRemove}><Trash2 size={14} /></button>
        </div>
      </aside>

      <section className="rb-view card">
        <div className="rb-bar">
          <button className="btn icon sm" onClick={() => goPage(page - 1)} disabled={page <= 1}><ChevronLeft /></button>
          <div className="rb-pageno">
            <input className="input" inputMode="numeric" value={page} onChange={(e) => { const v = parseInt(e.target.value); if (v) goPage(v); }} />
            <span className="faint">of {n}</span>
          </div>
          <button className="btn icon sm" onClick={() => goPage(page + 1)} disabled={page >= n}><ChevronRight /></button>
          <div className="rb-here grow" title={here ? crumbs.get(here) : doc.title}>{here ? crumbs.get(here) : doc.title}</div>
          <button className="btn icon sm ghost" onClick={() => setZoom((z) => Math.max(0.6, +(z - 0.15).toFixed(2)))}><ZoomOut /></button>
          <span className="faint" style={{ fontSize: 12, width: 40, textAlign: 'center' }}>{Math.round(zoom * 100)}%</span>
          <button className="btn icon sm ghost" onClick={() => setZoom((z) => Math.min(3, +(z + 0.15).toFixed(2)))}><ZoomIn /></button>
          <button className={`btn sm ${pinned ? 'gold' : 'outline'}`} onClick={() => mut((d) => { d.pins = pinned ? d.pins.filter((p) => p.page !== page) : [...d.pins, { page, label: (here && crumbs.get(here)) || `Page ${page}` }]; })}>
            {pinned ? <Bookmark size={15} fill="currentColor" /> : <BookmarkPlus size={15} />} {pinned ? 'Pinned' : 'Pin'}
          </button>
        </div>
        {err ? <div className="rb-note" style={{ padding: 40 }}>{err}</div>
          : pdf ? <PageView pdf={pdf} page={page} zoom={zoom} query={dq} onSwipe={(d) => goPage(page + d)} />
            : <div className="rb-loading"><Loader2 className="spin" /> Opening {doc.fileName}…</div>}
      </section>
    </div>
  );
}

function TocNode({ t, cur, onGo }: { t: TocItem; cur?: TocItem; onGo: (p: number) => void }) {
  const [open, setOpen] = useState(false);
  const active = cur === t;
  const inside = cur && t.children.length > 0 && hasDesc(t, cur);
  const shown = open || !!inside;
  return (
    <div className="toc-node">
      <div className={`toc-row d${Math.min(t.depth, 3)} ${active ? 'on' : ''} ${inside ? 'in' : ''}`}>
        {t.children.length ? (
          <button className="toc-tog" onClick={() => setOpen(!shown)} aria-label="Expand"><ChevronDown size={14} style={{ transform: shown ? undefined : 'rotate(-90deg)' }} /></button>
        ) : <span className="toc-tog" />}
        <button className="toc-link" disabled={!t.page} onClick={() => { onGo(t.page); if (t.children.length) setOpen(true); }}>
          <span>{t.title}</span>
          {t.page > 0 && <span className="rb-pg">{t.page}</span>}
        </button>
      </div>
      {shown && t.children.map((c, i) => <TocNode key={i} t={c} cur={cur} onGo={onGo} />)}
    </div>
  );
}
const hasDesc = (t: TocItem, x: TocItem): boolean => t.children.some((c) => c === x || hasDesc(c, x));

function PageView({ pdf, page, zoom, query, onSwipe }: { pdf: PDFDocumentProxy; page: number; zoom: number; query: string; onSwipe: (d: number) => void }) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [width, setWidth] = useState(0);
  const [marks, setMarks] = useState<{ x: number; y: number; w: number; h: number }[]>([]);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const touch = useRef<number | null>(null);

  useEffect(() => {
    const el = wrap.current!;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!width) return;
    let task: { cancel: () => void; promise: Promise<void> } | null = null;
    let dead = false;
    (async () => { try {
      const lib = await pdfjs();
      const pg = await pdf.getPage(page);
      const base = pg.getViewport({ scale: 1 });
      const fit = Math.min((width - 32) / base.width, 2.2);
      const vp = pg.getViewport({ scale: fit * zoom });
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      const c = canvas.current;
      if (!c || dead) return;
      c.width = Math.floor(vp.width * dpr);
      c.height = Math.floor(vp.height * dpr);
      setSize({ w: vp.width, h: vp.height });
      const ctx = c.getContext('2d')!;
      task = pg.render({ canvasContext: ctx, viewport: vp, transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined });
      try { await task.promise; } catch { return; }
      // highlight matches
      const needle = query.trim().toLowerCase();
      if (needle.length < 2) { setMarks([]); return; }
      const tc = await pg.getTextContent();
      const m: typeof marks = [];
      for (const it of tc.items) {
        if (!('str' in it) || !it.str) continue;
        const low = it.str.toLowerCase();
        let i = low.indexOf(needle);
        if (i < 0) continue;
        const tx = lib.Util.transform(vp.transform, it.transform);
        const h = Math.hypot(tx[2], tx[3]);
        const w = it.width * vp.scale;
        while (i >= 0) {
          m.push({ x: tx[4] + (w * i) / it.str.length, y: tx[5] - h, w: Math.max(4, (w * needle.length) / it.str.length), h: h * 1.18 });
          i = low.indexOf(needle, i + needle.length);
        }
      }
      if (!dead) setMarks(m);
    } catch { /* document closed while rendering */ } })();
    return () => { dead = true; task?.cancel(); };
  }, [pdf, page, zoom, width, query]);

  // bring the first match into view
  useEffect(() => {
    if (!marks.length || !wrap.current) return;
    const top = marks[0].y - 120;
    wrap.current.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
  }, [marks]);
  useEffect(() => { wrap.current?.scrollTo({ top: 0 }); }, [page]);

  return (
    <div className="rb-canvas-wrap" ref={wrap}
      onTouchStart={(e) => { touch.current = e.touches.length === 1 ? e.touches[0].clientX : null; }}
      onTouchEnd={(e) => { if (touch.current == null || zoom > 1) return; const dx = e.changedTouches[0].clientX - touch.current; if (Math.abs(dx) > 70) onSwipe(dx < 0 ? 1 : -1); touch.current = null; }}>
      <div className="rb-sheet" key={page} style={{ width: size.w || undefined, height: size.h || undefined }}>
        <canvas ref={canvas} style={{ width: size.w || undefined, height: size.h || undefined }} />
        {marks.map((r, i) => <span key={i} className="rb-mark" style={{ left: r.x, top: r.y, width: r.w, height: r.h }} />)}
      </div>
    </div>
  );
}

// ---------------- Quick reference (original plain-English summary) ----------------
const QR: { title: string; tag?: string; items: ReactNode[] }[] = [
  {
    title: 'New for 2026–27', tag: 'NFHS',
    items: [
      <>Last 59.9 seconds of a period: a throw-in touched inbounds uses at least <b>0.3 seconds</b> off the clock, when the clock is showing tenths (new 5-9-5).</>,
      <>Officials may use a <b>silent count</b> to correct a clock error (5-10-2 note).</>,
      <>Technical fouls in the <b>same dead-ball interval</b> are handled as simultaneous; equal penalties offset (8-6-4).</>,
      <>Throw-in violation: the new throw-in comes from the <b>original spot</b> (or the nearest designated spot), not where the violation happened (9-2 penalty).</>,
      <>6-4-4g was deleted.</>,
      <>Seven points of emphasis, among them uniform compliance, correcting timing errors and bench decorum.</>,
    ],
  },
  {
    title: 'Michigan (MHSAA) notes', tag: 'MHSAA',
    items: [
      <>MHSAA plays NFHS basketball rules; state-specific adoptions and tournament procedures are in its current basketball manual.</>,
      <><b>No shot clock</b> in MHSAA play. NFHS lets each state decide, and Michigan has not adopted one.</>,
      <>Tournament, officials and regulations questions: start with mhsaa.com, then your athletic director.</>,
    ],
  },
  {
    title: 'Game structure', tag: 'NFHS',
    items: [
      <>Four <b>8-minute quarters</b>; overtime periods are <b>4 minutes</b>.</>,
      <>Five timeouts per team per game. Check the book for the 60/30-second split and what carries into overtime.</>,
    ],
  },
  {
    title: 'Fouls and free throws', tag: 'NFHS',
    items: [
      <>Team fouls <b>reset every quarter</b>. Starting with the <b>5th team foul</b> in a quarter, a common foul (other than a player- or team-control foul) gives <b>two shots</b>. There is no one-and-one.</>,
      <>Overtime counts as part of the 4th quarter for team-foul totals.</>,
      <>A player is disqualified on their <b>5th foul</b> (personal and technical combined).</>,
    ],
  },
  {
    title: 'Counts and time limits', tag: 'NFHS',
    items: [
      <><b>3 seconds</b> in the lane for an offensive player while their team has the ball in the frontcourt.</>,
      <><b>5 seconds</b> to release a throw-in; <b>10 seconds</b> to release a free throw.</>,
      <><b>10 seconds</b> to get the ball into the frontcourt.</>,
      <><b>5-second</b> closely guarded count in the frontcourt (defender within 6 feet).</>,
    ],
  },
];

function QuickRef() {
  const [f, setF] = useState('');
  const text = (n: ReactNode): string => (typeof n === 'string' ? n : Array.isArray(n) ? n.map(text).join('') : n && typeof n === 'object' && 'props' in n ? text((n as { props: { children?: ReactNode } }).props.children) : '');
  const low = f.trim().toLowerCase();
  const sections = QR.map((s) => ({ ...s, items: low ? s.items.filter((i) => text(i).toLowerCase().includes(low) || s.title.toLowerCase().includes(low)) : s.items })).filter((s) => s.items.length);
  return (
    <>
      <div className="row" style={{ marginBottom: 14, gap: 12, flexWrap: 'wrap' }}>
        <div className="rb-search-wrap" style={{ maxWidth: 420, flex: 1 }}>
          <Search size={16} />
          <input className="rb-search" placeholder="Filter the quick reference…" value={f} onChange={(e) => setF(e.target.value)} />
        </div>
        <span className="faint" style={{ fontSize: 12 }}>A plain-English cheat sheet, not the official text. When it matters, the rules book wins.</span>
      </div>
      <div className="qr-grid">
        {sections.map((s) => (
          <section key={s.title} className="card qr">
            <div className="row between"><h3 className="display" style={{ fontSize: 22 }}>{s.title}</h3>{s.tag && <span className="chip gold">{s.tag}</span>}</div>
            <ul>{s.items.map((i, k) => <li key={k}>{i}</li>)}</ul>
          </section>
        ))}
        <section className="card qr qr-links">
          <h3 className="display" style={{ fontSize: 22 }}>Official sources</h3>
          <a href="https://www.nfhs.org" target="_blank" rel="noreferrer"><ExternalLink size={14} /> NFHS: rules changes, interpretations, rules books</a>
          <a href="https://www.mhsaa.com" target="_blank" rel="noreferrer"><ExternalLink size={14} /> MHSAA: basketball manual, regulations, tournaments</a>
          <div className="faint" style={{ fontSize: 12, marginTop: 6 }}>Got the PDF? Add it under <b>Rule books</b> for contents and search.</div>
        </section>
      </div>
    </>
  );
}
