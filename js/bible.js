/* ============================================================
   Presenter Pro — complete Bible book metadata
   Genesis to Revelation, used by the chapter browser.
   ============================================================ */

export const BIBLE_BOOKS = [
  { name: 'Genesis', testament: 'Old', chapters: 50 },
  { name: 'Exodus', testament: 'Old', chapters: 40 },
  { name: 'Leviticus', testament: 'Old', chapters: 27 },
  { name: 'Numbers', testament: 'Old', chapters: 36 },
  { name: 'Deuteronomy', testament: 'Old', chapters: 34 },
  { name: 'Joshua', testament: 'Old', chapters: 24 },
  { name: 'Judges', testament: 'Old', chapters: 21 },
  { name: 'Ruth', testament: 'Old', chapters: 4 },
  { name: '1 Samuel', testament: 'Old', chapters: 31 },
  { name: '2 Samuel', testament: 'Old', chapters: 24 },
  { name: '1 Kings', testament: 'Old', chapters: 22 },
  { name: '2 Kings', testament: 'Old', chapters: 25 },
  { name: '1 Chronicles', testament: 'Old', chapters: 29 },
  { name: '2 Chronicles', testament: 'Old', chapters: 36 },
  { name: 'Ezra', testament: 'Old', chapters: 10 },
  { name: 'Nehemiah', testament: 'Old', chapters: 13 },
  { name: 'Esther', testament: 'Old', chapters: 10 },
  { name: 'Job', testament: 'Old', chapters: 42 },
  { name: 'Psalms', testament: 'Old', chapters: 150 },
  { name: 'Proverbs', testament: 'Old', chapters: 31 },
  { name: 'Ecclesiastes', testament: 'Old', chapters: 12 },
  { name: 'Song of Solomon', testament: 'Old', chapters: 8 },
  { name: 'Isaiah', testament: 'Old', chapters: 66 },
  { name: 'Jeremiah', testament: 'Old', chapters: 52 },
  { name: 'Lamentations', testament: 'Old', chapters: 5 },
  { name: 'Ezekiel', testament: 'Old', chapters: 48 },
  { name: 'Daniel', testament: 'Old', chapters: 12 },
  { name: 'Hosea', testament: 'Old', chapters: 14 },
  { name: 'Joel', testament: 'Old', chapters: 3 },
  { name: 'Amos', testament: 'Old', chapters: 9 },
  { name: 'Obadiah', testament: 'Old', chapters: 1 },
  { name: 'Jonah', testament: 'Old', chapters: 4 },
  { name: 'Micah', testament: 'Old', chapters: 7 },
  { name: 'Nahum', testament: 'Old', chapters: 3 },
  { name: 'Habakkuk', testament: 'Old', chapters: 3 },
  { name: 'Zephaniah', testament: 'Old', chapters: 3 },
  { name: 'Haggai', testament: 'Old', chapters: 2 },
  { name: 'Zechariah', testament: 'Old', chapters: 14 },
  { name: 'Malachi', testament: 'Old', chapters: 4 },
  { name: 'Matthew', testament: 'New', chapters: 28 },
  { name: 'Mark', testament: 'New', chapters: 16 },
  { name: 'Luke', testament: 'New', chapters: 24 },
  { name: 'John', testament: 'New', chapters: 21 },
  { name: 'Acts', testament: 'New', chapters: 28 },
  { name: 'Romans', testament: 'New', chapters: 16 },
  { name: '1 Corinthians', testament: 'New', chapters: 16 },
  { name: '2 Corinthians', testament: 'New', chapters: 13 },
  { name: 'Galatians', testament: 'New', chapters: 6 },
  { name: 'Ephesians', testament: 'New', chapters: 6 },
  { name: 'Philippians', testament: 'New', chapters: 4 },
  { name: 'Colossians', testament: 'New', chapters: 4 },
  { name: '1 Thessalonians', testament: 'New', chapters: 5 },
  { name: '2 Thessalonians', testament: 'New', chapters: 3 },
  { name: '1 Timothy', testament: 'New', chapters: 6 },
  { name: '2 Timothy', testament: 'New', chapters: 4 },
  { name: 'Titus', testament: 'New', chapters: 3 },
  { name: 'Philemon', testament: 'New', chapters: 1 },
  { name: 'Hebrews', testament: 'New', chapters: 13 },
  { name: 'James', testament: 'New', chapters: 5 },
  { name: '1 Peter', testament: 'New', chapters: 5 },
  { name: '2 Peter', testament: 'New', chapters: 3 },
  { name: '1 John', testament: 'New', chapters: 5 },
  { name: '2 John', testament: 'New', chapters: 1 },
  { name: '3 John', testament: 'New', chapters: 1 },
  { name: 'Jude', testament: 'New', chapters: 1 },
  { name: 'Revelation', testament: 'New', chapters: 22 }
];

const BOOK_ALIASES = {
  psalm: 'Psalms',
  'song of songs': 'Song of Solomon',
  canticles: 'Song of Solomon'
};

/* USFM book codes used by API.Bible. */
const BOOK_USFM = {
  Genesis: 'GEN',
  Exodus: 'EXO',
  Leviticus: 'LEV',
  Numbers: 'NUM',
  Deuteronomy: 'DEU',
  Joshua: 'JOS',
  Judges: 'JDG',
  Ruth: 'RUT',
  '1 Samuel': '1SA',
  '2 Samuel': '2SA',
  '1 Kings': '1KI',
  '2 Kings': '2KI',
  '1 Chronicles': '1CH',
  '2 Chronicles': '2CH',
  Ezra: 'EZR',
  Nehemiah: 'NEH',
  Esther: 'EST',
  Job: 'JOB',
  Psalms: 'PSA',
  Proverbs: 'PRO',
  Ecclesiastes: 'ECC',
  'Song of Solomon': 'SNG',
  Isaiah: 'ISA',
  Jeremiah: 'JER',
  Lamentations: 'LAM',
  Ezekiel: 'EZK',
  Daniel: 'DAN',
  Hosea: 'HOS',
  Joel: 'JOL',
  Amos: 'AMO',
  Obadiah: 'OBA',
  Jonah: 'JON',
  Micah: 'MIC',
  Nahum: 'NAM',
  Habakkuk: 'HAB',
  Zephaniah: 'ZEP',
  Haggai: 'HAG',
  Zechariah: 'ZEC',
  Malachi: 'MAL',
  Matthew: 'MAT',
  Mark: 'MRK',
  Luke: 'LUK',
  John: 'JHN',
  Acts: 'ACT',
  Romans: 'ROM',
  '1 Corinthians': '1CO',
  '2 Corinthians': '2CO',
  Galatians: 'GAL',
  Ephesians: 'EPH',
  Philippians: 'PHP',
  Colossians: 'COL',
  '1 Thessalonians': '1TH',
  '2 Thessalonians': '2TH',
  '1 Timothy': '1TI',
  '2 Timothy': '2TI',
  Titus: 'TIT',
  Philemon: 'PHM',
  Hebrews: 'HEB',
  James: 'JAS',
  '1 Peter': '1PE',
  '2 Peter': '2PE',
  '1 John': '1JN',
  '2 John': '2JN',
  '3 John': '3JN',
  Jude: 'JUD',
  Revelation: 'REV'
};

export function bookByName(name) {
  const cleaned = String(name || '').trim().replace(/\s+/g, ' ');
  if (!cleaned) return null;
  const canonical = BOOK_ALIASES[cleaned.toLowerCase()] || cleaned;
  return BIBLE_BOOKS.find((b) => b.name.toLowerCase() === canonical.toLowerCase()) || null;
}

export function bookUsfm(book) {
  const name = typeof book === 'string' ? bookByName(book)?.name : book?.name;
  return name ? BOOK_USFM[name] || null : null;
}

export function bookOptions(selected) {
  return ['Old', 'New']
    .map(
      (testament) => `<optgroup label="${testament} Testament">${BIBLE_BOOKS.filter((b) => b.testament === testament)
        .map((b) => `<option value="${b.name}" ${b.name === selected ? 'selected' : ''}>${b.name}</option>`)
        .join('')}</optgroup>`
    )
    .join('');
}

export function chapterOptions(book, selected = 1) {
  const count = book?.chapters || 1;
  const active = Math.max(1, Math.min(Number(selected) || 1, count));
  return Array.from({ length: count }, (_, i) => {
    const n = i + 1;
    return `<option value="${n}" ${n === active ? 'selected' : ''}>${n}</option>`;
  }).join('');
}
