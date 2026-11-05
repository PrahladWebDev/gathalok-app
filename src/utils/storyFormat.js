// Story text format shared with the web app (same string saved in `fullStory`,
// so a story written on the web or in the app looks right on both):
//
//   paragraphs ........ separated by a blank line
//   **bold**  *italic*
//   ## Heading   > Quote   - List item
//   [[img|align|width%|url|caption]]     align: left | right | center | full
//
// Older tokens using s / m / l sizes still work.

const IMG_RE = /^\[\[img\|(left|right|center|full)\|(\d{1,3}|s|m|l)\|(https?:\/\/[^|\]\s]+)\|?([^\]]*)\]\]$/;
const LEGACY = {
  left: { s: 28, m: 40, l: 55 }, right: { s: 28, m: 40, l: 55 },
  center: { s: 40, m: 65, l: 85 }, full: { s: 100, m: 100, l: 100 },
};

export const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
export const uid = () => Math.random().toString(36).slice(2, 10);

export const makeImgToken = ({ align = 'center', width = 60, url, caption = '' }) =>
  `[[img|${align}|${clamp(Math.round(width), 10, 100)}|${url}|${String(caption).replace(/[|\[\]\n]/g, ' ').trim()}]]`;

const parseImg = (block) => {
  const m = block.trim().match(IMG_RE);
  if (!m) return null;
  const width = /^\d+$/.test(m[2]) ? clamp(parseInt(m[2], 10), 10, 100) : LEGACY[m[1]][m[2]];
  return { align: m[1], width, url: m[3], caption: (m[4] || '').trim() };
};

const splitBlocks = (text) =>
  (text || '').split(/\n\s*\n+/).map((b) => b.replace(/^\n+|\n+$/g, '')).filter((b) => b.trim() !== '');

// string -> [{ type: 'p'|'h'|'quote'|'list'|'img', text, ...imgFields }]
export function parseStory(value) {
  return splitBlocks(value).map((block) => {
    const img = parseImg(block);
    if (img) return { type: 'img', ...img };
    if (block.startsWith('## ')) return { type: 'h', text: block.slice(3).replace(/\s*\n\s*/g, ' ').trim() };
    if (block.startsWith('> ')) return { type: 'quote', text: block.replace(/^>\s?/gm, '') };
    const lines = block.split('\n');
    if (lines.every((l) => l.startsWith('- '))) return { type: 'list', text: lines.map((l) => l.slice(2)).join('\n') };
    // a single line break inside a paragraph is just a soft wrap in old content
    return { type: 'p', text: block.replace(/\s*\n\s*/g, ' ').trim() };
  });
}

// blocks (editor state) -> string
export function serializeBlocks(blocks) {
  return blocks.map((b) => {
    if (b.type === 'img') return makeImgToken(b);
    const lines = (b.text || '').split('\n').map((l) => l.trim()).filter(Boolean);
    if (!lines.length) return '';
    if (b.type === 'h') return `## ${lines.join(' ')}`;
    if (b.type === 'quote') return lines.map((l) => `> ${l}`).join('\n');
    if (b.type === 'list') return lines.map((l) => `- ${l}`).join('\n');
    return lines.join('\n\n'); // Enter = new paragraph
  }).filter(Boolean).join('\n\n');
}

// inline **bold** / *italic* -> [{ t, b, i }]
export function parseInline(text) {
  return String(text || '').split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g).filter(Boolean).map((part) => {
    if (/^\*\*[^*]+\*\*$/.test(part)) return { t: part.slice(2, -2), b: true };
    if (/^\*[^*]+\*$/.test(part)) return { t: part.slice(1, -1), i: true };
    return { t: part };
  });
}

export function sliceSegs(segs, from, to = Infinity) {
  const out = [];
  let pos = 0;
  segs.forEach((s) => {
    const a = Math.max(from, pos);
    const b = Math.min(to, pos + s.t.length);
    if (b > a) out.push({ ...s, t: s.t.slice(a - pos, b - pos) });
    pos += s.t.length;
  });
  if (out.length) out[0] = { ...out[0], t: out[0].t.replace(/^\s+/, '') };
  return out;
}

// Plain text with no markup — for "Listen" and length checks.
export const stripStoryMarkup = (text) =>
  parseStory(text)
    .filter((b) => b.type !== 'img')
    .map((b) => parseInline(b.text).map((s) => s.t).join(''))
    .join('\n\n');
