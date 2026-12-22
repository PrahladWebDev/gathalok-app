import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, Alert, Linking, Modal, Pressable, Switch, StyleSheet, Platform, KeyboardAvoidingView } from 'react-native';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import Icon from '../components/Icon';
import * as ImagePicker from 'expo-image-picker';
import Screen from '../components/Screen';
import MagicalTitle from '../components/MagicalTitle';
import Card from '../components/Card';
import Button from '../components/Button';
import Input from '../components/Input';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { haptic } from '../utils/haptics';
import { useT, useLanguage, LANGUAGES } from '../i18n';
import { pushEnabled, setPushEnabled } from '../utils/pushNotifications';
import { checkForUpdateNow, restartApp, updateLabel } from '../utils/appUpdates';

// Where "Report a problem" emails go — change this to your real support inbox.
const SUPPORT_EMAIL = 'support@prahladsingh.in';
const APP_VERSION = Constants.expoConfig?.version || '1.0.0';

// A settings row with a Font Awesome icon and either a chevron or a control.
function Row({ fa, label, hint, onPress, right, last }) {
  const theme = useTheme();
  const body = (
    <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 52, paddingVertical: 8, borderBottomWidth: last ? 0 : 1, borderBottomColor: theme.colors.border }}>
      <View style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: theme.colors.accentSoft, alignItems: 'center', justifyContent: 'center', marginRight: 12 }}>
        <Icon fa={fa} size={15} color={theme.colors.accent} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[theme.typography.body, { fontWeight: '600' }]}>{label}</Text>
        {hint ? <Text style={theme.typography.small}>{hint}</Text> : null}
      </View>
      {right !== undefined ? right : <Icon name="chevron-forward" size={14} color={theme.colors.textFaint} />}
    </View>
  );
  return onPress ? (
    <TouchableOpacity onPress={() => { haptic.select(); onPress(); }} activeOpacity={0.7} accessibilityRole="button" accessibilityLabel={label}>{body}</TouchableOpacity>
  ) : body;
}

// Asks for the password, then deletes the account and everything in it.
function DeleteAccountSheet({ visible, onClose }) {
  const theme = useTheme();
  const t = useT();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const { deleteAccount } = useAuth();
  const [password, setPassword] = useState('');
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const word = 'DELETE';

  useEffect(() => { if (!visible) { setPassword(''); setTyped(''); } }, [visible]);

  const go = async () => {
    if (!password || typed.trim().toUpperCase() !== word) return;
    setBusy(true);
    try {
      await deleteAccount(password);
      haptic.warning();
      onClose();
      toast(t('Your account has been deleted.'));
    } catch (err) {
      toast(err.message || t('Could not delete the account.'), 'error');
    } finally { setBusy(false); }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose}><View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.55)' }} /></Pressable>
        <View style={{ backgroundColor: theme.colors.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, paddingBottom: insets.bottom + 20 }}>
          <View style={{ alignItems: 'center', marginBottom: 12 }}>
            <View style={{ width: 54, height: 54, borderRadius: 27, backgroundColor: theme.colors.dangerSoft, alignItems: 'center', justifyContent: 'center' }}>
              <Icon fa="triangle-exclamation" size={24} color={theme.colors.danger} />
            </View>
          </View>
          <Text style={[theme.typography.h2, { textAlign: 'center' }]}>{t('Delete your account?')}</Text>
          <Text style={[theme.typography.bodyMuted, { textAlign: 'center', marginTop: 6, marginBottom: 16 }]}>
            {t('This permanently removes your profile, tales, comments, ratings, bookmarks, followers and reading history. It cannot be undone.')}
          </Text>
          <Input label={t('Your password')} value={password} onChangeText={setPassword} secureTextEntry secureToggle leftIcon="lock-closed-outline" autoCapitalize="none" />
          <Input label={t('Type {word} to confirm', { word })} value={typed} onChangeText={setTyped} autoCapitalize="characters" leftIcon="alert-circle-outline" />
          <Button title={busy ? t('Deleting…') : t('Delete my account forever')} variant="danger" loading={busy} disabled={!password || typed.trim().toUpperCase() !== word} onPress={go} />
          <Button title={t('Cancel')} variant="ghost" onPress={onClose} style={{ marginTop: 8 }} />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function ThemeSwatch({ option, active, onPress, theme }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.85}
      accessibilityRole="radio"
      accessibilityState={{ selected: active }}
      accessibilityLabel={`${option.name} theme`}
      style={{ alignItems: 'center', width: 74, minHeight: 44 }}
    >
      <View style={{
        width: 56, height: 56, borderRadius: 18, backgroundColor: option.bg,
        borderWidth: active ? theme.border.width : 1.5,
        borderColor: active ? theme.colors.text : theme.colors.border,
        alignItems: 'center', justifyContent: 'center', marginBottom: 6,
      }}>
        <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: option.accent }} />
        {active && (
          <View style={{ position: 'absolute', top: -5, right: -5, backgroundColor: option.accent, borderRadius: 10, padding: 2, borderWidth: 1.5, borderColor: theme.colors.text }}>
            <Icon name="checkmark" size={11} color={option.onAccent} />
          </View>
        )}
      </View>
      <Text numberOfLines={1} style={[theme.typography.small, active && { color: theme.colors.text }]}>{option.name}</Text>
    </TouchableOpacity>
  );
}

export default function SettingsScreen({ navigation }) {
  const theme = useTheme();
  const toast = useToast();
  const t = useT();
  const { lang, setLang } = useLanguage();
  const { user, updateProfile, uploadAvatar, changePassword, logout } = useAuth();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [notifOn, setNotifOn] = useState(true);
  const [checking, setChecking] = useState(false);

  useEffect(() => { pushEnabled().then(setNotifOn); }, []);

  const toggleNotifications = async (on) => {
    setNotifOn(on);
    const token = await setPushEnabled(on);
    if (on && !token) toast(t('Allow notifications for GathaLok in your phone settings.'), 'error');
  };

  const checkUpdates = async () => {
    setChecking(true);
    const r = await checkForUpdateNow();
    setChecking(false);
    if (r === 'ready') {
      Alert.alert(t('Update ready'), t('Restart GathaLok to use the newest version?'), [
        { text: t('Later'), style: 'cancel' },
        { text: t('Restart'), onPress: restartApp },
      ]);
    } else if (r === 'none') toast(t('You have the newest version.'));
    else if (r === 'unavailable') toast(t('Updates are checked in the store build only.'));
    else toast(t('Could not check for updates.'), 'error');
  };

  const reportProblem = () => {
    const info = [
      `App ${APP_VERSION} (${updateLabel()})`,
      `${Platform.OS} ${Platform.Version}`,
      Device.modelName || '',
      user ? `User @${user.username}` : 'Not signed in',
    ].filter(Boolean).join(' · ');
    const subject = encodeURIComponent('GathaLok app — problem / feedback');
    const body = encodeURIComponent(`\n\n\nWhat happened? What did you expect?\n\n---\n${info}`);
    Linking.openURL(`mailto:${SUPPORT_EMAIL}?subject=${subject}&body=${body}`).catch(() => toast(t('No email app found. Write to {email}', { email: SUPPORT_EMAIL }), 'error'));
  };

  // Profile editing
  const [name, setName] = useState(user?.name || '');
  const [username, setUsername] = useState(user?.username || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  // Password
  const [curPass, setCurPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [pwLoading, setPwLoading] = useState(false);

  const handlePickAvatar = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) { toast('Photo library access is needed to change your avatar.', 'error'); return; }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images, quality: 0.8, allowsEditing: true, aspect: [1, 1],
    });
    if (result.canceled) return;
    setUploadingAvatar(true);
    try {
      await uploadAvatar(result.assets[0]);
      toast('Avatar updated.');
    } catch (err) {
      toast(err.message || t('Failed to upload avatar.'), 'error');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSaveProfile = async () => {
    if (!name.trim() || !username.trim()) {
      toast('Name and username are required.', 'error');
      return;
    }
    setSavingProfile(true);
    try {
      await updateProfile({ name: name.trim(), username: username.trim().toLowerCase(), bio: bio.trim() });
      toast('Profile updated.');
    } catch (err) {
      toast(err.message || t('Failed to update profile.'), 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async () => {
    if (!curPass || newPass.length < 6) {
      toast('Enter your current password and a new one (min 6 chars).', 'error');
      return;
    }
    if (newPass !== confirmPass) {
      toast('New password and confirmation do not match.', 'error');
      return;
    }
    setPwLoading(true);
    try {
      await changePassword(curPass, newPass);
      setCurPass(''); setNewPass(''); setConfirmPass('');
      toast('Password updated.');
    } catch (err) {
      toast(err.message || t('Failed to update password.'), 'error');
    } finally {
      setPwLoading(false);
    }
  };

  const handleDeleteAccount = () => { haptic.warning(); setDeleteOpen(true); };

  return (
    <Screen titleNode={<MagicalTitle title={t('Settings')} />} scroll>
      {user ? (
        <>
          <Text style={[theme.typography.h2, { marginBottom: 2 }]}>{t('Profile')}</Text>
          <Text style={[theme.typography.bodyMuted, { marginBottom: 14 }]}>{t('How other seekers see you.')}</Text>
          <Card style={{ marginBottom: 28 }}>
            <View style={{ alignItems: 'center', marginBottom: 18 }}>
              <TouchableOpacity onPress={handlePickAvatar} disabled={uploadingAvatar}>
                <View style={{
                  width: 84, height: 84, borderRadius: 42, backgroundColor: theme.colors.accentSoft,
                  alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
                  borderWidth: theme.border.width, borderColor: theme.colors.text,
                }}>
                  {user.avatar?.url ? (
                    <Image source={{ uri: user.avatar.url }} style={{ width: 84, height: 84 }} />
                  ) : (
                    <Text style={{ fontSize: 30, fontWeight: '700', color: theme.colors.accent }}>{user.name?.[0]?.toUpperCase()}</Text>
                  )}
                </View>
                <View style={{
                  position: 'absolute', bottom: 0, right: 0, backgroundColor: theme.colors.accent, borderRadius: 14,
                  width: 28, height: 28, alignItems: 'center', justifyContent: 'center',
                  borderWidth: theme.border.width, borderColor: theme.colors.text,
                }}>
                  <Icon name="camera" size={14} color={theme.colors.onAccent} />
                </View>
              </TouchableOpacity>
              {uploadingAvatar ? <Text style={[theme.typography.small, { marginTop: 8 }]}>{t('Uploading…')}</Text> : null}
            </View>

            <Input label={t('Full Name')} value={name} onChangeText={setName} leftIcon="person-outline" />
            <Input label={t('Username')} value={username} onChangeText={(v) => setUsername(v.toLowerCase())} autoCapitalize="none" leftIcon="at-outline" />
            <Input label={t('Bio')} value={bio} onChangeText={setBio} placeholder={t('Tell the community about yourself…')} leftIcon="chatbox-ellipses-outline" />
            <Button title={savingProfile ? t('Saving…') : t('Save Profile')} onPress={handleSaveProfile} loading={savingProfile} />
          </Card>
        </>
      ) : null}

      <Text style={[theme.typography.h2, { marginBottom: 2 }]}>{t('Language')}</Text>
      <Text style={[theme.typography.bodyMuted, { marginBottom: 14 }]}>{t('The language of the app. Tales stay in the language they were written in.')}</Text>
      <Card style={{ marginBottom: 28 }}>
        <View style={{ flexDirection: 'row' }} accessibilityRole="radiogroup">
          {LANGUAGES.map((l, i) => (
            <Button key={l.id} title={l.native} icon={lang === l.id ? 'checkmark' : undefined} size="sm" variant={lang === l.id ? 'primary' : 'outline'} style={{ flex: 1, marginLeft: i ? 10 : 0 }}
              onPress={() => { haptic.select(); setLang(l.id); }} />
          ))}
        </View>
      </Card>

      <Text style={[theme.typography.h2, { marginBottom: 2 }]}>{t('Appearance')}</Text>
      <Text style={[theme.typography.bodyMuted, { marginBottom: 14 }]}>{t('Pick a look. It applies everywhere, instantly.')}</Text>
      <Card style={{ marginBottom: 28 }}>
        <View style={{ flexDirection: 'row', marginBottom: 18 }}>
          {[['light', t('Light'), 'sunny-outline'], ['dark', t('Dark'), 'moon-outline']].map(([mode, label, icon], i) => (
            <Button key={mode} title={label} icon={icon} size="sm" variant={theme.mode === mode ? 'primary' : 'outline'} style={{ flex: 1, marginLeft: i ? 10 : 0 }}
              onPress={() => { if (theme.mode !== mode) { haptic.select?.(); theme.toggleMode(); } }} />
          ))}
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }} accessibilityRole="radiogroup">
          {theme.themeList.map((option) => (
            <ThemeSwatch
              key={option.id}
              option={option}
              active={option.id === theme.themeId}
              onPress={() => { haptic.select?.(); theme.setTheme(option.id); }}
              theme={theme}
            />
          ))}
        </View>
      </Card>

      <Text style={[theme.typography.h2, { marginBottom: 2 }]}>{t('App')}</Text>
      <Text style={[theme.typography.bodyMuted, { marginBottom: 14 }]}>{t('Notifications, downloads and help.')}</Text>
      <Card style={{ marginBottom: 28, paddingVertical: 2 }}>
        {user ? (
          <Row fa="bell" label={t('Push notifications')} hint={t('Followers, replies, approvals, new tales')}
            right={<Switch value={notifOn} onValueChange={toggleNotifications} trackColor={{ true: theme.colors.accent, false: theme.colors.border }} thumbColor="#fff" />} />
        ) : null}
        <Row fa="cloud-arrow-down" label={t('Downloaded tales')} hint={t('Read without internet')} onPress={() => navigation.navigate('Downloads')} />
        <Row fa="rotate" label={checking ? t('Checking…') : t('Check for updates')} hint={`${t('Version')} ${APP_VERSION} · ${updateLabel()}`} onPress={checking ? undefined : checkUpdates} />
        <Row fa="bug" label={t('Report a problem')} hint={t('Send feedback to the GathaLok team')} onPress={reportProblem} />
        <Row fa="file-shield" label={t('Privacy Policy')} onPress={() => Linking.openURL('https://prahladsingh.in/gathalok/privacy-policy/')} right={<Icon name="open-outline" size={14} color={theme.colors.textFaint} />} last />
      </Card>

      {user ? (
        <>
          <Text style={[theme.typography.h2, { marginBottom: 2 }]}>{t('Change Password')}</Text>
          <Text style={[theme.typography.bodyMuted, { marginBottom: 14 }]}>{t('Keep your account secure.')}</Text>
          <Card style={{ marginBottom: 28 }}>
            <Input label={t('Current Password')} value={curPass} onChangeText={setCurPass} secureTextEntry secureToggle leftIcon="lock-closed-outline" />
            <Input label={t('New Password')} value={newPass} onChangeText={setNewPass} secureTextEntry secureToggle leftIcon="key-outline" helperText={t('Minimum 6 characters')} />
            <Input label={t('Confirm New Password')} value={confirmPass} onChangeText={setConfirmPass} secureTextEntry secureToggle leftIcon="key-outline" />
            <Button title={pwLoading ? t('Updating…') : t('Update Password')} onPress={handleChangePassword} loading={pwLoading} />
          </Card>

          <Button title={t('Sign Out')} icon="log-out-outline" variant="outline" onPress={logout} style={{ marginBottom: 24 }} />

          <Text style={[theme.typography.h2, { marginBottom: 2, color: theme.colors.danger }]}>{t('Danger Zone')}</Text>
          <Text style={[theme.typography.bodyMuted, { marginBottom: 14 }]}>{t('Deleting your account removes all of your data. This cannot be undone.')}</Text>
          <Button title={t('Delete My Account')} icon="trash-outline" variant="danger" onPress={handleDeleteAccount} style={{ marginBottom: 24 }} />
          <DeleteAccountSheet visible={deleteOpen} onClose={() => setDeleteOpen(false)} />
        </>
      ) : null}
    </Screen>
  );
}
