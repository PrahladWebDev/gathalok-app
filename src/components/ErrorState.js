import React from 'react';
import { View, Text } from 'react-native';
import Icon from './Icon';
import Button from './Button';
import { useTheme } from '../context/ThemeContext';
import { useT } from '../i18n';

// Shown instead of an empty state when a request failed, so "offline" never
// looks like "you have nothing here".
export default function ErrorState({ title: givenTitle, message: givenMessage, onRetry, icon = 'cloud-offline-outline', style }) {
  const theme = useTheme();
  const t = useT();
  const title = givenTitle || t('Could not load');
  const message = givenMessage || t('Something went wrong.');
  return (
    <View style={[{ alignItems: 'center', paddingVertical: 40, paddingHorizontal: 24 }, style]}>
      <Icon name={icon} size={40} color={theme.colors.textFaint} />
      <Text style={[theme.typography.h3, { marginTop: 12 }]}>{title}</Text>
      <Text style={[theme.typography.bodyMuted, { textAlign: 'center', marginTop: 4 }]}>{message}</Text>
      {onRetry ? <Button title={t('Try again')} variant="outline" onPress={onRetry} style={{ marginTop: 16, paddingHorizontal: 28 }} /> : null}
    </View>
  );
}
