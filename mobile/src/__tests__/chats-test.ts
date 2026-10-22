import { chatTitle, MAX_CHATS, MAX_MSGS, withChat, type Chat } from '@/lib/chats';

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
