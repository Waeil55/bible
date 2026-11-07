// The Helper answers from the church's own books. The free classics in the Library (ids "free-…") come from many Christian
// traditions: they can be read and searched there, but must never be quoted as the answer.
const test = require('node:test');
const assert = require('node:assert');
const answer = require('../lib/answer');

test('the Helper reads the church books for an answer, never the free classics', async () => {
  const real = answer.source();
  const read = [];
  const html = '<p>Baptism is the sacrament of new birth by water and the Spirit, and the church teaches it to all who believe.</p>';
  answer.setSource({
    ...real,
    // one word, in both books: as an index, "0,1" is the gaps between the two documents
    libMeta: async () => ({ shards: 1, docs: [['free-classic', 1], ['church-book', 1]], common: [] }),
    libShard: async () => ({ baptism: '0,1', '^baptism': '0,1' }),
    libCatalog: async () => ({ books: {} }),
    libBook: async (L, id) => { read.push(id); return { t: id, a: '', ch: [{ t: 'Baptism' }] }; },
    libChapter: async (L, id) => { read.push(id); return { html }; },
  });
  try {
    await answer.evidence({ question: 'What does the church teach about baptism?', lang: 'en' });
  } finally {
    answer.setSource(real);
  }
  assert.ok(read.includes('church-book'), 'the question reaches the Library');
  assert.ok(!read.includes('free-classic'), 'a free classic was read for the answer');
});
