import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, KeyboardAvoidingView, ActivityIndicator, Alert, Keyboard } from 'react-native';
import { WebView } from 'react-native-webview';
import * as ImagePicker from 'expo-image-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Button from '../components/Button';
import IconButton from '../components/IconButton';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { haptic } from '../utils/haptics';
import { getBaseURL } from '../api/client';
import { getToken } from '../utils/secureToken';
import { writerSession, closeWriter } from '../editor/session';
import { useT } from '../i18n';

// The writing screen: the website's own editor, full screen, in a web view.
// It carries its page with it (src/editor/editorHtml.js), so it opens without a
// download. Only pictures need the internet, because they are uploaded at once.
const SITE = 'https://gathalok.prahladsingh.in';     // the server accepts uploads from this address
// The editor page is ~700 KB of text. It is required only when this screen
// first opens, so it costs nothing at app start-up.
let SOURCE = null;
const editorSource = () => {
  if (!SOURCE) SOURCE = { html: require('../editor/editorHtml').default, baseUrl: SITE };
  return SOURCE;
};

// The editor's colour names, filled with the colours of the chosen app theme.
const colours = (t) => ({
  mode: t.mode,
  vars: {
    '--paper': t.colors.bg, '--ink': t.colors.bg, '--ink-2': t.colors.surface, '--ink-3': t.colors.surface, '--surface': t.colors.surfaceAlt, '--surface-2': t.colors.surfaceAlt,
    '--border': t.ink.line, '--border-2': t.ink.line, '--ash': t.colors.text, '--ash-2': t.colors.textMuted, '--muted': t.colors.textMuted,
    '--read': t.ink.read, '--heading': t.ink.heading, '--quote': t.ink.quote, '--gold': t.colors.accent, '--gold-light': t.colors.accent, '--gold-pale': t.colors.accent,
    '--gold-fill': t.colors.accent, '--gold-fill-2': t.colors.accent, '--gold-fill-3': t.colors.accent, '--on-gold': t.colors.onAccent, '--danger': t.colors.danger,
    '--hover': t.colors.accentSoft,
  },
});

export default function StoryWriterScreen({ navigation }) {
  const theme = useTheme();
  const t = useT();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const session = useRef(writerSession()).current;
  const web = useRef(null);
  const latest = useRef({ html: session?.html || '', text: session?.text || '' });
  const leaving = useRef(false); const askedToLeave = useRef(null);
  const [open, setOpen] = useState(false);
  const [words, setWords] = useState(null);
  const [busy, setBusy] = useState({ uploading: 0, failed: 0 });
  const [notes, setNotes] = useState([]);
  const [version, setVersion] = useState(0);         // starts the web view again if the phone closed it
  const look = useMemo(() => colours(theme), [theme]);

  const tell = useCallback((m) => web.current?.injectJavaScript(`window.GathaLok&&window.GathaLok(${JSON.stringify(JSON.stringify(m)).replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029')});true;`), []);

  useEffect(() => { if (!session) navigation.goBack(); return () => closeWriter(session); }, []); // eslint-disable-line

  const start = async () => {
    const [base, token] = await Promise.all([getBaseURL(), getToken()]);
    tell({ type: 'start', base, token, theme: look, ...latest.current });
    if (session?.file) { tell({ type: 'file', text: session.file }); session.file = null; }
  };

  /* ─── Pictures from the gallery ────────────────────────── */
  const pick = async (many) => {
    Keyboard.dismiss();
    let assets = [];
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) toast('Allow GathaLok to see your photos, then try again.', 'error', 4000);
      else {
        const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7, base64: true, allowsMultipleSelection: many, selectionLimit: many ? 10 : 1 });
        if (!res.canceled) assets = res.assets.filter((a) => a.base64);
      }
    } catch { toast('The gallery could not be opened. Try again.', 'error'); }
    if (!assets.length) { tell({ type: 'picture', last: true }); return; }
    assets.forEach((a, i) => tell({ type: 'picture', data: a.base64, name: a.fileName || `picture-${i + 1}.jpg`, last: i === assets.length - 1 }));
  };

  /* ─── Leaving ──────────────────────────────────────────── */
  const goBack = useCallback(() => { clearTimeout(askedToLeave.current); if (leaving.current) return; leaving.current = true; navigation.goBack(); }, [navigation]);
  const finish = useCallback(() => {
    const go = () => { tell({ type: 'finish' }); askedToLeave.current = setTimeout(goBack, 1500); };      // the last words are handed over first
    if (busy.uploading) {
      Alert.alert(t('A picture is still uploading'), t('If you leave now, that picture will not be in your story.'), [{ text: t('Wait'), style: 'cancel' }, { text: t('Leave anyway'), style: 'destructive', onPress: go }]);
    } else if (busy.failed) {
      Alert.alert(busy.failed === 1 ? t('A picture did not upload') : t('{n} pictures did not upload', { n: busy.failed }), t('Press "Try again" on it, or remove it. If you leave now, it will not be in your story.'), [{ text: t('Stay'), style: 'cancel' }, { text: t('Leave anyway'), style: 'destructive', onPress: go }]);
    } else go();
  }, [busy, tell, goBack, t]);

  // the phone's own back button does the same as "Done"
  const finishRef = useRef(finish); finishRef.current = finish;
  useEffect(() => navigation.addListener('beforeRemove', (e) => { if (leaving.current || !session) return; e.preventDefault(); finishRef.current(); }), [navigation, session]);

  const onMessage = (e) => {
    let m; try { m = JSON.parse(e.nativeEvent.data); } catch { return; }
    if (m.type === 'ready') start();
    else if (m.type === 'open') setOpen(true);
    else if (m.type === 'change' || m.type === 'finish') {
      latest.current = { html: m.html, text: m.text }; setWords(m.words); setBusy((b) => ({ ...b, failed: m.failed }));
      session?.onChange?.({ storyHtml: m.html, fullStory: m.text, letters: m.letters });
      if (m.type === 'finish') goBack();
    } else if (m.type === 'busy') setBusy({ uploading: m.uploading, failed: m.failed });
    else if (m.type === 'pick') pick(m.many);
    else if (m.type === 'toast') toast(m.message, m.tone, 4500);
    else if (m.type === 'filled') {
      if (m.error) { haptic.error(); toast(m.error, 'error', 4000); return; }
      haptic.success(); setNotes(m.notes || []); session?.onFilled?.(m); toast('Your tale is here. Check it, then press Done.', 'success', 4000);
    } else if (m.type === 'cover') { session?.onCover?.(m); if (m.error) setNotes((n) => [...n, `${t('The cover could not be uploaded.')} ${m.error}`]); }
  };
  const restart = () => { setOpen(false); setVersion((v) => v + 1); };

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: theme.colors.bg }}>
      <View style={{ paddingTop: insets.top + 6, paddingBottom: 8, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center', backgroundColor: theme.colors.surface, borderBottomWidth: 1, borderBottomColor: theme.ink.line }}>
        <IconButton name="chevron-back" label={t('Back to the form')} onPress={finish} />
        <View style={{ flex: 1, paddingHorizontal: 4 }}>
          <Text style={theme.typography.h4} numberOfLines={1}>{session?.title || t('Your tale')}</Text>
          <Text style={[theme.typography.caption, busy.failed && !busy.uploading ? { color: theme.colors.danger } : null]} accessibilityLiveRegion="polite" numberOfLines={1}>
            {busy.uploading ? t(busy.uploading === 1 ? 'Uploading {n} picture' : 'Uploading {n} pictures', { n: busy.uploading }) : busy.failed ? t('A picture did not upload') : words === null ? ' ' : t(words === 1 ? '{n} word' : '{n} words', { n: words.toLocaleString() })}
          </Text>
        </View>
        <IconButton name={theme.mode === 'dark' ? 'sunny-outline' : 'moon-outline'} label={theme.mode === 'dark' ? t('Light theme') : t('Dark theme')} onPress={theme.toggleMode} />
        <Button title={t('Done')} size="sm" onPress={finish} style={{ marginLeft: 4, marginRight: 4 }} />
      </View>
      {notes.length ? (
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', padding: 12, backgroundColor: theme.colors.dangerSoft }}>
          <View style={{ flex: 1 }}>{notes.map((n) => <Text key={n} style={[theme.typography.body, { fontSize: 14, lineHeight: 20 }]}>{n}</Text>)}</View>
          <IconButton name="close" size={18} label={t('Hide this message')} onPress={() => setNotes([])} />
        </View>
      ) : null}
      <View style={{ flex: 1, paddingBottom: insets.bottom, backgroundColor: theme.colors.surface }}>
        {session ? (
          <WebView
            key={version}
            ref={web}
            source={editorSource()}
            originWhitelist={['*']}
            onMessage={onMessage}
            // Links in a story must not open inside the editor.
            onShouldStartLoadWithRequest={(r) => r.isTopFrame === false || r.url === 'about:blank' || r.url.replace(/\/$/, '') === SITE}
            setSupportMultipleWindows={false}
            onRenderProcessGone={restart}
            onContentProcessDidTerminate={restart}
            keyboardDisplayRequiresUserAction={false}
            hideKeyboardAccessoryView
            automaticallyAdjustContentInsets={false}
            contentInsetAdjustmentBehavior="never"
            bounces={false}
            overScrollMode="never"
            textZoom={100}
            style={{ flex: 1, backgroundColor: theme.colors.bg, opacity: open ? 1 : 0.01 }}
          />
        ) : null}
        {!open ? <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.bg }}><ActivityIndicator color={theme.colors.accent} /></View> : null}
      </View>
      <ThemeWatch look={look} open={open} tell={tell} />
    </KeyboardAvoidingView>
  );
}

// Sends the new colours to the editor when the theme changes while writing.
function ThemeWatch({ look, open, tell }) {
  const first = useRef(true);
  useEffect(() => { if (first.current) { first.current = false; return; } if (open) tell({ type: 'theme', theme: look }); }, [look]); // eslint-disable-line
  return null;
}
