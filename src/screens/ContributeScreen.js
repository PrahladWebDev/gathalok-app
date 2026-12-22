import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator, KeyboardAvoidingView, ScrollView, AppState, Alert } from 'react-native';
import { Image } from 'expo-image';
import Icon from '../components/Icon';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Card from '../components/Card';
import Button from '../components/Button';
import Input from '../components/Input';
import IconButton from '../components/IconButton';
import StoryContent from '../components/StoryContent';
import ErrorState from '../components/ErrorState';
import { DetailSkeleton } from '../components/Skeleton';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { haptic } from '../utils/haptics';
import { storyBlocks, blocksToWords, countWords, readingMinutes } from '../utils/storyHtml';
import { loadKept, keep, dropKept } from '../utils/storyDraft';
import { openWriter } from '../editor/session';
import api from '../api/client';
import { CATEGORIES, getCategory } from '../data/categories';
import { COUNTRIES } from '../data/countries';
import { useT, useLanguage } from '../i18n';

const STEPS = ['About', 'Write', 'Details', 'Check'];
const MIN = 100;
const MAX_FILE = 15 * 1024 * 1024;
const PARTS = { title: 'title', shortDescription: 'short description', country: 'country', alternativeNames: 'other names', category: 'category', tags: 'tags', origin: 'where it comes from', significance: 'why it matters', references: 'sources' };
const EMPTY = {
  title: '', alternativeNames: '', country: '', category: '', shortDescription: '',
  storyHtml: '', fullStory: '', origin: '', significance: '', coverImage: null, tags: '', references: '',
};
const list = (txt, sep) => (txt || '').split(sep).map((s) => s.trim()).filter(Boolean);
const same = (a, b) => JSON.stringify({ ...EMPTY, ...a }) === JSON.stringify({ ...EMPTY, ...b });
const stepOf = (name) => (name === 'story' ? 1 : 0);

const formOf = (s) => ({
  title: s.title || '', alternativeNames: (s.alternativeNames || []).join(', '), country: s.country || '', category: s.category || '',
  shortDescription: s.shortDescription || '', storyHtml: s.storyHtml || '', fullStory: s.fullStory || '', origin: s.origin || '', significance: s.significance || '',
  coverImage: s.coverImage?.url ? s.coverImage : null, tags: (s.tags || []).join(', '),
  references: (s.references || []).map((r) => (typeof r === 'string' ? r : [...new Set([r.title, r.url])].filter(Boolean).join(' '))).filter(Boolean).join('\n'),
});

function Problem({ text }) {
  const theme = useTheme();
  return text ? <Text accessibilityLiveRegion="polite" style={[theme.typography.caption, { color: theme.colors.danger, marginTop: 4, marginBottom: 6, fontSize: 13 }]}>{text}</Text> : null;
}

// Used for a new story (no id) and for changing one (id comes from My Contributions).
export default function ContributeScreen({ navigation, route }) {
  const theme = useTheme();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const storyId = route.params?.id || null;
  const isAdmin = user?.role === 'admin';
  const t = useT();
  const { lang: appLang } = useLanguage();
  // The language a new tale is written in. Set once, when the tale is first sent.
  const [taleLang, setTaleLang] = useState(appLang);

  const [step, setStep] = useState(0);
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [coverBusy, setCoverBusy] = useState(false);
  const [saving, setSaving] = useState('');
  const [state, setState] = useState('loading');        // loading | ready | error
  const [found, setFound] = useState(null);             // unsent work from last time
  const [incoming, setIncoming] = useState(null);       // a file waiting for a yes, because the form is not empty
  const [filled, setFilled] = useState(null);
  const [keptAt, setKeptAt] = useState(null);
  const page = useRef(null); const touched = useRef(false); const latest = useRef(form); latest.current = form;

  const load = useCallback(async () => {
    setState('loading');
    let start = EMPTY;
    if (storyId) { try { start = formOf((await api.get(`/stories/id/${storyId}`)).data.data); } catch { setState('error'); return; } }
    setForm(start); touched.current = false;
    const kept = user ? await loadKept(user._id, storyId) : null;
    if (kept?.form && !same(kept.form, start)) setFound(kept);
    setState('ready');
  }, [storyId, user?._id]); // eslint-disable-line
  useEffect(() => { load(); }, [load]);

  const set = useCallback((patch) => {
    touched.current = true; setForm((p) => ({ ...p, ...patch }));
    setErrors((e) => { const n = { ...e }; Object.keys(patch).forEach((k) => delete n[k === 'storyHtml' ? 'story' : k]); return n; });
  }, []);

  /* ─── Keeping unsent work ──────────────────────────────── */
  const keepNow = useCallback(() => { if (touched.current && user && !found) { keep(user._id, storyId, latest.current); setKeptAt(new Date()); } }, [user, storyId, found]);
  useEffect(() => { const t = setTimeout(keepNow, 1200); return () => clearTimeout(t); }, [form, keepNow]);
  const keepRef = useRef(keepNow); keepRef.current = keepNow;
  useEffect(() => { const sub = AppState.addEventListener('change', (s) => { if (s !== 'active') keepRef.current(); }); return () => { sub.remove(); keepRef.current(); }; }, []);

  // Leaving with changes that were not sent: say that they are kept on the
  // phone, and let the writer stay, leave, or throw them away.
  useEffect(() => navigation.addListener('beforeRemove', (e) => {
    if (!touched.current || !user) return;
    e.preventDefault();
    Alert.alert(
      t('Leave this tale?'),
      t('Your changes are not sent yet. They stay on this phone and you can bring them back next time.'),
      [
        { text: t('Stay'), style: 'cancel' },
        { text: t('Discard changes'), style: 'destructive', onPress: () => { touched.current = false; dropKept(user._id, storyId); navigation.dispatch(e.data.action); } },
        { text: t('Keep & leave'), onPress: () => { keepRef.current(); touched.current = false; navigation.dispatch(e.data.action); } },
      ],
    );
  }), [navigation, user, storyId]);

  const blocks = useMemo(() => storyBlocks(form), [form.storyHtml, form.fullStory]); // eslint-disable-line
  const words = useMemo(() => blocksToWords(blocks), [blocks]);
  const firstPicture = blocks.find((b) => b.type === 'img')?.url;

  /* ─── Steps ────────────────────────────────────────────── */
  const check = () => {
    const e = {};
    if (!form.title.trim()) e.title = t('Give your tale a title.'); else if (form.title.trim().length > 150) e.title = t('Keep the title under 150 letters.');
    if (!form.shortDescription.trim()) e.shortDescription = t('Write a short description. It shows on the story card.');
    if (!form.country) e.country = t('Choose the country this tale comes from.');
    if (!form.category) e.category = t('Choose a category.');
    if (words.length < MIN) e.story = words.length ? t('Your story needs {n} more letters.', { n: MIN - words.length }) : t('Write your story first.');
    return e;
  };
  const toTop = () => setTimeout(() => page.current?.scrollTo({ y: 0, animated: true }), 40);
  const show = (e) => { haptic.error(); setErrors(e); const first = Object.keys(e)[0]; setStep(stepOf(first)); toast(e[first], 'error', 3500); toTop(); };
  const goTo = (n) => {
    if (n > step) { const here = Object.fromEntries(Object.entries(check()).filter(([k]) => stepOf(k) < n)); if (Object.keys(here).length) { show(here); return; } }
    haptic.select(); setErrors({}); setStep(n); toTop();
  };

  /* ─── Writing and filling from a file ──────────────────── */
  const write = (file) => openWriter(navigation, {
    html: file ? '' : form.storyHtml, text: file ? '' : form.fullStory, title: file ? t('Your tale') : form.title, file,
    onChange: ({ storyHtml, fullStory }) => { if (storyHtml !== latest.current.storyHtml) set({ storyHtml, fullStory }); },
    onFilled: (m) => {
      set({ ...EMPTY, ...m.form }); setFound(null); setErrors({}); if (m.cover) setCoverBusy(true);
      const has = [...Object.keys(PARTS).filter((k) => m.form[k]).map((k) => PARTS[k]), ...(m.story ? ['story'] : []), ...(m.cover ? ['cover'] : [])];
      const all = [...Object.values(PARTS), 'story', 'cover']; setFilled({ has, missing: all.filter((p) => !has.includes(p)), notes: m.notes || [] });
    },
    onCover: (m) => { setCoverBusy(false); if (m.image) set({ coverImage: m.image }); else setFilled((f) => f && { ...f, notes: [...f.notes, t('The cover could not be uploaded. Add it in step 3.')] }); },
  });
  const chooseFile = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({ type: ['text/html', 'application/xhtml+xml'], copyToCacheDirectory: true });
      if (res.canceled) return; const f = res.assets[0];
      if (!/\.html?$/i.test(f.name) && f.mimeType !== 'text/html') { toast(t('Choose an .html file.'), 'error'); return; }
      if (f.size > MAX_FILE) { toast(t('That file is too big. The limit is 15 MB.'), 'error'); return; }
      const text = await new File(f.uri).text();
      if (form.title.trim() || form.shortDescription.trim() || words) setIncoming({ text, name: f.name }); else write(text);
    } catch { toast(t('That file could not be opened.'), 'error'); }
  };

  /* ─── Cover ────────────────────────────────────────────── */
  const pickCover = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) { toast(t('Allow GathaLok to see your photos, then try again.'), 'error', 4000); return; }
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7 });
    if (res.canceled) return;
    const a = res.assets[0]; setCoverBusy(true);
    try {
      const fd = new FormData(); fd.append('image', { uri: a.uri, name: a.fileName || 'cover.jpg', type: a.mimeType || 'image/jpeg' });
      const { data } = await api.post('/upload/story-image', fd, { headers: { 'Content-Type': 'multipart/form-data' }, timeout: 120000 });
      set({ coverImage: data.data });
    } catch (err) { haptic.error(); toast(err.message || t('The cover did not upload. Try again.'), 'error', 4000); }
    setCoverBusy(false);
  };

  /* ─── Saving ───────────────────────────────────────────── */
  const save = async (status) => {
    if (saving) return;
    if (coverBusy) { toast(t('Wait a moment. The cover is still uploading.'), 'info'); return; }
    if (status === 'draft') { if (!form.title.trim()) { show({ title: t('Give the draft a title, so you can find it later.') }); return; } } else { const e = check(); if (Object.keys(e).length) { show(e); return; } }
    setSaving(status);
    const payload = {
      title: form.title.trim(), country: form.country, category: form.category || undefined, shortDescription: form.shortDescription.trim(),
      storyHtml: form.storyHtml, fullStory: form.fullStory.trim(), origin: form.origin.trim(), significance: form.significance.trim(), coverImage: form.coverImage || { url: '', publicId: '' },
      alternativeNames: list(form.alternativeNames, ','), tags: [...new Set(list(form.tags, ',').map((tg) => tg.replace(/^#/, '').toLowerCase()))],
      references: list(form.references, '\n').map((r) => { const url = r.match(/https?:\/\/\S+/)?.[0] || ''; return { title: url ? r.replace(url, '').replace(/[\s:–-]+$/, '').trim() || url : r, url }; }),
      status: status === 'pending' && isAdmin ? 'approved' : status,
    };
    if (!storyId) payload.originalLanguage = taleLang;
    // A story that was never opened in the new editor is left as it was.
    if (!payload.storyHtml) delete payload.storyHtml;
    try {
      if (storyId) await api.put(`/stories/${storyId}`, payload, { timeout: 60000 }); else await api.post('/stories', payload, { timeout: 60000 });
      touched.current = false; dropKept(user._id, storyId); haptic.success();
      toast(status === 'draft' ? t('Draft saved.') : isAdmin ? t('Published!') : t('Sent for review!'));
      navigation.navigate('Contributions');
    } catch (err) { haptic.error(); toast(err.message || t('Could not save. Try again.'), 'error', 5000); setSaving(''); }
  };

  if (state !== 'ready') {
    return (
      <View style={{ flex: 1, backgroundColor: theme.colors.bg, paddingTop: insets.top + 16, paddingHorizontal: theme.layout.screenPadding, justifyContent: state === 'error' ? 'center' : 'flex-start' }}>
        {state === 'error' ? <ErrorState title={t('This story did not open')} message={t('Check your internet and try again.')} onRetry={load} /> : <DetailSkeleton />}
      </View>
    );
  }

  const category = getCategory(form.category);
  const country = COUNTRIES.find((c) => c.name === form.country);
  const bottom = theme.layout.tabBarInset - 18;
  const chip = (on) => [styles.chip, { borderColor: on ? theme.colors.accent : theme.ink.line, backgroundColor: on ? theme.colors.accent : 'transparent' }];
  const small = [theme.typography.body, { fontSize: 14, lineHeight: 20 }];

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: theme.colors.bg }}>
      <ScrollView ref={page} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: insets.top + 8, paddingHorizontal: theme.layout.screenPadding, paddingBottom: bottom + 40 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginLeft: -12, marginBottom: 14 }}>
          <IconButton name="chevron-back" label={t('Back')} onPress={() => (step ? goTo(step - 1) : navigation.goBack())} />
          <Text style={[theme.typography.h1, { flex: 1, fontSize: 25 }]} accessibilityRole="header" numberOfLines={1}>{storyId ? t('Change your tale') : t('Tell a tale')}</Text>
          {keptAt ? (
            <View accessibilityLabel={t('Draft saved on this phone')} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 4, paddingHorizontal: 9, borderRadius: 999, backgroundColor: theme.colors.accentSoft }}>
              <Icon fa="circle-check" size={11} color={theme.colors.accent} />
              <Text style={[theme.typography.small, { marginLeft: 5, color: theme.colors.accent, fontWeight: '700' }]}>
                {t('Saved')} {keptAt.toLocaleTimeString(appLang === 'hi' ? 'hi-IN' : 'en-IN', { hour: 'numeric', minute: '2-digit' })}
              </Text>
            </View>
          ) : null}
        </View>

        {found ? (
          <Card style={{ marginBottom: 16 }}>
            <Text style={small}>{t('You have work that was not sent')}{found.form.title ? `: “${found.form.title}”` : ''}, {new Date(found.at).toLocaleDateString(appLang === 'hi' ? 'hi-IN' : 'en-IN')}.</Text>
            <View style={{ flexDirection: 'row', marginTop: 12 }}>
              <Button title={t('Bring it back')} size="sm" onPress={() => { setForm({ ...EMPTY, ...found.form }); touched.current = true; setFound(null); }} style={{ marginRight: 10 }} />
              <Button title={t('Discard')} size="sm" variant="outline" onPress={() => { dropKept(user._id, storyId); setFound(null); }} />
            </View>
          </Card>
        ) : null}

        <View style={{ flexDirection: 'row', marginBottom: 18 }}>
          {STEPS.map((s, i) => (
            <TouchableOpacity key={s} onPress={() => goTo(i)} accessibilityRole="button" accessibilityState={{ selected: i === step }} accessibilityLabel={t('Step {n}, {name}', { n: i + 1, name: t(s) })} style={{ flex: 1, alignItems: 'center', paddingVertical: 4 }}>
              <View style={{ width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: i <= step ? theme.colors.accent : theme.ink.line, backgroundColor: i === step ? theme.colors.accent : 'transparent' }}>
                {i < step ? <Icon name="checkmark" size={16} color={theme.colors.accent} /> : <Text style={{ color: i === step ? theme.colors.onAccent : theme.colors.textMuted, fontWeight: '700', fontSize: 13 }}>{i + 1}</Text>}
              </View>
              <Text style={[theme.typography.caption, { marginTop: 5, color: i === step ? theme.colors.text : theme.colors.textMuted }]}>{t(s)}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {step === 0 ? (
          <>
            {!storyId ? (
              <View style={{ borderWidth: 1, borderStyle: 'dashed', borderColor: theme.colors.textFaint, borderRadius: theme.radius.md, padding: 14, marginBottom: 16 }}>
                {incoming ? (
                  <>
                    <Text style={small}>{t('Replace what you have written? Everything in this form will change to what is in “{name}”.', { name: incoming.name })}</Text>
                    <View style={{ flexDirection: 'row', marginTop: 12 }}>
                      <Button title={t('Replace it')} size="sm" onPress={() => { const { text } = incoming; setIncoming(null); write(text); }} style={{ marginRight: 10 }} />
                      <Button title={t('Keep mine')} size="sm" variant="outline" onPress={() => setIncoming(null)} />
                    </View>
                  </>
                ) : (
                  <>
                    <Text style={small}>{filled ? `${t('Filled from your file:')} ${filled.has.map((p) => t(p)).join(', ')}.${filled.missing.length ? ` ${t('Not in the file:')} ${filled.missing.map((p) => t(p)).join(', ')}.` : ''}` : t('Have the whole tale in one .html file? We can fill in every step for you.')}</Text>
                    {filled?.notes.map((n) => <Problem key={n} text={t(n)} />)}
                    <Button title={filled ? t('Use another file') : t('Fill from file')} icon="document-text-outline" size="sm" variant="outline" onPress={chooseFile} style={{ marginTop: 12, alignSelf: 'flex-start' }} />
                  </>
                )}
              </View>
            ) : null}
            <Card style={{ marginBottom: 16 }}>
              <Input label={t('Title')} value={form.title} onChangeText={(title) => set({ title })} maxLength={160} placeholder={t('The lady of Bhangarh fort')} error={errors.title} />
              <Input label={t('Short description')} value={form.shortDescription} onChangeText={(shortDescription) => set({ shortDescription })} maxLength={400} multiline placeholder={t('One or two lines that make people want to read it')} error={errors.shortDescription} helperText={`${form.shortDescription.length}/400`} />
              <Input label={`${t('Other names')} (${t('optional')})`} value={form.alternativeNames} onChangeText={(alternativeNames) => set({ alternativeNames })} placeholder={t('Separate them with commas')} />

              {!storyId ? (
                <>
                  <Text style={[theme.typography.label, { marginBottom: 8 }]}>{t('Language of this tale')}</Text>
                  <View style={{ flexDirection: 'row', marginBottom: 6 }} accessibilityRole="radiogroup">
                    {[['en', 'English'], ['hi', 'हिन्दी']].map(([v, name]) => (
                      <TouchableOpacity key={v} onPress={() => setTaleLang(v)} accessibilityRole="radio" accessibilityState={{ selected: taleLang === v }} style={chip(taleLang === v)}>
                        <Text style={{ color: taleLang === v ? theme.colors.onAccent : theme.colors.text, fontSize: 14 }}>{name}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                  <Text style={[theme.typography.caption, { marginBottom: 14, lineHeight: 17 }]}>{t('Write the tale in this language. A translation can be added later from your profile.')}</Text>
                </>
              ) : null}

              <Text style={[theme.typography.label, { marginBottom: 8 }]}>{t('Country')}</Text>
              <Problem text={errors.country} />
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: 14 }} accessibilityRole="radiogroup">
                {COUNTRIES.map((c) => (
                  <TouchableOpacity key={c.code} onPress={() => set({ country: c.name })} accessibilityRole="radio" accessibilityState={{ selected: form.country === c.name }} style={chip(form.country === c.name)}>
                    <Text style={{ color: form.country === c.name ? theme.colors.onAccent : theme.colors.text, fontSize: 14 }}>{c.emoji} {t(c.name)}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={[theme.typography.label, { marginBottom: 8 }]}>{t('Category')}</Text>
              <Problem text={errors.category} />
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' }} accessibilityRole="radiogroup">
                {CATEGORIES.map((c) => {
                  const on = form.category === c.slug;
                  return (
                    <TouchableOpacity key={c.slug} onPress={() => set({ category: c.slug })} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={t(c.name)}
                      style={{ width: '48.5%', flexDirection: 'row', alignItems: 'center', minHeight: 52, paddingHorizontal: 10, paddingVertical: 8, marginBottom: 8, borderWidth: on ? 2 : 1, borderRadius: theme.radius.sm, borderColor: on ? theme.colors.accent : theme.ink.line, backgroundColor: on ? theme.colors.accentSoft : 'transparent' }}>
                      <Text style={{ fontSize: 18, marginRight: 8 }}>{c.icon}</Text>
                      <Text style={{ flex: 1, color: theme.colors.text, fontSize: 13, lineHeight: 17 }} numberOfLines={2}>{t(c.name)}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </Card>
          </>
        ) : null}

        {step === 1 ? (
          <Card style={{ marginBottom: 16 }}>
            <Problem text={errors.story} />
            {blocks.length ? (
              <>
                <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 14 }}>
                  <Text style={[theme.typography.caption, { flex: 1 }]}>{countWords(words).toLocaleString()} words</Text>
                  <Button title={t('Open the editor')} icon="create-outline" size="sm" onPress={() => write()} />
                </View>
                <StoryContent blocks={blocks} scale={0.95} />
                <Button title={t('Open the editor')} icon="create-outline" variant="outline" onPress={() => write()} style={{ marginTop: 22 }} />
              </>
            ) : (
              <View style={{ alignItems: 'center', paddingVertical: 26 }}>
                <Icon name="book-outline" size={44} color={theme.colors.accent} />
                <Text style={[theme.typography.h3, { marginTop: 12 }]}>{t('Write your tale')}</Text>
                <Text style={[theme.typography.bodyMuted, { textAlign: 'center', marginTop: 6, marginBottom: 18, lineHeight: 21 }]}>{t('Type it or paste it. Add headings, colours and lists, and put pictures between any two paragraphs.')}</Text>
                <Button title={t('Open the editor')} icon="create-outline" onPress={() => write()} />
              </View>
            )}
          </Card>
        ) : null}

        {step === 2 ? (
          <Card style={{ marginBottom: 16 }}>
            <Text style={[theme.typography.label, { marginBottom: 8 }]}>{t('Cover picture')}</Text>
            {form.coverImage?.url ? (
              <View style={{ marginBottom: 18 }}>
                <Image source={{ uri: form.coverImage.url }} style={{ width: '100%', aspectRatio: 16 / 9, borderRadius: theme.radius.md }} contentFit="cover" />
                <View style={{ flexDirection: 'row', marginTop: 10 }}>
                  <Button title={t('Change')} variant="outline" size="sm" onPress={pickCover} loading={coverBusy} style={{ marginRight: 10 }} />
                  <Button title={t('Remove')} variant="outline" size="sm" onPress={() => set({ coverImage: null })} />
                </View>
              </View>
            ) : (
              <View style={{ marginBottom: 18 }}>
                <TouchableOpacity onPress={pickCover} disabled={coverBusy} accessibilityRole="button" accessibilityLabel={t('Choose a cover picture')} style={[styles.drop, { borderColor: theme.colors.textFaint, borderRadius: theme.radius.md }]}>
                  {coverBusy ? <ActivityIndicator color={theme.colors.accent} /> : <Icon name="image-outline" size={32} color={theme.colors.accent} />}
                  <Text style={[theme.typography.body, { marginTop: 8 }]}>{coverBusy ? t('Uploading your cover') : t('Choose a cover')}</Text>
                  <Text style={[theme.typography.caption, { marginTop: 2 }]}>{t('A wide picture looks best.')}</Text>
                </TouchableOpacity>
                {firstPicture && !coverBusy ? <Button title={t('Use the first picture of the story')} variant="ghost" size="sm" onPress={() => set({ coverImage: { url: firstPicture, publicId: '' } })} style={{ marginTop: 10 }} /> : null}
              </View>
            )}
            <Input label={`${t('Tags')} (${t('optional')})`} value={form.tags} onChangeText={(tags) => set({ tags })} autoCapitalize="none" placeholder={t('ghost, fort, rajasthan')} />
            <Input label={`${t('Where it comes from')} (${t('optional')})`} value={form.origin} onChangeText={(origin) => set({ origin })} multiline placeholder={t('When and where was it first told?')} />
            <Input label={`${t('Why it matters')} (${t('optional')})`} value={form.significance} onChangeText={(significance) => set({ significance })} multiline placeholder={t('What does this tale mean to the people who tell it?')} />
            <Input label={`${t('Sources')} (${t('optional')})`} value={form.references} onChangeText={(references) => set({ references })} multiline placeholder={t('Books, articles or links. One on each line.')} />
          </Card>
        ) : null}

        {step === 3 ? (
          <>
            <Text style={[theme.typography.bodyMuted, { marginBottom: 10 }]}>{t('This is how readers will see it.')}</Text>
            <Card style={{ padding: 0, overflow: 'hidden', marginBottom: 16 }}>
              {form.coverImage?.url ? <Image source={{ uri: form.coverImage.url }} style={{ width: '100%', aspectRatio: 16 / 9 }} contentFit="cover" /> : null}
              <View style={{ padding: 16 }}>
                <Text style={[theme.typography.caption, { lineHeight: 18 }]}>{[country && `${country.emoji} ${t(country.name)}`, category && t(category.name), t('{n} min read', { n: readingMinutes(words) })].filter(Boolean).join(', ')}</Text>
                <Text style={[theme.typography.h1, { marginTop: 8 }]}>{form.title}</Text>
                <Text style={[theme.typography.bodyMuted, { marginTop: 8, marginBottom: 20, fontSize: 15, lineHeight: 22 }]}>{form.shortDescription}</Text>
                <StoryContent blocks={blocks} />
              </View>
            </Card>
            {!isAdmin ? <Text style={[theme.typography.caption, { marginBottom: 14, lineHeight: 18 }]}>{t('We read every new story before it goes live. You will get a message when it is approved or needs a change.')}</Text> : null}
          </>
        ) : null}

        <View style={{ flexDirection: 'row' }}>
          <Button title={t('Save draft')} variant="outline" onPress={() => save('draft')} loading={saving === 'draft'} disabled={!!saving} style={{ flex: 1, marginRight: 10 }} />
          {step < 3 ? <Button title={t('Next')} onPress={() => goTo(step + 1)} style={{ flex: 1 }} />
            : <Button title={isAdmin ? t('Publish') : t('Send for review')} onPress={() => save('pending')} loading={saving === 'pending'} disabled={!!saving} style={{ flex: 1.3 }} />}
        </View>
        {keptAt ? <Text style={[theme.typography.caption, { textAlign: 'center', marginTop: 12 }]}>Kept on this phone at {keptAt.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</Text> : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  chip: { paddingHorizontal: 12, minHeight: 38, justifyContent: 'center', borderRadius: 20, borderWidth: 1, marginRight: 8, marginBottom: 8 },
  drop: { borderWidth: 1, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center', paddingVertical: 28 },
});
