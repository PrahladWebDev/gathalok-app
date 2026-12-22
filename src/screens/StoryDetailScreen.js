import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, ActivityIndicator, Linking, Alert, Animated } from 'react-native';
import { Image } from 'expo-image';
import Icon from '../components/Icon';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Card from '../components/Card';
import Button from '../components/Button';
import PillBadge from '../components/PillBadge';
import Input from '../components/Input';
import Stars from '../components/Stars';
import StoryCard from '../components/StoryCard';
import FollowButton from '../components/FollowButton';
import { DetailSkeleton } from '../components/Skeleton';
import ErrorState from '../components/ErrorState';
import ActionSheet from '../components/ActionSheet';
import IconButton from '../components/IconButton';
import ListenBar from '../components/ListenBar';
import StoryContent from '../components/StoryContent';
import ReadingTools from '../components/ReadingTools';
import PictureZoom from '../components/PictureZoom';
import StoryActionBar from '../components/StoryActionBar';
import ShareCardSheet from '../components/ShareCardSheet';
import useTextSize from '../hooks/useTextSize';
import { storyBlocks, blocksToWords, readingMinutes } from '../utils/storyHtml';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useT, useLanguage } from '../i18n';
import api from '../api/client';
import { getCategory } from '../data/categories';
import { haptic } from '../utils/haptics';
import { getPosition, savePosition } from '../utils/readingPosition';
import * as Offline from '../utils/offlineStories';

const WEB = 'https://gathalok.prahladsingh.in';
const COMMENTS_PAGE = 20;

// Report reasons, shown in a bottom ActionSheet (a real Modal, so it sits
// above the scroll view and the tab bar on every platform).
const REPORT_REASONS = [
  { value: 'spam', label: 'Spam', icon: 'megaphone-outline' },
  { value: 'inaccurate', label: 'Inaccurate', icon: 'alert-circle-outline' },
  { value: 'offensive', label: 'Offensive', icon: 'hand-left-outline' },
  { value: 'copyright', label: 'Copyright', icon: 'document-lock-outline' },
  { value: 'other', label: 'Other', icon: 'ellipsis-horizontal-outline' },
];

function ReadingText({ text, style, scale = 1 }) {
  const theme = useTheme();
  if (!text) return null;
  // Source content often has a line break after nearly every sentence.
  // React Native renders every \n as a real visual line, unlike a browser
  // (which collapses whitespace) — so naive rendering produces a wall of
  // disconnected one-liners instead of flowing prose. Fix: treat a blank
  // line as a real paragraph break, and collapse any other line break
  // (a soft wrap in the source) into a normal space.
  const paragraphs = text
    .split(/\n\s*\n+/)
    .map((p) => p.replace(/\s*\n\s*/g, ' ').trim())
    .filter(Boolean);
  return (
    <>
      {paragraphs.map((p, i) => (
        <Text key={i} style={[theme.typography.body, { fontSize: 16 * scale, lineHeight: 26 * scale }, style, i > 0 && { marginTop: 14 }]}>{p}</Text>
      ))}
    </>
  );
}

function CommentItem({ comment, onLike, onDelete, onReport, requireAuth, storyId, currentUserId, depth = 0 }) {
  const theme = useTheme();
  const t = useT();
  const toast = useToast();
  const mine = currentUserId && comment.author?._id === currentUserId;
  const isReply = depth > 0;
  const avatarSize = isReply ? 28 : 36;

  const [replyCount, setReplyCount] = useState(comment.replyCount || 0);
  const [showReplyBox, setShowReplyBox] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [replyLoading, setReplyLoading] = useState(false);
  const [replies, setReplies] = useState([]);
  const [repliesLoaded, setRepliesLoaded] = useState(false);
  const [showReplies, setShowReplies] = useState(false);
  const [loadingReplies, setLoadingReplies] = useState(false);

  const fetchReplies = async () => {
    setLoadingReplies(true);
    try {
      const res = await api.get(`/comments/${storyId}`, { params: { parent: comment._id } });
      setReplies(res.data.data || []);
      setRepliesLoaded(true);
      setShowReplies(true);
    } catch (err) { toast('Failed to load replies.', 'error'); }
    setLoadingReplies(false);
  };

  const toggleReplies = () => {
    if (showReplies) { setShowReplies(false); return; }
    if (repliesLoaded) { setShowReplies(true); return; }
    fetchReplies();
  };

  const submitReply = async () => {
    if (!requireAuth()) return;
    if (!replyText.trim()) return;
    setReplyLoading(true);
    try {
      const res = await api.post(`/comments/${storyId}`, { content: replyText.trim(), parent: comment._id });
      setReplyCount((c) => c + 1);
      if (repliesLoaded) {
        setReplies((prev) => [res.data.data, ...prev]);
        setShowReplies(true);
      } else {
        // Older replies haven't been fetched yet — load the full list
        // (it already includes the new one) instead of showing just one.
        await fetchReplies();
      }
      setReplyText('');
      setShowReplyBox(false);
      toast('Reply posted!');
    } catch (err) { toast('Failed to post reply.', 'error'); }
    setReplyLoading(false);
  };

  const likeReply = async (id) => {
    const count = await onLike(id);
    if (typeof count === 'number') {
      setReplies((prev) => prev.map((r) => (r._id === id ? { ...r, likeCount: count } : r)));
    }
  };

  const deleteReply = async (id) => {
    const ok = await onDelete(id);
    if (ok) {
      setReplies((prev) => prev.filter((r) => r._id !== id));
      setReplyCount((c) => Math.max(0, c - 1));
    }
  };

  return (
    <View style={{ flexDirection: 'row', marginBottom: 16 }}>
      <View style={{
        width: avatarSize, height: avatarSize, borderRadius: avatarSize / 2, backgroundColor: theme.colors.accentSoft,
        alignItems: 'center', justifyContent: 'center', marginRight: 10,
        borderWidth: theme.border.width, borderColor: theme.colors.text,
      }}>
        {comment.author?.avatar?.url ? (
          <Image source={{ uri: comment.author.avatar.url }} style={{ width: avatarSize, height: avatarSize, borderRadius: avatarSize / 2 }} />
        ) : (
          <Text style={{ fontWeight: '700', color: theme.colors.accent }}>{comment.author?.name?.[0]?.toUpperCase() || '?'}</Text>
        )}
      </View>
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={theme.typography.h4}>{comment.author?.name || t('Anonymous')}</Text>
          <Text style={theme.typography.small}>{new Date(comment.createdAt).toLocaleDateString()}</Text>
        </View>
        <Text style={[theme.typography.body, { marginTop: 2 }]}>{comment.content}</Text>
        <View style={{ flexDirection: 'row', marginTop: 6, flexWrap: 'wrap' }}>
          <TouchableOpacity
            onPress={() => onLike(comment._id)}
            hitSlop={theme.hitSlop}
            accessibilityRole="button"
            accessibilityLabel={t('Like comment, {n} likes', { n: comment.likeCount || 0 })}
            style={{ marginRight: 16, minHeight: 32, justifyContent: 'center' }}
          >
            <Text style={theme.typography.small}>♥ {comment.likeCount || 0}</Text>
          </TouchableOpacity>
          {!isReply ? (
            <TouchableOpacity
              onPress={() => {
                if (!showReplyBox && !requireAuth()) return;
                setShowReplyBox((v) => !v);
              }}
              hitSlop={theme.hitSlop}
              accessibilityRole="button"
              accessibilityLabel={showReplyBox ? t('Cancel reply') : t('Reply to comment')}
              style={{ marginRight: 16, minHeight: 32, justifyContent: 'center' }}
            >
              <Text style={theme.typography.small}>{showReplyBox ? 'Cancel' : '↩ Reply'}</Text>
            </TouchableOpacity>
          ) : null}
          {mine ? (
            <TouchableOpacity
              onPress={() => onDelete(comment._id)}
              hitSlop={theme.hitSlop}
              accessibilityRole="button"
              accessibilityLabel={t('Delete comment')}
              style={{ marginRight: 16, minHeight: 32, justifyContent: 'center' }}
            >
              <Text style={[theme.typography.small, { color: theme.colors.danger }]}>{t('Delete')}</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              onPress={() => onReport(comment._id, 'comment')}
              hitSlop={theme.hitSlop}
              accessibilityRole="button"
              accessibilityLabel={t('Report comment')}
              style={{ minHeight: 32, justifyContent: 'center' }}
            >
              <Text style={theme.typography.small}>⚑ Report</Text>
            </TouchableOpacity>
          )}
        </View>

        {!isReply && replyCount > 0 ? (
          <TouchableOpacity
            onPress={toggleReplies}
            disabled={loadingReplies}
            hitSlop={theme.hitSlop}
            accessibilityRole="button"
            accessibilityLabel={showReplies ? t('Hide replies') : t('Show {n} replies', { n: replyCount })}
            style={{ minHeight: 32, justifyContent: 'center' }}
          >
            <Text style={[theme.typography.small, { color: theme.colors.accent }]}>
              {loadingReplies ? '…' : showReplies ? '▲ Hide replies' : `▼ ${replyCount} ${replyCount === 1 ? 'reply' : 'replies'}`}
            </Text>
          </TouchableOpacity>
        ) : null}

        {showReplyBox ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 6, marginBottom: 6 }}>
            <View style={{ flex: 1, marginRight: 8 }}>
              <Input
                placeholder={t('Write a reply…')}
                value={replyText}
                onChangeText={setReplyText}
                autoFocus
                containerStyle={{ marginBottom: 0 }}
              />
            </View>
            {replyLoading ? (
              <ActivityIndicator color={theme.colors.accent} />
            ) : (
              <IconButton name="send" label={t('Post reply')} variant="filled" onPress={submitReply} />
            )}
          </View>
        ) : null}

        {showReplies && replies.length > 0 ? (
          <View style={{ marginTop: 10 }}>
            {replies.map((r) => (
              <CommentItem
                key={r._id}
                comment={r}
                onLike={likeReply}
                onDelete={deleteReply}
                onReport={onReport}
                requireAuth={requireAuth}
                storyId={storyId}
                currentUserId={currentUserId}
                depth={depth + 1}
              />
            ))}
          </View>
        ) : null}
      </View>
    </View>
  );
}

export default function StoryDetailScreen({ route, navigation }) {
  const { slug } = route.params;
  const theme = useTheme();
  const t = useT();
  const { lang: appLang } = useLanguage();
  // The language this tale is read in. null = the app's language; the switch under the title sets it.
  const [taleLang, setTaleLang] = useState(null);
  const readLang = taleLang || appLang;
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const toast = useToast();

  const [story, setStory] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [offlineCopy, setOfflineCopy] = useState(false);       // showing the saved copy, no internet
  const [comments, setComments] = useState([]);
  const [commentPage, setCommentPage] = useState(1);
  const [commentPages, setCommentPages] = useState(1);
  const [loadingMoreComments, setLoadingMoreComments] = useState(false);
  const [commentTotal, setCommentTotal] = useState(0);
  const [commentText, setCommentText] = useState('');
  const [commentLoading, setCommentLoading] = useState(false);
  const [liked, setLiked] = useState(false);
  const [likesCount, setLikesCount] = useState(0);
  const [bookmarked, setBookmarked] = useState(false);
  const [userRating, setUserRating] = useState(0);
  const [related, setRelated] = useState([]);
  const [reportTarget, setReportTarget] = useState(null); // { id, type } | null
  const [zoom, setZoom] = useState(null);
  const [saved, setSaved] = useState(() => Offline.isSaved(slug));
  const [saving, setSaving] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [resumeAt, setResumeAt] = useState(null);          // saved spot in this tale, offered once
  const [barVisible, setBarVisible] = useState(true);
  const pending = useRef({ like: false, bookmark: false });

  // Reading: text size, the line at the top that shows how far you are, and the parts
  const size = useTextSize();
  const blocks = useMemo(() => (story ? storyBlocks(story) : []), [story]);
  const words = useMemo(() => blocksToWords(blocks), [blocks]);
  const parts = useMemo(() => blocks.filter((b) => b.type === 'h' && b.level === 1).map((b) => b.text), [blocks]);
  const page = useRef(null); const bodyY = useRef(0); const tale = useRef({ y: 0, h: 1 }); const partY = useRef({}); const screenH = useRef(1);
  const commentsY = useRef(0); const lastY = useRef(0); const ratioRef = useRef(0); const lastSave = useRef(0);
  const progress = useRef(new Animated.Value(0)).current;

  const onScroll = (e) => {
    const top = bodyY.current + tale.current.y; const end = top + tale.current.h - screenH.current * 0.75; const y = e.nativeEvent.contentOffset.y;
    const ratio = Math.min(1, Math.max(0, (y - top + screenH.current * 0.25) / Math.max(1, end - top + screenH.current * 0.25)));
    progress.setValue(ratio);
    ratioRef.current = ratio;
    // Hide the action bar while scrolling down through the text, show it when scrolling up.
    const dy = y - lastY.current; lastY.current = y;
    if (dy > 12 && barVisible && y > 300) setBarVisible(false);
    else if ((dy < -12 || y < 300) && !barVisible) setBarVisible(true);
    // Remember the spot every couple of seconds.
    const now = Date.now();
    if (story && now - lastSave.current > 2000) { lastSave.current = now; rememberSpot(y, ratio); }
  };
  const rememberSpot = (y, ratio) => {
    if (!story) return;
    savePosition({ slug: story.slug, title: story.title, cover: story.coverImage?.url || '', country: story.country, y, ratio });
  };
  const goToPart = (i) => page.current?.scrollTo({ y: Math.max(0, bodyY.current + tale.current.y + (partY.current[i] || 0) - insets.top - 16), animated: true });

  // Save the spot when leaving the tale.
  useEffect(() => navigation.addListener('blur', () => rememberSpot(lastY.current, ratioRef.current)), [navigation, story]); // eslint-disable-line

  const requireAuth = useCallback(() => {
    if (user) return true;
    navigation.navigate('Auth', { screen: 'Login' });
    return false;
  }, [user, navigation]);

  const loadComments = useCallback(async (storyId, pageNum = 1) => {
    const r = await api.get(`/comments/${storyId}`, { params: { page: pageNum, limit: COMMENTS_PAGE } });
    const list = r.data.data || [];
    setComments((prev) => (pageNum === 1 ? list : [...prev, ...list.filter((c) => !prev.some((p) => p._id === c._id))]));
    setCommentPage(pageNum);
    setCommentPages(r.data.pagination?.pages || 1);
  }, []);

  const applyStory = useCallback((s) => {
    setStory(s);
    setLikesCount(s.likesCount || 0);
    setCommentTotal(s.totalComments || 0);
    // Newer servers send what this reader did with the tale; older ones don't.
    if (typeof s.isLiked === 'boolean') setLiked(s.isLiked);
    else if (user) setLiked(!!s.likes?.some((id) => id === user._id || id?.toString?.() === user._id));
    if (typeof s.isBookmarked === 'boolean') setBookmarked(s.isBookmarked);
    if (typeof s.userRating === 'number') setUserRating(s.userRating);
    if (s.related) setRelated(s.related.filter((x) => x._id !== s._id).slice(0, 3));
  }, [user]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    setOfflineCopy(false);
    try {
      const res = await api.get(`/stories/${slug}`, { params: { lang: readLang } });
      const s = res.data.data;
      applyStory(s);

      loadComments(s._id, 1).catch(() => {});
      if (!s.related) {
        api.get('/stories', { params: { country: s.country, limit: 4 } })
          .then((r) => setRelated((r.data.data || []).filter((x) => x._id !== s._id).slice(0, 3)))
          .catch(() => {});
      }
      // Older servers: ask separately (one small call, not the whole bookmark list).
      if (user && typeof s.userRating !== 'number') {
        api.get(`/ratings/${s._id}/me`).then((r) => setUserRating(r.data.data?.value || 0)).catch(() => {});
      }
      if (user && typeof s.isBookmarked !== 'boolean') {
        api.get('/bookmarks').then((r) => {
          setBookmarked(!!r.data.data?.some((b) => (b.story?._id || b.story) === s._id));
        }).catch(() => {});
      }
      // Keep the saved offline copy fresh.
      if (Offline.isSaved(slug)) Offline.saveStory(s).catch(() => {});
    } catch (err) {
      // No internet? Fall back to the copy saved on the phone.
      const copy = await Offline.loadStory(slug);
      if (copy) {
        applyStory({ ...copy, coverImage: copy.offlineCoverUri ? { url: copy.offlineCoverUri } : copy.coverImage });
        setOfflineCopy(true);
      } else {
        setError(true);
      }
    } finally {
      setLoading(false);
    }
  }, [slug, user, applyStory, loadComments, readLang]);

  useEffect(() => { load(); }, [load]);

  // Offer to jump back to where you stopped last time.
  useEffect(() => {
    let alive = true;
    getPosition(slug).then((p) => { if (alive && p && p.ratio > 0.05 && p.ratio < 0.95 && p.y > 400) setResumeAt(p); });
    return () => { alive = false; };
  }, [slug]);

  const resume = () => {
    haptic.select();
    page.current?.scrollTo({ y: resumeAt.y, animated: true });
    setResumeAt(null);
  };

  // Like and bookmark change at once on screen, and go back if the server says no.
  const handleBookmark = async () => {
    if (!requireAuth() || pending.current.bookmark) return;
    pending.current.bookmark = true;
    const was = bookmarked;
    setBookmarked(!was);
    haptic.success();
    try {
      const res = await api.post(`/bookmarks/${story._id}`);
      setBookmarked(res.data.bookmarked);
      toast(res.data.bookmarked ? t('Bookmarked!') : t('Bookmark removed'));
    } catch (err) {
      setBookmarked(was);
      toast(err.offline ? t('You are offline.') : t('Failed to bookmark.'), 'error');
    } finally { pending.current.bookmark = false; }
  };

  const handleLike = async () => {
    if (!requireAuth() || pending.current.like) return;
    pending.current.like = true;
    const was = liked; const count = likesCount;
    setLiked(!was);
    setLikesCount(Math.max(0, count + (was ? -1 : 1)));
    try {
      const res = await api.patch(`/stories/${story._id}/like`);
      setLiked(res.data.liked);
      setLikesCount(res.data.likesCount);
    } catch (err) {
      setLiked(was); setLikesCount(count);
      toast(err.offline ? t('You are offline.') : t('Failed to like.'), 'error');
    } finally { pending.current.like = false; }
  };

  const handleRate = async (value) => {
    if (!requireAuth()) return;
    const was = userRating;
    setUserRating(value);
    try {
      const res = await api.post(`/ratings/${story._id}`, { value });
      if (res.data.data?.average !== undefined) {
        setStory((s) => ({ ...s, averageRating: res.data.data.average, totalRatings: res.data.data.total }));
      }
      toast(t('Rated {n} ★', { n: value }));
    } catch (err) { setUserRating(was); toast(t('Failed to rate.'), 'error'); }
  };

  const toggleOffline = async () => {
    if (saving) return;
    if (saved) {
      Offline.removeStory(slug);
      setSaved(false);
      toast(t('Removed from downloads'));
      return;
    }
    setSaving(true);
    try {
      await Offline.saveStory(story);
      setSaved(true);
      haptic.success();
      toast(t('Saved — you can read this tale offline'));
    } catch (err) {
      toast(t('Could not save the tale.'), 'error');
    } finally { setSaving(false); }
  };

  const submitComment = async () => {
    if (!requireAuth()) return;
    if (!commentText.trim()) return;
    setCommentLoading(true);
    try {
      const res = await api.post(`/comments/${story._id}`, { content: commentText.trim() });
      setComments((prev) => [res.data.data, ...prev]);
      setCommentTotal((n) => n + 1);
      setCommentText('');
      toast(t('Comment posted!'));
    } catch (err) { toast(t('Failed to post comment.'), 'error'); }
    setCommentLoading(false);
  };

  const moreComments = async () => {
    if (loadingMoreComments || commentPage >= commentPages) return;
    setLoadingMoreComments(true);
    try { await loadComments(story._id, commentPage + 1); } catch { toast(t('Failed to load comments.'), 'error'); }
    setLoadingMoreComments(false);
  };

  // Return values let reply rows (managed inside CommentItem) update themselves.
  const likeComment = async (id) => {
    if (!requireAuth()) return undefined;
    try {
      const res = await api.patch(`/comments/${id}/like`);
      setComments((prev) => prev.map((c) => (c._id === id ? { ...c, likeCount: res.data.likeCount } : c)));
      return res.data.likeCount;
    } catch (err) { return undefined; }
  };

  const deleteComment = (id) => new Promise((resolve) => {
    Alert.alert(t('Delete comment?'), t('This cannot be undone.'), [
      { text: t('Cancel'), style: 'cancel', onPress: () => resolve(false) },
      {
        text: t('Delete'),
        style: 'destructive',
        onPress: async () => {
          try {
            await api.delete(`/comments/${id}`);
            setComments((prev) => prev.filter((c) => c._id !== id));
            setCommentTotal((n) => Math.max(0, n - 1));
            haptic.warning();
            toast(t('Comment deleted.'));
            resolve(true);
          } catch (err) { toast(t('Failed to delete.'), 'error'); resolve(false); }
        },
      },
    ], { onDismiss: () => resolve(false) });
  });

  const openReport = (id, type) => {
    if (!requireAuth()) return;
    setReportTarget({ id, type });
  };

  const submitReport = async (target, reason) => {
    try {
      await api.post('/stories/report', { targetId: target.id, targetType: target.type, reason });
      toast(t('Report submitted. Thank you!'));
    } catch (err) {
      toast(err.message || t('Failed to submit report.'), 'error');
    }
  };

  const scrollToComments = () => page.current?.scrollTo({ y: Math.max(0, commentsY.current - insets.top - 12), animated: true });

  if (loading) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.colors.bg, paddingTop: insets.top + 12, paddingHorizontal: theme.layout.screenPadding }}>
        <DetailSkeleton />
      </View>
    );
  }

  if (error || !story) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.colors.bg, justifyContent: 'center' }}>
        <ErrorState icon="skull-outline" title={t('Story not found')} message={t('This tale may have been lost to time — or you are offline.')} onRetry={load} />
        <Button title={t('Go back')} variant="ghost" onPress={() => navigation.goBack()} style={{ alignSelf: 'center', marginTop: 8 }} />
      </View>
    );
  }

  const category = getCategory(story.category);
  const isOwner = !!(user && story.contributor && user._id === story.contributor._id);
  const overPicture = { backgroundColor: theme.colors.surface };     // solid, so the buttons can be seen on any cover
  const shareUrl = `${WEB}/stories/${story.slug}`;
  const quoteLines = (words.match(/[^.!?।\n]+[.!?।]+/g) || []).map((l) => l.trim()).filter((l) => l.length > 50 && l.length < 230);

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.bg }}>
      <ScrollView ref={page} onScroll={onScroll} scrollEventThrottle={32} onLayout={(e) => { screenH.current = e.nativeEvent.layout.height; }} contentContainerStyle={{ paddingBottom: insets.bottom + 110 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        {story.coverImage?.url ? (
          <TouchableOpacity activeOpacity={0.95} onPress={() => setZoom({ url: story.coverImage.url, caption: story.title })} accessibilityRole="imagebutton" accessibilityLabel={t('Open the cover picture')}>
            <Image source={{ uri: story.coverImage.url }} style={{ width: '100%', height: 290 }} contentFit="cover" transition={200} cachePolicy="memory-disk" placeholder={{ blurhash: 'L6PZfSi_.AyE_3t7t7R**0o#DgR4' }} />
          </TouchableOpacity>
        ) : <View style={{ height: insets.top + 56 }} />}

        <View style={{ position: 'absolute', top: insets.top + 8, left: 12, right: 12, flexDirection: 'row', justifyContent: 'space-between' }} pointerEvents="box-none">
          <IconButton name="chevron-back" label={t('Back')} variant="soft" style={overPicture} onPress={() => navigation.goBack()} />
          <View style={{ flexDirection: 'row' }}>
            <IconButton name="share-outline" label={t('Share')} variant="soft" onPress={() => setShareOpen(true)} style={[overPicture, { marginRight: 8 }]} />
            <IconButton name={bookmarked ? 'bookmark' : 'bookmark-outline'} label={bookmarked ? t('Remove bookmark') : t('Bookmark')} variant="soft" style={overPicture} onPress={handleBookmark} />
          </View>
        </View>

        <View style={{ padding: theme.layout.screenPadding }} onLayout={(e) => { bodyY.current = e.nativeEvent.layout.y; }}>
          {offlineCopy ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: theme.colors.accentSoft, borderRadius: theme.radius.md, padding: 10, marginBottom: 12 }}>
              <Icon fa="wifi" size={16} color={theme.colors.accent} />
              <Text style={[theme.typography.small, { flex: 1, marginLeft: 8 }]}>{t('Offline — reading your saved copy.')}</Text>
              <TouchableOpacity onPress={load} hitSlop={theme.hitSlop}><Text style={[theme.typography.small, { color: theme.colors.accent, fontWeight: '700' }]}>{t('Retry')}</Text></TouchableOpacity>
            </View>
          ) : null}

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: 10 }}>
            {category ? <PillBadge label={`${category.icon} ${t(category.name)}`} tone="accent" style={{ marginRight: 8, marginBottom: 4 }} /> : null}
            {story.isFeatured ? <PillBadge label={`⭐ ${t('Featured')}`} style={{ marginRight: 8, marginBottom: 4 }} /> : null}
            {saved ? <PillBadge label={`⬇ ${t('Offline')}`} style={{ marginBottom: 4 }} /> : null}
          </View>

          <Text style={theme.typography.display}>{story.title}</Text>
          {story.alternativeNames?.length > 0 ? (
            <Text style={[theme.typography.bodyMuted, { marginTop: 4 }]}>{t('Also known as')}: {story.alternativeNames.join(', ')}</Text>
          ) : null}

          {/* Read this tale in its other language. Shown only when both exist. */}
          {story.availableLanguages?.length > 1 ? (
            <View style={{ flexDirection: 'row', alignSelf: 'flex-start', marginTop: 12, padding: 3, borderRadius: 999, borderWidth: theme.border.width, borderColor: theme.colors.border }} accessibilityRole="tablist">
              {story.availableLanguages.map((l) => {
                const on = (story.language || story.originalLanguage) === l;
                return (
                  <TouchableOpacity
                    key={l}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: on }}
                    onPress={() => { if (!on) { haptic.select(); setTaleLang(l); } }}
                    style={{ paddingVertical: 5, paddingHorizontal: 14, borderRadius: 999, backgroundColor: on ? theme.colors.accent : 'transparent' }}
                  >
                    <Text style={{ fontSize: 13, fontWeight: '700', color: on ? theme.colors.onAccent : theme.colors.textMuted }}>{l === 'hi' ? 'हिन्दी' : 'English'}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          ) : null}
          {story.isFallback ? (
            <Text style={[theme.typography.small, { marginTop: 8 }]}>{readLang === 'hi' ? 'हिन्दी में अभी उपलब्ध नहीं — English दिखा रहे हैं' : 'Not available in English yet — showing हिन्दी'}</Text>
          ) : null}
          {story.translationOutdated && story.language !== story.originalLanguage ? (
            <Text style={[theme.typography.small, { marginTop: 8, color: theme.colors.danger }]}>{t('The original story was updated after this translation was made.')}</Text>
          ) : null}

          {story.contributor ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 14 }}>
              <TouchableOpacity
                style={{ flexDirection: 'row', alignItems: 'center', flex: 1, marginRight: 10 }}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityLabel={t('Open the profile of {name}', { name: story.contributor.name })}
                onPress={() => story.contributor.username && navigation.navigate('PublicProfile', { username: story.contributor.username })}
              >
                <View style={{
                  width: 38, height: 38, borderRadius: 19, backgroundColor: theme.colors.accentSoft,
                  alignItems: 'center', justifyContent: 'center', marginRight: 10, overflow: 'hidden',
                  borderWidth: theme.border.width, borderColor: theme.colors.text,
                }}>
                  {story.contributor.avatar?.url ? (
                    <Image source={{ uri: story.contributor.avatar.url }} style={{ width: 38, height: 38 }} cachePolicy="memory-disk" />
                  ) : (
                    <Text style={{ fontWeight: '700', color: theme.colors.accent }}>{story.contributor.name?.[0]?.toUpperCase()}</Text>
                  )}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={theme.typography.small}>{t('Contributed by')}</Text>
                  <Text style={theme.typography.h4} numberOfLines={1}>{story.contributor.name}</Text>
                </View>
              </TouchableOpacity>
              {!isOwner ? <FollowButton userId={story.contributor._id} /> : null}
            </View>
          ) : null}

          {/* Facts row */}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 14 }}>
            {[
              ['location-dot', t(story.country)],
              ['eye', `${(story.views || 0).toLocaleString()} ${t('views')}`],
              ['clock', t('{n} min read', { n: readingMinutes(words) })],
            ].map(([fa, label]) => (
              <View key={fa} style={{ flexDirection: 'row', alignItems: 'center', marginRight: 16, marginBottom: 6 }}>
                <Icon fa={fa} size={13} color={theme.colors.accent} />
                <Text style={[theme.typography.caption, { marginLeft: 6 }]}>{label}</Text>
              </View>
            ))}
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 4 }}>
            <Stars value={story.averageRating || 0} size={15} />
            <Text style={[theme.typography.bodyMuted, { marginLeft: 8 }]}>
              {story.averageRating ? story.averageRating.toFixed(1) : t('Unrated')} ({story.totalRatings || 0} {t('ratings')})
            </Text>
          </View>

          {resumeAt ? (
            <TouchableOpacity onPress={resume} activeOpacity={0.85} accessibilityRole="button"
              style={{ flexDirection: 'row', alignItems: 'center', marginTop: 16, padding: 12, borderRadius: theme.radius.md, backgroundColor: theme.colors.accent }}>
              <Icon fa="book-open-reader" size={18} color={theme.colors.onAccent} />
              <Text style={[theme.typography.h4, { flex: 1, marginLeft: 10, color: theme.colors.onAccent }]}>
                {t('Continue where you left off')} · {Math.round(resumeAt.ratio * 100)}%
              </Text>
              <TouchableOpacity onPress={() => setResumeAt(null)} hitSlop={theme.hitSlop} accessibilityLabel={t('Start from the beginning')}>
                <Icon name="close" size={18} color={theme.colors.onAccent} />
              </TouchableOpacity>
            </TouchableOpacity>
          ) : null}

          <Card style={{ marginTop: 18 }}>
            <Text style={theme.typography.body}>{story.shortDescription}</Text>
          </Card>

          <ListenBar
            title={story.title}
            parts={[
              words,
              story.origin ? `${t('Where it comes from')}.\n\n${story.origin}` : '',
              story.significance ? `${t('Why it matters')}.\n\n${story.significance}` : '',
            ]}
          />

          <ReadingTools minutes={readingMinutes(words)} size={size} parts={parts} onPart={goToPart} />

          <View style={{ marginTop: 26 }} onLayout={(e) => { tale.current = { y: e.nativeEvent.layout.y, h: e.nativeEvent.layout.height }; }}>
            <StoryContent blocks={blocks} scale={size.scale} onPart={(i, y) => { partY.current[i] = y; }} />
          </View>

          {story.origin ? (
            <>
              <Text style={[theme.typography.h3, { marginTop: 32, marginBottom: 6 }]}>{t('Where it comes from')}</Text>
              <ReadingText text={story.origin} scale={size.scale * 0.95} style={{ color: theme.colors.textMuted }} />
            </>
          ) : null}

          {story.significance ? (
            <>
              <Text style={[theme.typography.h3, { marginTop: 24, marginBottom: 6 }]}>{t('Why it matters')}</Text>
              <ReadingText text={story.significance} scale={size.scale * 0.95} style={{ color: theme.colors.textMuted }} />
            </>
          ) : null}

          {story.tags?.length > 0 ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 16 }}>
              {story.tags.map((tg) => (
                <TouchableOpacity key={tg} onPress={() => navigation.navigate('Main', { screen: 'ExploreTab', params: { tag: tg } })}>
                  <PillBadge label={`#${tg}`} tone="accent" style={{ marginRight: 6, marginBottom: 6 }} />
                </TouchableOpacity>
              ))}
            </View>
          ) : null}

          {story.images?.length > 0 ? (
            <>
              <Text style={[theme.typography.h2, { marginTop: 24, marginBottom: 10 }]}>{t('Gallery')}</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 4 }}>
                {story.images.map((img, i) => (
                  <TouchableOpacity key={i} activeOpacity={0.9} onPress={() => setZoom({ url: img.url, caption: img.caption })}
                    accessibilityRole="imagebutton" accessibilityLabel={img.caption ? `${img.caption}. ${t('Open the picture')}` : t('Open the picture')} style={{ marginRight: 10 }}>
                    <Image source={{ uri: img.url }} style={{ width: 220, height: 150, borderRadius: theme.radius.md }} contentFit="cover" cachePolicy="memory-disk" transition={150} />
                    <View style={{ position: 'absolute', right: 8, top: 8, backgroundColor: 'rgba(0,0,0,0.45)', borderRadius: 12, padding: 5 }}>
                      <Icon fa="up-right-and-down-left-from-center" size={11} color="#fff" />
                    </View>
                    {img.caption ? <Text style={[theme.typography.small, { marginTop: 4, width: 220 }]}>{img.caption}</Text> : null}
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </>
          ) : null}

          {story.references?.length > 0 ? (
            <>
              <Text style={[theme.typography.h2, { marginTop: 24, marginBottom: 8 }]}>{t('Sources')}</Text>
              {story.references.map((ref, i) => {
                const label = ref.title || ref.url || ref;
                const url = ref.url || (typeof ref === 'string' && ref.startsWith('http') ? ref : null);
                return url ? (
                  <TouchableOpacity key={i} onPress={() => Linking.openURL(url).catch(() => {})} style={{ paddingVertical: 4 }}>
                    <Text style={[theme.typography.body, { color: theme.colors.accent }]}>• {label}</Text>
                  </TouchableOpacity>
                ) : (
                  <Text key={i} style={[theme.typography.body, { paddingVertical: 4 }]}>• {label}</Text>
                );
              })}
            </>
          ) : null}

          {/* Your rating */}
          <Card style={{ marginTop: 24, alignItems: 'center', paddingVertical: 18 }}>
            <Text style={[theme.typography.h4, { marginBottom: 2 }]}>{t('Enjoyed this tale?')}</Text>
            <Text style={[theme.typography.small, { marginBottom: 10 }]}>{t('Tap a star to rate it')}</Text>
            <Stars value={userRating} size={30} interactive onRate={handleRate} />
          </Card>

          {/* Owner / community actions */}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 16 }}>
            {isOwner ? (
              <Button
                title={t('Edit Story')}
                icon="create-outline"
                variant="outline"
                size="sm"
                onPress={() => navigation.navigate('Main', { screen: 'ProfileTab', params: { screen: 'ContributeEdit', params: { id: story._id } } })}
                style={{ marginRight: 8, marginBottom: 8 }}
              />
            ) : null}
            {user && !isOwner && !offlineCopy ? (
              <Button title={t('Report Story')} icon="flag-outline" variant="ghost" size="sm" onPress={() => openReport(story._id, 'story')} style={{ marginBottom: 8 }} />
            ) : null}
          </View>

          {/* Comments */}
          <View onLayout={(e) => { commentsY.current = bodyY.current + e.nativeEvent.layout.y; }}>
            <Text style={[theme.typography.h2, { marginTop: 22, marginBottom: 12 }]}>{t('Comments')} ({commentTotal})</Text>
          </View>
          {offlineCopy ? (
            <Text style={theme.typography.bodyMuted}>{t('Comments load when you are back online.')}</Text>
          ) : (
            <>
              <View style={{ flexDirection: 'row', marginBottom: 18 }}>
                <View style={{ flex: 1, marginRight: 8 }}>
                  <Input
                    placeholder={user ? t('Share your thoughts…') : t('Sign in to comment')}
                    value={commentText}
                    onChangeText={setCommentText}
                    editable={!!user}
                    containerStyle={{ marginBottom: 0 }}
                  />
                </View>
                {commentLoading ? (
                  <ActivityIndicator color={theme.colors.accent} />
                ) : (
                  <IconButton name="send" label={t('Post comment')} variant="filled" onPress={submitComment} />
                )}
              </View>
              {comments.length === 0 ? (
                <Text style={theme.typography.bodyMuted}>{t('No comments yet — be the first to share your thoughts.')}</Text>
              ) : (
                comments.map((c) => (
                  <CommentItem key={c._id} comment={c} onLike={likeComment} onDelete={deleteComment} onReport={openReport} requireAuth={requireAuth} storyId={story._id} currentUserId={user?._id} />
                ))
              )}
              {commentPage < commentPages ? (
                <Button title={loadingMoreComments ? t('Loading…') : t('Load more comments')} variant="outline" size="sm" loading={loadingMoreComments} onPress={moreComments} style={{ alignSelf: 'center', marginTop: 4 }} />
              ) : null}
            </>
          )}

          {/* Related */}
          {related.length > 0 ? (
            <>
              <Text style={[theme.typography.h2, { marginTop: 28, marginBottom: 12 }]}>{t('More from {place}', { place: t(story.country) })}</Text>
              {related.map((s) => (
                <StoryCard key={s._id} story={s} onPress={() => navigation.push('StoryDetail', { slug: s.slug })} />
              ))}
            </>
          ) : null}
        </View>
      </ScrollView>
      <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: insets.top + 3, justifyContent: 'flex-end' }}>
        <Animated.View style={{ height: 3, backgroundColor: theme.colors.accent, width: progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }} />
      </View>

      <StoryActionBar
        visible={barVisible}
        liked={liked} likesCount={likesCount} onLike={handleLike}
        commentsCount={commentTotal} onComments={scrollToComments}
        bookmarked={bookmarked} onBookmark={handleBookmark}
        saved={saved} saving={saving} onSave={toggleOffline}
        onShare={() => setShareOpen(true)}
      />

      <ShareCardSheet visible={shareOpen} story={story} url={shareUrl} lines={quoteLines} onClose={() => setShareOpen(false)} />
      <PictureZoom picture={zoom} onClose={() => setZoom(null)} />
      <ActionSheet
        visible={!!reportTarget}
        title={reportTarget?.type === 'story' ? t('Report Story') : t('Report Comment')}
        subtitle={t('Help us keep GathaLok accurate and respectful. Pick a reason to send the report.')}
        onClose={() => setReportTarget(null)}
        actions={REPORT_REASONS.map((r) => ({ label: t(r.label), icon: r.icon, onPress: () => submitReport(reportTarget, r.value) }))}
      />
    </View>
  );
}
