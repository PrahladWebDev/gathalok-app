import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, Platform } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import * as Speech from 'expo-speech';
import Icon from './Icon';
import ActionSheet from './ActionSheet';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import { useT } from '../i18n';
import { haptic } from '../utils/haptics';

// "Listen to this tale" player for StoryDetail, built on expo-speech
// (the phone's own text-to-speech engine: free, offline, no API key).
//
//   <ListenBar title={story.title} parts={[story.fullStory, story.origin]} />
//
// - Text is split into paragraph-sized chunks and spoken one after another
//   (Android limits a single utterance to ~4000 chars).
// - Keeps reading with the screen locked or in another app (iOS needs the
//   audio background mode in app.json; Android's speech engine does it itself).
//   It stops when you leave the tale.
// - Voice picker, speed, sleep timer, and the sentence being read is shown
//   with the current word highlighted.
// - Logged-in users only: guests see a locked bar that opens the Login screen.
const SPEEDS = [0.85, 1, 1.25, 1.5];
const SLEEP = [0, 5, 10, 15, 30];           // minutes; 0 = off
const MAX_CHARS = Math.min(Speech.maxSpeechInputLength || 3000, 3000);

function buildChunks(text, max) {
  const paragraphs = text
    .split(/\n\s*\n+/)
    .map((p) => p.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  const chunks = [];
  paragraphs.forEach((p) => {
    if (p.length <= max) { chunks.push(p); return; }
    const sentences = p.match(/[^.!?।]+[.!?।]*\s*/g) || [p];
    let cur = '';
    sentences.forEach((s) => {
      if ((cur + s).length > max) {
        if (cur.trim()) chunks.push(cur.trim());
        cur = '';
        while (s.length > max) { chunks.push(s.slice(0, max)); s = s.slice(max); }
      }
      cur += s;
    });
    if (cur.trim()) chunks.push(cur.trim());
  });
  return chunks;
}

// iOS: let speech continue when the phone is locked or the app is in the back.
let audioModeSet = false;
async function allowBackgroundSpeech() {
  if (audioModeSet || Platform.OS !== 'ios') return;
  audioModeSet = true;
  try {
    const { setAudioModeAsync } = require('expo-audio');
    await setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: true, interruptionMode: 'duckOthers' });
  } catch { /* speech still works in the foreground */ }
}

// The part of a chunk around the word being spoken, for the live caption.
function captionOf(chunk, at) {
  if (!chunk) return null;
  const start = Math.max(0, chunk.lastIndexOf(' ', Math.max(0, at - 60)));
  const end = Math.min(chunk.length, (chunk.indexOf(' ', at + 70) + 1) || chunk.length);
  const wordEnd = (() => { const m = chunk.slice(at).match(/^\S+/); return at + (m ? m[0].length : 0); })();
  return {
    before: (start > 0 ? '…' : '') + chunk.slice(start, at).trimStart(),
    word: chunk.slice(at, wordEnd),
    after: chunk.slice(wordEnd, end) + (end < chunk.length ? '…' : ''),
  };
}

export default function ListenBar({ title, parts = [] }) {
  const theme = useTheme();
  const toast = useToast();
  const t = useT();
  const navigation = useNavigation();
  const { user } = useAuth();
  const elevated = theme.uiStyle === 'elevated';

  const joined = parts.filter(Boolean).join('\n\n');
  const chunks = useMemo(
    () => buildChunks(`${title ? `${title}.\n\n` : ''}${joined}`, MAX_CHARS),
    [title, joined]
  );
  // Devanagari text → Hindi voice; everything else → English.
  const language = /[\u0900-\u097F]/.test(joined) ? 'hi-IN' : 'en-US';

  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [rateIdx, setRateIdx] = useState(1);
  const [voices, setVoices] = useState([]);
  const [voiceId, setVoiceId] = useState(null);
  const [sleepIdx, setSleepIdx] = useState(0);
  const [sleepLeft, setSleepLeft] = useState(0);   // seconds
  const [menu, setMenu] = useState(null);           // 'voice' | 'sleep' | null
  const [spoken, setSpoken] = useState({ i: 0, at: 0 });
  const runId = useRef(0);      // bumped on every stop/start so stale callbacks are ignored
  const idxRef = useRef(0);     // chunk we're on (kept when paused, so play resumes)
  const rateRef = useRef(1);
  const voiceRef = useRef(null);
  const sleepTimer = useRef(null);

  const stop = useCallback(() => {
    runId.current += 1;
    Speech.stop();
    setPlaying(false);
    clearInterval(sleepTimer.current);
  }, []);

  // Voices for this tale's language, best quality first.
  useEffect(() => {
    let alive = true;
    Speech.getAvailableVoicesAsync().then((all) => {
      if (!alive) return;
      const lang = language.slice(0, 2);
      const list = (all || [])
        .filter((v) => (v.language || '').toLowerCase().startsWith(lang))
        .sort((a, b) => (b.quality === 'Enhanced') - (a.quality === 'Enhanced'))
        .slice(0, 12);
      setVoices(list);
    }).catch(() => {});
    return () => { alive = false; };
  }, [language]);

  const speakFrom = useCallback((i, id) => {
    if (id !== runId.current) return;
    if (i >= chunks.length) {
      idxRef.current = 0;
      setProgress(0);
      setPlaying(false);
      setSpoken({ i: 0, at: 0 });
      clearInterval(sleepTimer.current);
      return;
    }
    idxRef.current = i;
    setProgress(i / chunks.length);
    setSpoken({ i, at: 0 });
    Speech.speak(chunks[i], {
      language,
      voice: voiceRef.current || undefined,
      rate: SPEEDS[rateRef.current],
      onBoundary: (e) => { if (id === runId.current && typeof e?.charIndex === 'number') setSpoken({ i, at: e.charIndex }); },
      onDone: () => speakFrom(i + 1, id),
      onError: () => {
        if (id !== runId.current) return;
        runId.current += 1;
        setPlaying(false);
        toast(t("Text-to-speech isn't available on this device."), 'error');
      },
    });
  }, [chunks, language, toast, t]);

  const startSleep = useCallback((minutes) => {
    clearInterval(sleepTimer.current);
    if (!minutes) { setSleepLeft(0); return; }
    setSleepLeft(minutes * 60);
    sleepTimer.current = setInterval(() => {
      setSleepLeft((s) => {
        if (s <= 1) { clearInterval(sleepTimer.current); stop(); return 0; }
        return s - 1;
      });
    }, 1000);
  }, [stop]);

  const start = useCallback((from) => {
    Speech.stop();
    allowBackgroundSpeech();
    runId.current += 1;
    setPlaying(true);
    if (SLEEP[sleepIdx]) startSleep(SLEEP[sleepIdx]);
    speakFrom(from, runId.current);
  }, [speakFrom, sleepIdx, startSleep]);

  const toggle = () => {
    haptic.select();
    if (playing) stop();
    else start(idxRef.current);
  };

  const skip = (by) => {
    haptic.select();
    const next = Math.min(chunks.length - 1, Math.max(0, idxRef.current + by));
    idxRef.current = next;
    setProgress(next / chunks.length);
    setSpoken({ i: next, at: 0 });
    if (playing) start(next);
  };

  const cycleSpeed = () => {
    const next = (rateIdx + 1) % SPEEDS.length;
    rateRef.current = next;
    setRateIdx(next);
    if (playing) start(idxRef.current); // re-read current paragraph at the new speed
  };

  const pickVoice = (id) => {
    voiceRef.current = id;
    setVoiceId(id);
    if (playing) start(idxRef.current);
  };

  const pickSleep = (i) => {
    setSleepIdx(i);
    if (playing) startSleep(SLEEP[i]);
    else setSleepLeft(0);
    if (SLEEP[i]) toast(t('Narration will stop in {n} min', { n: SLEEP[i] }));
  };

  useEffect(() => { if (!user) stop(); }, [user, stop]);

  // Stops when you leave the tale (not when the phone locks).
  useEffect(() => {
    const unsubBlur = navigation.addListener('blur', stop);
    return () => {
      unsubBlur();
      runId.current += 1;
      Speech.stop();
      clearInterval(sleepTimer.current);
    };
  }, [navigation, stop]);

  if (!chunks.length) return null;

  const edge = elevated ? theme.colors.border : theme.colors.text;
  const barStyle = {
    marginTop: 16,
    padding: 12,
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.accentSoft,
    borderWidth: elevated ? 1 : theme.border.width,
    borderColor: edge,
  };

  // Guests: locked bar, tap → Login (same route the rest of the screen uses).
  if (!user) {
    return (
      <TouchableOpacity
        onPress={() => { haptic.select(); navigation.navigate('Auth', { screen: 'Login' }); }}
        activeOpacity={0.8}
        accessibilityRole="button"
        accessibilityLabel={t('Sign in to listen to this story')}
        style={[barStyle, { flexDirection: 'row', alignItems: 'center' }]}
      >
        <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: theme.colors.accent, opacity: 0.55, alignItems: 'center', justifyContent: 'center' }}>
          <Icon fa="lock" size={18} color={theme.colors.onAccent} />
        </View>
        <View style={{ flex: 1, marginHorizontal: 12 }}>
          <Text style={theme.typography.h4} numberOfLines={1}>{t('Listen to this tale')}</Text>
          <Text style={[theme.typography.small, { marginTop: 2 }]} numberOfLines={1}>{t('Sign in to unlock narration')}</Text>
        </View>
        <Icon name="chevron-forward" size={18} color={theme.colors.accent} />
      </TouchableOpacity>
    );
  }

  const label = playing ? t('Listening…') : progress > 0 ? t('Paused — tap to resume') : t('Listen to this tale');
  const caption = (playing || progress > 0) ? captionOf(chunks[spoken.i], spoken.at) : null;
  const voiceName = voices.find((v) => v.identifier === voiceId)?.name;
  const mmss = `${Math.floor(sleepLeft / 60)}:${String(sleepLeft % 60).padStart(2, '0')}`;
  const small = (fa, a11y, onPress, text, active) => (
    <TouchableOpacity onPress={onPress} hitSlop={theme.hitSlop} accessibilityRole="button" accessibilityLabel={a11y}
      style={{ flexDirection: 'row', alignItems: 'center', height: 32, paddingHorizontal: 10, borderRadius: 16, borderWidth: 1, borderColor: active ? theme.colors.accent : edge, marginRight: 8, marginTop: 8 }}>
      <Icon fa={fa} size={12} color={active ? theme.colors.accent : theme.colors.text} />
      {text ? <Text style={[theme.typography.small, { marginLeft: 6, color: active ? theme.colors.accent : theme.colors.text }]} numberOfLines={1}>{text}</Text> : null}
    </TouchableOpacity>
  );

  return (
    <View style={barStyle}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <TouchableOpacity onPress={() => skip(-1)} hitSlop={theme.hitSlop} accessibilityRole="button" accessibilityLabel={t('Previous paragraph')} style={{ padding: 6 }}>
          <Icon fa="backward-step" size={16} color={theme.colors.text} />
        </TouchableOpacity>
        <TouchableOpacity
          onPress={toggle}
          hitSlop={theme.hitSlop}
          accessibilityRole="button"
          accessibilityLabel={playing ? t('Pause narration') : t('Listen to this story')}
          activeOpacity={0.8}
          style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: theme.colors.accent, alignItems: 'center', justifyContent: 'center', marginHorizontal: 4, ...theme.shadow.glow }}
        >
          <Icon fa={playing ? 'pause' : 'play'} size={20} color={theme.colors.onAccent} style={playing ? null : { marginLeft: 3 }} />
        </TouchableOpacity>
        <TouchableOpacity onPress={() => skip(1)} hitSlop={theme.hitSlop} accessibilityRole="button" accessibilityLabel={t('Next paragraph')} style={{ padding: 6 }}>
          <Icon fa="forward-step" size={16} color={theme.colors.text} />
        </TouchableOpacity>

        <View style={{ flex: 1, marginLeft: 10 }}>
          <Text style={theme.typography.h4} numberOfLines={1}>{label}</Text>
          <View style={{ height: 4, borderRadius: 2, backgroundColor: edge, opacity: 0.9, marginTop: 8, overflow: 'hidden' }}>
            <View style={{ width: `${Math.round(progress * 100)}%`, height: '100%', backgroundColor: theme.colors.accent }} />
          </View>
        </View>

        <TouchableOpacity
          onPress={cycleSpeed}
          hitSlop={theme.hitSlop}
          accessibilityRole="button"
          accessibilityLabel={t('Narration speed {n}x. Tap to change.', { n: SPEEDS[rateIdx] })}
          style={{ minWidth: 44, height: 32, marginLeft: 10, borderRadius: 16, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: edge }}
        >
          <Text style={theme.typography.small}>{SPEEDS[rateIdx]}x</Text>
        </TouchableOpacity>
      </View>

      {caption ? (
        <Text style={[theme.typography.body, { marginTop: 10, fontSize: 14, lineHeight: 21, color: theme.colors.textMuted }]} numberOfLines={3} accessibilityLiveRegion="polite">
          {caption.before}
          <Text style={{ color: theme.colors.text, backgroundColor: theme.ink?.marks?.gold || theme.colors.accentSoft, fontWeight: '700' }}>{caption.word}</Text>
          {caption.after}
        </Text>
      ) : null}

      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {voices.length > 1 ? small('microphone-lines', t('Choose a voice'), () => setMenu('voice'), voiceName ? voiceName.replace(/\s*\(.*\)/, '').slice(0, 18) : t('Voice'), !!voiceId) : null}
        {small('moon', t('Sleep timer'), () => setMenu('sleep'), sleepLeft ? mmss : (SLEEP[sleepIdx] ? `${SLEEP[sleepIdx]} min` : t('Sleep timer')), !!SLEEP[sleepIdx])}
      </View>

      <ActionSheet
        visible={menu === 'voice'}
        title={t('Choose a voice')}
        onClose={() => setMenu(null)}
        actions={[{ id: null, name: t('Phone default') }, ...voices.map((v) => ({ id: v.identifier, name: v.name, q: v.quality }))].map((v) => ({
          label: v.name + (v.id === voiceId ? '  ✓' : ''),
          subtitle: v.q === 'Enhanced' ? t('High quality') : undefined,
          icon: 'radio',
          onPress: () => pickVoice(v.id),
        }))}
      />
      <ActionSheet
        visible={menu === 'sleep'}
        title={t('Sleep timer')}
        subtitle={t('Stop the narration after…')}
        onClose={() => setMenu(null)}
        actions={SLEEP.map((m, i) => ({
          label: (m ? t('{n} minutes', { n: m }) : t('Off')) + (i === sleepIdx ? '  ✓' : ''),
          icon: m ? 'timer-outline' : 'close-circle-outline',
          onPress: () => pickSleep(i),
        }))}
      />
    </View>
  );
}
