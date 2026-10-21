// Verse links in the library and the dictionary look like "Exod.6.20" or "John.3.16-18".
import { router } from 'expo-router';

import { focusPassage } from './store';

export function openVerseRef(ref: string) {
  const [book, c, v] = ref.split('.');
  const chapter = parseInt(c, 10);
  if (!book || !chapter) return;
  const verse = parseInt(v, 10);
  focusPassage(book, chapter, Number.isFinite(verse) ? verse : null);
  router.navigate('/');
}
