/**
 * What the landing page's demos are filled with. The club is reading Dracula,
 * and its members are the people in it.
 */
import type { ClubEvent } from "@/lib/clubRoom";
import { isoDay } from "@/lib/dates";
import type { Replier } from "@/lib/eventReplies";
import type { JournalColor } from "@/lib/journals";
import type { ShelfItem, ShelfWithBooks } from "@/lib/shelves";
import type { ShelfBookData } from "@/lib/books";
import type { FinishedBook } from "@/components/stats/YearInBooks";
import { BOOKS } from "./books";

/* ------------------------------------------------------------------ the club */

export const CLUB = { name: "The Night Readers", members: 7, book: BOOKS.dracula, pages: 418 };

/** You, in the demos */
export const VISITOR = { id: 0, username: "You" };

const people = (going: string[], maybe: string[] = [], cant: string[] = []): Replier[] =>
  [...going.map((n) => [n, "going"]), ...maybe.map((n) => [n, "maybe"]), ...cant.map((n) => [n, "cant"])].map(
    ([username, answer], i) => ({ id: i + 1, username, profile_pic: null, answer }) as Replier,
  );

function event(id: number, now: number, inDays: number, hour: number, title: string, description: string, color: ClubEvent["color"], who: Replier[]) {
  const at = new Date(now);
  at.setDate(at.getDate() + inDays);
  at.setHours(hour, hour === 19 ? 30 : 0, 0, 0);
  const count = (a: string) => who.filter((p) => p.answer === a).length;
  return {
    id,
    title,
    description,
    starts_at: at.toISOString(),
    color,
    links: [],
    created_by_username: "count_d",
    created_on: at.toISOString(),
    replies: { going: count("going"), maybe: count("maybe"), cant: count("cant"), mine: null, people: who },
  } satisfies ClubEvent;
}

/** The club's events, always a few days either side of today */
export function clubEvents(now: number): ClubEvent[] {
  return [
    event(1, now, -8, 20, "First meeting", "At the castle. Ignore the wolves.", "slate", people(["jonathan_h", "count_d"])),
    event(
      2,
      now,
      3,
      21,
      "Is he a vampire?",
      "After dark. The host insists.",
      "plum",
      people(["mina_m", "count_d", "lucy_w", "renfield"], ["jonathan_h"]),
    ),
    event(3, now, 9, 19, "Garlic bread night", "Van Helsing is cooking.", "gold", people(["van_helsing", "mina_m", "jonathan_h"], ["lucy_w"], ["count_d"])),
    event(4, now, 16, 20, "Chapters 9 to 16", "Bring notes. Shut the windows.", "teal", people(["mina_m", "van_helsing"])),
    event(5, now, 23, 20, "The ending", "Tissues provided.", "rose", people(["mina_m", "jonathan_h", "van_helsing"], ["renfield"])),
  ];
}

export function readingWindow(now: number) {
  const day = (offset: number) => {
    const d = new Date(now);
    d.setDate(d.getDate() + offset);
    return isoDay(d);
  };
  return { start_date: day(-10), end_date: day(24) };
}

export type Line = { id: string; who: string; page: number; ago: string; text: string; replyTo?: string; likes: number };

export const THREAD = { title: "Is our host a bit odd, or is it just me?", by: "jonathan_h" };

export const LINES: Line[] = [
  { id: "a", who: "jonathan_h", page: 26, ago: "3d", likes: 4, text: "No mirrors, no servants, and he never eats. Lovely library though, so I'm staying." },
  { id: "b", who: "mina_m", page: 28, ago: "3d", likes: 11, replyTo: "jonathan_h", text: "Darling. Leave." },
  {
    id: "c",
    who: "jonathan_h",
    page: 41,
    ago: "2d",
    likes: 6,
    text: "He just climbed down the castle wall. Head first, like a lizard. I think he might be shy.",
  },
  {
    id: "d",
    who: "count_d",
    page: 58,
    ago: "2d",
    likes: 1,
    replyTo: "jonathan_h",
    text: "Great discussion, everyone. Unrelated: could somebody leave a window open tonight?",
  },
  { id: "e", who: "van_helsing", page: 172, ago: "1d", likes: 9, text: "It is garlic. It is always garlic. I have brought garlic to every single meeting." },
  { id: "f", who: "mina_m", page: 396, ago: "5h", likes: 14, text: "We are going to catch him with a train timetable. I have never felt so alive." },
];

/* ------------------------------------------------------------------ shelves */

const item = (book: ShelfBookData, i: number): ShelfItem => ({ ...book, key: `${book.key}-${i}`, editionId: i, bookId: null });

const shelf = (id: number, shelf_type: string, name: string, shelf_desc: string, books: ShelfBookData[], is_private = false) =>
  ({ id: 9000 + id, shelf_type, name, shelf_desc, is_private, books: books.map(item) }) as unknown as ShelfWithBooks;

export const SHELVES: ShelfWithBooks[] = [
  shelf(1, "Custom", "Bought for the cover", "No regrets", [
    BOOKS.fourthWing,
    BOOKS.coraline,
    BOOKS.nameOfTheWind,
    BOOKS.cruelPrince,
    BOOKS.royalBlue,
    BOOKS.eragon,
    BOOKS.achilles,
    BOOKS.sixOfCrows,
    BOOKS.bookThief,
  ]),
  shelf(2, "Reading", "Reading", "", [BOOKS.dracula, BOOKS.hailMary, BOOKS.secretHistory, BOOKS.lifeOfPi]),
  shelf(3, "Lent Out", "Lent out", "", [BOOKS.hitchhiker, BOOKS.normalPeople]),
];

export const SECRET_BOOKS = [BOOKS.acotar, BOOKS.vampire, BOOKS.twistedLove];

/* ------------------------------------------------------------------ journals */

export type DemoJournal = {
  id: string;
  book: ShelfBookData;
  color: JournalColor;
  locked?: boolean;
  entry: { title: string; page: number; when: string; text: string[] };
};

export const JOURNALS: DemoJournal[] = [
  {
    id: "wuthering",
    book: BOOKS.wuthering,
    color: "peach",
    entry: {
      title: "I take it all back",
      page: 87,
      when: "Tuesday night",
      text: ["Everyone told me this was a love story. Everyone has some explaining to do.", "I can't stand either of them. I read until two in the morning."],
    },
  },
  {
    id: "garden",
    book: BOOKS.secretGarden,
    color: "mint",
    entry: {
      title: "The robin",
      page: 71,
      when: "Sunday",
      text: ["Mum read me this one when I was seven. I'd forgotten the robin shows her where the key is.", "Rang her. She hadn't."],
    },
  },
  {
    id: "dune",
    book: BOOKS.dune,
    color: "butter",
    entry: {
      title: "A list of words I looked up",
      page: 40,
      when: "Thursday, on the train",
      text: ["Gom jabbar. Kwisatz Haderach. Melange, which I thought was a coffee.", "Forty pages in and I'm very thirsty."],
    },
  },
  {
    id: "shining",
    book: BOOKS.shining,
    color: "green",
    locked: true,
    entry: {
      title: "Not reading this at night",
      page: 217,
      when: "Friday, 11:48 PM",
      text: ["I'm reading this at night.", "The book now lives in the freezer. It's a good system and I won't be taking questions."],
    },
  },
];

/* ------------------------------------------------------------------ friends */

export const FRIENDS: { name: string; bio: string; book: ShelfBookData; page: number; pages: number; read: number; clubs: number }[] = [
  { name: "bookish_bea", bio: "Three books behind in four clubs", book: BOOKS.orient, page: 201, pages: 256, read: 38, clubs: 4 },
  { name: "tomes_and_tea", bio: "Will lend you anything. Will remember.", book: BOOKS.midnightLibrary, page: 96, pages: 304, read: 52, clubs: 2 },
  { name: "page_turner", bio: "Skips to the end. Not sorry.", book: BOOKS.mobyDick, page: 610, pages: 635, read: 17, clubs: 1 },
];

/* ------------------------------------------------------------------ the year */

const done = (month: number, title: string, author: string, pages: number, genre: string): FinishedBook => ({ month, title, author, pages, genre });

export const YEAR: FinishedBook[] = [
  done(0, "Circe", "Madeline Miller", 393, "Fantasy"),
  done(0, "The Bell Jar", "Sylvia Plath", 244, "Classics"),
  done(1, "Dune", "Frank Herbert", 658, "Science fiction"),
  done(2, "Rebecca", "Daphne du Maurier", 410, "Classics"),
  done(2, "Normal People", "Sally Rooney", 273, "Romance"),
  done(2, "Six of Crows", "Leigh Bardugo", 465, "Fantasy"),
  done(3, "The Martian", "Andy Weir", 369, "Science fiction"),
  done(4, "Murder on the Orient Express", "Agatha Christie", 256, "Mystery"),
  done(4, "And Then There Were None", "Agatha Christie", 272, "Mystery"),
  done(5, "The Name of the Wind", "Patrick Rothfuss", 662, "Fantasy"),
  done(6, "Red, White & Royal Blue", "Casey McQuiston", 421, "Romance"),
  done(6, "The Hobbit", "J.R.R. Tolkien", 310, "Fantasy"),
  done(6, "Emma", "Jane Austen", 474, "Classics"),
  done(6, "The Thursday Murder Club", "Richard Osman", 382, "Mystery"),
  done(7, "Fourth Wing", "Rebecca Yarros", 517, "Fantasy"),
  done(7, "Project Hail Mary", "Andy Weir", 476, "Science fiction"),
  done(8, "Jane Eyre", "Charlotte Brontë", 532, "Classics"),
  done(9, "Dracula", "Bram Stoker", 418, "Classics"),
  done(9, "The Haunting of Hill House", "Shirley Jackson", 208, "Mystery"),
  done(9, "Coraline", "Neil Gaiman", 162, "Fantasy"),
  done(10, "Little Women", "Louisa May Alcott", 449, "Classics"),
  done(11, "A Christmas Carol", "Charles Dickens", 104, "Classics"),
  done(11, "The Song of Achilles", "Madeline Miller", 378, "Fantasy"),
];
