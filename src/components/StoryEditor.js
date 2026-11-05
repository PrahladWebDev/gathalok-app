import React, { useEffect, useRef, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, PanResponder, ActivityIndicator } from 'react-native';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { haptic } from '../utils/haptics';
import api from '../api/client';
import StoryContent, { useImageRatio } from './StoryContent';
import { parseStory, serializeBlocks, stripStoryMarkup, clamp, uid } from '../utils/storyFormat';

// Visual story editor for the app.
//  • Text blocks (tap to type)  • 🖼 inserts a picture at the cursor
//  • Tap a picture to select it: drag ✥ to move it, drag the corner dot to
//    stretch / shrink, ✕ to remove, Left / Center / Right / Full to place it.
//  • 👁 Preview shows the story exactly as readers see it (text wraps around
//    left / right pictures).
// Saved into the same `fullStory` string the web app uses.

const ensureTail = (blocks) => {
  const out = blocks.length ? [...blocks] : [{ id: uid(), type: 'p', text: '' }];
  if (out[out.length - 1].type === 'img') out.push({ id: uid(), type: 'p', text: '' });
  return out;
};
const toBlocks = (v) => ensureTail(parseStory(v || '').map((b) => ({ ...b, id: uid() })));

function Pill({ label, onPress, on, danger, disabled }) {
  const theme = useTheme();
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.8}
      style={{
        paddingHorizontal: 11, paddingVertical: 7, borderRadius: 8, borderWidth: 1, marginRight: 6, marginBottom: 6,
        opacity: disabled ? 0.4 : 1,
        borderColor: on ? theme.colors.accent : danger ? theme.colors.danger : theme.colors.border,
        backgroundColor: on ? theme.colors.accent : 'transparent',
      }}
    >
      <Text style={{ fontSize: 13, color: on ? theme.colors.onAccent : danger ? theme.colors.danger : theme.colors.text }}>{label}</Text>
    </TouchableOpacity>
  );
}

function ImageBlock({ b, W, selected, onSelect, onPatch, onRemove, onMove, canUp, canDown, onDragMove, onDragEnd }) {
  const theme = useTheme();
  const ratio = useImageRatio(b.url);
  const [live, setLive] = useState(null);     // live % while resizing
  const [drag, setDrag] = useState(null);     // {dx, dy} while moving

  const pct = live != null ? live : (b.align === 'full' ? 100 : b.width);
  const w = Math.round((W * pct) / 100);
  const h = w / (ratio || 1.5);

  // the PanResponders are created once, so they read the latest values from a ref
  const cur = useRef({});
  cur.current = { b, W, pct, onPatch, onDragMove, onDragEnd };
  const startPct = useRef(100);
  const liveRef = useRef(null);

  const resizePR = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => { startPct.current = cur.current.pct; liveRef.current = startPct.current; },
    onPanResponderMove: (_, g) => {
      const { b: bb, W: ww } = cur.current;
      let dx = g.dx;
      if (bb.align === 'right') dx = -dx;
      if (bb.align === 'center' || bb.align === 'full') dx *= 2;
      const p = clamp(Math.round(startPct.current + (dx / ww) * 100), 10, 100);
      liveRef.current = p; setLive(p);
    },
    onPanResponderRelease: () => {
      const { b: bb, onPatch: patch } = cur.current;
      patch({ width: liveRef.current, ...(bb.align === 'full' ? { align: 'center' } : {}) });
      setLive(null);
    },
    onPanResponderTerminate: () => setLive(null),
  })).current;

  const movePR = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderMove: (_, g) => { setDrag({ dx: g.dx, dy: g.dy }); cur.current.onDragMove(g.dx, g.dy); },
    onPanResponderRelease: (_, g) => { setDrag(null); cur.current.onDragEnd(g.dx, g.dy); },
    onPanResponderTerminate: () => { setDrag(null); cur.current.onDragEnd(null, null); },
  })).current;

  const justify = b.align === 'left' ? 'flex-start' : b.align === 'right' ? 'flex-end' : 'center';
  const handleBg = { backgroundColor: theme.colors.accent };

  return (
    <View style={drag ? { zIndex: 20, elevation: 20 } : null}>
      <View style={{ alignItems: justify, transform: drag ? [{ translateX: drag.dx }, { translateY: drag.dy }] : undefined, opacity: drag ? 0.75 : 1 }}>
        <View style={{ width: w }}>
          <TouchableOpacity activeOpacity={0.9} onPress={onSelect}>
            <Image
              source={{ uri: b.url }}
              style={{
                width: w, height: h, borderRadius: theme.radius.md,
                borderWidth: selected ? 2 : 0, borderColor: theme.colors.accent,
              }}
              contentFit="cover"
            />
          </TouchableOpacity>
          {selected && (
            <>
              <View {...movePR.panHandlers} style={[handleBg, { position: 'absolute', top: 6, left: 6, width: 34, height: 34, borderRadius: 8, alignItems: 'center', justifyContent: 'center' }]}>
                <Text style={{ color: theme.colors.onAccent, fontSize: 18 }}>✥</Text>
              </View>
              <TouchableOpacity onPress={onRemove} style={{ position: 'absolute', top: 6, right: 6, width: 34, height: 34, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: '#e5484d' }}>
                <Text style={{ color: '#fff', fontSize: 16 }}>✕</Text>
              </TouchableOpacity>
              <View
                {...resizePR.panHandlers}
                hitSlop={{ top: 14, bottom: 14, left: 14, right: 14 }}
                style={[handleBg, { position: 'absolute', bottom: -9, [b.align === 'right' ? 'left' : 'right']: -9, width: 24, height: 24, borderRadius: 12, borderWidth: 3, borderColor: theme.colors.surface }]}
              />
            </>
          )}
        </View>
      </View>

      {b.caption && !selected ? (
        <Text style={[theme.typography.small, { marginTop: 4, textAlign: 'center', fontStyle: 'italic' }]}>{b.caption}</Text>
      ) : null}

      {selected && (
        <View style={{ marginTop: 14, padding: 10, borderRadius: theme.radius.md, borderWidth: 1, borderColor: theme.colors.border }}>
          <Text style={[theme.typography.label, { marginBottom: 6 }]}>PICTURE</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {[['left', '⬅ Left'], ['center', '⬌ Center'], ['right', 'Right ➡'], ['full', '▭ Full']].map(([v, label]) => (
              <Pill key={v} label={label} on={b.align === v} onPress={() => onPatch({ align: v })} />
            ))}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' }}>
            <Text style={[theme.typography.body, { marginRight: 8 }]}>Size {pct}%</Text>
            <Pill label="−" onPress={() => onPatch({ width: clamp(pct - 5, 10, 100), ...(b.align === 'full' ? { align: 'center' } : {}) })} />
            <Pill label="+" onPress={() => onPatch({ width: clamp(pct + 5, 10, 100) })} />
            <Pill label="↑ Up" onPress={() => onMove(-1)} disabled={!canUp} />
            <Pill label="↓ Down" onPress={() => onMove(1)} disabled={!canDown} />
          </View>
          <TextInput
            value={b.caption}
            onChangeText={(t) => onPatch({ caption: t })}
            placeholder="Caption (optional)"
            placeholderTextColor={theme.colors.textFaint}
            style={{ borderWidth: 1, borderColor: theme.colors.border, borderRadius: 8, padding: 8, color: theme.colors.text, marginTop: 4 }}
          />
          <Pill label="Done" onPress={onSelect} />
        </View>
      )}
    </View>
  );
}

export default function StoryEditor({ value, onChange }) {
  const theme = useTheme();
  const toast = useToast();
  const [W, setW] = useState(0);
  const [blocks, setBlocks] = useState(() => toBlocks(value));
  const [selectedId, setSelectedId] = useState(null);
  const [preview, setPreview] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [dropInd, setDropInd] = useState(null);

  const blocksRef = useRef(blocks);
  blocksRef.current = blocks;
  const lastEmitted = useRef(value || '');
  const focusRef = useRef(null);
  const selRef = useRef(null);
  const layouts = useRef({});

  // story loaded / replaced from outside (e.g. editing an existing story)
  useEffect(() => {
    if ((value || '') !== lastEmitted.current) {
      lastEmitted.current = value || '';
      setBlocks(toBlocks(value));
      setSelectedId(null);
    }
  }, [value]);

  const commit = (next) => {
    const fixed = ensureTail(next);
    setBlocks(fixed);
    const s = serializeBlocks(fixed);
    lastEmitted.current = s;
    onChange(s);
  };

  const patchBlock = (id, patch) => commit(blocksRef.current.map((b) => (b.id === id ? { ...b, ...patch } : b)));

  /* ── formatting for the focused text block ── */
  const focusedBlock = () => blocksRef.current.find((b) => b.id === focusRef.current && b.type !== 'img');
  const wrap = (mark) => {
    const b = focusedBlock();
    if (!b || b.type === 'h') { toast('Tap inside a paragraph first.', 'info'); return; }
    const s = selRef.current || { start: b.text.length, end: b.text.length };
    const sel = b.text.slice(s.start, s.end) || 'text';
    patchBlock(b.id, { text: `${b.text.slice(0, s.start)}${mark}${sel}${mark}${b.text.slice(s.end)}` });
  };
  const toggleKind = (kind) => {
    const b = focusedBlock();
    if (!b) { toast('Tap inside a paragraph first.', 'info'); return; }
    patchBlock(b.id, { type: b.type === kind ? 'p' : kind });
  };

  /* ── add pictures at the cursor ── */
  const addImages = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) { toast('Photo library access is needed to add pictures.', 'error'); return; }
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8, allowsMultipleSelection: true });
    if (res.canceled) return;
    setUploading(true);
    const imgs = [];
    for (const a of res.assets) {
      try {
        const fd = new FormData();
        fd.append('image', { uri: a.uri, name: a.fileName || `story-${Date.now()}.jpg`, type: a.mimeType || 'image/jpeg' });
        const { data } = await api.post('/upload/story-image', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
        imgs.push({ id: uid(), type: 'img', align: 'center', width: 60, url: data.data.url, caption: '' });
      } catch {
        haptic.error();
        toast('A picture failed to upload.', 'error');
      }
    }
    setUploading(false);
    if (!imgs.length) return;

    const cur = blocksRef.current;
    const idx = cur.findIndex((b) => b.id === focusRef.current);
    let next;
    if (idx < 0 || cur[idx].type === 'img') {
      const at = idx < 0 ? cur.length : idx + 1;
      next = [...cur.slice(0, at), ...imgs, ...cur.slice(at)];
    } else {
      const b = cur[idx];
      const pos = Math.min(selRef.current?.start ?? b.text.length, b.text.length);
      const before = b.text.slice(0, pos).trimEnd();
      const after = b.text.slice(pos).trimStart();
      const parts = [];
      if (before) parts.push({ ...b, text: before });
      parts.push(...imgs);
      if (after) parts.push({ id: uid(), type: 'p', text: after });
      next = [...cur.slice(0, idx), ...parts, ...cur.slice(idx + 1)];
    }
    commit(next);
    setSelectedId(imgs[0].id);
    haptic.success();
    toast('Picture added — drag ✥ to move, drag the corner dot to resize.');
  };

  /* ── move a picture (↑ ↓ buttons) ── */
  const moveBy = (id, dir) => {
    const cur = blocksRef.current;
    const i = cur.findIndex((b) => b.id === id);
    const j = i + dir;
    if (j < 0 || j >= cur.length) return;
    const next = [...cur];
    [next[i], next[j]] = [next[j], next[i]];
    commit(next);
  };

  /* ── drag ✥ : where would it land? ── */
  const computeDrop = (id, dx, dy) => {
    const cur = blocksRef.current;
    const me = layouts.current[id];
    const b = cur.find((x) => x.id === id);
    if (!me || !b) return null;
    const cy = me.y + me.h / 2 + dy;
    let best = null; let bd = Infinity;
    cur.forEach((x) => {
      const l = layouts.current[x.id];
      if (x.id === id || !l) return;
      const d = cy < l.y ? l.y - cy : cy > l.y + l.h ? cy - (l.y + l.h) : 0;
      if (d < bd) { bd = d; best = x; }
    });
    if (!best) return null;
    const l = layouts.current[best.id];
    const before = cy < l.y + l.h / 2;
    const wPx = Math.round((W * (b.align === 'full' ? 100 : b.width)) / 100);
    const baseCx = b.align === 'left' ? wPx / 2 : b.align === 'right' ? W - wPx / 2 : W / 2;
    const ratio = (baseCx + dx) / W;
    const align = b.align === 'full' ? 'full' : ratio < 0.33 ? 'left' : ratio > 0.66 ? 'right' : 'center';
    return { bestId: best.id, before, align, y: before ? l.y : l.y + l.h };
  };
  const onDragMove = (id) => (dx, dy) => setDropInd(computeDrop(id, dx, dy));
  const onDragEnd = (id) => (dx, dy) => {
    setDropInd(null);
    if (dx == null) return;
    const d = computeDrop(id, dx, dy);
    if (!d) return;
    const cur = blocksRef.current;
    const me = cur.find((x) => x.id === id);
    const rest = cur.filter((x) => x.id !== id);
    const bi = rest.findIndex((x) => x.id === d.bestId);
    rest.splice(d.before ? bi : bi + 1, 0, { ...me, align: d.align, width: d.align !== 'full' && me.width > 65 && d.align !== 'center' ? 40 : me.width });
    commit(rest);
    haptic.select();
  };

  const kindStyle = (type) => {
    if (type === 'h') return { fontSize: 20, fontFamily: theme.typography.h2.fontFamily, color: theme.colors.accent };
    if (type === 'quote') return { fontStyle: 'italic', borderLeftWidth: 3, borderLeftColor: theme.colors.accent, paddingLeft: 10 };
    return null;
  };
  const textCount = blocks.filter((b) => b.type !== 'img').length;

  return (
    <View onLayout={(e) => setW(Math.floor(e.nativeEvent.layout.width))}>
      {/* toolbar */}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: 6 }}>
        <Pill label="B" onPress={() => wrap('**')} disabled={preview} />
        <Pill label="I" onPress={() => wrap('*')} disabled={preview} />
        <Pill label="H" onPress={() => toggleKind('h')} disabled={preview} />
        <Pill label="❝" onPress={() => toggleKind('quote')} disabled={preview} />
        <Pill label="• List" onPress={() => toggleKind('list')} disabled={preview} />
        <Pill label={uploading ? 'Uploading…' : '🖼 Add Picture'} onPress={addImages} disabled={uploading || preview} />
        <Pill label={preview ? '✎ Edit' : '👁 Preview'} on={preview} onPress={() => { setSelectedId(null); setPreview((p) => !p); }} />
      </View>

      {preview ? (
        <View style={{ borderWidth: 1, borderColor: theme.colors.border, borderRadius: theme.radius.md, padding: 12, minHeight: 200 }}>
          <StoryContent text={value} />
        </View>
      ) : (
        <View style={{ borderWidth: 1, borderColor: theme.colors.border, borderRadius: theme.radius.md, padding: 12, backgroundColor: theme.colors.surface, minHeight: 200 }}>
          <View style={{ position: 'relative' }}>
            {blocks.map((b) => (
              <View
                key={b.id}
                onLayout={(e) => { layouts.current[b.id] = { y: e.nativeEvent.layout.y, h: e.nativeEvent.layout.height }; }}
                style={{ marginBottom: 10 }}
              >
                {b.type === 'img' ? (
                  <ImageBlock
                    b={b} W={W - 24}
                    selected={selectedId === b.id}
                    onSelect={() => setSelectedId(selectedId === b.id ? null : b.id)}
                    onPatch={(p) => patchBlock(b.id, p)}
                    onRemove={() => { commit(blocksRef.current.filter((x) => x.id !== b.id)); setSelectedId(null); }}
                    onMove={(d) => moveBy(b.id, d)}
                    canUp={blocks.findIndex((x) => x.id === b.id) > 0}
                    canDown={blocks.findIndex((x) => x.id === b.id) < blocks.length - 1}
                    onDragMove={onDragMove(b.id)}
                    onDragEnd={onDragEnd(b.id)}
                  />
                ) : (
                  <View>
                    <TextInput
                      value={b.text}
                      onChangeText={(t) => patchBlock(b.id, { text: t })}
                      onFocus={() => { focusRef.current = b.id; selRef.current = null; setSelectedId(null); }}
                      onSelectionChange={(e) => { selRef.current = e.nativeEvent.selection; }}
                      multiline
                      scrollEnabled={false}
                      placeholder={b.type === 'list' ? 'One item per line' : b.type === 'h' ? 'Heading' : blocks.length === 1 ? 'Write the legend here. Tap where you want a picture, then “Add Picture”…' : 'Continue writing…'}
                      placeholderTextColor={theme.colors.textFaint}
                      style={[
                        theme.typography.body,
                        { fontSize: 16, lineHeight: 24, minHeight: 44, padding: 6, textAlignVertical: 'top', color: theme.colors.text },
                        kindStyle(b.type),
                      ]}
                    />
                    {b.type === 'list' ? <Text style={[theme.typography.small, { paddingLeft: 6 }]}>• Bullet list</Text> : null}
                    {b.text === '' && textCount > 1 ? (
                      <TouchableOpacity onPress={() => commit(blocksRef.current.filter((x) => x.id !== b.id))} style={{ alignSelf: 'flex-end' }}>
                        <Text style={[theme.typography.small, { color: theme.colors.danger }]}>✕ remove empty box</Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                )}
              </View>
            ))}
            {dropInd ? (
              <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: dropInd.y - 6, height: 3, backgroundColor: theme.colors.accent, zIndex: 30 }}>
                <Text style={{ position: 'absolute', right: 0, top: -18, fontSize: 11, color: theme.colors.accent }}>
                  {dropInd.align === 'full' ? 'Full width' : dropInd.align[0].toUpperCase() + dropInd.align.slice(1)}
                </Text>
              </View>
            ) : null}
          </View>
        </View>
      )}

      {uploading ? <ActivityIndicator style={{ marginTop: 8 }} color={theme.colors.accent} /> : null}
      <Text style={[theme.typography.small, { marginTop: 6 }]}>
        Tap a picture to select it · drag ✥ to move (drop on the left / middle / right side to place it) · drag the corner dot to stretch or shrink · ✕ removes it. Use 👁 Preview to see how the text wraps around it.
      </Text>
      <Text style={[theme.typography.small, { marginTop: 4, textAlign: 'right' }]}>{stripStoryMarkup(value || '').length} characters</Text>
    </View>
  );
}
