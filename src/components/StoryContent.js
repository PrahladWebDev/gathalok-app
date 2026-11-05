import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, Image as RNImage } from 'react-native';
import { Image } from 'expo-image';
import { useTheme } from '../context/ThemeContext';
import { parseStory, parseInline, sliceSegs } from '../utils/storyFormat';

// Renders a story (text + inline images). Left / right images sit beside the
// text and the words flow around them — when the image ends, the text goes
// back to full width — like a magazine. React Native has no CSS float, so the
// paragraph next to the image is measured and split line by line.

const LH = 27;          // line height of story text
const PARA_GAP = 14;
const MAX_BESIDE = 6;   // how many following paragraphs can sit beside an image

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

function Segs({ segs, boldFamily }) {
  return segs.map((s, k) => (
    <Text key={k} style={s.b || s.i ? { fontFamily: s.b ? boldFamily : undefined, fontStyle: s.i ? 'italic' : 'normal' } : undefined}>
      {s.t}
    </Text>
  ));
}

function Caption({ text, width }) {
  const theme = useTheme();
  if (!text) return null;
  return <Text style={[theme.typography.small, { marginTop: 4, textAlign: 'center', fontStyle: 'italic', width }]}>{text}</Text>;
}

function BlockImage({ b, W }) {
  const theme = useTheme();
  const ratio = useImageRatio(b.url);
  const w = b.align === 'full' ? W : Math.round((W * b.width) / 100);
  return (
    <View style={{ alignSelf: b.align === 'full' ? 'stretch' : 'center', width: w, marginVertical: 8 }}>
      <Image source={{ uri: b.url }} style={{ width: w, aspectRatio: ratio || 1.5, borderRadius: theme.radius.md }} contentFit="cover" />
      <Caption text={b.caption} width={w} />
    </View>
  );
}

// One floated image + the paragraphs that follow it.
function FloatGroup({ img, paras, W, textStyle, boldFamily }) {
  const ratio = useImageRatio(img.url);
  const theme = useTheme();
  const imgW = Math.round((W * img.width) / 100);
  const gap = 14;
  const colW = Math.max(80, W - imgW - gap);
  const cand = paras.slice(0, MAX_BESIDE);
  const rest = paras.slice(MAX_BESIDE);
  const segsList = useMemo(() => cand.map((p) => parseInline(p.text)), [paras]); // eslint-disable-line
  const [lc, setLc] = useState([]);

  useEffect(() => { setLc([]); }, [colW, paras.length]);

  const measured = cand.length > 0 && cand.every((_, k) => lc[k]);
  const ready = !!ratio && (cand.length === 0 || measured);

  let sides = []; let splitK = -1; let splitOff = 0; let nextK = cand.length;
  if (ready) {
    let remaining = imgW / ratio + (img.caption ? 22 : 0);
    for (let k = 0; k < cand.length; k += 1) {
      const mt = k > 0 ? PARA_GAP : 0;
      const avail = Math.floor((remaining - mt) / LH);
      if (avail <= 0) { nextK = k; break; }
      const n = lc[k].length;
      if (n <= avail) { sides.push({ k }); remaining -= mt + n * LH; } else {
        splitOff = lc[k].slice(0, avail).reduce((a, t) => a + t.length, 0);
        sides.push({ k, to: splitOff }); splitK = k; nextK = k + 1; break;
      }
    }
  }

  const imageCol = (
    <View style={{ width: imgW }}>
      <Image source={{ uri: img.url }} style={{ width: imgW, aspectRatio: ratio || 1.5, borderRadius: theme.radius.md }} contentFit="cover" />
      <Caption text={img.caption} width={imgW} />
    </View>
  );

  // hidden measuring pass: how many lines does each paragraph take in the narrow column?
  const measureLayer = (
    <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, width: colW, opacity: 0 }}>
      {cand.map((p, k) => (
        <Text key={`${k}-${colW}`} style={[textStyle, { lineHeight: LH }]}
          onTextLayout={(e) => {
            const lines = e.nativeEvent.lines.map((l) => l.text);
            setLc((prev) => { const n = [...prev]; n[k] = lines; return n; });
          }}>
          <Segs segs={segsList[k]} boldFamily={boldFamily} />
        </Text>
      ))}
    </View>
  );

  if (!ready) {
    // first frame(s): simple stacked fallback, hidden until measured
    return (
      <View style={{ opacity: 0.001, marginVertical: 8 }}>
        {measureLayer}
        {imageCol}
        {cand.map((p, k) => <Text key={k} style={[textStyle, { marginTop: PARA_GAP }]}><Segs segs={segsList[k]} boldFamily={boldFamily} /></Text>)}
      </View>
    );
  }

  const below = [];
  if (splitK >= 0) {
    below.push(
      <Text key="split" style={[textStyle, { marginTop: 0 }]}>
        <Segs segs={sliceSegs(segsList[splitK], splitOff)} boldFamily={boldFamily} />
      </Text>,
    );
  }
  cand.slice(nextK).forEach((p, j) => {
    below.push(
      <Text key={`c${j}`} style={[textStyle, { marginTop: below.length ? PARA_GAP : 0 }]}>
        <Segs segs={segsList[nextK + j]} boldFamily={boldFamily} />
      </Text>,
    );
  });
  rest.forEach((p, j) => {
    below.push(
      <Text key={`r${j}`} style={[textStyle, { marginTop: below.length ? PARA_GAP : 0 }]}>
        <Segs segs={parseInline(p.text)} boldFamily={boldFamily} />
      </Text>,
    );
  });

  const sideCol = (
    <View style={{ width: colW }}>
      {sides.map((s, idx) => (
        <Text key={s.k} style={[textStyle, { marginTop: idx ? PARA_GAP : 0 }]}>
          <Segs segs={s.to != null ? sliceSegs(segsList[s.k], 0, s.to) : segsList[s.k]} boldFamily={boldFamily} />
        </Text>
      ))}
    </View>
  );

  return (
    <View style={{ marginVertical: 8 }}>
      <View style={{ flexDirection: img.align === 'right' ? 'row-reverse' : 'row', alignItems: 'flex-start', justifyContent: 'space-between' }}>
        {imageCol}
        {sideCol}
      </View>
      {below.length ? <View style={{ marginTop: sides.length && splitK < 0 ? PARA_GAP : 6 }}>{below}</View> : null}
    </View>
  );
}

export default function StoryContent({ text }) {
  const theme = useTheme();
  const [W, setW] = useState(0);
  const blocks = useMemo(() => parseStory(text), [text]);
  const boldFamily = theme.typography.h4.fontFamily;
  const textStyle = useMemo(() => [theme.typography.body, { fontSize: 16, lineHeight: LH }], [theme]);

  const out = [];
  let i = 0;
  while (i < blocks.length && W) {
    const b = blocks[i];
    const mt = out.length ? PARA_GAP : 0;
    if (b.type === 'img') {
      const floated = (b.align === 'left' || b.align === 'right') && b.width <= 65;
      if (floated) {
        const paras = [];
        let j = i + 1;
        while (j < blocks.length && blocks[j].type === 'p') { paras.push(blocks[j]); j += 1; }
        out.push(<FloatGroup key={i} img={b} paras={paras} W={W} textStyle={textStyle} boldFamily={boldFamily} />);
        i = j;
      } else {
        out.push(<BlockImage key={i} b={b} W={W} />);
        i += 1;
      }
      continue; // eslint-disable-line no-continue
    }
    const segs = parseInline(b.text);
    if (b.type === 'h') {
      out.push(<Text key={i} style={[theme.typography.h2, { marginTop: out.length ? 22 : 0, color: theme.colors.accent }]}>{b.text}</Text>);
    } else if (b.type === 'quote') {
      out.push(
        <View key={i} style={{ marginTop: mt, borderLeftWidth: 3, borderLeftColor: theme.colors.accent, paddingLeft: 12 }}>
          <Text style={[textStyle, { fontStyle: 'italic' }]}><Segs segs={segs} boldFamily={boldFamily} /></Text>
        </View>,
      );
    } else if (b.type === 'list') {
      out.push(
        <View key={i} style={{ marginTop: mt }}>
          {b.text.split('\n').map((li, k) => (
            <View key={k} style={{ flexDirection: 'row', marginTop: k ? 4 : 0 }}>
              <Text style={[textStyle, { width: 18 }]}>•</Text>
              <Text style={[textStyle, { flex: 1 }]}><Segs segs={parseInline(li)} boldFamily={boldFamily} /></Text>
            </View>
          ))}
        </View>,
      );
    } else {
      out.push(<Text key={i} style={[textStyle, { marginTop: mt }]}><Segs segs={segs} boldFamily={boldFamily} /></Text>);
    }
    i += 1;
  }

  return (
    <View style={{ width: '100%' }} onLayout={(e) => setW(Math.floor(e.nativeEvent.layout.width))}>
      {out}
    </View>
  );
}
