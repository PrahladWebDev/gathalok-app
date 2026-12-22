import React, { useState } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import Icon from './Icon';
import { useTheme } from '../context/ThemeContext';
import { haptic } from '../utils/haptics';
import { useT } from '../i18n';

// Reading time, text size, light / dark, and the parts of a long tale.
function Tool({ label: en, onPress, disabled, children }) {
  const theme = useTheme();
  const label = useT()(en);
  return (
    <TouchableOpacity onPress={() => { haptic.select(); onPress(); }} disabled={disabled} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!disabled }} activeOpacity={0.7}
      style={{ width: 46, height: 44, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.35 : 1, borderLeftWidth: 1, borderLeftColor: theme.ink.line }}>
      {children}
    </TouchableOpacity>
  );
}

export default function ReadingTools({ minutes, size, parts = [], onPart }) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const dark = theme.mode === 'dark'; const letter = { fontFamily: theme.typography.h4.fontFamily, color: theme.colors.text };
  return (
    <View style={{ marginTop: 16, borderWidth: 1, borderColor: theme.ink.line, borderRadius: theme.radius.sm, backgroundColor: theme.colors.surface, overflow: 'hidden' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Text style={[theme.typography.caption, { flex: 1, paddingLeft: 14, fontSize: 13 }]} numberOfLines={1}>{minutes} min read</Text>
        <Tool label="Smaller text" onPress={size.smaller} disabled={size.isSmallest}><Text style={[letter, { fontSize: 14 }]}>A</Text></Tool>
        <Tool label="Bigger text" onPress={size.bigger} disabled={size.isBiggest}><Text style={[letter, { fontSize: 22 }]}>A</Text></Tool>
        <Tool label={dark ? 'Light theme' : 'Dark theme'} onPress={theme.toggleMode}><Icon name={dark ? 'sunny-outline' : 'moon-outline'} size={20} color={theme.colors.text} /></Tool>
        {parts.length > 1 ? <Tool label={open ? 'Hide the parts' : 'Parts of this tale'} onPress={() => setOpen(!open)}><Icon name={open ? 'close' : 'list'} size={21} color={theme.colors.text} /></Tool> : null}
      </View>
      {open && parts.length > 1 ? (
        <View style={{ borderTopWidth: 1, borderTopColor: theme.ink.line, paddingVertical: 6 }}>
          {parts.map((p, i) => (
            <TouchableOpacity key={i} onPress={() => { setOpen(false); onPart(i); }} accessibilityRole="button" accessibilityLabel={`Go to ${p}`} style={{ paddingVertical: 11, paddingHorizontal: 14 }}>
              <Text style={[theme.typography.body, { color: theme.ink.heading }]} numberOfLines={2}>{p}</Text>
            </TouchableOpacity>
          ))}
        </View>
      ) : null}
    </View>
  );
}
