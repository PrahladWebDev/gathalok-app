import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, Image as RNImage, TouchableOpacity, Linking, ScrollView } from 'react-native';
import { Image } from 'expo-image';
import Icon from './Icon';
import { useTheme } from '../context/ThemeContext';
import { sliceSegs } from '../utils/storyFormat';
import { storyBlocks } from '../utils/storyHtml';
import PictureZoom from './PictureZoom';
import { useT } from '../i18n';

// Draws a story, old or new, with everything the editor can make: headings,
// colours, lists, quotes, verses, tables, videos and pictures.
// Left / right pictures sit beside the text and the words flow around them,
// then go back to full width, like in a magazine. React Native has no CSS
// float, so the paragraph next to the picture is measured and split by line.
//
//   <StoryContent blocks={blocks} scale={1.15} onPart={(index, y) => …} />

const MAX_BESIDE = 6;   // how many following paragraphs can sit beside a picture
const SIZE = { small: 0.85, large: 1.25, huge: 1.6 };

const ratioCache = {};
export function useImageRatio(url) {
  const [r, setR] = useState(ratioCache[url] || null);
  useEffect(() => {
    if (ratioCache[url]) { setR(ratioCache[url]); return undefined; }
    let alive = true;
    RNImage.getSize(
      url,
      (w, h) => { ratioCache[url] = w / h; if (alive) setR(w / h); },
      () => { if (alive) setR(1.5); },
    );
    return () => { alive = false; };
  }, [url]);
  return r;
}

const openLink = (href) => Linking.openURL(href).catch(() => {});

function Segs({ segs, look }) {
  const theme = useTheme();
  return segs.map((s, k) => {
    const style = {};
    if (s.b) style.fontFamily = look.bold;
    if (s.i) style.fontStyle = 'italic';
    if (s.u || s.href || s.s) style.textDecorationLine = [(s.u || s.href) && 'underline', s.s && 'line-through'].filter(Boolean).join(' ');
    if (s.href) style.color = theme.colors.accent;
    if (s.tone && theme.ink.tones[s.tone]) style.color = theme.ink.tones[s.tone];
    if (s.mark) style.backgroundColor = theme.ink.marks[s.mark] || theme.ink.marks.gold;
    if (SIZE[s.size]) { style.fontSize = look.size * SIZE[s.size]; if (SIZE[s.size] > 1) style.lineHeight = look.size * SIZE[s.size] * 1.4; }
    if (s.up || s.down) { style.fontSize = look.size * 0.7; style.textAlignVertical = s.up ? 'top' : 'bottom'; }
    return <Text key={k} style={style} onPress={s.href ? () => openLink(s.href) : undefined} accessibilityRole={s.href ? 'link' : undefined}>{s.t}</Text>;
  });
}

function Picture({ b, width, onZoom }) {
  const theme = useTheme();
  const t = useT();
  const ratio = useImageRatio(b.url);
  return (
    <View style={{ width }}>
      <TouchableOpacity activeOpacity={0.9} onPress={() => onZoom(b)} accessibilityRole="imagebutton" accessibilityLabel={b.caption ? `${b.caption}. ${t('Open the picture')}` : t('Open the picture')}>
        <Image source={{ uri: b.url }} style={{ width, aspectRatio: ratio || 1.5, borderRadius: theme.radius.md, backgroundColor: theme.colors.surfaceAlt }} contentFit="cover" transition={150} />
      </TouchableOpacity>
      {b.caption ? <Text style={[theme.typography.small, { marginTop: 6, textAlign: 'center', lineHeight: 16 }]}>{b.caption}</Text> : null}
    </View>
  );
}

// One picture beside the paragraphs that follow it.
function FloatGroup({ img, paras, W, look, onZoom }) {
  const ratio = useImageRatio(img.url);
  const { line, gap: paraGap, text } = look;
  const imgW = Math.round((W * img.width) / 100);
  const gap = 14;
  const colW = Math.max(80, W - imgW - gap);
  const cand = paras.slice(0, MAX_BESIDE);
  const rest = paras.slice(MAX_BESIDE);
  // Measured lines belong to one width, text size and text. Anything older is ignored.
  const sig = `${colW}|${look.size}|${cand.map((p) => p.segs.reduce((n, s) => n + s.t.length, 0)).join()}`;
  const [seen, setSeen] = useState({ sig: '', lines: [] });
  const [late, setLate] = useState(false);
  const lc = seen.sig === sig ? seen.lines : [];

  const ready = !!ratio && cand.every((_, k) => lc[k]);
  // If the phone never reports the lines, show the text under the picture instead of nothing.
  useEffect(() => { setLate(false); if (ready) return undefined; const t = setTimeout(() => setLate(true), 1500); return () => clearTimeout(t); }, [ready, sig]);

  const sides = []; let splitK = -1; let splitOff = 0; let nextK = cand.length;
  if (ready) {
    let remaining = imgW / ratio + (img.caption ? 22 : 0);
    for (let k = 0; k < cand.length; k += 1) {
      const mt = k > 0 ? paraGap : 0;
      const avail = Math.floor((remaining - mt) / line);
      if (avail <= 0) { nextK = k; break; }
      const n = lc[k].length;
      if (n <= avail) { sides.push({ k }); remaining -= mt + n * line; } else {
        splitOff = lc[k].slice(0, avail).reduce((a, t) => a + t.length, 0);
        sides.push({ k, to: splitOff }); splitK = k; nextK = k + 1; break;
      }
    }
  }

  const picture = <Picture b={img} width={imgW} onZoom={onZoom} />;
  const para = (key, segs, mt) => <Text key={key} style={[text, { marginTop: mt }]}><Segs segs={segs} look={look} /></Text>;

  // hidden measuring pass: how many lines does each paragraph take in the narrow column?
  if (!ready) {
    return (
      <View style={{ opacity: late ? 1 : 0.001, marginVertical: 8 }}>
        <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, width: colW, opacity: 0 }}>
          {cand.map((p, k) => (
            <Text key={`${k}-${sig}`} style={text}
              onTextLayout={(e) => {
                const lines = e.nativeEvent.lines.map((l) => l.text);
                setSeen((prev) => { const n = prev.sig === sig ? [...prev.lines] : []; n[k] = lines; return { sig, lines: n }; });
              }}>
              <Segs segs={p.segs} look={look} />
            </Text>
          ))}
        </View>
        {picture}
        {cand.map((p, k) => para(k, p.segs, paraGap))}
      </View>
    );
  }

  const below = [];
  if (splitK >= 0) below.push(para('split', sliceSegs(cand[splitK].segs, splitOff), 0));
  [...cand.slice(nextK), ...rest].forEach((p, j) => below.push(para(`b${j}`, p.segs, below.length ? paraGap : 0)));

  return (
    <View style={{ marginVertical: 8 }}>
      <View style={{ flexDirection: img.align === 'right' ? 'row-reverse' : 'row', alignItems: 'flex-start', justifyContent: 'space-between' }}>
        {picture}
        <View style={{ width: colW }}>
          {sides.map((s, idx) => para(s.k, s.to != null ? sliceSegs(cand[s.k].segs, 0, s.to) : cand[s.k].segs, idx ? paraGap : 0))}
        </View>
      </View>
      {below.length ? <View style={{ marginTop: sides.length && splitK < 0 ? paraGap : 6 }}>{below}</View> : null}
    </View>
  );
}

function List({ b, look, depth = 0 }) {
  const theme = useTheme();
  return (
    <View style={{ marginTop: depth ? 6 : 0 }}>
      {b.items.map((it, k) => (
        <View key={k} style={{ flexDirection: 'row', marginTop: k ? 6 : 0 }}>
          <Text style={[look.text, { minWidth: b.ordered ? 28 : 20, color: theme.colors.accent }]}>{b.ordered ? `${b.start + k}.` : depth % 2 ? '◦' : '•'}</Text>
          <View style={{ flex: 1 }}>
            <Text style={look.text}><Segs segs={it.segs} look={look} /></Text>
            {it.lists.map((l, j) => <List key={j} b={l} look={look} depth={depth + 1} />)}
          </View>
        </View>
      ))}
    </View>
  );
}

function Table({ b, W, look }) {
  const theme = useTheme();
  const cols = Math.max(...b.rows.map((r) => r.reduce((n, c) => n + c.span, 0)));
  const cell = Math.max(112, Math.floor((W - 2) / cols)); const line = theme.ink.line;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={cell * cols > W} nestedScrollEnabled>
      <View style={{ borderTopWidth: 1, borderLeftWidth: 1, borderColor: line }}>
        {b.rows.map((r, i) => (
          <View key={i} style={{ flexDirection: 'row' }}>
            {r.map((c, j) => (
              <View key={j} style={{ width: cell * c.span, padding: 9, borderRightWidth: 1, borderBottomWidth: 1, borderColor: line, backgroundColor: c.head ? theme.colors.surfaceAlt : 'transparent' }}>
                <Text style={[look.text, { fontSize: look.size * 0.92, lineHeight: look.line * 0.86 }, c.head && { fontFamily: look.bold }]}><Segs segs={c.segs} look={look} /></Text>
              </View>
            ))}
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

function Video({ id, W }) {
  const theme = useTheme();
  const t = useT();
  return (
    <TouchableOpacity activeOpacity={0.85} onPress={() => openLink(`https://www.youtube.com/watch?v=${id}`)} accessibilityRole="button" accessibilityLabel={t('Play the video on YouTube')} style={{ borderRadius: theme.radius.md, overflow: 'hidden', backgroundColor: '#000' }}>
      <Image source={{ uri: `https://i.ytimg.com/vi/${id}/hqdefault.jpg` }} style={{ width: W, aspectRatio: 16 / 9 }} contentFit="cover" />
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.75)', borderRadius: 30, paddingVertical: 10, paddingHorizontal: 18 }}>
          <Icon name="play" size={18} color="#fff" /><Text style={{ color: '#fff', marginLeft: 8, fontWeight: '700' }}>{t('Watch on YouTube')}</Text>
        </View>
      </View>
    </TouchableOpacity>
  );
}

const ALIGN = { center: 'center', right: 'right', justify: 'justify' };
const canWrap = (b) => b.type === 'p' && !b.align && !b.segs.some((s) => s.t.includes('\n') || SIZE[s.size] > 1);

export default function StoryContent({ story, blocks: given, scale = 1, onPart }) {
  const theme = useTheme();
  const [W, setW] = useState(0);
  const [zoom, setZoom] = useState(null);
  const blocks = useMemo(() => given || storyBlocks(story), [given, story]);
  const look = useMemo(() => {
    const size = Math.round(16.5 * scale * 2) / 2; const line = Math.round(size * 1.68);
    return { size, line, gap: Math.round(size * 0.9), bold: theme.typography.h4.fontFamily, text: { ...theme.typography.body, color: theme.ink.read, fontSize: size, lineHeight: line } };
  }, [theme, scale]);

  let part = -1;                                   // counts the big headings, for the list of parts
  const draw = (list, width, inner) => {
    const out = []; let i = 0;
    const add = (key, node, mt) => out.push(<View key={key} style={{ marginTop: out.length ? mt : 0 }}>{node}</View>);
    while (i < list.length) {
      const b = list[i];
      if (b.type === 'img') {
        if ((b.align === 'left' || b.align === 'right') && b.width <= 65) {
          const paras = []; let j = i + 1;
          while (j < list.length && canWrap(list[j])) { paras.push(list[j]); j += 1; }
          add(i, <FloatGroup img={b} paras={paras} W={width} look={look} onZoom={setZoom} />, look.gap); i = j; continue; // eslint-disable-line no-continue
        }
        add(i, <View style={{ alignItems: 'center', marginVertical: 8 }}><Picture b={b} width={b.align === 'full' ? width : Math.round((width * b.width) / 100)} onZoom={setZoom} /></View>, look.gap);
      } else if (b.type === 'h') {
        const n = b.level === 1 && !inner ? (part += 1) : -1; const fs = look.size * (b.level === 1 ? 1.4 : 1.15);
        out.push(<Text key={i} accessibilityRole="header" onLayout={n >= 0 && onPart ? (e) => onPart(n, e.nativeEvent.layout.y) : undefined} style={[theme.typography.h2, { marginTop: out.length ? Math.round(look.size * 1.9) : 0, fontSize: fs, lineHeight: fs * 1.35, color: theme.ink.heading, textAlign: ALIGN[b.align] }]}><Segs segs={b.segs} look={{ ...look, size: fs }} /></Text>);
      } else if (b.type === 'quote') add(i, <View style={{ borderLeftWidth: 3, borderLeftColor: theme.colors.accent, paddingLeft: 14 }}>{draw(b.blocks, width - 17, true)}</View>, look.gap);
      else if (b.type === 'verse') add(i, <View style={{ paddingVertical: 10, paddingHorizontal: 8 }}>{b.lines.map((l, k) => <Text key={k} style={[look.text, { textAlign: 'center', fontStyle: 'italic', color: theme.ink.quote, lineHeight: look.line * 1.1 }]}>{l.length ? <Segs segs={l} look={look} /> : ' '}</Text>)}</View>, look.gap);
      else if (b.type === 'list') add(i, <List b={b} look={look} />, look.gap);
      else if (b.type === 'table') add(i, <Table b={b} W={width} look={look} />, look.gap * 1.4);
      else if (b.type === 'video') add(i, <Video id={b.id} W={width} />, look.gap * 1.4);
      else if (b.type === 'hr') add(i, <Text accessibilityElementsHidden importantForAccessibility="no" style={{ textAlign: 'center', color: theme.colors.accent, letterSpacing: 10, paddingVertical: 10 }}>✦ ✦ ✦</Text>, look.gap);
      else add(i, <Text style={[look.text, { textAlign: ALIGN[b.align] }, inner && { fontStyle: 'italic', color: theme.ink.quote }]}><Segs segs={b.segs} look={look} /></Text>, look.gap);
      i += 1;
    }
    return out;
  };

  return (
    <View style={{ width: '100%' }} onLayout={(e) => setW(Math.floor(e.nativeEvent.layout.width))}>
      {W ? draw(blocks, W, false) : null}
      <PictureZoom picture={zoom} onClose={() => setZoom(null)} />
    </View>
  );
}
