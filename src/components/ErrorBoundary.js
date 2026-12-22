import React from 'react';
import { View, Text, TouchableOpacity, ScrollView } from 'react-native';
import { reportError } from '../utils/crashReporting';
import { restartApp } from '../utils/appUpdates';
import { translate as t } from '../i18n';

// Catches a crash anywhere below it and shows a calm "try again" page instead
// of a blank white screen. Uses fixed colours on purpose: the theme itself
// might be what failed.
export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    reportError(error, { componentStack: info?.componentStack });
  }

  reset = () => this.setState({ error: null });

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <View style={{ flex: 1, backgroundColor: '#0B1E2D', alignItems: 'center', justifyContent: 'center', padding: 28 }}>
        <Text style={{ fontSize: 44, marginBottom: 12 }}>🪔</Text>
        <Text style={{ color: '#F5E6C4', fontSize: 22, fontWeight: '700', textAlign: 'center' }}>
          {t('The tale took a wrong turn')}
        </Text>
        <Text style={{ color: '#C9B996', fontSize: 15, textAlign: 'center', marginTop: 10, lineHeight: 22 }}>
          {t('Something went wrong on this screen. Your bookmarks and drafts are safe.')}
        </Text>
        {__DEV__ ? (
          <ScrollView style={{ maxHeight: 140, marginTop: 14, alignSelf: 'stretch' }}>
            <Text style={{ color: '#E88', fontSize: 12 }}>{String(error?.stack || error)}</Text>
          </ScrollView>
        ) : null}
        <TouchableOpacity onPress={this.reset} accessibilityRole="button"
          style={{ marginTop: 24, backgroundColor: '#C9A227', paddingVertical: 13, paddingHorizontal: 28, borderRadius: 999 }}>
          <Text style={{ color: '#1A1205', fontWeight: '700', fontSize: 16 }}>{t('Try again')}</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={restartApp} accessibilityRole="button" style={{ marginTop: 14, padding: 8 }}>
          <Text style={{ color: '#C9B996', fontSize: 14, textDecorationLine: 'underline' }}>{t('Restart the app')}</Text>
        </TouchableOpacity>
      </View>
    );
  }
}
