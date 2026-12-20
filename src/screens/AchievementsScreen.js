import React from 'react';
import { View, Text } from 'react-native';
import Screen from '../components/Screen';
import MagicalTitle from '../components/MagicalTitle';
import Card from '../components/Card';
import PillBadge from '../components/PillBadge';
import EmptyState from '../components/EmptyState';
import { SkeletonGrid } from '../components/Skeleton';
import ErrorState from '../components/ErrorState';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import useFocusedFetch from '../hooks/useFocusedFetch';
import api from '../api/client';
import Icon from '../components/Icon';
import { useT } from '../i18n';

// Streak badges, earned from the best reading streak (days in a row).
const STREAK_BADGES = [
  { days: 3, title: 'Spark', fa: 'fire' },
  { days: 7, title: 'Week of Tales', fa: 'fire-flame-curved' },
  { days: 14, title: 'Fortnight Seeker', fa: 'book-open-reader' },
  { days: 30, title: 'Moon Cycle', fa: 'moon' },
  { days: 100, title: 'Keeper of Lore', fa: 'crown' },
];

function StreakCard({ current, best }) {
  const theme = useTheme();
  const t = useT();
  const next = STREAK_BADGES.find((b) => b.days > best);
  const week = Array.from({ length: 7 }, (_, i) => i < Math.min(current, 7));
  return (
    <Card style={{ marginBottom: 16, paddingVertical: 18 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ width: 54, height: 54, borderRadius: 27, backgroundColor: '#FDE7D8', alignItems: 'center', justifyContent: 'center' }}>
          <Icon fa="fire" size={26} color="#E8692C" />
        </View>
        <View style={{ flex: 1, marginLeft: 14 }}>
          <Text style={theme.typography.h2}>{t('{n} day streak', { n: current })}</Text>
          <Text style={theme.typography.small}>{t('Best: {n} days', { n: best })} · {t('Read one tale a day to keep it going')}</Text>
        </View>
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 16 }}>
        {week.map((on, i) => (
          <View key={i} style={{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? '#E8692C' : theme.colors.accentSoft }}>
            <Icon fa={on ? 'fire' : 'circle'} solid={on} size={on ? 15 : 8} color={on ? '#fff' : theme.colors.textFaint} />
          </View>
        ))}
      </View>
      {next ? (
        <Text style={[theme.typography.small, { marginTop: 12, textAlign: 'center' }]}>
          {t('{n} more days for "{badge}"', { n: Math.max(0, next.days - current), badge: t(next.title) })}
        </Text>
      ) : null}
    </Card>
  );
}

export default function AchievementsScreen() {
  const theme = useTheme();
  const t = useT();
  const { user } = useAuth();
  const { data, status, refreshing, refresh, reload } = useFocusedFetch(
    () => api.get('/achievements').then((r) => r.data.data || []),
    []
  );
  const all = data || [];

  const unlockedIds = new Set((user?.achievements || []).map((a) => a.achievementId?._id || a.achievementId));
  const current = user?.readingStreak?.current || 0;
  const best = user?.readingStreak?.best || 0;
  const xp = all.filter((a) => unlockedIds.has(a._id)).reduce((n, a) => n + (a.xpValue || 0), 0);

  return (
    <Screen
      titleNode={<MagicalTitle title={t('Achievements')} subtitle={status === 'ready' ? `${t('{a} of {b} unlocked', { a: unlockedIds.size, b: all.length })} · ${xp} XP` : undefined} />}
      scroll
      refreshing={refreshing}
      onRefresh={refresh}
    >
      {user ? <StreakCard current={current} best={best} /> : null}

      {user ? (
        <>
          <Text style={[theme.typography.h3, { marginBottom: 10 }]}>{t('Streak badges')}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: 18 }}>
            {STREAK_BADGES.map((b) => {
              const got = best >= b.days;
              return (
                <View key={b.days} accessibilityLabel={`${t(b.title)}, ${got ? t('unlocked') : t('locked')}`}
                  style={{ width: '31%', marginRight: '2%', marginBottom: 10, alignItems: 'center', paddingVertical: 12, borderRadius: theme.radius.md, backgroundColor: got ? theme.colors.accentSoft : 'transparent', borderWidth: 1, borderColor: got ? theme.colors.accent : theme.colors.border, opacity: got ? 1 : 0.5 }}>
                  <Icon fa={got ? b.fa : 'lock'} size={20} color={got ? '#E8692C' : theme.colors.textFaint} />
                  <Text style={[theme.typography.small, { marginTop: 6, fontWeight: '700', color: theme.colors.text, textAlign: 'center' }]} numberOfLines={1}>{t(b.title)}</Text>
                  <Text style={[theme.typography.small, { fontSize: 11 }]}>{t('{n} days', { n: b.days })}</Text>
                </View>
              );
            })}
          </View>
          <Text style={[theme.typography.h3, { marginBottom: 10 }]}>{t('Badges')}</Text>
        </>
      ) : null}

      {status === 'loading' ? (
        <SkeletonGrid count={6} />
      ) : status === 'error' ? (
        <ErrorState onRetry={reload} />
      ) : all.length === 0 ? (
        <EmptyState icon="trophy-outline" title={t('No achievements yet')} subtitle={t('Badges will appear here as they are added.')} />
      ) : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' }}>
          {all.map((a) => {
            const unlocked = unlockedIds.has(a._id);
            return (
              <Card
                key={a._id}
                accessibilityLabel={`${a.title}, ${unlocked ? 'unlocked' : 'locked'}`}
                style={{ width: '48%', alignItems: 'center', marginBottom: 12, opacity: unlocked ? 1 : 0.45, paddingVertical: 18 }}
              >
                <Text style={{ fontSize: 30 }}>{a.icon || '🏆'}</Text>
                <Text style={[theme.typography.h4, { marginTop: 8, textAlign: 'center' }]} numberOfLines={2}>{a.title}</Text>
                <Text style={[theme.typography.caption, { textAlign: 'center', marginTop: 4 }]} numberOfLines={2}>{a.description}</Text>
                <PillBadge label={`+${a.xpValue || 0} XP`} tone={unlocked ? 'accent' : 'neutral'} style={{ marginTop: 8 }} />
              </Card>
            );
          })}
        </View>
      )}
    </Screen>
  );
}
