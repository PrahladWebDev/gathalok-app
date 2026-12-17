import { parseStory, parseInline } from './storyFormat';

// Turns a story into simple blocks that the app can draw.
//
// A story has two forms (see the website's storyFormat.js):
//   storyHtml   rich text. New stories have it.
//   fullStory   simple text. Every story has it, and older ones have only this.
//
// The html was already cleaned by the server, so only a few known tags can be in it.
// Anything unknown is skipped here and only its words are kept.
//
// blocks:  p, h, quote, verse, list, table, img, video, hr
// segment: { t, b, i, u, s, up, down, tone, size, mark, href }

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0' };
const decode = (s) => s.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (all, e) => {
  if (e[0] !== '#') return ENTITIES[e.toLowerCase()] ?? all;
  const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
  try { return String.fromCodePoint(n); } catch { return all; }
});
const VOID = /^(br|hr|img|input|meta|link|col)$/;

/** html -> tree of { tag, attrs, children } and plain strings */
export function parseHtml(html) {
  const root = { tag: 'root', attrs: {}, children: [] }; const open = [root];
  const re = /<!--[\s\S]*?-->|<(\/?)([a-z][a-z0-9]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>|([^<]+|<)/gi;
  let m = re.exec(html);
  while (m) {
    const top = open[open.length - 1];
    if (m[4] !== undefined) top.children.push(decode(m[4]));
    else if (m[2]) {
      const tag = m[2].toLowerCase();
      if (m[1]) {
        const at = open.map((n) => n.tag).lastIndexOf(tag);
        if (at > 0) open.length = at;
      } else {
        const attrs = {};
        m[3].replace(/([^\s=/"']+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g, (_, k, a, b, c) => { attrs[k.toLowerCase()] = decode(a ?? b ?? c ?? ''); return ''; });
        const node = { tag, attrs, children: [] };
        top.children.push(node);
        if (!VOID.test(tag) && open.length < 60) open.push(node);
      }
    }
    m = re.exec(html);
  }
  return root;
}

const isNode = (n) => typeof n === 'object';
const kids = (n, ...tags) => n.children.filter((c) => isNode(c) && tags.includes(c.tag));
const find = (n, tag) => { for (const c of n.children) { if (!isNode(c)) continue; if (c.tag === tag) return c; const deep = find(c, tag); if (deep) return deep; } return null; };
const plain = (n) => (isNode(n) ? n.children.map(plain).join('') : n);
const INLINE = { strong: { b: true }, b: { b: true }, em: { i: true }, i: { i: true }, u: { u: true }, s: { s: true }, sup: { up: true }, sub: { down: true } };

function segments(node, look = {}, out = []) {
  node.children.forEach((c) => {
    if (!isNode(c)) { const t = c.replace(/[ \t\r\n]+/g, ' '); if (t) out.push({ ...look, t }); return; }
    if (c.tag === 'br') { out.push({ ...look, t: '\n' }); return; }
    const a = c.attrs; let next = { ...look, ...INLINE[c.tag] };
    if (c.tag === 'span') next = { ...next, ...(a['data-tone'] && { tone: a['data-tone'] }), ...(a['data-size'] && { size: a['data-size'] }) };
    if (c.tag === 'mark') next.mark = a['data-mark'] || 'gold';
    if (c.tag === 'a' && /^(https?:|mailto:)/i.test(a.href || '')) next.href = a.href;
    segments(c, next, out);
  });
  return out;
}
const trim = (segs) => {
  const out = segs.filter((s) => s.t);
  if (out.length) { out[0] = { ...out[0], t: out[0].t.replace(/^\s+/, '') }; const z = out.length - 1; out[z] = { ...out[z], t: out[z].t.replace(/\s+$/, '') }; }
  return out.filter((s) => s.t);
};
const inline = (n) => trim(segments(n));
const words = (segs) => segs.map((s) => s.t).join('');

function listOf(n) {
  return {
    type: 'list', ordered: n.tag === 'ol', start: parseInt(n.attrs.start, 10) || 1,
    items: kids(n, 'li').map((li) => ({
      segs: trim(li.children.flatMap((c, i) => {
        if (!isNode(c)) return segments({ children: [c] });
        if (c.tag === 'ul' || c.tag === 'ol') return [];
        const s = segments(c.tag === 'p' ? c : { children: [c] });
        return i && c.tag === 'p' && s.length ? [{ t: '\n' }, ...s] : s;
      })),
      lists: kids(li, 'ul', 'ol').map(listOf),
    })),
  };
}

function blocksOf(node) {
  const out = []; let loose = [];
  const flush = () => { const segs = inline({ children: loose }); if (segs.length) out.push({ type: 'p', segs }); loose = []; };
  node.children.forEach((c) => {
    if (!isNode(c) || INLINE[c.tag] || /^(span|mark|a|br)$/.test(c.tag)) { loose.push(c); return; }
    flush(); const a = c.attrs; const kind = a['data-type'];
    if (c.tag === 'p') { const segs = inline(c); if (segs.length) out.push({ type: 'p', segs, align: a['data-align'] }); } else if (/^h[1-6]$/.test(c.tag)) { const segs = inline(c); if (segs.length) out.push({ type: 'h', level: c.tag === 'h4' ? 2 : 1, segs, text: words(segs), align: a['data-align'] }); } else if (c.tag === 'hr') out.push({ type: 'hr' });
    else if (c.tag === 'ul' || c.tag === 'ol') out.push(listOf(c));
    else if (c.tag === 'blockquote') { const inside = blocksOf(c); if (inside.length) out.push({ type: 'quote', blocks: inside }); } else if (c.tag === 'figure' || c.tag === 'img') {
      const img = c.tag === 'img' ? c : find(c, 'img'); const url = img?.attrs.src || ''; const cap = c.tag === 'figure' ? find(c, 'figcaption') : null;
      if (/^https?:\/\//i.test(url)) out.push({ type: 'img', url, caption: cap ? plain(cap).trim() : '', align: /^(left|right|full)$/.test(a['data-align']) ? a['data-align'] : 'center', width: Math.min(100, Math.max(10, parseInt(a['data-width'], 10) || 70)) });
    } else if (kind === 'video') { if (/^[\w-]{11}$/.test(a['data-id'] || '')) out.push({ type: 'video', id: a['data-id'] }); } else if (kind === 'verse') out.push({ type: 'verse', lines: kids(c, 'p').map(inline) });
    else if (c.tag === 'table') {
      const rows = []; const walk = (n) => n.children.forEach((r) => { if (!isNode(r)) return; if (r.tag === 'tr') rows.push(kids(r, 'td', 'th').map((d) => ({ head: d.tag === 'th', span: parseInt(d.attrs.colspan, 10) || 1, segs: trim(blocksOf(d).flatMap((b, i) => (b.segs ? [...(i ? [{ t: '\n' }] : []), ...b.segs] : []))) }))); else walk(r); });
      walk(c); if (rows.some((r) => r.length)) out.push({ type: 'table', rows });
    } else if (c.tag !== 'script' && c.tag !== 'style') out.push(...blocksOf(c));
  });
  flush(); return out;
}

const fromText = (text) => parseStory(text).map((b) => {
  if (b.type === 'img') return b;
  if (b.type === 'h') return { type: 'h', level: 1, segs: [{ t: b.text }], text: b.text };
  if (b.type === 'quote') return { type: 'quote', blocks: [{ type: 'p', segs: parseInline(b.text) }] };
  if (b.type === 'list') return { type: 'list', ordered: false, start: 1, items: b.text.split('\n').map((t) => ({ segs: parseInline(t), lists: [] })) };
  return { type: 'p', segs: parseInline(b.text) };
});

/** The blocks of any story, old or new. */
export const storyBlocks = ({ storyHtml, fullStory } = {}) => (storyHtml ? blocksOf(parseHtml(storyHtml)) : fromText(fullStory));

/** Only the words: for "Listen" and the reading time. */
export function blocksToWords(blocks) {
  const list = (l) => l.items.flatMap((it) => [words(it.segs), ...it.lists.flatMap(list)]);
  return blocks.flatMap((b) => {
    if (b.segs) return [words(b.segs)];
    if (b.type === 'quote') return [blocksToWords(b.blocks)];
    if (b.type === 'verse') return [b.lines.map(words).join('\n')];
    if (b.type === 'list') return list(b);
    if (b.type === 'table') return b.rows.map((r) => r.map((c) => words(c.segs)).filter(Boolean).join(', '));
    return [];
  }).filter((t) => t.trim()).join('\n\n');
}
export const countWords = (t) => (t.match(/\S+/g) || []).length;
export const readingMinutes = (t) => Math.max(1, Math.round(countWords(t) / 200));
