import React, { useEffect, useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import Button from './Button';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { haptic } from '../utils/haptics';
import api from '../api/client';
import { useT } from '../i18n';

// Follow / Unfollow toggle (mirrors the web FollowButton).
// - initialFollowing: pass it when the parent already knows the state
//   (public profile, followers list). Leave undefined and the button looks it
//   up itself (e.g. on the story screen).
// - onChange(isFollowing, followersCount): fired after a successful toggle.
// Renders nothing for your own account. Logged-out taps open the login modal.
export default function FollowButton({ userId, initialFollowing, onChange, style }) {
  const t = useT();
  const navigation = useNavigation();
  const { user } = useAuth();
  const toast = useToast();
  const [following, setFollowing] = useState(initialFollowing ?? false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (initialFollowing !== undefined) { setFollowing(initialFollowing); return undefined; }
    if (!user || !userId || user._id === userId) return undefined;
    let cancelled = false;
    api.get(`/users/${userId}/follow-status`)
      .then((r) => { if (!cancelled) setFollowing(!!r.data.isFollowing); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [initialFollowing, userId, user]);

  if (!userId || user?._id === userId) return null;

  const toggle = async () => {
    if (!user) {
      navigation.navigate('Auth', { screen: 'Login' });
      return;
    }
    if (loading) return;
    setLoading(true);
    try {
      const res = following
        ? await api.delete(`/users/${userId}/follow`)
        : await api.post(`/users/${userId}/follow`);
      setFollowing(res.data.isFollowing);
      haptic.success();
      toast(res.data.isFollowing ? t('Following!') : t('Unfollowed'));
      onChange?.(res.data.isFollowing, res.data.followersCount);
    } catch (err) {
      haptic.error();
      toast(err.message || t('Something went wrong'), 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Button
      title={following ? t('Following') : t('Follow')}
      icon={following ? 'checkmark' : 'person-add-outline'}
      variant={following ? 'outline' : 'primary'}
      size="sm"
      loading={loading}
      onPress={toggle}
      accessibilityLabel={following ? t('Unfollow') : t('Follow')}
      style={[{ minWidth: 118 }, style]}
    />
  );
}
