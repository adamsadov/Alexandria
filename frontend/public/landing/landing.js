// Alexandria landing: the drawn windows answer clicks (shelves, editions, status, journal entries,
// the private switches) and the diagonal intro leaves the page once it has crossed it.

const cover = (id) => `https://covers.openlibrary.org/b/id/${id}-M.jpg`;
const B = {
  moby: ['Moby Dick', 'Herman Melville', 11978426, '#2c4a5a'],
  secret: ['The Secret History', 'Donna Tartt', 15277557, '#5a2c2c'],
  jane: ['Jane Eyre', 'Charlotte Brontë', 11453766, '#2c5a43'],
  beloved: ['Beloved', 'Toni Morrison', 15248310, '#6a4a2a'],
  dune: ['Dune', 'Frank Herbert', 14092069, '#8a5a2a'],
  things: ['Things Fall Apart', 'Chinua Achebe', 14595726, '#3a3a2a'],
  wuthering: ['Wuthering Heights', 'Emily Brontë', 14840570, '#3c4a3a'],
  little: ['Little Women', 'Louisa May Alcott', 2822067, '#6a3a4a'],
  pride: ['Pride and Prejudice', 'Jane Austen', 14543311, '#4a5a6a'],
  gatsby: ['The Great Gatsby', 'F. Scott Fitzgerald', 8248037, '#1f3a4a'],
  mocking: ['To Kill a Mockingbird', 'Harper Lee', 15269230, '#5a4a2c'],
  hobbit: ['The Hobbit', 'J.R.R. Tolkien', 14624642, '#2c5a3a'],
};

const SHELVES = {
  reading: { title: 'Reading', desc: 'Books you have open right now, with the page you are on.', private: false,
    books: [['moby', 'Page 212 of 508'], ['secret', 'Page 88 of 628'], ['jane', 'Page 287 of 328']] },
  want: { title: 'Want to read', desc: 'Everything you mean to get to, in the order you added it.', private: false,
    books: [['beloved', 'Added in May'], ['dune', 'Added in April'], ['things', 'Added in April'], ['wuthering', 'Added in March'], ['little', 'Added in March']] },
  read: { title: 'Read', desc: 'Finished books, with the date you closed them and your rating.', private: false,
    books: [['pride', 'Rated 5 of 5'], ['gatsby', 'Rated 4 of 5'], ['mocking', 'Rated 5 of 5'], ['hobbit', 'Rated 4 of 5'], ['things', 'Rated 4 of 5'], ['little', 'Rated 3 of 5']] },
  owned: { title: 'Owned', desc: 'The copies on your real shelves, edition by edition.', private: false,
    books: [['moby', 'Paperback'], ['jane', 'Paperback'], ['pride', 'Hardcover'], ['gatsby', 'Paperback'], ['hobbit', 'Paperback'], ['dune', 'Paperback']] },
  favorites: { title: 'Favorites', desc: 'The few you would hand to anyone.', private: false,
    books: [['pride', 'Read twice'], ['mocking', 'Read in school'], ['jane', 'Reading again'], ['hobbit', 'Read aloud']] },
  available: { title: 'Available', desc: 'Owned copies you are happy to lend.', private: false,
    books: [['gatsby', 'Paperback'], ['hobbit', 'Paperback'], ['pride', 'Hardcover'], ['dune', 'Paperback']] },
  lent: { title: 'Lent out', desc: 'Who has which of your books, and since when.', private: false,
    books: [['little', 'Lent 3 weeks ago'], ['wuthering', 'Lent in March']] },
  summer: { title: 'Summer by the sea', desc: 'A shelf of your own, for the holiday bag. Only you can see it.', private: true,
    books: [['beloved', 'Paperback'], ['secret', 'Paperback'], ['wuthering', 'Paperback'], ['dune', 'Paperback']] },
};

const LOCK = '<svg class="ax-lock" viewBox="0 0 16 16" aria-label="Private"><rect x="3.5" y="7" width="9" height="6.5" rx="1.5"/><path d="M5.5 7V5.2a2.5 2.5 0 0 1 5 0V7"/></svg>';

const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const bookLi = ([key, meta]) => {
  const [t, a, id, c] = B[key];
  return `<li class="ax-book"><span class="ax-cover" style="--c:${c}"><span>${esc(t)}</span><img src="${cover(id)}" alt="" loading="lazy" onerror="this.remove()"></span><span class="ax-book__t">${esc(t)}</span><span class="ax-book__a">${esc(a)}</span><span class="ax-book__m">${esc(meta)}</span></li>`;
};

function setSwitch(btn, on, label, text) {
  btn.setAttribute('aria-checked', String(on));
  if (label) label.textContent = text;
}

/* ---------- shelves ---------- */
const shelfApp = document.querySelector('[data-shelves]');
if (shelfApp) {
  let current = 'reading';
  const title = shelfApp.querySelector('[data-shelf-title]');
  const desc = shelfApp.querySelector('[data-shelf-desc]');
  const list = shelfApp.querySelector('[data-shelf-books]');
  const sw = shelfApp.querySelector('[data-shelf-private]');
  const swLabel = shelfApp.querySelector('[data-shelf-private-label]');
  const showPrivacy = (s) => setSwitch(sw, s.private, swLabel, s.private ? 'Private shelf' : 'Public shelf');
  const markLock = (key) => {
    const name = shelfApp.querySelector(`[data-shelf="${key}"] .ax-shelf__name`);
    const lock = name.querySelector('.ax-lock');
    if (SHELVES[key].private && !lock) name.insertAdjacentHTML('beforeend', LOCK);
    if (!SHELVES[key].private && lock) lock.remove();
  };
  shelfApp.querySelectorAll('[data-shelf]').forEach((btn) => {
    btn.addEventListener('click', () => {
      current = btn.dataset.shelf;
      const s = SHELVES[current];
      shelfApp.querySelectorAll('[data-shelf]').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
      title.textContent = s.title;
      desc.textContent = s.desc;
      list.innerHTML = s.books.map(bookLi).join('');
      showPrivacy(s);
    });
  });
  sw.addEventListener('click', () => {
    const s = SHELVES[current];
    s.private = !s.private;
    showPrivacy(s);
    markLock(current);
  });
}

/* ---------- the book page: editions and status ---------- */
const bookPage = document.querySelector('[data-bookpage]');
if (bookPage) {
  const EDS = [
    { pub: 'B&H Books', year: '2021', pages: 760, isbn: '9781462796670' },
    { pub: 'SMK Books', year: '2009', pages: 328, isbn: '9781604594119' },
    { pub: 'Addison-Wesley Longman', year: '1993', pages: 168, isbn: '9780582096707' },
  ];
  const AT = 287 / 328; // where the reader is, as a share of the book
  let status = 'reading';
  let ed = 1;
  const $ = (s) => bookPage.querySelector(s);
  const progress = $('[data-progress]');
  const render = () => {
    const e = EDS[ed];
    $('[data-ed-pub]').textContent = e.pub;
    $('[data-ed-year]').textContent = e.year;
    $('[data-ed-pages]').textContent = e.pages;
    $('[data-ed-isbn]').textContent = e.isbn;
    progress.hidden = status === 'want';
    const page = status === 'read' ? e.pages : Math.round(e.pages * AT);
    $('[data-progress-bar]').style.width = `${(page / e.pages) * 100}%`;
    $('[data-progress-txt]').textContent = status === 'read' ? `Finished, ${e.pages} pages` : `Page ${page} of ${e.pages}`;
  };
  bookPage.querySelectorAll('[data-ed]').forEach((b) => b.addEventListener('click', () => {
    ed = Number(b.dataset.ed);
    bookPage.querySelectorAll('[data-ed]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    render();
  }));
  bookPage.querySelectorAll('[data-status]').forEach((b) => b.addEventListener('click', () => {
    status = b.dataset.status;
    bookPage.querySelectorAll('[data-status]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    render();
  }));
}

/* ---------- the journal ---------- */
const journal = document.querySelector('[data-journal]');
if (journal) {
  const ENTRIES = [
    { page: 18, title: 'The red room', text: 'Ten years old and locked in the room where her uncle died. The first chapter I have read with my shoulders up.', private: false },
    { page: 112, title: 'Thornfield at night', text: 'The laugh in the corridor. I went back two pages to check I had not missed who it was. I had not.', private: false },
    { page: 214, title: 'The proposal', text: 'Under the chestnut tree, and then the tree is split by lightning the same night. Brontë does not trust us to miss it.', private: false },
    { page: 287, title: 'Leaving', text: 'She walks out with twenty shillings and no plan, and I believe every step of it. I would not have left. That is the part I keep thinking about on the train home.', private: true },
  ];
  let cur = 3;
  const view = journal.querySelector('[data-entry-view]');
  const sw = journal.querySelector('[data-entry-private]');
  const swLabel = journal.querySelector('[data-entry-private-label]');
  const show = () => {
    const e = ENTRIES[cur];
    journal.querySelector('[data-entry-page]').textContent = `p. ${e.page}`;
    journal.querySelector('[data-entry-date]').textContent = `Written on page ${e.page}`;
    journal.querySelector('[data-entry-title]').textContent = e.title;
    journal.querySelector('[data-entry-text]').textContent = e.text;
    setSwitch(sw, e.private, swLabel, e.private ? 'Only you can read this entry' : 'Shown with the journal');
    view.classList.remove('is-swapping'); void view.offsetWidth; view.classList.add('is-swapping');
  };
  journal.querySelectorAll('[data-entry]').forEach((b) => b.addEventListener('click', () => {
    cur = Number(b.dataset.entry);
    journal.querySelectorAll('[data-entry]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    show();
  }));
  sw.addEventListener('click', () => {
    const e = ENTRIES[cur];
    e.private = !e.private;
    setSwitch(sw, e.private, swLabel, e.private ? 'Only you can read this entry' : 'Shown with the journal');
    const t = journal.querySelector(`[data-entry="${cur}"] .ax-entries__t`);
    const lock = t.querySelector('.ax-lock');
    if (e.private && !lock) t.insertAdjacentHTML('beforeend', LOCK);
    if (!e.private && lock) lock.remove();
  });
}

/* ---------- the four private switches ---------- */
document.querySelectorAll('[data-lock]').forEach((btn) => {
  const label = btn.querySelector('[data-lock-label]');
  btn.addEventListener('click', () => {
    const on = btn.getAttribute('aria-checked') !== 'true';
    setSwitch(btn, on, label, on ? btn.dataset.on : btn.dataset.off);
  });
});

/* ---------- the intro leaves once its last band has crossed ---------- */
const intro = document.querySelector('.ax-intro');
if (intro) {
  const bands = intro.querySelectorAll('i');
  bands[0]?.addEventListener('animationend', () => intro.remove(), { once: true });
  setTimeout(() => intro.remove(), 2600);
}
