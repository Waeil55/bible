// Opens the Bible Helper over the page with a question already asked ("Reflect and pray", "Compare the pastors",
// "Summarize this chapter", …). It starts a new conversation (the one before is kept with the others), knows the
// page it was opened from (lib/page.ts), or the page given (what the button is about), and the passage the question
// is about.
import { router } from 'expo-router';

import { getChatSession, newChat } from './chatSession';
import { pinPage, pinPageAs, type PageInfo } from './page';

export function askHelper(question: string, at?: { book?: string; chapter?: number; verse?: number | null }, page?: PageInfo) {
  if (getChatSession().msgs.length) newChat();
  if (page) pinPageAs(page);
  else pinPage();
  const params: Record<string, string> = { q: question };
  if (at?.book) params.book = at.book;
  if (at?.chapter) params.chapter = String(at.chapter);
  if (at?.verse) params.verse = String(at.verse);
  router.push({ pathname: '/helper', params });
}
