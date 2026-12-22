import React, { useCallback, useRef, useState } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Image } from 'expo-image';
import { useFocusEffect } from '@react-navigation/native';
import Screen from '../components/Screen';
import MagicalTitle from '../components/MagicalTitle';
import Card from '../components/Card';
import Button from '../components/Button';
import PillBadge from '../components/PillBadge';
import FollowButton from '../components/FollowButton';
import EmptyState from '../components/EmptyState';
import ErrorState from '../components/ErrorState';
import { SkeletonList } from '../components/Skeleton';
import { useTheme } from '../context/ThemeContext';
import api from '../api/client';
import { useT } from '../i18n';

// Everyone the signed-in user follows — available to every account, not just contributors.
export default function FollowingScreen({ navigation }) {
  const theme = useTheme();
  const [state, setState] = useState({ items: [], page: 0, pages: 1, status: 'loading', loadingMore: false });
  const [refreshing, setRefreshing] = useState(false);
  const reqId = useRef(0);
  const t = useT();

  const fetchPage = useCallback(async (page, replace) => {
    const id = ++reqId.current;
    try {
      const res = await api.get('/users/me/following', { params: { page, limit: 20 } });
      if (id !== reqId.current) return;
      setState((p) => ({
        items: replace ? res.data.data : [...p.items, ...res.data.data],
        page: res.data.pagination.page,
        pages: res.data.pagination.pages,
        status: 'ready',
        loadingMore: false,
      }));
    } catch (err) {
      if (id !== reqId.current) return;
      setState((p) => ({ ...p, status: p.items.length ? 'ready' : 'error', loadingMore: false }));
    }
  }, []);

  // Reload whenever the screen regains focus (e.g. after visiting a profile and following/unfollowing)
  useFocusEffect(useCallback(() => { fetchPage(1, true); }, [fetchPage]));

  const refresh = async () => { setRefreshing(true); await fetchPage(1, true); setRefreshing(false); };
  const loadMore = () => { setState((p) => ({ ...p, loadingMore: true })); fetchPage(state.page + 1, false); };

  return (
    <Screen titleNode={<MagicalTitle title={t('Following')} subtitle={t('Storytellers you follow')} />} scroll refreshing={refreshing} onRefresh={refresh}>
      {state.status === 'loading' ? (
        <SkeletonList count={4} />
      ) : state.status === 'error' ? (
        <ErrorState onRetry={() => { setState((p) => ({ ...p, status: 'loading' })); fetchPage(1, true); }} />
      ) : state.items.length === 0 ? (
        <EmptyState
          icon="people-outline"
          title={t("You're not following anyone yet")}
          subtitle={t('Follow contributors from a story page or the Ranks tab to see them here.')}
          action={{ label: t('Browse Ranks'), onPress: () => navigation.navigate('Main', { screen: 'LeaderboardTab' }) }}
        />
      ) : (
        <>
          {state.items.map((u) => (
            <Card key={u._id} style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 10 }}>
              <TouchableOpacity
                style={{ flex: 1, flexDirection: 'row', alignItems: 'center' }}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityLabel={t('Open the profile of {name}', { name: u.name })}
                onPress={() => navigation.navigate('PublicProfile', { username: u.username })}
              >
                <View style={{
                  width: 44, height: 44, borderRadius: 22, backgroundColor: theme.colors.accentSoft,
                  alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
                  borderWidth: theme.border.width, borderColor: theme.colors.text,
                }}>
                  {u.avatar?.url ? (
                    <Image source={{ uri: u.avatar.url }} style={{ width: 44, height: 44 }} />
                  ) : (
                    <Text style={{ fontWeight: '700', color: theme.colors.accent }}>{u.name?.[0]?.toUpperCase()}</Text>
                  )}
                </View>
                <View style={{ flex: 1, marginLeft: 12, marginRight: 8 }}>
                  <Text style={theme.typography.h4} numberOfLines={1}>{u.name}</Text>
                  <Text style={theme.typography.caption} numberOfLines={1}>@{u.username}</Text>
                  <PillBadge label={u.role === 'admin' ? t('Admin') : t('Contributor')} tone="accent" style={{ marginTop: 4 }} />
                </View>
              </TouchableOpacity>
              <FollowButton userId={u._id} initialFollowing={u.isFollowing} />
            </Card>
          ))}
          {state.page < state.pages ? (
            <Button title={t('Load more')} variant="outline" loading={state.loadingMore} onPress={loadMore} style={{ marginTop: 6 }} />
          ) : null}
        </>
      )}
    </Screen>
  );
}
