import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, FlatList, TouchableOpacity, Dimensions } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect } from '@react-navigation/native';
import Icon from '../components/Icon';
import Screen from '../components/Screen';
import Card from '../components/Card';
import Button from '../components/Button';
import StoryCard from '../components/StoryCard';
import { SkeletonList } from '../components/Skeleton';
import ErrorState from '../components/ErrorState';
import FadeInUp from '../components/FadeInUp';
import MagicalTitle from '../components/MagicalTitle';
import CategoryIllustration from '../components/CategoryIllustration';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import api from '../api/client';
import { CATEGORIES } from '../data/categories';
import { COUNTRIES } from '../data/countries';
import { useT, useLanguage } from '../i18n';
import { continueReading } from '../utils/readingPosition';

const { width: SCREEN_W } = Dimensions.get('window');

function SectionHeader({ label, title, onPress, actionLabel }) {
  const theme = useTheme();
  const t = useT();
  actionLabel = actionLabel || t('View all');
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 12 }}>
      <View>
        <Text style={theme.typography.label}>{label}</Text>
        <Text style={theme.typography.h2}>{title}</Text>
      </View>
      {onPress ? (
        <TouchableOpacity
          onPress={onPress}
          hitSlop={theme.hitSlop}
          accessibilityRole="button"
          accessibilityLabel={`${actionLabel}: ${title}`}
          style={{ minHeight: 44, justifyContent: 'center' }}
        >
          <Text style={[theme.typography.body, { color: theme.colors.accent, fontWeight: '700' }]}>{actionLabel} →</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

// "Tale of the Day" — one tale for everyone, changes at midnight.
function DailyTale({ story, onPress }) {
  const theme = useTheme();
  const t = useT();
  return (
    <FadeInUp distance={14}>
      <TouchableOpacity activeOpacity={0.9} onPress={onPress} accessibilityRole="button" accessibilityLabel={`${t('Tale of the Day')}: ${story.title}`}
        style={{ borderRadius: theme.radius.lg, overflow: 'hidden', marginBottom: 24, minHeight: 190, ...theme.shadow.card }}>
        {story.coverImage?.url ? (
          <Image source={{ uri: story.coverImage.url }} style={{ position: 'absolute', width: '100%', height: '100%' }} contentFit="cover" cachePolicy="memory-disk" transition={200} />
        ) : null}
        <LinearGradient colors={['rgba(8,14,24,0.15)', 'rgba(8,14,24,0.55)', 'rgba(8,14,24,0.92)']} style={{ flex: 1, padding: 16, justifyContent: 'flex-end', minHeight: 190 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', backgroundColor: theme.colors.accent, paddingVertical: 4, paddingHorizontal: 10, borderRadius: 999, marginBottom: 10 }}>
            <Icon fa="sun" size={12} color={theme.colors.onAccent} />
            <Text style={{ color: theme.colors.onAccent, fontSize: 11, fontWeight: '800', letterSpacing: 1, marginLeft: 6 }}>{t('TALE OF THE DAY')}</Text>
          </View>
          <Text style={[theme.typography.h2, { color: '#FFF8E7' }]} numberOfLines={2}>{story.title}</Text>
          <Text style={{ color: '#E9DFC8', marginTop: 4, fontSize: 14, lineHeight: 20 }} numberOfLines={2}>{story.shortDescription}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 10 }}>
            <Icon fa="location-dot" size={12} color="#E2B84A" />
            <Text style={{ color: '#E2B84A', fontSize: 12, marginLeft: 6, fontWeight: '700' }}>{t(story.country)}</Text>
            <View style={{ flex: 1 }} />
            <Text style={{ color: '#FFF8E7', fontWeight: '700', fontSize: 13 }}>{t('Read now')}  </Text>
            <Icon fa="arrow-right" size={12} color="#FFF8E7" />
          </View>
        </LinearGradient>
      </TouchableOpacity>
    </FadeInUp>
  );
}

// Tales started on this phone and not finished.
function ContinueRow({ items, onOpen }) {
  const theme = useTheme();
  const t = useT();
  if (!items.length) return null;
  return (
    <>
      <SectionHeader label={t('Pick up the thread')} title={t('Continue Reading')} />
      <FlatList
        data={items}
        horizontal
        showsHorizontalScrollIndicator={false}
        keyExtractor={(e) => e.slug}
        style={{ marginBottom: 24 }}
        renderItem={({ item }) => (
          <TouchableOpacity onPress={() => onOpen(item.slug)} activeOpacity={0.85} accessibilityRole="button" accessibilityLabel={`${t('Continue')} ${item.title}`}
            style={{ width: 200, marginRight: 12, borderRadius: theme.radius.md, overflow: 'hidden', backgroundColor: theme.colors.surface, borderWidth: 1, borderColor: theme.colors.border }}>
            {item.cover ? (
              <Image source={{ uri: item.cover }} style={{ width: '100%', height: 96 }} contentFit="cover" cachePolicy="memory-disk" />
            ) : (
              <View style={{ height: 96, backgroundColor: theme.colors.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
                <Icon fa="book-open" size={28} color={theme.colors.accent} />
              </View>
            )}
            <View style={{ padding: 10 }}>
              <Text style={theme.typography.h4} numberOfLines={1}>{item.title}</Text>
              <View style={{ height: 4, borderRadius: 2, backgroundColor: theme.colors.border, marginTop: 8, overflow: 'hidden' }}>
                <View style={{ height: 4, width: `${Math.round(item.ratio * 100)}%`, backgroundColor: theme.colors.accent }} />
              </View>
              <Text style={[theme.typography.small, { marginTop: 4 }]}>{t('{n}% read', { n: Math.round(item.ratio * 100) })}</Text>
            </View>
          </TouchableOpacity>
        )}
      />
    </>
  );
}

export default function HomeScreen({ navigation }) {
  const theme = useTheme();
  const t = useT();
  const { lang } = useLanguage();
  const { user } = useAuth();
  const [daily, setDaily] = useState(null);
  const [resume, setResume] = useState([]);
  const [featured, setFeatured] = useState([]);
  const [recent, setRecent] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [heroIdx, setHeroIdx] = useState(0);

  const load = useCallback(async () => {
    setError(false);
    try {
      const [featRes, recentRes] = await Promise.all([
        api.get('/stories/featured'),
        api.get('/stories', { params: { limit: 6, sort: '-createdAt' } }),
      ]);
      setFeatured(featRes.data.data || []);
      setRecent(recentRes.data.data || []);
      // Older servers have no /daily — the section simply doesn't show.
      api.get('/stories/daily').then((r) => setDaily(r.data.data || null)).catch(() => {});
    } catch (err) {
      setError(true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang]);

  useEffect(() => { load(); }, [load]);
  useFocusEffect(useCallback(() => { continueReading().then(setResume); }, []));

  useEffect(() => {
    if (!featured.length) return;
    const timer = setInterval(() => setHeroIdx((i) => (i + 1) % Math.min(featured.length, 5)), 5000);
    return () => clearInterval(timer);
  }, [featured.length]);

  const onRefresh = () => { setRefreshing(true); load(); };

  const heroStory = featured[heroIdx] || featured[0];
  const hour = new Date().getHours();
  const greeting = hour < 12 ? t('Good morning') : hour < 17 ? t('Good afternoon') : t('Good evening');
  const streak = user?.readingStreak?.current || 0;
  const subtitle = user ? `${greeting}, ${user.name?.split(' ')[0] || ''}` : t('Living archive of world folklore');

  if (loading) {
    return (
      <Screen titleNode={<MagicalTitle title="GathaLok" subtitle={t('Living archive of world folklore')} />} scroll>
        <SkeletonList count={4} />
      </Screen>
    );
  }

  if (error) {
    return (
      <Screen titleNode={<MagicalTitle title="GathaLok" />} scroll refreshing={refreshing} onRefresh={onRefresh}>
        <ErrorState message={t("Couldn't reach the archive. Check your internet connection.")} onRetry={load} />
        {user ? (
          <Button title={t('Read downloaded tales')} icon="download-outline" variant="outline" onPress={() => navigation.navigate('ProfileTab', { screen: 'Downloads' })} style={{ alignSelf: 'center', marginTop: 12 }} />
        ) : null}
      </Screen>
    );
  }

  return (
    <Screen titleNode={<MagicalTitle title="GathaLok" subtitle={subtitle} />} scroll refreshing={refreshing} onRefresh={onRefresh}>
      {/* Reading streak */}
      {user && streak > 0 ? (
        <TouchableOpacity onPress={() => navigation.navigate('ProfileTab', { screen: 'Achievements' })} activeOpacity={0.85} accessibilityRole="button"
          style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', backgroundColor: theme.colors.accentSoft, borderRadius: 999, paddingVertical: 6, paddingHorizontal: 12, marginBottom: 16 }}>
          <Icon fa="fire" size={14} color="#E8692C" />
          <Text style={[theme.typography.small, { marginLeft: 6, color: theme.colors.text, fontWeight: '700' }]}>
            {streak === 1 ? t('1 day reading streak') : t('{n} day reading streak', { n: streak })}
          </Text>
        </TouchableOpacity>
      ) : null}

      {daily ? <DailyTale story={daily} onPress={() => navigation.navigate('StoryDetail', { slug: daily.slug })} /> : null}

      <ContinueRow items={resume} onOpen={(slug) => navigation.navigate('StoryDetail', { slug })} />

      {/* Categories — round illustrated chips, one horizontal scrolling row at the top */}
      <SectionHeader label={t('Discover')} title={t('Browse by Category')} />
      <FlatList
        data={CATEGORIES}
        horizontal
        showsHorizontalScrollIndicator={false}
        keyExtractor={(c) => c.slug}
        // vertical padding gives the colour glow room (the list clips its content)
        contentContainerStyle={{ paddingRight: 8, paddingVertical: 2 }}
        style={{ marginBottom: 24 }}
        renderItem={({ item }) => (
          <TouchableOpacity
            activeOpacity={0.75}
            onPress={() => navigation.navigate('ExploreTab', { category: item.slug })}
            accessibilityRole="button"
            accessibilityLabel={t('Browse {name}', { name: t(item.name) })}
            style={{ width: 128, alignItems: 'center' }}
          >
            <CategoryIllustration slug={item.slug} color={item.color} size={100} glow />
            <Text
              style={[theme.typography.small, { marginTop: 0, textAlign: 'center', textTransform: 'none', fontSize: 12, fontWeight: '600', color: theme.colors.text }]}
              numberOfLines={2}
            >
              {t(item.name)}
            </Text>
          </TouchableOpacity>
        )}
      />

      {/* Hero — rotating featured story */}
      {heroStory ? (
        <FadeInUp distance={14}>
        <Card onPress={() => navigation.navigate('StoryDetail', { slug: heroStory.slug })} accessibilityLabel={`${t("Featured story")}: ${heroStory.title}`} style={{ padding: 0, overflow: 'hidden', marginBottom: 24 }}>
          <Image
            source={{ uri: heroStory.coverImage?.url || 'https://ui-avatars.com/api/?name=' + encodeURIComponent(heroStory.title) + '&size=600&background=1E1736&color=B78C3E' }}
            style={{ width: '100%', height: 200 }}
            contentFit="cover"
          />
          <View style={{ padding: 14 }}>
            <Text style={theme.typography.label}>✦ {t('Featured')}</Text>
            <Text style={theme.typography.h2} numberOfLines={2}>{heroStory.title}</Text>
            <Text style={[theme.typography.bodyMuted, { marginTop: 4 }]} numberOfLines={2}>{heroStory.shortDescription}</Text>
          </View>
          {featured.length > 1 ? (
            <View style={{ flexDirection: 'row', justifyContent: 'center', paddingBottom: 12 }}>
              {featured.slice(0, 5).map((_, i) => (
                <View key={i} style={{
                  width: i === heroIdx ? 16 : 6, height: 6, borderRadius: 3, marginHorizontal: 3,
                  backgroundColor: i === heroIdx ? theme.colors.accent : theme.colors.border,
                }} />
              ))}
            </View>
          ) : null}
        </Card>
        </FadeInUp>
      ) : null}

      {/* Recently added — moved up per feedback: fresh content first */}
      {recent.length > 0 ? (
        <>
          <SectionHeader label={t('Fresh from the Archives')} title={t('Recently Added')} onPress={() => navigation.navigate('ExploreTab', { sort: '-createdAt' })} />
          {recent.map((s) => (
            <StoryCard key={s._id} story={s} onPress={() => navigation.navigate('StoryDetail', { slug: s.slug })} />
          ))}
        </>
      ) : null}

      {/* Explore by region */}
      <SectionHeader label={t('Explore by Region')} title={t('Journey Across the World')} onPress={() => navigation.navigate('MapTab')} actionLabel={t('View Realms')} />
      <FlatList
        data={COUNTRIES.slice(0, 8)}
        horizontal
        showsHorizontalScrollIndicator={false}
        keyExtractor={(c) => c.name}
        contentContainerStyle={{ paddingBottom: 4 }}
        renderItem={({ item }) => (
          <Card onPress={() => navigation.navigate('CountryDetail', { countryName: item.name })} style={{ marginRight: 10, alignItems: 'center', width: 108, paddingVertical: 18 }}>
            <Text style={{ fontSize: 30 }}>{item.emoji}</Text>
            <Text style={[theme.typography.h4, { marginTop: 8, textAlign: 'center' }]} numberOfLines={1}>{t(item.name)}</Text>
          </Card>
        )}
        style={{ marginBottom: 24 }}
      />

      {/* CTA */}
      <Card style={{ alignItems: 'center', paddingVertical: 28, marginTop: 4 }}>
        <Text style={{ fontSize: 22 }}>✦</Text>
        <Text style={[theme.typography.h2, { textAlign: 'center', marginTop: 8 }]}>
          {t('Your village has a story the world should hear.')}
        </Text>
        <Text style={[theme.typography.bodyMuted, { textAlign: 'center', marginTop: 8, marginBottom: 18 }]}>
          {t('Help preserve oral heritage from around the world before the last teller falls silent.')}
        </Text>
        {user ? (
          <Button title={t('Share Your Story')} icon="create-outline" onPress={() => navigation.navigate('ProfileTab', { screen: 'Contribute' })} />
        ) : (
          <Button title={t('Create Free Account')} onPress={() => navigation.navigate('Auth', { screen: 'Register' })} />
        )}
      </Card>
    </Screen>
  );
}