import React, { useState } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import Screen from '../components/Screen';
import MagicalTitle from '../components/MagicalTitle';
import Card from '../components/Card';
import Chip from '../components/Chip';
import EmptyState from '../components/EmptyState';
import { SkeletonList } from '../components/Skeleton';
import ErrorState from '../components/ErrorState';
import { useTheme } from '../context/ThemeContext';
import useFocusedFetch from '../hooks/useFocusedFetch';
import { haptic } from '../utils/haptics';
import api from '../api/client';
import { useNotifications } from '../context/NotificationsContext';
import { useT } from '../i18n';

const TYPE_ICONS = {
  story_approved: '✅', story_rejected: '❌', story_changes: '✏️', story_resubmitted: '🔄',
  comment: '💬', reply: '↩️', like: '♥', follow: '👤', achievement: '🏆', feature: '⭐', announcement: '📢',
};

export default function NotificationsScreen({ navigation }) {
  const theme = useTheme();
  const t = useT();
  const { unread, setUnread, refreshUnread } = useNotifications();
  const [filter, setFilter] = useState('all'); // all | unread
  const { data, status, refreshing, refresh, reload, setData } = useFocusedFetch(
    () => api.get('/notifications', { params: filter === 'unread' ? { unreadOnly: true } : {} })
      .then((r) => ({ notifs: r.data.data || [], unreadCount: r.data.unreadCount || 0 })),
    [filter]
  );
  const notifs = data?.notifs || [];
  const unreadCount = data?.unreadCount || 0;

  const markRead = async (ids) => {
    setData((prev) => prev && {
      notifs: prev.notifs.map((n) => (ids === 'all' || ids.includes(n._id) ? { ...n, isRead: true } : n)),
      unreadCount: ids === 'all' ? 0 : Math.max(0, prev.unreadCount - ids.length),
    });
    // Keep the tab badge in step at once.
    setUnread(ids === 'all' ? 0 : Math.max(0, unread - ids.length));
    try { await api.patch('/notifications/read', { ids }); } catch (err) { refreshUnread(); }
  };

  const markAllRead = () => { haptic.success(); markRead('all'); };

  const openNotif = async (n) => {
    if (!n.isRead) markRead([n._id]);
    // link is a relative web path like /stories/:slug — pull the slug out for native nav.
    const match = n.link?.match(/\/stories\/([^/?]+)/);
    if (match) return navigation.navigate('StoryDetail', { slug: match[1] });
    // follow notifications link to /u/:username
    const profileMatch = n.link?.match(/\/u\/([^/?]+)/);
    if (profileMatch) navigation.navigate('PublicProfile', { username: profileMatch[1] });
  };

  return (
    <Screen
      titleNode={<MagicalTitle title={t('Notifications')} subtitle={unreadCount > 0 ? t('{n} unread', { n: unreadCount }) : undefined} />}
      scroll
      refreshing={refreshing}
      onRefresh={refresh}
      right={unreadCount > 0 ? (
        <TouchableOpacity
          onPress={markAllRead}
          hitSlop={theme.hitSlop}
          accessibilityRole="button"
          accessibilityLabel={t('Mark all notifications as read')}
          style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 }}
        >
          <Text style={{ color: theme.colors.accent, fontWeight: '700' }}>✓ Mark all read</Text>
        </TouchableOpacity>
      ) : null}
    >
      <View style={{ flexDirection: 'row', marginBottom: 14 }}>
        <Chip label={t('All')} active={filter === 'all'} onPress={() => setFilter('all')} />
        <Chip label={`${t('Unread')}${unreadCount ? ` (${unreadCount})` : ''}`} active={filter === 'unread'} onPress={() => setFilter('unread')} />
      </View>

      {status === 'loading' ? (
        <SkeletonList count={6} />
      ) : status === 'error' ? (
        <ErrorState onRetry={reload} />
      ) : notifs.length === 0 ? (
        <EmptyState
          icon={filter === 'unread' ? 'checkmark-done-outline' : 'notifications-outline'}
          title={filter === 'unread' ? t("You're all caught up!") : t('No notifications yet')}
          subtitle={filter === 'unread' ? undefined : t("You'll be notified when your stories get approved, receive comments, or you earn achievements.")}
          action={filter === 'unread' ? { label: t('Show all'), onPress: () => setFilter('all') } : undefined}
        />
      ) : (
        notifs.map((n) => (
          <Card
            key={n._id}
            onPress={() => openNotif(n)}
            accessibilityLabel={`${n.isRead ? '' : `${t('Unread')}. `}${n.title}`}
            style={{
              flexDirection: 'row', marginBottom: 10,
              backgroundColor: n.isRead ? theme.colors.surface : theme.colors.accentSoft,
            }}
          >
            <Text style={{ fontSize: 22, marginRight: 12 }}>{TYPE_ICONS[n.type] || '🔔'}</Text>
            <View style={{ flex: 1 }}>
              <Text style={theme.typography.h4}>{n.title}</Text>
              <Text style={[theme.typography.bodyMuted, { marginTop: 2 }]} numberOfLines={2}>{n.message}</Text>
              <Text style={[theme.typography.small, { marginTop: 4 }]}>{new Date(n.createdAt).toLocaleDateString()}</Text>
            </View>
            {!n.isRead ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: theme.colors.accent, marginLeft: 8, marginTop: 4 }} /> : null}
          </Card>
        ))
      )}
    </Screen>
  );
}
