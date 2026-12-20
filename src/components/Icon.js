import React from 'react';
import { FontAwesome6 } from '@expo/vector-icons';

// The app's one icon component, drawn with Font Awesome 6.
// Screens still pass the short names they always used (e.g. "bookmark-outline",
// "chevron-back"); this table turns each into a Font Awesome icon and style.
// "-outline" names use Font Awesome's lighter Regular style where it exists,
// the rest use Solid. Unknown names fall back to a circle, never a crash.
//
//   <Icon name="bookmark-outline" size={20} color={theme.colors.text} />
//   <Icon fa="feather-pointed" size={18} />        // any Font Awesome name directly
const MAP = {
  add: ['plus', 'solid'],
  'add-circle-outline': ['circle-plus', 'solid'],
  'alert-circle': ['circle-exclamation', 'solid'],
  'alert-circle-outline': ['circle-exclamation', 'solid'],
  'at-outline': ['at', 'solid'],
  'arrow-up': ['arrow-up', 'solid'],
  'book-outline': ['book-open', 'solid'],
  book: ['book', 'solid'],
  bookmark: ['bookmark', 'solid'],
  'bookmark-outline': ['bookmark', 'regular'],
  camera: ['camera', 'solid'],
  'chatbox-ellipses-outline': ['comment-dots', 'regular'],
  'chatbubble-outline': ['comment', 'regular'],
  checkmark: ['check', 'solid'],
  'checkmark-circle': ['circle-check', 'solid'],
  'checkmark-circle-outline': ['circle-check', 'regular'],
  'checkmark-done-outline': ['check-double', 'solid'],
  'chevron-back': ['chevron-left', 'solid'],
  'chevron-forward': ['chevron-right', 'solid'],
  'chevron-down': ['chevron-down', 'solid'],
  'chevron-up': ['chevron-up', 'solid'],
  close: ['xmark', 'solid'],
  'close-circle-outline': ['circle-xmark', 'regular'],
  'cloud-offline-outline': ['wifi', 'solid'],
  'cloud-download-outline': ['cloud-arrow-down', 'solid'],
  'cloud-done': ['circle-check', 'solid'],
  compass: ['compass', 'solid'],
  'compass-outline': ['compass', 'regular'],
  'copy-outline': ['copy', 'regular'],
  'create-outline': ['pen-to-square', 'regular'],
  'document-lock-outline': ['file-shield', 'solid'],
  'document-text-outline': ['file-lines', 'regular'],
  earth: ['earth-asia', 'solid'],
  'earth-outline': ['earth-asia', 'solid'],
  ellipse: ['circle', 'solid'],
  'ellipse-outline': ['circle', 'regular'],
  'ellipsis-horizontal-outline': ['ellipsis', 'solid'],
  'eye-off-outline': ['eye-slash', 'regular'],
  'eye-outline': ['eye', 'regular'],
  flag: ['flag', 'solid'],
  'flag-outline': ['flag', 'regular'],
  flame: ['fire', 'solid'],
  'folder-outline': ['folder', 'regular'],
  'globe-outline': ['globe', 'solid'],
  'hand-left-outline': ['hand', 'regular'],
  heart: ['heart', 'solid'],
  'heart-outline': ['heart', 'regular'],
  home: ['house', 'solid'],
  'home-outline': ['house', 'solid'],
  'hourglass-outline': ['hourglass-half', 'regular'],
  image: ['image', 'solid'],
  'image-outline': ['image', 'regular'],
  images: ['images', 'solid'],
  'information-circle': ['circle-info', 'solid'],
  'key-outline': ['key', 'solid'],
  language: ['language', 'solid'],
  link: ['link', 'solid'],
  list: ['list', 'solid'],
  'lock-closed': ['lock', 'solid'],
  'lock-closed-outline': ['lock', 'solid'],
  'log-out-outline': ['right-from-bracket', 'solid'],
  'mail-outline': ['envelope', 'regular'],
  map: ['map', 'solid'],
  'megaphone-outline': ['bullhorn', 'solid'],
  'moon-outline': ['moon', 'regular'],
  moon: ['moon', 'solid'],
  'notifications-outline': ['bell', 'regular'],
  notifications: ['bell', 'solid'],
  open: ['arrow-up-right-from-square', 'solid'],
  'open-outline': ['arrow-up-right-from-square', 'solid'],
  pause: ['pause', 'solid'],
  'people-outline': ['users', 'solid'],
  person: ['user', 'solid'],
  'person-add-outline': ['user-plus', 'solid'],
  'person-circle-outline': ['circle-user', 'regular'],
  'person-outline': ['user', 'regular'],
  'planet-outline': ['earth-americas', 'solid'],
  play: ['play', 'solid'],
  'play-back': ['backward-step', 'solid'],
  'play-forward': ['forward-step', 'solid'],
  'quote-outline': ['quote-left', 'solid'],
  radio: ['circle-dot', 'regular'],
  'refresh-outline': ['rotate-right', 'solid'],
  'search-outline': ['magnifying-glass', 'solid'],
  send: ['paper-plane', 'solid'],
  'settings-outline': ['gear', 'solid'],
  'share-outline': ['share-nodes', 'solid'],
  'share-social-outline': ['share-nodes', 'solid'],
  'shield-checkmark-outline': ['shield-halved', 'solid'],
  'skull-outline': ['skull', 'solid'],
  sparkles: ['wand-magic-sparkles', 'solid'],
  star: ['star', 'solid'],
  'star-outline': ['star', 'regular'],
  'sunny-outline': ['sun', 'regular'],
  text: ['font', 'solid'],
  'time-outline': ['clock', 'regular'],
  'timer-outline': ['stopwatch', 'solid'],
  'trash-outline': ['trash-can', 'regular'],
  trophy: ['trophy', 'solid'],
  'trophy-outline': ['trophy', 'solid'],
  'volume-high': ['volume-high', 'solid'],
  'chatbubbles-outline': ['comments', 'regular'],
  'download-outline': ['download', 'solid'],
  'bug-outline': ['bug', 'solid'],
  'calendar-outline': ['calendar-days', 'regular'],
};

export function faFor(name) {
  return MAP[name] || [name && FontAwesome6.glyphMap?.[name] ? name : 'circle', 'solid'];
}

export default function Icon({ name, fa, solid, size = 20, color, style, ...rest }) {
  const [glyph, variant] = fa ? [fa, solid === false ? 'regular' : 'solid'] : faFor(name);
  // Font Awesome glyphs sit a little larger than Ionicons at the same size.
  const s = Math.round(size * 0.86);
  return (
    <FontAwesome6
      name={glyph}
      size={s}
      color={color}
      solid={variant === 'solid'}
      regular={variant === 'regular'}
      style={[{ width: size, height: size, textAlign: 'center', lineHeight: size }, style]}
      {...rest}
    />
  );
}
