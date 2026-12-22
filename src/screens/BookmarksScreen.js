import React, { useState } from 'react';
import { View, Text, TouchableOpacity, TextInput, Share, Switch } from 'react-native';
import Icon from '../components/Icon';
import Screen from '../components/Screen';
import MagicalTitle from '../components/MagicalTitle';
import Chip from '../components/Chip';
import StoryCard from '../components/StoryCard';
import EmptyState from '../components/EmptyState';
import ActionSheet from '../components/ActionSheet';
import { SkeletonList } from '../components/Skeleton';
import ErrorState from '../components/ErrorState';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import useFocusedFetch from '../hooks/useFocusedFetch';
import { haptic } from '../utils/haptics';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useT } from '../i18n';

const WEB = 'https://gathalok.prahladsingh.in';

const ALL = 'All Bookmarks';

// Small labelled action under a bookmark row. 40px tall + hit slop so the
// old 11px "✕ Remove" text is no longer a 14px-high target.
function RowAction({ icon, label, onPress, danger }) {
  const theme = useTheme();
  const color = danger ? theme.colors.danger : theme.colors.textMuted;
  return (
    <TouchableOpacity
      onPress={onPress}
      hitSlop={theme.hitSlop}
      accessibilityRole="button"
      accessibilityLabel={label}
      activeOpacity={0.7}
      style={{ flexDirection: 'row', alignItems: 'center', minHeight: 40, paddingHorizontal: 8 }}
    >
      <Icon name={icon} size={15} color={color} style={{ marginRight: 4 }} />
      <Text style={[theme.typography.small, { color }]}>{label}</Text>
    </TouchableOpacity>
  );
}

export default function BookmarksScreen({ navigation }) {
  const theme = useTheme();
  const toast = useToast();
  const t = useT();
  const { user } = useAuth();
  const elevated = theme.uiStyle === 'elevated';
  const [sharing, setSharing] = useState(false);
  const [active, setActive] = useState(ALL);
  const [creating, setCreating] = useState(false);
  const [newCollectionName, setNewCollectionName] = useState('');
  const [moveTarget, setMoveTarget] = useState(null); // storyId | null
  const [moveNewName, setMoveNewName] = useState('');

  // Refetches on focus so bookmarking / un-bookmarking inside a story is
  // reflected the moment you come back here.
  const { data, status, refreshing, refresh, reload, setData } = useFocusedFetch(
    () => api.get('/bookmarks').then((r) => ({ bookmarks: r.data.data || [], collections: r.data.collections || [ALL], shared: r.data.sharedCollections })),
    []
  );
  const bookmarks = data?.bookmarks || [];
  const collections = data?.collections || [ALL];
  const shared = data?.shared;                 // undefined = server without sharing
  const isShared = !!shared?.includes(active);
  const shareUrl = `${WEB}/u/${user?.username}/c/${encodeURIComponent(active)}`;
  const storyIdOf = (b) => b.story?._id || b.story;

  // Make the open collection public (or private again), then offer the link.
  const toggleShare = async (on) => {
    setSharing(true);
    try {
      const res = await api.patch(`/bookmarks/collections/${encodeURIComponent(active)}/share`, { shared: on });
      setData((prev) => prev && { ...prev, shared: res.data.sharedCollections });
      haptic.success();
      if (on) Share.share({ message: `${t('My reading list on GathaLok')}: ${active}\n${shareUrl}`, url: shareUrl }).catch(() => {});
      else toast(t('This collection is private again.'));
    } catch (err) {
      toast(err.message || t('Could not update the collection.'), 'error');
    } finally { setSharing(false); }
  };
  const countIn = (c) => (c === ALL ? bookmarks.length : bookmarks.filter((b) => (b.collection || ALL) === c).length);
  const filtered = active === ALL ? bookmarks : bookmarks.filter((b) => (b.collection || ALL) === active);

  const inputStyle = {
    flex: 1,
    minHeight: 44,
    borderWidth: elevated ? 1 : theme.border.width,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.md,
    paddingHorizontal: 12,
    color: theme.colors.text,
    backgroundColor: theme.colors.surface,
  };

  const createCollection = async () => {
    const name = newCollectionName.trim();
    if (!name) return;
    try {
      await api.post('/bookmarks/collections', { name });
      setData((prev) => prev && { ...prev, collections: [...new Set([...prev.collections, name])] });
      setActive(name);
      setNewCollectionName('');
      setCreating(false);
      haptic.success();
      toast(t('Collection "{name}" created.', { name }));
    } catch (err) {
      haptic.error();
      toast(err.message || t('Failed to create collection.'), 'error');
    }
  };

  const moveBookmark = async (storyId, collection) => {
    if (!storyId || !collection) return;
    try {
      await api.patch(`/bookmarks/${storyId}/move`, { collection });
      setData((prev) => prev && {
        bookmarks: prev.bookmarks.map((b) => (storyIdOf(b) === storyId ? { ...b, collection } : b)),
        collections: [...new Set([...prev.collections, collection])],
      });
      setMoveTarget(null);
      setMoveNewName('');
      haptic.success();
      toast(t('Moved to {name}.', { name: collection === ALL ? t(ALL) : collection }));
    } catch (err) {
      haptic.error();
      toast('Failed to move bookmark.', 'error');
    }
  };

  const removeBookmark = async (storyId) => {
    try {
      await api.post(`/bookmarks/${storyId}`);
      setData((prev) => prev && { ...prev, bookmarks: prev.bookmarks.filter((b) => storyIdOf(b) !== storyId) });
      haptic.warning();
      toast('Bookmark removed.');
    } catch (err) {
      haptic.error();
      toast('Failed to remove bookmark.', 'error');
    }
  };

  return (
    <Screen
      titleNode={<MagicalTitle title={t('Bookmarks')} subtitle={status === 'ready' && bookmarks.length ? t('{n} saved', { n: bookmarks.length }) : undefined} />}
      scroll
      refreshing={refreshing}
      onRefresh={refresh}
    >
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: 6 }}>
        {collections.map((c) => (
          <Chip
            key={c}
            label={`${c === ALL ? '🔖' : '📁'} ${c === ALL ? t(ALL) : c} (${countIn(c)})`}
            active={active === c}
            onPress={() => setActive(c)}
            style={{ marginBottom: 8 }}
          />
        ))}
        {!creating ? (
          <Chip label={t('New Collection')} icon="add" onPress={() => setCreating(true)} style={{ marginBottom: 8 }} />
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 10, width: '100%' }}>
            <TextInput
              value={newCollectionName}
              onChangeText={setNewCollectionName}
              placeholder={t('Collection name')}
              placeholderTextColor={theme.colors.textFaint}
              autoFocus
              returnKeyType="done"
              onSubmitEditing={createCollection}
              accessibilityLabel={t('New collection name')}
              style={inputStyle}
            />
            <TouchableOpacity
              onPress={createCollection}
              hitSlop={theme.hitSlop}
              accessibilityRole="button"
              accessibilityLabel={t('Create collection')}
              style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 }}
            >
              <Text style={{ color: theme.colors.accent, fontWeight: '700' }}>{t('Create')}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => { setCreating(false); setNewCollectionName(''); }}
              hitSlop={theme.hitSlop}
              accessibilityRole="button"
              accessibilityLabel={t('Cancel')}
              style={{ minHeight: 44, minWidth: 40, alignItems: 'center', justifyContent: 'center' }}
            >
              <Icon name="close" size={18} color={theme.colors.textFaint} />
            </TouchableOpacity>
          </View>
        )}
      </View>

      {shared && status === 'ready' && countIn(active) > 0 ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', padding: 12, marginBottom: 12, borderRadius: theme.radius.md, backgroundColor: theme.colors.accentSoft }}>
          <Icon fa={isShared ? 'globe' : 'lock'} size={16} color={theme.colors.accent} />
          <View style={{ flex: 1, marginLeft: 10 }}>
            <Text style={[theme.typography.h4, { fontSize: 14 }]}>{isShared ? t('Shared reading list') : t('Share this collection')}</Text>
            <Text style={theme.typography.small} numberOfLines={1}>{isShared ? t('Anyone with the link can see it') : t('Only you can see it')}</Text>
          </View>
          {isShared ? (
            <TouchableOpacity onPress={() => Share.share({ message: `${active}\n${shareUrl}`, url: shareUrl }).catch(() => {})} hitSlop={theme.hitSlop} accessibilityLabel={t('Share link')} style={{ padding: 6, marginRight: 6 }}>
              <Icon fa="share-nodes" size={16} color={theme.colors.accent} />
            </TouchableOpacity>
          ) : null}
          <Switch value={isShared} disabled={sharing} onValueChange={toggleShare} trackColor={{ true: theme.colors.accent, false: theme.colors.border }} thumbColor="#fff" />
        </View>
      ) : null}

      {status === 'loading' ? (
        <SkeletonList count={5} />
      ) : status === 'error' ? (
        <ErrorState onRetry={reload} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon="bookmark-outline"
          title={active === ALL ? t('No bookmarks yet') : t('Collection is empty')}
          subtitle={active === ALL ? t('Tap the bookmark icon on any story to save it here.') : t('Move bookmarks here from other collections.')}
          action={active === ALL
            ? { label: t('Explore stories'), onPress: () => navigation.navigate('ExploreTab') }
            : { label: t('Show all bookmarks'), onPress: () => setActive(ALL) }}
        />
      ) : (
        filtered.map((b) => b.story ? (
          <View key={b._id} style={{ marginBottom: 4 }}>
            <StoryCard story={b.story} size="compact" onPress={() => navigation.navigate('StoryDetail', { slug: b.story.slug })} />
            <View style={{ flexDirection: 'row', justifyContent: 'flex-end', marginTop: -6, marginBottom: 8 }}>
              <RowAction icon="folder-outline" label={t('Move')} onPress={() => setMoveTarget(b.story._id)} />
              <RowAction icon="close-circle-outline" label={t('Remove')} danger onPress={() => removeBookmark(b.story._id)} />
            </View>
          </View>
        ) : null)
      )}

      <ActionSheet
        visible={!!moveTarget}
        title={t('Move to collection')}
        onClose={() => { setMoveTarget(null); setMoveNewName(''); }}
        actions={collections.map((c) => ({
          label: c === ALL ? t(ALL) : c,
          icon: c === ALL ? 'bookmark-outline' : 'folder-outline',
          onPress: () => moveBookmark(moveTarget, c),
        }))}
      >
        <TextInput
          value={moveNewName}
          onChangeText={setMoveNewName}
          placeholder={t('Or type a new collection name…')}
          placeholderTextColor={theme.colors.textFaint}
          returnKeyType="done"
          onSubmitEditing={() => moveBookmark(moveTarget, moveNewName.trim())}
          accessibilityLabel={t('New collection name')}
          style={[inputStyle, { flex: 0, marginTop: 8, backgroundColor: theme.colors.bg }]}
        />
      </ActionSheet>
    </Screen>
  );
}
