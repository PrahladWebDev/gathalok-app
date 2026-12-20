import React, { useMemo, useRef, useState } from 'react';
import { Modal, View, Text, TouchableOpacity, Pressable, ScrollView, StyleSheet, ActivityIndicator, Share } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { captureRef } from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import * as Clipboard from 'expo-clipboard';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from './Icon';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { useT } from '../i18n';
import { haptic } from '../utils/haptics';

// "Share" for a tale: send the link, copy it, or make a picture card with a
// line from the tale — sized for Instagram stories and WhatsApp status.
//
//   <ShareCardSheet visible story={story} url={url} lines={['…', '…']} onClose={…} />
const STYLES = [
  { id: 'night', colors: ['#0B1E2D', '#1B3A4B', '#3A2A12'], ink: '#F5E6C4', gold: '#E2B84A' },
  { id: 'paper', colors: ['#F6ECD6', '#EBD9B4', '#D9BE8A'], ink: '#2A1A08', gold: '#8B1A1A' },
  { id: 'dusk', colors: ['#2B1036', '#6A2C4F', '#D9784A'], ink: '#FFF1E0', gold: '#FFD27A' },
];

const shorten = (s, max = 220) => {
  const t = String(s || '').replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  return `${cut.slice(0, cut.lastIndexOf(' ') > 80 ? cut.lastIndexOf(' ') : max)}…`;
};

export default function ShareCardSheet({ visible, story, url, lines = [], onClose }) {
  const theme = useTheme();
  const toast = useToast();
  const t = useT();
  const insets = useSafeAreaInsets();
  const card = useRef(null);
  const [styleIdx, setStyleIdx] = useState(0);
  const [lineIdx, setLineIdx] = useState(0);
  const [busy, setBusy] = useState(false);

  // Short, quotable lines from the tale (plus its description).
  const quotes = useMemo(() => {
    const pool = [story?.shortDescription, ...lines]
      .map((l) => shorten(l))
      .filter((l) => l && l.length > 40);
    return pool.length ? pool.slice(0, 8) : [shorten(story?.title)];
  }, [story, lines]);
  const quote = quotes[lineIdx % quotes.length];
  const look = STYLES[styleIdx];

  if (!story) return null;

  const shareLink = () => {
    onClose();
    Share.share({ message: `${story.title} — GathaLok\n\n${story.shortDescription || ''}\n\n${url}`, url }).catch(() => {});
  };

  const copyLink = async () => {
    await Clipboard.setStringAsync(url).catch(() => {});
    haptic.success();
    toast(t('Link copied'));
  };

  const shareImage = async () => {
    setBusy(true);
    try {
      const uri = await captureRef(card, { format: 'png', quality: 1, result: 'tmpfile' });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: story.title, UTI: 'public.png' });
      } else {
        await Share.share({ url: uri, message: `${story.title} — ${url}` });
      }
      haptic.success();
    } catch (err) {
      toast(t('Could not make the picture.'), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={t('Close')}>
          <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.55)' }} />
        </Pressable>
        <View style={{
          backgroundColor: theme.colors.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24,
          paddingTop: 10, paddingBottom: insets.bottom + 14, maxHeight: '92%',
        }}>
          <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: theme.colors.textFaint, marginBottom: 12 }} />
          <ScrollView contentContainerStyle={{ paddingHorizontal: 20 }} showsVerticalScrollIndicator={false}>
            <Text style={theme.typography.h2}>{t('Share this tale')}</Text>

            {/* The picture that gets shared */}
            <View ref={card} collapsable={false} style={{ marginTop: 14, borderRadius: 18, overflow: 'hidden', aspectRatio: 4 / 5 }}>
              <LinearGradient colors={look.colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flex: 1, padding: 22, justifyContent: 'space-between' }}>
                {story.coverImage?.url ? (
                  <Image source={{ uri: story.coverImage.url }} style={[StyleSheet.absoluteFill, { opacity: 0.18 }]} contentFit="cover" />
                ) : null}
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Icon fa="feather-pointed" size={16} color={look.gold} />
                  <Text style={{ color: look.gold, marginLeft: 8, fontSize: 13, letterSpacing: 3, fontWeight: '700' }}>GATHALOK</Text>
                </View>
                <View>
                  <Icon fa="quote-left" size={30} color={look.gold} style={{ marginBottom: 10 }} />
                  <Text style={{ color: look.ink, fontSize: quote.length > 150 ? 18 : 22, lineHeight: quote.length > 150 ? 27 : 32, fontFamily: theme.typography.body.fontFamily }}>
                    {quote}
                  </Text>
                </View>
                <View>
                  <View style={{ width: 44, height: 3, backgroundColor: look.gold, borderRadius: 2, marginBottom: 10 }} />
                  <Text style={{ color: look.ink, fontSize: 19, fontWeight: '700', fontFamily: theme.typography.h3.fontFamily }} numberOfLines={2}>{story.title}</Text>
                  <Text style={{ color: look.ink, opacity: 0.75, fontSize: 13, marginTop: 4 }} numberOfLines={1}>
                    {[story.country, story.contributor?.name && `by ${story.contributor.name}`].filter(Boolean).join(' · ')}
                  </Text>
                </View>
              </LinearGradient>
            </View>

            {/* Card style + which line */}
            <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 14 }}>
              {STYLES.map((s, i) => (
                <TouchableOpacity key={s.id} onPress={() => { haptic.select(); setStyleIdx(i); }} accessibilityRole="radio" accessibilityState={{ selected: i === styleIdx }} accessibilityLabel={`Card style ${i + 1}`}
                  style={{ width: 34, height: 34, borderRadius: 17, overflow: 'hidden', marginRight: 10, borderWidth: i === styleIdx ? 3 : 1, borderColor: i === styleIdx ? theme.colors.accent : theme.colors.border }}>
                  <LinearGradient colors={s.colors} style={{ flex: 1 }} />
                </TouchableOpacity>
              ))}
              <View style={{ flex: 1 }} />
              {quotes.length > 1 ? (
                <TouchableOpacity onPress={() => { haptic.select(); setLineIdx((n) => n + 1); }} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', padding: 8 }}>
                  <Icon fa="shuffle" size={16} color={theme.colors.accent} />
                  <Text style={[theme.typography.small, { marginLeft: 6, color: theme.colors.accent }]}>{t('Another line')}</Text>
                </TouchableOpacity>
              ) : null}
            </View>

            <TouchableOpacity onPress={shareImage} disabled={busy} accessibilityRole="button"
              style={{ marginTop: 16, backgroundColor: theme.colors.accent, borderRadius: 999, minHeight: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
              {busy ? <ActivityIndicator color={theme.colors.onAccent} /> : (
                <>
                  <Icon fa="image" size={18} color={theme.colors.onAccent} />
                  <Text style={[theme.typography.button, { color: theme.colors.onAccent, marginLeft: 10 }]}>{t('Share as picture')}</Text>
                </>
              )}
            </TouchableOpacity>

            <View style={{ flexDirection: 'row', marginTop: 10 }}>
              <TouchableOpacity onPress={shareLink} accessibilityRole="button" style={[styles.secondary, { borderColor: theme.colors.border, marginRight: 10 }]}>
                <Icon fa="share-nodes" size={16} color={theme.colors.text} />
                <Text style={[theme.typography.body, { marginLeft: 8, fontWeight: '600' }]}>{t('Send link')}</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={copyLink} accessibilityRole="button" style={[styles.secondary, { borderColor: theme.colors.border }]}>
                <Icon fa="link" size={16} color={theme.colors.text} />
                <Text style={[theme.typography.body, { marginLeft: 8, fontWeight: '600' }]}>{t('Copy link')}</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  secondary: { flex: 1, minHeight: 46, borderRadius: 999, borderWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
});
