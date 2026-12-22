import React, { useEffect, useRef } from 'react';
import { Modal, View, Text, Animated, PanResponder, TouchableOpacity, useWindowDimensions, StatusBar } from 'react-native';
import Icon from './Icon';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useT } from '../i18n';

// A picture over the whole screen. Pinch to make it bigger, drag to move it,
// tap twice to jump in and out, and tap once or go back to close it.
const MAX = 4;
const far = (t) => Math.hypot(t[0].pageX - t[1].pageX, t[0].pageY - t[1].pageY);

export default function PictureZoom({ picture, onClose }) {
  const t = useT();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const scale = useRef(new Animated.Value(1)).current;
  const x = useRef(new Animated.Value(0)).current;
  const y = useRef(new Animated.Value(0)).current;
  const now = useRef({ s: 1, x: 0, y: 0 });
  const start = useRef({}); const tap = useRef({ at: 0, timer: null });
  const live = useRef({}); live.current = { width, height, onClose };

  const put = (s, nx, ny, smooth) => {
    const { width: w, height: h } = live.current; const k = Math.min(MAX, Math.max(1, s));
    const mx = ((k - 1) * w) / 2; const my = ((k - 1) * h) / 2;
    const next = { s: k, x: Math.min(mx, Math.max(-mx, nx)), y: Math.min(my, Math.max(-my, ny)) }; now.current = next;
    if (smooth) Animated.parallel([[scale, next.s], [x, next.x], [y, next.y]].map(([v, to]) => Animated.timing(v, { toValue: to, duration: 180, useNativeDriver: false }))).start();
    else { scale.setValue(next.s); x.setValue(next.x); y.setValue(next.y); }
  };
  useEffect(() => { put(1, 0, 0); return () => clearTimeout(tap.current.timer); }, [picture]); // eslint-disable-line

  const hands = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => { start.current = { ...now.current, gap: 0, moved: false, dx: 0, dy: 0 }; },
    onPanResponderMove: (e, g) => {
      const t = e.nativeEvent.touches; const s = start.current;
      if (t.length >= 2) {
        if (!s.gap) { start.current = { ...now.current, gap: far(t), moved: true, dx: g.dx, dy: g.dy }; return; }
        put((s.s * far(t)) / s.gap, s.x + g.dx - s.dx, s.y + g.dy - s.dy); return;
      }
      if (s.gap) { start.current = { ...now.current, gap: 0, moved: true, dx: g.dx, dy: g.dy }; return; }   // one finger was lifted
      if (Math.hypot(g.dx, g.dy) > 8) s.moved = true;
      if (s.moved && now.current.s > 1) put(now.current.s, s.x + g.dx - s.dx, s.y + g.dy - s.dy);
    },
    onPanResponderRelease: () => {
      if (start.current.moved) return;
      clearTimeout(tap.current.timer); const twice = Date.now() - tap.current.at < 280; tap.current.at = twice ? 0 : Date.now();
      if (twice) put(now.current.s > 1 ? 1 : 2.4, 0, 0, true);
      else if (now.current.s === 1) tap.current.timer = setTimeout(() => live.current.onClose(), 290);
    },
  })).current;

  return (
    <Modal visible={!!picture} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <StatusBar barStyle="light-content" />
      <View style={{ flex: 1, backgroundColor: 'rgba(6,4,14,0.96)' }}>
        {picture ? (
          <View {...hands.panHandlers} style={{ flex: 1, justifyContent: 'center' }} accessible accessibilityRole="image" accessibilityLabel={picture.caption || t('Picture')}>
            <Animated.Image source={{ uri: picture.url }} resizeMode="contain" style={{ width, height: height * 0.8, transform: [{ translateX: x }, { translateY: y }, { scale }] }} />
          </View>
        ) : null}
        {picture?.caption ? <Text style={{ position: 'absolute', left: 24, right: 24, bottom: insets.bottom + 20, textAlign: 'center', color: '#E6E0D0', fontSize: 14, lineHeight: 20 }}>{picture.caption}</Text> : null}
        <TouchableOpacity onPress={onClose} accessibilityRole="button" accessibilityLabel={t('Close')} style={{ position: 'absolute', top: insets.top + 10, right: 14, width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.16)' }}>
          <Icon name="close" size={24} color="#fff" />
        </TouchableOpacity>
      </View>
    </Modal>
  );
}
