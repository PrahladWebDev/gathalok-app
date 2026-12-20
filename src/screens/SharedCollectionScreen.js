import React from 'react';
import { View, Text, TouchableOpacity, Share } from 'react-native';
import Screen from '../components/Screen';
import MagicalTitle from '../components/MagicalTitle';
import StoryCard from '../components/StoryCard';
import EmptyState from '../components/EmptyState';
import ErrorState from '../components/ErrorState';
import Icon from '../components/Icon';
import { SkeletonList } from '../components/Skeleton';
import { useTheme } from '../context/ThemeContext';
import { useT } from '../i18n';
import useFocusedFetch from '../hooks/useFocusedFetch';
import api from '../api/client';

// A reading list someone shared: gathalok://u/:username/c/:name
// (or the same https link on the website).
export default function SharedCollectionScreen({ route, navigation }) {
  const { username, name } = route.params || {};
  const theme = useTheme();
  const t = useT();
  const { data, status, error, refreshing, refresh, reload } = useFocusedFetch(
    () => api.get(`/users/${encodeURIComponent(username)}/collections/${encodeURIComponent(name)}`).then((r) => r.data.data),
    [username, name]
  );
  const url = `https://gathalok.prahladsingh.in/u/${username}/c/${encodeURIComponent(name || '')}`;

  return (
    <Screen
      titleNode={(
        <View>
          <TouchableOpacity onPress={() => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate('Main'))} hitSlop={theme.hitSlop} accessibilityRole="button" accessibilityLabel={t('Back')}
            style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
            <Icon name="chevron-back" size={14} color={theme.colors.accent} />
            <Text style={[theme.typography.small, { color: theme.colors.accent, marginLeft: 4 }]}>{t('Back')}</Text>
          </TouchableOpacity>
          <MagicalTitle title={data?.name || name || t('Reading list')} subtitle={data ? t('A reading list by {name}', { name: data.owner.name }) : undefined} />
        </View>
      )}
      scroll
      refreshing={refreshing}
      onRefresh={refresh}
      right={data ? (
        <TouchableOpacity onPress={() => Share.share({ message: `${data.name}\n${url}`, url }).catch(() => {})} hitSlop={theme.hitSlop} accessibilityLabel={t('Share')}>
          <Icon fa="share-nodes" size={18} color={theme.colors.accent} />
        </TouchableOpacity>
      ) : null}
    >
      {status === 'loading' ? (
        <SkeletonList count={4} />
      ) : status === 'error' ? (
        <ErrorState title={t('Could not open the list')} message={error} onRetry={reload} />
      ) : !data?.stories?.length ? (
        <EmptyState icon="bookmark-outline" title={t('This list is empty')} subtitle={t('Nothing has been added to it yet.')} />
      ) : (
        <>
          <TouchableOpacity onPress={() => navigation.navigate('PublicProfile', { username: data.owner.username })} style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 14 }}>
            <Icon fa="circle-user" solid={false} size={16} color={theme.colors.accent} />
            <Text style={[theme.typography.body, { marginLeft: 8, color: theme.colors.accent }]}>@{data.owner.username}</Text>
            <Text style={[theme.typography.small, { marginLeft: 8 }]}>· {t('{n} tales', { n: data.stories.length })}</Text>
          </TouchableOpacity>
          {data.stories.map((s) => (
            <StoryCard key={s._id} story={s} onPress={() => navigation.navigate('StoryDetail', { slug: s.slug })} />
          ))}
        </>
      )}
    </Screen>
  );
}
