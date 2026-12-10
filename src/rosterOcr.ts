// Reads a photo of a roster card on the device (tesseract.js, lazy-loaded) and turns the text into rows.
// No photo leaves the phone; only the reader's program and English language data are downloaded the first time.

export interface RosterRow {
  key: string;
  include: boolean;
  number: string;
  first: string;
  last: string;
  pos: string; // PG, SG, SF, PF, C, G, F, W or '' when unknown
  grade: string;
  height: string;
}

/** Scale small photos up and convert to grayscale: tesseract reads 20-40px tall text best. */
async function prepare(file: File): Promise<HTMLCanvasElement> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(3, Math.max(1, 2200 / bmp.width));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * scale);
  c.height = Math.round(bmp.height * scale);
  const ctx = c.getContext('2d')!;
  ctx.filter = 'grayscale(1) contrast(1.4)';
  ctx.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  return c;
}

export async function readRosterPhoto(file: File, onProgress: (pct: number, label: string) => void): Promise<{ rows: RosterRow[]; text: string }> {
  onProgress(0, 'Loading the reader…');
  const { createWorker, PSM } = await import('tesseract.js');
  const worker = await createWorker('eng', 1, {
    logger: (m: { status: string; progress: number }) => {
      if (m.status === 'recognizing text') onProgress(Math.round(m.progress * 100), 'Reading the card…');
      else onProgress(0, m.status.includes('load') ? 'Loading the reader…' : 'Getting ready…');
    },
  });
  try {
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK, preserve_interword_spaces: '1' });
    const img = await prepare(file);
    const { data } = await worker.recognize(img);
    return { rows: parseRoster(data.text), text: data.text };
  } finally {
    await worker.terminate();
  }
}

const POS_MAP: Record<string, string> = {
  PG: 'PG', SG: 'SG', SF: 'SF', PF: 'PF', C: 'C', G: 'G', F: 'F', W: 'W',
  GUARD: 'G', 'POINT GUARD': 'PG', FORWARD: 'F', CENTER: 'C', WING: 'W', PT: 'PG',
};
const GRADE_MAP: Record<string, string> = {
  FR: '9', FRESHMAN: '9', SO: '10', SOPH: '10', SOPHOMORE: '10', JR: '11', JUNIOR: '11', SR: '12', SENIOR: '12',
  '9': '9', '10': '10', '11': '11', '12': '12', '9TH': '9', '10TH': '10', '11TH': '11', '12TH': '12',
};
const HEADER = /^(NO|NUM|NUMBER|NAME|PLAYER|PLAYERS|POS|POSITION|YR|YEAR|GR|GRADE|CL|CLASS|HT|HEIGHT|WT|ROSTER|HEAD|COACH|COACHES|ASST|ASSISTANT|MANAGER|MANAGERS|VARSITY|JV)$/;

function posOf(tok: string): string | null {
  const t = tok.toUpperCase().replace(/[.,]/g, '');
  if (POS_MAP[t]) return POS_MAP[t];
  const m = t.match(/^(PG|SG|SF|PF|G|F|C|W)[/-](PG|SG|SF|PF|G|F|C|W)$/); // G/F, F-C: keep the first
  return m ? m[1] : null;
}

/** Turn OCR text into roster rows. Each player is expected on one line: a jersey number, a name, and maybe position, grade, height. */
export function parseRoster(text: string): RosterRow[] {
  const rows: RosterRow[] = [];
  const seen = new Set<string>();
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/[|_[\]{}()=~*•·—–]/g, ' ').replace(/\s+/g, ' ').trim();
    if (line.length < 3) continue;
    let toks = line.split(' ');
    const upper = toks.map((t) => t.toUpperCase().replace(/[.:,#]/g, ''));
    if (upper.filter((t) => HEADER.test(t)).length >= 2) continue; // header or coaches row
    if (/COACH/i.test(line)) continue;

    let number = '', pos = '', grade = '', height = '';
    const name: string[] = [];
    let lastFirst = false;
    toks = toks.filter(Boolean);
    for (let i = 0; i < toks.length; i++) {
      const tok = toks[i];
      const clean = tok.replace(/^#/, '').replace(/[.:,]$/, '');
      // Height: 5'8", 5’8, 5-8 (only after the number is found, so "5-8" is not taken as a jersey)
      if (/^\d['’`]\s?\d{1,2}["”'’]*$/.test(tok) || (number && /^[4-7]-(1[01]|\d)$/.test(clean))) { if (!height) height = tok.replace(/[’`]/g, "'").replace(/[”]/g, '"').replace(/^(\d)-(\d+)$/, `$1'$2"`); continue; }
      if (/^\d{1,2}$/.test(clean) || /^#\d{1,2}$/.test(tok)) {
        if (!number) { number = clean; continue; }
        if (!grade && GRADE_MAP[clean]) { grade = GRADE_MAP[clean]; continue; }
        continue; // weight or other stray numbers
      }
      if (/^\d{3}$/.test(clean)) continue; // weight
      const g = GRADE_MAP[clean.toUpperCase().replace(/\./g, '')];
      if (g && !/^\d/.test(clean) && name.length > 0 && !grade) { grade = g; continue; }
      const p = posOf(clean);
      // A lone G/F/C/W between first and last name is more likely an initial: only take it after the name
      const next = (toks[i + 1] || '').replace(/[.:,]$/, '');
      const nextIsName = /^[A-Za-z][A-Za-z'’-]+$/.test(next) && !posOf(next) && !GRADE_MAP[next.toUpperCase()] && !HEADER.test(next.toUpperCase());
      if (p && !pos && (clean.length > 1 || name.length >= 2 || !nextIsName)) { pos = p; continue; }
      if (/^[A-Za-z][A-Za-z'’.-]*,?$/.test(tok)) {
        if (HEADER.test(clean.toUpperCase())) continue;
        if (tok.endsWith(',') && name.length === 0) lastFirst = true;
        name.push(tok.replace(/,$/, '').replace(/’/g, "'"));
      }
    }
    if (!number || name.length === 0) continue;
    const words = name.filter((w) => w.replace(/[^A-Za-z]/g, '').length > 0);
    if (words.length === 0 || words.join('').replace(/[^A-Za-z]/g, '').length < 3) continue;
    const cap = (w: string) => (w === w.toUpperCase() && w.length > 2 ? w.charAt(0) + w.slice(1).toLowerCase() : w).replace(/(^|[-'])([a-z])/g, (_, a, b) => a + b.toUpperCase());
    let first: string, last: string;
    if (lastFirst) { last = cap(words[0]); first = words.slice(1).map(cap).join(' '); }
    else if (words.length === 1) { first = ''; last = cap(words[0]); }
    else { first = words.slice(0, -1).map(cap).join(' '); last = cap(words[words.length - 1]); }
    const k = `${number}|${first}|${last}`.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    rows.push({ key: k + rows.length, include: true, number, first, last, pos, grade, height });
  }
  return rows;
}
