// One icon set for the whole app: SF Symbols on iOS, Material Symbols on Android and the web (expo-symbols).
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import type { ColorValue } from 'react-native';

type Name = SymbolViewProps['name'];

const ICONS = {
  book: { ios: 'book', android: 'menu_book', web: 'menu_book' },
  readings: { ios: 'calendar', android: 'calendar_month', web: 'calendar_month' },
  agpeya: { ios: 'clock', android: 'schedule', web: 'schedule' },
  ask: { ios: 'bubble.left.and.bubble.right', android: 'forum', web: 'forum' },
  more: { ios: 'ellipsis.circle', android: 'more_horiz', web: 'more_horiz' },
  search: { ios: 'magnifyingglass', android: 'search', web: 'search' },
  bookmark: { ios: 'bookmark', android: 'bookmark_border', web: 'bookmark_border' },
  bookmarkFill: { ios: 'bookmark.fill', android: 'bookmark', web: 'bookmark' },
  share: { ios: 'square.and.arrow.up', android: 'share', web: 'share' },
  copy: { ios: 'doc.on.doc', android: 'content_copy', web: 'content_copy' },
  highlight: { ios: 'highlighter', android: 'ink_highlighter', web: 'ink_highlighter' },
  note: { ios: 'note.text', android: 'sticky_note_2', web: 'sticky_note_2' },
  play: { ios: 'play.fill', android: 'play_arrow', web: 'play_arrow' },
  pause: { ios: 'pause.fill', android: 'pause', web: 'pause' },
  stop: { ios: 'stop.fill', android: 'stop', web: 'stop' },
  right: { ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' },
  left: { ios: 'chevron.left', android: 'chevron_left', web: 'chevron_left' },
  down: { ios: 'chevron.down', android: 'expand_more', web: 'expand_more' },
  person: { ios: 'person.crop.circle', android: 'account_circle', web: 'account_circle' },
  settings: { ios: 'gearshape', android: 'settings', web: 'settings' },
  library: { ios: 'books.vertical', android: 'library_books', web: 'library_books' },
  dictionary: { ios: 'character.book.closed', android: 'dictionary', web: 'dictionary' },
  plan: { ios: 'calendar.badge.checkmark', android: 'event_available', web: 'event_available' },
  saved: { ios: 'star', android: 'star', web: 'star' },
  close: { ios: 'xmark', android: 'close', web: 'close' },
  send: { ios: 'arrow.up.circle.fill', android: 'send', web: 'send' },
  check: { ios: 'checkmark', android: 'check', web: 'check' },
  download: { ios: 'arrow.down.circle', android: 'download', web: 'download' },
  photo: { ios: 'photo', android: 'photo', web: 'photo' },
  sparkles: { ios: 'sparkles', android: 'auto_awesome', web: 'auto_awesome' },
  textSize: { ios: 'textformat.size', android: 'format_size', web: 'format_size' },
  globe: { ios: 'globe', android: 'language', web: 'language' },
  moon: { ios: 'moon', android: 'dark_mode', web: 'dark_mode' },
  info: { ios: 'info.circle', android: 'info', web: 'info' },
  logout: { ios: 'rectangle.portrait.and.arrow.right', android: 'logout', web: 'logout' },
  sync: { ios: 'arrow.triangle.2.circlepath', android: 'sync', web: 'sync' },
  trash: { ios: 'trash', android: 'delete', web: 'delete' },
  link: { ios: 'link', android: 'link', web: 'link' },
  saint: { ios: 'sun.max', android: 'brightness_7', web: 'brightness_7' },
  history: { ios: 'clock.arrow.circlepath', android: 'history', web: 'history' },
  home: { ios: 'house', android: 'home', web: 'home' },
  listen: { ios: 'headphones', android: 'headphones', web: 'headphones' },
  music: { ios: 'music.note', android: 'music_note', web: 'music_note' },
  flame: { ios: 'flame.fill', android: 'local_fire_department', web: 'local_fire_department' },
  shuffle: { ios: 'shuffle', android: 'shuffle', web: 'shuffle' },
  next: { ios: 'forward.end.fill', android: 'skip_next', web: 'skip_next' },
  previous: { ios: 'backward.end.fill', android: 'skip_previous', web: 'skip_previous' },
  back15: { ios: 'gobackward.15', android: 'fast_rewind', web: 'fast_rewind' },
  forward15: { ios: 'goforward.15', android: 'fast_forward', web: 'fast_forward' },
  speed: { ios: 'speedometer', android: 'speed', web: 'speed' },
  timer: { ios: 'timer', android: 'timer', web: 'timer' },
  waveform: { ios: 'waveform', android: 'graphic_eq', web: 'graphic_eq' },
  quote: { ios: 'quote.opening', android: 'format_quote', web: 'format_quote' },
  lock: { ios: 'lock.fill', android: 'lock', web: 'lock' },
  eye: { ios: 'eye', android: 'visibility', web: 'visibility' },
  fullscreen: { ios: 'arrow.up.left.and.arrow.down.right', android: 'fullscreen', web: 'fullscreen' },
  scroll: { ios: 'arrow.down.doc', android: 'vertical_align_bottom', web: 'vertical_align_bottom' },
} satisfies Record<string, Name>;

export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 22, color }: { name: IconName; size?: number; color: ColorValue }) {
  return <SymbolView name={ICONS[name]} size={size} tintColor={color} />;
}
