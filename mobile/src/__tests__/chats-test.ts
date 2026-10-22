import { chatText, chatTitle, MAX_CHATS, MAX_MSGS, searchChats, withChat, type Chat } from '@/lib/chats';

const chat = (id: string, t: number, q = 'Who wrote Hebrews?'): Chat => ({ id, t, title: '', msgs: [{ role: 'user', text: q }, { role: 'assistant', text: 'St. Paul.' }] });

describe('saved conversations', () => {
  test('the title is the first question on one line, shortened', () => {
    expect(chatTitle([{ role: 'assistant', text: 'hi' }, { role: 'user', text: '  What does\n"I am the vine"  mean? ' }])).toBe('What does "I am the vine" mean?');
    expect(chatTitle([{ role: 'user', text: 'x'.repeat(100) }])).toHaveLength(70);
  });

  test('saving puts the conversation first and replaces its older copy', () => {
    let list = withChat([], chat('a', 1));
    list = withChat(list, chat('b', 2));
    list = withChat(list, { ...chat('a', 3), msgs: [...chat('a', 3).msgs, { role: 'user', text: 'more' }] });
    expect(list.map((c) => c.id)).toEqual(['a', 'b']);
    expect(list[0].msgs).toHaveLength(3);
  });

  test('a conversation without a question is not kept, and empty messages are dropped', () => {
    expect(withChat([], { id: 'x', t: 1, title: '', msgs: [{ role: 'assistant', text: 'hello' }] })).toEqual([]);
    const [c] = withChat([], { ...chat('y', 1), msgs: [{ role: 'user', text: 'q' }, { role: 'assistant', text: '  ' }] });
    expect(c.msgs).toHaveLength(1);
  });

  test('only the latest conversations and messages are kept', () => {
    let list: Chat[] = [];
    for (let i = 0; i < MAX_CHATS + 5; i++) list = withChat(list, chat(String(i), i));
    expect(list).toHaveLength(MAX_CHATS);
    expect(list[0].id).toBe(String(MAX_CHATS + 4));
    const long: Chat = { id: 'l', t: 1, title: '', msgs: Array.from({ length: 100 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', text: String(i) })) };
    expect(withChat([], long)[0].msgs).toHaveLength(MAX_MSGS);
  });
});

describe('pinned, searched and shared conversations', () => {
  test('a pinned conversation stays on top and is never dropped, and saving keeps it pinned', () => {
    let list = withChat([], { ...chat('old', 1), pinned: true });
    for (let i = 0; i < MAX_CHATS + 3; i++) list = withChat(list, chat(String(i), 10 + i));
    expect(list).toHaveLength(MAX_CHATS);
    expect(list[0].id).toBe('old');
    list = withChat(list, { ...chat('old', 999), pinned: undefined });
    expect(list[0]).toMatchObject({ id: 'old', pinned: true });
  });

  test('search finds every word, in any case, with Arabic letter forms alike', () => {
    const list = [chat('a', 1, 'Who wrote the Epistle to the Hebrews?'), chat('b', 2, 'ما معنى الكرمة الحقيقية؟')];
    expect(searchChats(list, 'hebrews WROTE').map((c) => c.id)).toEqual(['a']);
    expect(searchChats(list, 'الكرمه').map((c) => c.id)).toEqual(['b']);
    expect(searchChats(list, 'paul')).toHaveLength(2); // the answers' words count too (both say St. Paul)
    expect(searchChats(list, '  ')).toHaveLength(2);
    expect(searchChats(list, 'moses')).toHaveLength(0);
  });

  test('a conversation as text: who said what, without bold marks', () => {
    const text = chatText({ msgs: [{ role: 'user', text: 'Q?' }, { role: 'assistant', text: '**A.** More.' }] }, { you: 'You', helper: 'Helper' });
    expect(text).toBe('You:\nQ?\n\nHelper:\nA. More.');
  });
});
