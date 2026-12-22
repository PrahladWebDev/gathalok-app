import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import hi from './hi';
import { setApiLanguage } from '../api/client';

// App language: English (default) or Hindi. It changes the app's own words, and
// tales are shown in this language wherever a published translation exists.
//
//   const t = useT();
//   <Text>{t('Bookmarks')}</Text>
//   t('{n} min read', { n: 5 })
//
// The English text is the key, so a missing Hindi line just shows English.
export const LANGUAGES = [
  { id: 'en', name: 'English', native: 'English' },
  { id: 'hi', name: 'Hindi', native: 'हिन्दी' },
];
const DICTS = { hi };
const KEY = 'gathalok_language';

// For code outside React (the crash screen): the language in use right now.
let current = 'en';
// Set before React re-renders, so the next server request already asks for that language.
const applyLanguage = (v) => { current = v; setApiLanguage(v); };
export const translate = (s, vars) => fill((DICTS[current] && DICTS[current][s]) || s, vars);

const fill = (s, vars) => (vars ? s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? String(vars[k]) : m)) : s);

const Ctx = createContext({ lang: 'en', setLang: () => {}, t: (s, v) => fill(s, v) });

export function LanguageProvider({ children }) {
  const [lang, setLangState] = useState('en');

  useEffect(() => {
    AsyncStorage.getItem(KEY).then((v) => { if (v && (v === 'en' || DICTS[v])) { applyLanguage(v); setLangState(v); } }).catch(() => {});
  }, []);

  const setLang = useCallback((v) => {
    applyLanguage(v);
    setLangState(v);
    AsyncStorage.setItem(KEY, v).catch(() => {});
  }, []);

  const t = useCallback((s, vars) => fill((DICTS[lang] && DICTS[lang][s]) || s, vars), [lang]);
  const value = useMemo(() => ({ lang, setLang, t }), [lang, setLang, t]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useLanguage = () => useContext(Ctx);
export const useT = () => useContext(Ctx).t;
