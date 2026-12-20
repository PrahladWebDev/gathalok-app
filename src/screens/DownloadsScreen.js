import React, { useCallback, useState } from 'react';
import { View, Text, TouchableOpacity, Alert } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import Screen from '../components/Screen';
import MagicalTitle from '../components/MagicalTitle';
import StoryCard from '../components/StoryCard';
import EmptyState from '../components/EmptyState';
import Icon from '../components/Icon';
import { SkeletonList } from '../components/Skeleton';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { useT } from '../i18n';
import { haptic } from '../utils/haptics';
import { listSaved, removeStory, removeAll } from '../utils/offlineStories';

// Tales saved on this phone for reading without internet.
export default function DownloadsScreen({ navigation }) {
  const theme = useTheme();
  const toast = useToast();
  const t = useT();
  const [items, setItems] = useState(null);

  useFocusEffect(useCallback(() => { listSaved().then(setItems); }, []));

  const remove = (slug) => {
    removeStory(slug);
    haptic.warning();
    setItems((prev) => prev.filter((s) => s.slug !== slug));
    toast(t('Removed from downloads'));
  };

  const clearAll = () => {
    Alert.alert(t('Remove all downloads?'), t('The tales stay online; only the copies on this phone are removed.'), [
      { text: t('Cancel'), style: 'cancel' },
      { text: t('Remove all'), style: 'destructive', onPress: () => { removeAll(); setItems([]); } },
    ]);
  };

  return (
    <Screen
      titleNode={<MagicalTitle title={t('Downloaded tales')} subtitle={items?.length ? t('{n} on this phone', { n: items.length }) : t('Read without internet')} />}
      scroll
      right={items?.length ? (
        <TouchableOpacity onPress={clearAll} hitSlop={theme.hitSlop} accessibilityRole="button" accessibilityLabel={t('Remove all')}>
          <Icon fa="trash-can" solid={false} size={18} color={theme.colors.danger} />
        </TouchableOpacity>
      ) : null}
    >
      {items === null ? (
        <SkeletonList count={4} />
      ) : items.length === 0 ? (
        <EmptyState
          icon="cloud-download-outline"
          title={t('No downloads yet')}
          subtitle={t('Tap Download at the bottom of any tale to keep it for reading offline — on a train, a flight, or in the hills.')}
          action={{ label: t('Explore stories'), onPress: () => navigation.navigate('ExploreTab') }}
        />
      ) : (
        items.map((s) => (
          <View key={s.slug} style={{ marginBottom: 4 }}>
            <StoryCard story={s} size="compact" onPress={() => navigation.navigate('StoryDetail', { slug: s.slug })} />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: -6, marginBottom: 8, paddingHorizontal: 4 }}>
              <Text style={theme.typography.small}>{s.savedAt ? `${t('Saved')} ${new Date(s.savedAt).toLocaleDateString()}` : ''}</Text>
              <TouchableOpacity onPress={() => remove(s.slug)} hitSlop={theme.hitSlop} accessibilityRole="button" accessibilityLabel={`${t('Remove')} ${s.title}`}
                style={{ flexDirection: 'row', alignItems: 'center', minHeight: 40, paddingHorizontal: 8 }}>
                <Icon fa="circle-xmark" solid={false} size={14} color={theme.colors.danger} />
                <Text style={[theme.typography.small, { color: theme.colors.danger, marginLeft: 5 }]}>{t('Remove')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        ))
      )}
    </Screen>
  );
}
