import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

// How big the words of a story are. Remembered on the phone.
const KEY = 'gathalok:textSize';
export const TEXT_SIZES = [0.88, 1, 1.14, 1.3, 1.5];

export default function useTextSize() {
  const [at, setAt] = useState(1);
  useEffect(() => { AsyncStorage.getItem(KEY).then((v) => { const n = Number(v); if (v !== null && TEXT_SIZES[n]) setAt(n); }).catch(() => {}); }, []);
  const step = (by) => setAt((n) => { const next = Math.min(TEXT_SIZES.length - 1, Math.max(0, n + by)); AsyncStorage.setItem(KEY, String(next)).catch(() => {}); return next; });
  return { scale: TEXT_SIZES[at], smaller: () => step(-1), bigger: () => step(1), isSmallest: at === 0, isBiggest: at === TEXT_SIZES.length - 1 };
}
