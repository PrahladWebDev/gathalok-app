import React from 'react';
import Screen from '../components/Screen';
import MagicalTitle from '../components/MagicalTitle';
import StoryCard from '../components/StoryCard';
import EmptyState from '../components/EmptyState';
import { SkeletonList } from '../components/Skeleton';
import ErrorState from '../components/ErrorState';
import useFocusedFetch from '../hooks/useFocusedFetch';
import api from '../api/client';
import { useT } from '../i18n';

export default function HistoryScreen({ navigation }) {
  const t = useT();
  const { data: history, status, refreshing, refresh, reload } = useFocusedFetch(
    () => api.get('/users/reading-history').then((r) => r.data.data || []),
    []
  );

  return (
    <Screen titleNode={<MagicalTitle title={t('Reading History')} />} scroll refreshing={refreshing} onRefresh={refresh}>
      {status === 'loading' ? (
        <SkeletonList count={5} />
      ) : status === 'error' ? (
        <ErrorState onRetry={reload} />
      ) : history.length === 0 ? (
        <EmptyState
          icon="time-outline"
          title={t('No reading history yet')}
          subtitle={t('Stories you open will show up here.')}
          action={{ label: t('Explore stories'), onPress: () => navigation.navigate('ExploreTab') }}
        />
      ) : (
        history.map((h, i) => (
          <StoryCard
            key={h.story?._id || i}
            story={h.story}
            size="compact"
            onPress={() => navigation.navigate('StoryDetail', { slug: h.story?.slug })}
          />
        ))
      )}
    </Screen>
  );
}
