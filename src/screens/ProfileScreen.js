import React, { useCallback } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect } from '@react-navigation/native';
import Icon from '../components/Icon';
import Screen from '../components/Screen';
import MagicalTitle from '../components/MagicalTitle';
import Card from '../components/Card';
import Button from '../components/Button';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useNotifications } from '../context/NotificationsContext';
import { useT } from '../i18n';
import { haptic } from '../utils/haptics';

// One menu row: a Font Awesome icon in a soft tile, the label, an optional
// count badge, and a chevron.
function Row({ fa, regular, label, onPress, danger, badge, last }) {
  const theme = useTheme();
  const tint = danger ? theme.colors.danger : theme.colors.accent;
  return (
    <TouchableOpacity
      onPress={() => { haptic.select(); onPress && onPress(); }}
      accessibilityRole="button"
      accessibilityLabel={badge ? `${label}, ${badge}` : label}
      hitSlop={theme.hitSlop}
      activeOpacity={0.7}
      style={{ flexDirection: 'row', alignItems: 'center', minHeight: 54, paddingVertical: 10, borderBottomWidth: last ? 0 : 1, borderBottomColor: theme.colors.border }}
    >
      <View style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: danger ? theme.colors.dangerSoft : theme.colors.accentSoft, alignItems: 'center', justifyContent: 'center', marginRight: 12 }}>
        <Icon fa={fa} solid={!regular} size={17} color={tint} />
      </View>
      <Text style={[theme.typography.body, { flex: 1, fontWeight: '600' }, danger && { color: theme.colors.danger }]}>{label}</Text>
      {badge ? (
        <View style={{ minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, backgroundColor: theme.colors.danger, alignItems: 'center', justifyContent: 'center', marginRight: 8 }}>
          <Text style={{ color: '#fff', fontSize: 12, fontWeight: '800' }}>{badge > 99 ? '99+' : badge}</Text>
        </View>
      ) : null}
      {!danger ? <Icon name="chevron-forward" size={14} color={theme.colors.textFaint} /> : null}
    </TouchableOpacity>
  );
}

function Stat({ fa, color, value, label }) {
  const theme = useTheme();
  return (
    <Card style={{ flex: 1, alignItems: 'center', paddingVertical: 14, marginHorizontal: 4 }}>
      <Icon fa={fa} size={16} color={color || theme.colors.accent} />
      <Text style={[theme.typography.h2, { marginTop: 6 }]}>{value}</Text>
      <Text style={[theme.typography.caption, { fontSize: 12 }]} numberOfLines={1}>{label}</Text>
    </Card>
  );
}

export default function ProfileScreen({ navigation }) {
  const theme = useTheme();
  const t = useT();
  const { user, logout, becomeContributor, refreshUser } = useAuth();
  const { unread, refreshUnread } = useNotifications();
  const toast = useToast();

  // Fresh stats and streak each time the tab opens.
  useFocusEffect(useCallback(() => {
    if (user) { refreshUser().catch(() => {}); refreshUnread(); }
  }, [user?._id])); // eslint-disable-line react-hooks/exhaustive-deps

  if (!user) {
    return (
      <Screen titleNode={<MagicalTitle title={t('Profile')} />} scroll>
        <Card style={{ alignItems: 'center', paddingVertical: 36 }}>
          <Icon fa="circle-user" solid={false} size={56} color={theme.colors.accent} />
          <Text style={[theme.typography.h2, { marginTop: 12 }]}>{t('Sign in to GathaLok')}</Text>
          <Text style={[theme.typography.bodyMuted, { textAlign: 'center', marginTop: 6, marginBottom: 18 }]}>
            {t('Track your reading journey, bookmark stories, and contribute legends of your own.')}
          </Text>
          <Button title={t('Sign In')} onPress={() => navigation.navigate('Auth', { screen: 'Login' })} />
        </Card>
        <Card style={{ marginTop: 16, paddingVertical: 4 }}>
          <Row fa="cloud-arrow-down" label={t('Downloaded tales')} onPress={() => navigation.navigate('Downloads')} />
          <Row fa="gear" label={t('Settings')} onPress={() => navigation.navigate('Settings')} last />
        </Card>
      </Screen>
    );
  }

  const handleBecomeContributor = async () => {
    try {
      await becomeContributor();
      haptic.success();
      toast(t('You are now a Contributor!'));
    } catch (err) {
      haptic.error();
      toast(err.message || t('Failed to upgrade.'), 'error');
    }
  };

  const streak = user.readingStreak?.current || 0;
  const best = user.readingStreak?.best || 0;
  const isWriter = user.role === 'contributor' || user.role === 'admin';

  return (
    <Screen titleNode={<MagicalTitle title={t('Profile')} />} scroll>
      {/* Header card */}
      <View style={{ borderRadius: theme.radius.lg, overflow: 'hidden', marginBottom: 16, ...theme.shadow.card }}>
        <LinearGradient colors={[theme.colors.accent, theme.colors.accentSoft]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ height: 70 }} />
        <View style={{ backgroundColor: theme.colors.surface, alignItems: 'center', paddingBottom: 18, borderWidth: 1, borderTopWidth: 0, borderColor: theme.colors.border, borderBottomLeftRadius: theme.radius.lg, borderBottomRightRadius: theme.radius.lg }}>
          <TouchableOpacity onPress={() => navigation.navigate('Settings')} activeOpacity={0.85} accessibilityLabel={t('Edit profile')}
            style={{
              marginTop: -40, width: 84, height: 84, borderRadius: 42, backgroundColor: theme.colors.accentSoft,
              alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: theme.colors.surface, overflow: 'hidden',
            }}>
            {user.avatar?.url ? (
              <Image source={{ uri: user.avatar.url }} style={{ width: 84, height: 84 }} cachePolicy="memory-disk" />
            ) : (
              <Text style={{ fontSize: 30, fontWeight: '700', color: theme.colors.accent }}>{user.name?.[0]?.toUpperCase()}</Text>
            )}
          </TouchableOpacity>
          <Text style={[theme.typography.h2, { marginTop: 10 }]}>{user.name}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 2 }}>
            <Text style={theme.typography.bodyMuted}>@{user.username}</Text>
            <View style={{ marginLeft: 8, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, backgroundColor: theme.colors.accentSoft }}>
              <Text style={[theme.typography.small, { color: theme.colors.accent, fontWeight: '700', textTransform: 'capitalize' }]}>{t(user.role)}</Text>
            </View>
          </View>
          {user.bio ? <Text style={[theme.typography.body, { textAlign: 'center', marginTop: 8, paddingHorizontal: 18 }]}>{user.bio}</Text> : null}
        </View>
      </View>

      {/* Stats */}
      <View style={{ flexDirection: 'row', marginBottom: 16, marginHorizontal: -4 }}>
        <Stat fa="fire" color="#E8692C" value={streak} label={t('Day streak')} />
        <Stat fa="book-open" value={user.storiesRead || 0} label={t('Read')} />
        <Stat fa="earth-asia" value={user.countriesExplored?.length || 0} label={t('Countries')} />
        <Stat fa="heart" color="#D64545" value={user.likesReceived || 0} label={t('Likes')} />
      </View>
      {best > 1 ? (
        <Text style={[theme.typography.small, { textAlign: 'center', marginTop: -6, marginBottom: 16 }]}>
          {t('Best streak: {n} days', { n: best })}
        </Text>
      ) : null}

      <Card style={{ marginBottom: 16, paddingVertical: 2 }}>
        <Row fa="bell" regular label={t('Notifications')} badge={unread} onPress={() => navigation.navigate('Notifications')} />
        <Row fa="bookmark" regular label={t('Bookmarks')} onPress={() => navigation.navigate('Bookmarks')} />
        <Row fa="cloud-arrow-down" label={t('Downloaded tales')} onPress={() => navigation.navigate('Downloads')} />
        <Row fa="clock-rotate-left" label={t('Reading History')} onPress={() => navigation.navigate('History')} />
        <Row fa="user-group" label={t('Following')} onPress={() => navigation.navigate('Following')} />
        <Row fa="trophy" label={t('Achievements')} onPress={() => navigation.navigate('Achievements')} last />
      </Card>

      {isWriter ? (
        <Card style={{ marginBottom: 16, paddingVertical: 2 }}>
          <Row fa="feather-pointed" label={t('Submit a Story')} onPress={() => navigation.navigate('Contribute')} />
          <Row fa="pen-to-square" regular label={t('My Contributions')} onPress={() => navigation.navigate('Contributions')} />
          <Row fa="id-badge" regular label={t('View Public Profile')} onPress={() => navigation.navigate('PublicProfile', { username: user.username })} last />
        </Card>
      ) : null}

      {user.role === 'user' ? (
        <Card style={{ marginBottom: 16, alignItems: 'center', paddingVertical: 22 }}>
          <Icon fa="scroll" size={26} color={theme.colors.accent} />
          <Text style={[theme.typography.h3, { marginTop: 8, textAlign: 'center' }]}>{t('Become a Contributor')}</Text>
          <Text style={[theme.typography.bodyMuted, { textAlign: 'center', marginTop: 4, marginBottom: 14 }]}>
            {t("It's free and takes just one tap — start submitting stories today.")}
          </Text>
          <Button title={t('Become a Contributor')} onPress={handleBecomeContributor} />
        </Card>
      ) : null}

      <Card style={{ paddingVertical: 2, marginBottom: 24 }}>
        {user.role === 'admin' ? (
          <Row fa="shield-halved" label={t('Admin Dashboard')} onPress={() => navigation.navigate('AdminDashboard')} />
        ) : null}
        <Row fa="gear" label={t('Settings')} onPress={() => navigation.navigate('Settings')} />
        <Row fa="right-from-bracket" label={t('Sign Out')} danger onPress={logout} last />
      </Card>
    </Screen>
  );
}
