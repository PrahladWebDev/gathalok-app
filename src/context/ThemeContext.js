import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { themes, themeList, DEFAULT_THEME_ID, DEFAULT_LIGHT_ID, DEFAULT_DARK_ID } from '../theme/themes';

const STORAGE_KEY = 'gathalok:themeId';
const OTHER_KEY = 'gathalok:otherThemeId';      // the theme used before in the other mode

const ThemeContext = createContext(null);

export function ThemeProvider({ children }) {
  const [themeId, setThemeId] = useState(DEFAULT_THEME_ID);
  const [otherId, setOtherId] = useState(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    Promise.all([AsyncStorage.getItem(STORAGE_KEY), AsyncStorage.getItem(OTHER_KEY)])
      .then(([saved, other]) => {
        if (saved && themes[saved]) setThemeId(saved);
        if (other && themes[other]) setOtherId(other);
      })
      .catch(() => {})
      .finally(() => setReady(true));
  }, []);

  const setTheme = (id) => {
    if (!themes[id]) return;
    if (themes[id].mode !== themes[themeId].mode) { setOtherId(themeId); AsyncStorage.setItem(OTHER_KEY, themeId).catch(() => {}); }
    setThemeId(id);
    AsyncStorage.setItem(STORAGE_KEY, id).catch(() => {});
  };

  // The sun / moon button: goes to the last theme you used in the other mode.
  const toggleMode = () => {
    const toDark = themes[themeId].mode === 'light'; const back = themes[otherId];
    setTheme(back && (back.mode === 'dark') === toDark ? otherId : toDark ? DEFAULT_DARK_ID : DEFAULT_LIGHT_ID);
  };

  const value = useMemo(
    () => ({
      ...themes[themeId],
      themeId,
      setTheme,
      toggleMode,
      themeList,
    }),
    [themeId, otherId] // eslint-disable-line
  );

  // Avoid flashing default theme before saved preference loads.
  if (!ready) return null;

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within a ThemeProvider');
  return ctx;
}
