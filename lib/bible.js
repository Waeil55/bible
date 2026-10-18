// Bible text access: Arabic (Smith & Van Dyke) + English (KJV), aligned by book/chapter/verse index.
// The 7 deuterocanonical books (ar_deutero.json / en_deutero.json, built by tools/fetch-deutero.js) follow the 66 at index 66+.
const fs = require('fs');
const path = require('path');

const DATA = path.join(__dirname, '..', 'data');
const books = require(path.join(DATA, 'books.json'));
const byId = new Map(books.map(b => [b.id, b]));

function loadJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^﻿/, ''));
}
function loadOptional(file) { return fs.existsSync(file) ? loadJson(file) : []; }
const ar = [...loadJson(path.join(DATA, 'bible', 'ar_svd.json')), ...loadOptional(path.join(DATA, 'bible', 'ar_deutero.json'))];
const en = [...loadJson(path.join(DATA, 'bible', 'en_kjv.json')), ...loadOptional(path.join(DATA, 'bible', 'en_deutero.json'))];

function getBook(id) {
  return byId.get(id) || null;
}

function getChapter(bookId, chapter) {
  const book = getBook(bookId);
  if (!book) return null;
  const ch = Number(chapter);
  if (!Number.isInteger(ch) || ch < 1 || ch > book.chapters) return null;
  const arVerses = (ar[book.index] || { chapters: [] }).chapters[ch - 1] || [];
  const enVerses = (en[book.index] || { chapters: [] }).chapters[ch - 1] || [];
  const n = Math.max(arVerses.length, enVerses.length);
  const verses = [];
  for (let i = 0; i < n; i++) verses.push({ n: i + 1, ar: arVerses[i] || '', en: enVerses[i] || '' });
  return { book: { id: book.id, en: book.en, ar: book.ar, testament: book.testament, chapters: book.chapters }, chapter: ch, verses };
}

function publicBooks() {
  return books.map(({ id, en, ar, testament, chapters }) => ({ id, en, ar, testament, chapters }));
}

module.exports = { books, getBook, getChapter, publicBooks };
