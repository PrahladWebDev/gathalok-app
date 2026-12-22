import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, FlatList, ActivityIndicator, RefreshControl, TouchableOpacity, Keyboard } from 'react-native';
import Icon from '../components/Icon';
import Screen from '../components/Screen';
import MagicalTitle from '../components/MagicalTitle';
import Input from '../components/Input';
import Chip from '../components/Chip';
import StoryCard from '../components/StoryCard';
import ErrorState from '../components/ErrorState';
import EmptyState from '../components/EmptyState';
import { SkeletonGrid } from '../components/Skeleton';
import { useTheme } from '../context/ThemeContext';
import { useT, useLanguage } from '../i18n';
import api from '../api/client';
import { CATEGORIES } from '../data/categories';
import { getRecentSearches, addRecentSearch, clearRecentSearches } from '../utils/recentSearches';

const SORTS = [
  { value: '-createdAt', label: 'Newest', fa: 'clock' },
  { value: '-views', label: 'Most Viewed', fa: 'fire' },
  { value: '-averageRating', label: 'Top Rated', fa: 'star' },
  { value: '-likesCount', label: 'Most Liked', fa: 'heart' },
  { value: 'title', label: 'A–Z', fa: 'arrow-down-a-z' },
];

// Tale length (the server measures the text): short < 3 min, medium 3–8, long > 8.
const LENGTHS = [
  { value: '', label: 'Any length' },
  { value: 'short', label: 'Quick read' },
  { value: 'medium', label: '3–8 min' },
  { value: 'long', label: 'Long tale' },
];

export default function ExploreScreen({ navigation, route }) {
  const theme = useTheme();
  const t = useT();
  const { lang } = useLanguage();
  const [search, setSearch] = useState(route.params?.search || '');
  const [category, setCategory] = useState(route.params?.category || '');
  const [country, setCountry] = useState(route.params?.country || '');
  const [tag, setTag] = useState(route.params?.tag || '');
  const [sort, setSort] = useState(route.params?.sort || '-createdAt');
  const [length, setLength] = useState('');
  const [stories, setStories] = useState([]);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(false);
  const [recent, setRecent] = useState([]);
  const [searchFocused, setSearchFocused] = useState(false);
  const debounceRef = useRef(null);
  // Every new search gets a number; an answer for an older number is ignored,
  // so typing fast can never show the results of an earlier word.
  const reqId = useRef(0);
  // Set at once (not on the next render), so "load more" can't fire twice.
  const moreBusy = useRef(false);

  useEffect(() => { getRecentSearches().then(setRecent); }, []);

  // Picking a category/country/tag from another screen passes route params on
  // an already-mounted screen — React Navigation doesn't remount, so listen
  // for param changes instead of only reading them once.
  useEffect(() => {
    if (route.params?.category !== undefined) setCategory(route.params.category);
    if (route.params?.search !== undefined) setSearch(route.params.search);
    if (route.params?.sort !== undefined) setSort(route.params.sort);
    if (route.params?.country !== undefined) setCountry(route.params.country);
    if (route.params?.tag !== undefined) setTag(route.params.tag);
  }, [route.params]);

  // silent: refetch page 1 without dropping back to the skeleton (pull-to-refresh).
  const fetchStories = useCallback(async (pageNum = 1, append = false, silent = false) => {
    const id = append ? reqId.current : ++reqId.current;
    if (append) { moreBusy.current = true; setLoadingMore(true); } else if (!silent) setLoading(true);
    if (!append) setError(false);
    try {
      const params = { page: pageNum, limit: 12, sort };
      if (search) params.search = search;
      if (category) params.category = category;
      if (country) params.country = country;
      if (tag) params.tag = tag;
      if (length) params.length = length;
      const res = await api.get('/stories', { params });
      if (id !== reqId.current) return;           // a newer search started meanwhile
      const list = res.data.data || [];
      setStories((prev) => (append ? [...prev, ...list.filter((s) => !prev.some((p) => p._id === s._id))] : list));
      setPages(res.data.pagination?.pages || 1);
      setTotal(res.data.pagination?.total || 0);
      setPage(pageNum);
      if (search && pageNum === 1) addRecentSearch(search).then(setRecent);
    } catch (err) {
      if (id !== reqId.current) return;
      // A failed request must not look like "no results" — track it separately.
      if (!append) { setStories([]); setError(true); }
    } finally {
      if (id === reqId.current) {
        setLoading(false);
        setLoadingMore(false);
      }
      if (append) moreBusy.current = false;
    }
  }, [search, category, country, tag, sort, length, lang]);

  useEffect(() => {
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => fetchStories(1, false), search ? 450 : 0);
    return () => clearTimeout(debounceRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, category, country, tag, sort, length, lang]);

  const loadMore = () => {
    if (moreBusy.current || loading || page >= pages) return;
    fetchStories(page + 1, true);
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchStories(1, false, true);
    setRefreshing(false);
  };

  const hasFilters = !!search || !!category || !!country || !!tag || !!length || sort !== '-createdAt';
  const clearFilters = () => { setSearch(''); setCategory(''); setCountry(''); setTag(''); setLength(''); setSort('-createdAt'); };
  const showRecent = searchFocused && !search && recent.length > 0;

  const Header = (
    <View>
      <MagicalTitle title={t('Explore')} subtitle={loading ? t('Searching the archives…') : t('{n} stories', { n: total.toLocaleString() })} />
      <Input
        placeholder={t('Title, creature, place…')}
        value={search}
        onChangeText={setSearch}
        onFocus={() => setSearchFocused(true)}
        onBlur={() => setSearchFocused(false)}
        returnKeyType="search"
        onSubmitEditing={() => { Keyboard.dismiss(); if (search) addRecentSearch(search).then(setRecent); }}
        leftIcon="search-outline"
        containerStyle={{ marginBottom: 10 }}
      />
      {showRecent ? (
        <View style={{ marginBottom: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
            <Text style={theme.typography.small}>{t('Recent searches')}</Text>
            <TouchableOpacity onPress={() => clearRecentSearches().then(setRecent)} hitSlop={theme.hitSlop}>
              <Text style={[theme.typography.small, { color: theme.colors.accent }]}>{t('Clear')}</Text>
            </TouchableOpacity>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {recent.map((q) => (
              <TouchableOpacity key={q} onPress={() => { setSearch(q); Keyboard.dismiss(); }} accessibilityRole="button" accessibilityLabel={`${t('Search')} ${q}`}
                style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 6, paddingHorizontal: 10, marginRight: 6, marginBottom: 6, borderRadius: 999, backgroundColor: theme.colors.surfaceAlt || theme.colors.accentSoft }}>
                <Icon fa="clock-rotate-left" size={12} color={theme.colors.textMuted} />
                <Text style={[theme.typography.small, { marginLeft: 6, color: theme.colors.text }]}>{q}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      ) : null}
      {country || tag ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: 10 }}>
          {country ? <Chip label={`📍 ${t(country)}`} active onPress={() => setCountry('')} icon="close" /> : null}
          {tag ? <Chip label={`#${tag}`} active onPress={() => setTag('')} icon="close" /> : null}
        </View>
      ) : null}
      <FlatList
        data={[{ slug: '', name: t('All') }, ...CATEGORIES]}
        horizontal
        showsHorizontalScrollIndicator={false}
        keyExtractor={(c) => c.slug || 'all'}
        renderItem={({ item }) => (
          <Chip
            label={item.icon ? `${item.icon} ${t(item.name)}` : item.name}
            active={category === item.slug}
            onPress={() => setCategory(category === item.slug ? '' : item.slug)}
          />
        )}
        style={{ marginBottom: 10, flexGrow: 0 }}
      />
      <FlatList
        data={SORTS}
        horizontal
        showsHorizontalScrollIndicator={false}
        keyExtractor={(s) => s.value}
        renderItem={({ item }) => (
          <Chip small label={t(item.label)} active={sort === item.value} onPress={() => setSort(item.value)} />
        )}
        style={{ marginBottom: 8, flexGrow: 0 }}
      />
      <FlatList
        data={LENGTHS}
        horizontal
        showsHorizontalScrollIndicator={false}
        keyExtractor={(s) => s.value || 'any'}
        renderItem={({ item }) => (
          <Chip small label={t(item.label)} active={length === item.value} onPress={() => setLength(item.value)} />
        )}
        style={{ marginBottom: 14, flexGrow: 0 }}
      />
      {hasFilters && !loading ? (
        <TouchableOpacity onPress={clearFilters} style={{ alignSelf: 'flex-start', marginBottom: 10, flexDirection: 'row', alignItems: 'center' }} hitSlop={theme.hitSlop}>
          <Icon fa="filter-circle-xmark" size={14} color={theme.colors.accent} />
          <Text style={[theme.typography.small, { color: theme.colors.accent, marginLeft: 6 }]}>{t('Clear filters')}</Text>
        </TouchableOpacity>
      ) : null}
      {loading ? <SkeletonGrid count={6} /> : null}
    </View>
  );

  return (
    <Screen padded>
      {!loading && stories.length === 0 ? (
        <View style={{ flex: 1 }}>
          {Header}
          {error ? (
            <ErrorState onRetry={() => fetchStories(1, false)} />
          ) : (
            <EmptyState
              icon="moon-outline"
              title={t('No stories found')}
              subtitle={hasFilters ? t('Try adjusting your filters or search for something else.') : t('The archive is quiet for now. Check back soon.')}
              action={hasFilters ? { label: t('Clear filters'), onPress: clearFilters } : undefined}
            />
          )}
        </View>
      ) : (
        <FlatList
          data={loading ? [] : stories}
          keyExtractor={(s) => s._id}
          renderItem={({ item }) => (
            <StoryCard story={item} onPress={() => navigation.navigate('StoryDetail', { slug: item.slug })} />
          )}
          ListHeaderComponent={Header}
          keyboardShouldPersistTaps="handled"
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.colors.accent} colors={[theme.colors.accent]} />}
          onEndReachedThreshold={0.4}
          onEndReached={loadMore}
          contentContainerStyle={{ paddingBottom: theme.layout.tabBarInset }}
          showsVerticalScrollIndicator={false}
          ListFooterComponent={loadingMore ? <ActivityIndicator color={theme.colors.accent} style={{ marginVertical: 16 }} /> : null}
        />
      )}
    </Screen>
  );
}
