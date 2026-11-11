// Which books of Project Gutenberg's public catalog belong in the app's Library, and under which heading. Pure selection,
// no downloading: tools/fetch-free-library.js uses it, and the tests check it.
//
// Rules for a book to come in:
// 1. Free of copyright worldwide as far as this can be checked: every named person (author, translator, editor) died at
//    least 71 years ago, so the longest common term, life + 70, is over. A book with no dated person has to carry an old
//    enough issue of its own subject (a saint or a church document); otherwise it stays out, because it cannot be checked.
// 2. It is Christian reading a Coptic Orthodox reader can use: the Fathers, the Church's history, the saints, prayer, and
//    the study of the Bible. Not novels and poems about these things, not other religions, and not the movements the Church
//    does not recognise, or writing whose point is attacking another Christian body.
// 3. Fetching checks the third thing, which the catalog does not say: the book's own notice must not claim a copyright.

/** The last year of death that is safely out of copyright under life + 70. */
const lastDeath = (year = new Date().getFullYear()) => year - 71;

/** One line of the catalog's CSV, with its quoted fields. */
function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
    else if (c !== '\r') field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  const head = rows.shift();
  return rows.map(r => Object.fromEntries(head.map((h, i) => [h, r[i] || ''])));
}

/** The people named on a book, with the years they carry: "Augustine, Saint, 354-430; Pusey, E. B., 1800-1882 [Translator]". */
function people(authors) {
  return String(authors || '').split(';').map(s => s.trim()).filter(Boolean).map(s => {
    const name = s.replace(/\s*\[[^\]]*\]\s*$/, '').trim();
    // years like 1800-1882, -60-14 (BC), 354?-430, 1100s, or "active 13th century"
    const m = name.match(/(-?\d{1,4})\??\s*(?:BCE?)?\s*-\s*(\d{1,4})\??\s*(BCE?)?\s*$/);
    let death = m ? Number(m[2]) * (m[3] ? -1 : 1) : null;
    const born = !m && name.match(/,\s*(\d{3,4})\??-\s*$/);
    const century = !m && name.match(/(\d{1,2})(?:st|nd|rd|th)\s+cent/i);
    if (century) death = Number(century[1]) * 100;
    return { name: name.replace(/,?\s*-?\d[\d?\s\-BCE]*$/, '').replace(/,\s*(active|fl\.).*$/i, '').trim(), death, onlyBorn: !!born, role: (s.match(/\[([^\]]*)\]\s*$/) || [])[1] || 'Author' };
  });
}

function outOfCopyright(book, year) {
  const named = people(book.Authors);
  if (!named.length) return false;
  return named.every(p => p.death !== null && !p.onlyBorn && p.death <= lastDeath(year));
}

// What stays out, whatever else the catalog says of a book.
const NOT_FOR_THIS_LIBRARY = new RegExp([
  // stories and verse about religion, and children's retellings
  'fiction', 'juvenile', 'drama', 'poetry', 'poems', 'hymns', 'songs', 'humor', 'satire', 'sermons, ', 'periodicals', 'pamphlets',
  // other religions and movements the Church does not recognise
  'mormon', 'latter-day', 'book of mormon', 'christian science', 'eddy, mary', 'swedenborg', 'new jerusalem', 'spiritualism', 'occult', 'theosoph', 'jehovah', 'adventist', 'unitarian',
  'islam', 'muslim', 'koran', 'buddh', 'hindu', 'mythology', 'magic', 'witchcraft', 'atheism', 'agnosticism', 'free thought', 'freethought', 'rationalism', 'deism', 'skeptic',
  // the point of it is the attack
  'controversial literature', 'anti-catholic', 'anticlerical', 'anti-clerical', 'polemic', 'antisemitism', 'slavery', 'inquisition', 'jesuits', 'heresies',
  // one denomination's own affairs, or one country's church, are not this Library's subject
  'baptists', 'methodis', 'presbyterian', 'quaker', 'society of friends', 'lutheran', 'luther, martin', 'calvin', 'church of england', 'anglican', 'episcopal', 'congregational', 'puritan', 'shaker', 'moravian', 'salvation army',
  'protestant', 'reformation', 'papacy', 'popes', 'oxford movement', 'missions', 'missionar', 'clergy', 'sunday school', 'evangelistic', 'revivals', 'temperance', 'united states', 'england --', 'scotland', 'ireland', 'wales', 'america',
  'education', 'evolution', 'science', 'socialism', 'sociology', 'economics', 'politics', 'women', 'marriage', 'catholics', 'modernism',
].join('|'), 'i');

const STRANGER_TITLES = /\b(mormon|mormons|mormonism|bible stories|for children|for boys|for girls|for little|for young|handbook of|index of|guide to the study|catalogue|novel|a tale|romance|the bible in spain|debate|answer to|reply to|refutation of|errors of|against the|exposed|delusion|the age of reason|hoax|forgery|myth|bible myths|mistakes of|cannot be|is the bible|shadows|ghost)\b/i;

// Headings of the Library's new section, in the order they are shown, and how a book finds its place. First match wins, so
// the narrowest come first. Each test looks at the subjects, the Library of Congress class and the title together.
const SHELVES = [
  { id: 'free-fathers', title: 'The Fathers and the early Church', test: /apostolic fathers|fathers of the church|christian literature, early|church history -- primitive|desert fathers|nag hammadi/i },
  { id: 'free-east', title: 'The Eastern Churches and Egypt', test: /coptic|orthodox eastern|eastern churches|egypt -- church|church history.*(east|egypt)|byzantine|alexandria|ethiopia.*church|armenian church|syrian church|\bmonastic|desert/i },
  { id: 'free-saints', title: 'Saints and holy lives', test: /\bsaints\b|hagiograph|martyrs|christian biography|bishops -- biography|apostles/i },
  { id: 'free-spiritual', title: 'Prayer and the spiritual life', test: /spiritual life|devotional|meditations|\bprayer|mysticism|contemplation|asceticism|imitation of christ|christian life/i },
  { id: 'free-history', title: 'The history of the Church', test: /church history|crusades|councils|reformation|christianity -- history|papacy|popes/i },
  { id: 'free-jesus', title: 'The life of Christ', test: /jesus christ -- (biography|person|teachings|historicity)|gospels -- (criticism|harmon)|christology/i },
  { id: 'free-bible', title: 'Studying the Bible', test: /^bible\b|; bible\b|bible --|apocryphal|dead sea|hebrew language|greek language, biblical|palestine -- (antiq|descr|hist)|jews -- history|josephus|philo/i },
  { id: 'free-doctrine', title: 'The faith and its teaching', test: /theology|apologetics|creeds|doctrines|catechism|sacraments|liturgy|trinity|\beucharist|baptism|christian ethics|christianity/i },
];

const CHRISTIAN_CLASS = /^(BR|BS|BT|BV|BX)|(^|;\s*)(BR|BS|BT|BV|BX)/;

/** The shelf of a catalog row, or null when it stays out. */
// Writers whose point is against the faith or outside it, however a catalog files them.
const NOT_THESE_WRITERS = /\b(wells, h\. g|ingersoll|paine, thomas|remsburg|bradlaugh|foote, g|besant|mccabe, joseph|renan|strauss, david|smith, joseph|talmage, james|luther, martin|melanchthon|calvin, jean|voltaire|spencer, herbert|huxley|haeckel|tolstoy|nietzsche|blavatsky|steiner, rudolf|russell, charles taze|eddy, mary|white, ellen|swedenborg|conway, moncure|robertson, j\. m|wheeler, joseph|graham, lloyd|doane, t\. w|massey, gerald|kuenen|schweitzer)\b/i;

// A catalog's subjects let through novels, tracts and the movements above. So a book must also be by a writer on this list:
// the Fathers and saints, the historians of the early and Eastern Church, and the established writers on the Bible and prayer.
// To add a book, add its writer; to remove one, add its title to NOT_THESE_BOOKS.
const WRITERS_THE_CHURCH_READS = new RegExp([
  // the Fathers and the early Church
  'augustine', 'clement of alexandria', 'clement i', 'photius', 'athanasius', 'chrysostom', 'basil', 'gregory', 'ignatius', 'ephraem', 'ephrem', 'origen', 'tertullian', 'cyprian', 'eusebius', 'socrates scholasticus', 'sozomen', 'theodoret', 'rufinus', 'cassian', 'jerome', 'ambrose', 'irenaeus', 'justin', 'hermas', 'bede', 'benedict', 'bernard', 'anselm', 'lactantius', 'palladius', 'isaac',
  // the Bible's world and the old sources
  'josephus', 'whiston', 'philo', 'wake, william', 'charles, r\\. h', 'james, m\\. r', 'budge', 'burkitt', 'swete', 'westcott', 'lightfoot', 'hort,', 'burgon', 'miller, edward',
  // the historians of the Church, the East and the saints
  'schaff', 'kurtz', 'ayer, joseph', 'neale, john mason', 'stanley, arthur', 'fortescue', 'butcher', 'bute', 'duchesne', 'allies', 'spence-jones', 'stephens, w', 'forbes, f', 'wishart', 'gasquet', 'butler, alban', 'baring-gould', 'blunt, john henry', 'killen', 'ramsay, william', 'bury, j', 'hatch, edwin', 'robertson, james craig',
  // the Bible and its study
  'maclaren', 'edersheim', 'farrar, f', 'geikie', 'stalker', 'smith, george adam', 'moule', 'dods, marcus', 'expositor', 'nicoll', 'bruce, a', 'driver, s', 'denney', 'plummer', 'erdman', 'barrows', 'mcfadyen', 'hodges, george', 'pullan', 'rihbany', 'broadus', 'robertson, a', 'adeney', 'kitto', 'hastings',
  // prayer and the spiritual life
  'thomas, à kempis', 'kempis', 'lawrence, of the resurrection', 'lawrence, brother', 'murray, andrew', 'bounds', 'gordon, s', 'drummond, henry', 'francis, of assisi', 'francis de sales', 'teresa', 'john of the cross', 'ignatius, of loyola', 'scupoli', 'law, william', 'taylor, jeremy', 'donne, john', 'herbert, george', 'newman, john henry', 'pusey', 'underhill', 'inge,', 'tileston', 'chesterton', 'aquinas', 'bunyan', 'catherine', 'julian', 'anne catherine', 'emmerich', 'tauler', 'albertus',
].join('|'), 'i');

// Single books kept out although their writer is on the list.
const NOT_THESE_BOOKS = /\b(exhortation to peace|heavenly footman|hypatia|young folks|for the young|bible stories|novel|poems|poetical|sermons preached before|in the united states|the american|new zealand|cornwall)\b/i;

function shelfOf(book, year) {
  if (book.Type !== 'Text' || !/^en\b/.test(book.Language || '')) return null;
  const about = book.Subjects || '';
  const inClass = CHRISTIAN_CLASS.test(book.LoCC || '');
  // a Hebrew or Greek source of the Bible's world, shelved outside the Christian classes
  const worldOfTheBible = /josephus|philo of alexandria|dead sea|apocryphal/i.test(`${book.Authors}; ${about}`);
  if (!inClass && !worldOfTheBible) return null;
  if (NOT_FOR_THIS_LIBRARY.test(book.Subjects || '') || NOT_THESE_WRITERS.test(book.Authors || '')) return null;
  if (STRANGER_TITLES.test(book.Title || '')) return null;
  if (!outOfCopyright(book, year)) return null;
  if (!WRITERS_THE_CHURCH_READS.test(book.Authors || '') || NOT_THESE_BOOKS.test(book.Title || '')) return null;
  const words = `${about}; ${book.Title}`;
  const shelf = SHELVES.find(s => s.test.test(words));
  return shelf ? shelf.id : null;
}

/** What the catalog's title holds: the title, and the subtitle after a line break or colon. */
function cleanTitle(title) {
  return String(title || '').replace(/\s*\n\s*/g, ': ').replace(/\s+/g, ' ').replace(/\s*:\s*$/, '').trim();
}

/** "Augustine, Saint, Bishop of Hippo" -> "Saint Augustine"; "Schaff, Philip" -> "Philip Schaff". */
function displayName(name) {
  const parts = String(name).split(',').map(s => s.trim()).filter(Boolean);
  if (parts.length < 2) return parts[0] || '';
  const [last, first, ...rest] = parts;
  if (/^saint$/i.test(first)) return `Saint ${last}`;
  // "Thomas, Aquinas, Saint" -> "Saint Thomas Aquinas"
  if (rest.some(r => /^saint$/i.test(r)) && /^(aquinas|magnus)$/i.test(first)) return `Saint ${last} ${first}`;
  // "Augustine, of Hippo, Saint" -> "Saint Augustine of Hippo"; "Thomas, à Kempis" -> "Thomas à Kempis"
  if (/^[a-zà-ÿ]/.test(first)) {
    const honour = rest.find(r => /^(saint|brother|sister|pope|mother|father)$/i.test(r));
    return `${honour ? `${honour} ` : ''}${last} ${first}`;
  }
  const given = first.replace(/\s*\(.*\)\s*/, '').trim();
  return `${given} ${last}${rest.length && /^(jr|sr)\.?$/i.test(rest[0]) ? ` ${rest[0]}` : ''}`.trim();
}

// ---------- the other churches: Catholic and Evangelical writers, and hymn books ----------
// The reader asked for the other churches' libraries and Christian songs too. The same copyright rule holds (every named
// person dead at least 71 years), and the same care: no other religions, no fiction, nothing whose point is an attack.
// Only these writers come in, each on their church's shelf; hymn books come in by their subject.
const CATHOLIC_WRITERS = new RegExp([
  'aquinas', 'newman, john henry', 'chesterton', 'liguori', 'alphonsus', 'catherine, of siena', 'ignatius, of loyola', 'loyola',
  'john of the cross', 'juan de la cruz', 'teresa, of avila', 'teresa, saint', 'thérèse', 'therese', 'bernard, of clairvaux', 'bonaventure',
  'faber, frederick', 'manning, henry edward', 'montfort', 'pascal, blaise', 'fénelon', 'fenelon', 'bossuet', 'scupoli', 'julian, of norwich',
  'hilton, walter', 'rolle, richard', 'gibbons, james', 'benson, robert hugh', 'butler, alban', 'goffine', 'challoner', 'ullathorne',
  'catherine of genoa', 'vincent de paul', 'philip neri', 'louis, of granada', 'luis de granada', 'brigid', 'bridget', 'gertrude',
].join('|'), 'i');
const EVANGELICAL_WRITERS = new RegExp([
  'bunyan', 'wesley, john', 'wesley, charles', 'spurgeon', 'henry, matthew', 'moody, dwight', 'moody, d\. l', 'baxter, richard', 'edwards, jonathan',
  'whitefield', 'torrey, r', 'ryle, j', 'bonar', 'cheyne, robert murray', "m'cheyne", 'müller, george', 'muller, george', 'finney', 'meyer, f\. b',
  'chambers, oswald', 'pierson, arthur', 'luther, martin', 'calvin, jean', 'owen, john', 'law, william', 'taylor, jeremy', 'taylor, j\. hudson',
  'taylor, james hudson', 'brainerd', 'smith, hannah whitall', 'simpson, a\. b', 'gordon, a\. j', 'mackintosh, c', 'hodge, charles',
  'warfield', 'machen', 'havergal', 'newton, john', 'doddridge', 'flavel', 'rutherford, samuel', 'sibbes', 'brooks, thomas', 'watson, thomas',
  'gurnall', 'bridges, charles', 'murray, andrew', 'bounds, e', 'pink, arthur', 'scofield', 'gray, james m', 'morgan, g\. campbell', 'tyndale',
].join('|'), 'i');
const HYMN_WRITERS = /\b(watts, isaac|wesley|crosby, fanny|sankey|newton, john|cowper, william|bonar, horatius|havergal|neale, john mason|montgomery, james|doddridge|toplady|heber, reginald|keble|faber, frederick|bliss, p|lyte, henry|elliott, charlotte|winkworth|caswall|bickersteth|how, william walsham|baring-gould|ellerton|kelly, thomas|bernard, of clairvaux)/i;
const OUTSIDE_THE_FAITH = /mormon|latter-day|christian science|swedenborg|new jerusalem|spiritualism|occult|theosoph|jehovah|unitarian|universalis|islam|muslim|koran|buddh|hindu|mythology|magic|witchcraft|atheism|agnosticism|free ?thought|rationalism|deism|skeptic|anti-catholic|anticlerical|anti-clerical|polemic|antisemitism|controversial literature|juvenile|fiction|humor|satire|drama/i;
const OTHER_SHELVES = [
  { id: 'free-catholic', title: 'The Catholic Church' },
  { id: 'free-evangelical', title: 'The Evangelical (Protestant) Churches' },
  { id: 'free-hymns', title: 'Hymns and Christian songs' },
];

/** The other churches' shelf of a catalog row, or null. shelfOf is asked first: a book it takes stays where it is. */
function otherShelfOf(book, year) {
  if (book.Type !== 'Text' || !/^en\b/.test(book.Language || '')) return null;
  const about = book.Subjects || '';
  const authors = book.Authors || '';
  const hymnBook = /\bhymns\b|hymnology|hymnals|gospel music|church music/i.test(about);
  if (!CHRISTIAN_CLASS.test(book.LoCC || '') && !hymnBook && !/bunyan/i.test(authors)) return null;
  // Bunyan's allegories are filed as fiction, and are the Evangelical churches' best-loved books after the Bible
  const allegory = /bunyan/i.test(authors) && /pilgrim's progress|holy war/i.test(book.Title || '');
  if ((OUTSIDE_THE_FAITH.test(about) && !allegory) || STRANGER_TITLES.test(book.Title || '')) return null;
  if (/\b(wells, h. g|ingersoll|paine, thomas|voltaire|nietzsche|blavatsky|eddy, mary|white, ellen|russell, charles taze|smith, joseph)\b/i.test(authors)) return null;
  if (!outOfCopyright(book, year)) return null;
  if (hymnBook && (HYMN_WRITERS.test(authors) || CATHOLIC_WRITERS.test(authors) || EVANGELICAL_WRITERS.test(authors))) return 'free-hymns';
  if (/novel|poems|poetical|for the young|young folks|stories for/i.test(book.Title || '')) return null;
  if (CATHOLIC_WRITERS.test(authors)) return 'free-catholic';
  if (EVANGELICAL_WRITERS.test(authors)) return 'free-evangelical';
  return null;
}

module.exports = { otherShelfOf, OTHER_SHELVES, parseCsv, people, outOfCopyright, shelfOf, cleanTitle, displayName, lastDeath, SHELVES };
