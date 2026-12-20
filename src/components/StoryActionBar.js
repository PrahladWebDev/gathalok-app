import React, { useEffect, useRef } from 'react';
import { View, Text, TouchableOpacity, Animated } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from './Icon';
import { useTheme } from '../context/ThemeContext';
import { useT } from '../i18n';
import { haptic } from '../utils/haptics';

// The bar that floats at the bottom of a tale: like, comments, bookmark,
// save for offline and share — always one thumb away while reading.
function Action({ fa, solid = true, label, count, active, onPress, theme, busy }) {
  const pop = useRef(new Animated.Value(1)).current;
  const press = () => {
    haptic.light?.();
    Animated.sequence([
      Animated.timing(pop, { toValue: 1.25, duration: 90, useNativeDriver: true }),
      Animated.spring(pop, { toValue: 1, friction: 4, useNativeDriver: true }),
    ]).start();
    onPress && onPress();
  };
  const color = active ? theme.colors.accent : theme.colors.text;
  return (
    <TouchableOpacity
      onPress={press}
      disabled={busy}
      accessibilityRole="button"
      accessibilityLabel={count !== undefined ? `${label}, ${count}` : label}
      accessibilityState={{ selected: !!active, busy: !!busy }}
      activeOpacity={0.7}
      style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 8, opacity: busy ? 0.5 : 1 }}
    >
      <Animated.View style={{ transform: [{ scale: pop }] }}>
        <Icon fa={fa} solid={solid} size={20} color={color} />
      </Animated.View>
      <Text style={[theme.typography.small, { marginTop: 3, color, fontSize: 11 }]} numberOfLines={1}>
        {count !== undefined ? count : label}
      </Text>
    </TouchableOpacity>
  );
}

export default function StoryActionBar({
  liked, likesCount, onLike,
  commentsCount, onComments,
  bookmarked, onBookmark,
  saved, saving, onSave,
  onShare, visible = true,
}) {
  const theme = useTheme();
  const t = useT();
  const insets = useSafeAreaInsets();
  const slide = useRef(new Animated.Value(0)).current;
  const elevated = theme.uiStyle === 'elevated';

  useEffect(() => {
    Animated.timing(slide, { toValue: visible ? 0 : 120, duration: 220, useNativeDriver: true }).start();
  }, [visible, slide]);

  return (
    <Animated.View
      pointerEvents={visible ? 'box-none' : 'none'}
      style={{ position: 'absolute', left: 14, right: 14, bottom: insets.bottom + 10, transform: [{ translateY: slide }] }}
    >
      <View style={{
        flexDirection: 'row',
        backgroundColor: theme.colors.surface,
        borderRadius: theme.radius.pill,
        borderWidth: elevated ? 1 : theme.border.width,
        borderColor: elevated ? theme.colors.border : theme.colors.text,
        paddingHorizontal: 6,
        ...theme.shadow.card,
      }}>
        <Action fa="heart" solid={liked} label={t('Like')} count={likesCount} active={liked} onPress={onLike} theme={theme} />
        <Action fa="comment" solid={false} label={t('Comments')} count={commentsCount} onPress={onComments} theme={theme} />
        <Action fa="bookmark" solid={bookmarked} label={bookmarked ? t('Saved') : t('Bookmark')} active={bookmarked} onPress={onBookmark} theme={theme} />
        <Action fa={saved ? 'circle-check' : 'cloud-arrow-down'} label={saved ? t('Offline') : t('Download')} active={saved} busy={saving} onPress={onSave} theme={theme} />
        <Action fa="share-nodes" label={t('Share')} onPress={onShare} theme={theme} />
      </View>
    </Animated.View>
  );
}
