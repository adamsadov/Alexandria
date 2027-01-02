/**
 * What the landing page's demos are filled with. The club is reading Dracula.
 */
import type { ClubEvent, Reaction, Schedule } from "@/lib/clubRoom";
import type { ClubDetail } from "@/lib/clubs";
import { isoDay } from "@/lib/dates";
import type { Replier } from "@/lib/eventReplies";
import type { JournalColor } from "@/lib/journals";
import type { ShelfItem, ShelfWithBooks } from "@/lib/shelves";
import type { ShelfBookData } from "@/lib/books";
import type { FinishedBook } from "@/components/stats/YearInBooks";
import { BOOKS } from "./books";

/* ------------------------------------------------------------------ the readers */

/** Their pictures, chosen by hand. Third-party art: not public domain */
const pic = (name: string) => `/landing/readers/${name}.webp`;

export const READERS = {
  lionsmane01: pic("lionsmane01"),
  dabrownie: pic("dabrownie"),
  j3ckson: pic("j3ckson"),
  achu3: pic("achu3"),
  mossandmead: pic("mossandmead"),
};
type Reader = keyof typeof READERS;

/* ------------------------------------------------------------------ the club */

export const CLUB = { name: "The Night Readers", members: 6, book: BOOKS.dracula, pages: 418 };

/** As much of a club as the schedule's plan card reads */
export const CLUB_DETAIL = {
  id: 0,
  name: CLUB.name,
  book: 0,
  book_details: { title: "Dracula", authors: ["Bram Stoker"], cover_url: BOOKS.dracula.cover, page_count: CLUB.pages },
} as unknown as ClubDetail;

/** You, in the demos */
export const VISITOR = { id: 0, username: "You" };

const people = (going: Reader[], maybe: Reader[] = [], cant: Reader[] = []): Replier[] =>
  [...going.map((n) => [n, "going"]), ...maybe.map((n) => [n, "maybe"]), ...cant.map((n) => [n, "cant"])].map(
    ([username, answer]) => ({ id: Object.keys(READERS).indexOf(username) + 1, username, profile_pic: READERS[username as Reader], answer }) as Replier,
  );

type Link = { label: string; url: string };
const ZOOM: Link = { label: "", url: "https://zoom.us/" };
const NOTES: Link = { label: "Our notes", url: "https://docs.google.com/document/" };
const SNACKS: Link = { label: "Who's bringing what", url: "https://docs.google.com/spreadsheets/" };
const FREE_COPY: Link = { label: "Free copy of the book", url: "https://www.gutenberg.org/ebooks/345" };
const FILM: Link = { label: "", url: "https://www.youtube.com/results?search_query=nosferatu+1922+full+film" };

/** Days from today, time, title, details, colour, links, who's coming */
type Plan = [number, string, string, string, ClubEvent["color"], Link[], Replier[]];

const PLANS: Plan[] = [
  [
    -16,
    "20:00",
    "First meeting",
    "Introductions, and who has read it before.",
    "slate",
    [FREE_COPY],
    people(["lionsmane01", "dabrownie", "achu3", "mossandmead"]),
  ],
  [-9, "19:30", "Chapters 1 to 4", "The castle. Bring your theories about the host.", "teal", [ZOOM, NOTES], people(["lionsmane01", "j3ckson", "achu3"])],
  [-3, "21:00", "Nosferatu night", "The 1922 film, lights off.", "copper", [FILM], people(["dabrownie", "j3ckson", "achu3", "mossandmead"])],
  [
    3,
    "21:00",
    "Chapters 5 to 11",
    "Whitby, sleepwalking, and far too many open windows.",
    "plum",
    [ZOOM, NOTES],
    people(["dabrownie", "achu3", "mossandmead"], ["j3ckson"], ["lionsmane01"]),
  ],
  [
    9,
    "19:30",
    "Garlic bread potluck",
    "Strictly for protection.",
    "gold",
    [SNACKS],
    people(["achu3", "mossandmead", "lionsmane01", "dabrownie"], [], ["j3ckson"]),
  ],
  [14, "20:00", "Map night", "We trace the whole chase, London to Transylvania.", "blue", [NOTES], people(["mossandmead", "lionsmane01"], ["achu3"])],
  [20, "20:00", "Chapters 12 to 19", "Have tissues ready.", "green", [ZOOM, NOTES], people(["dabrownie", "achu3", "j3ckson"])],
  [27, "19:00", "Capes encouraged", "Come as anyone in the book. One Count maximum.", "rose", [SNACKS], people(["j3ckson", "achu3"], ["dabrownie"])],
  [
    35,
    "20:00",
    "The ending",
    "All of it. No more covered comments.",
    "plum",
    [ZOOM],
    people(["lionsmane01", "dabrownie", "achu3", "mossandmead"], ["j3ckson"]),
  ],
];

/** The club's events, always a few days either side of today */
export function clubEvents(now: number): ClubEvent[] {
  return PLANS.map(([days, time, title, description, color, links, who], i) => {
    const at = new Date(now);
    at.setDate(at.getDate() + days);
    at.setHours(Number(time.slice(0, 2)), Number(time.slice(3)), 0, 0);
    const count = (a: string) => who.filter((p) => p.answer === a).length;
    return {
      id: i + 1,
      title,
      description,
      starts_at: at.toISOString(),
      color,
      links,
      created_by_username: "achu3",
      created_on: at.toISOString(),
      replies: { going: count("going"), maybe: count("maybe"), cant: count("cant"), mine: null, people: who },
    } satisfies ClubEvent;
  });
}

export function readingWindow(now: number): Schedule {
  const day = (offset: number) => {
    const d = new Date(now);
    d.setDate(d.getDate() + offset);
    return isoDay(d);
  };
  return { id: 0, start_date: day(-16), end_date: day(35) } as unknown as Schedule;
}

/** Nested replies, with the hearts and emoji they've had */
export type Line = { id: number; who: Reader; page: number; ago: string; text: string; likes: number; reactions: Reaction[]; replies?: Line[] };

const react = (...had: [string, number][]): Reaction[] => had.map(([emoji, count]) => ({ emoji, count, mine: false }));

/** Another club's discussion, and the pages its slider covers. One question, and every reply answers the comment above it */
export const TALK = {
  title: "Dune, chapter 1: would you keep your hand in the box?",
  by: "j3ckson" as Reader,
  club: "Sandworm Appreciation Society",
  from: 1,
  to: 90,
};

export const LINES: Line[] = [
  {
    id: 1,
    who: "j3ckson",
    page: 9,
    ago: "2d",
    likes: 14,
    reactions: react(["😂", 3], ["😮", 2]),
    text: "So the box makes your hand feel like it's on fire, and if you pull it out, an old lady kills you with a needle. I'd last four seconds. Timmy made it look easy in the film.",
    replies: [
      {
        id: 2,
        who: "lionsmane01",
        page: 9,
        ago: "2d",
        likes: 19,
        reactions: react(["🔥", 5]),
        text: "dude, awful take. It isn't easy at all. In the book you're inside his head, and he's losing it in there.",
        replies: [
          {
            id: 3,
            who: "j3ckson",
            page: 9,
            ago: "1d",
            likes: 11,
            reactions: react(["😂", 6]),
            text: "Well, nobody told his cheekbones. They looked very calm.",
          },
        ],
      },
      {
        id: 4,
        who: "dabrownie",
        page: 67,
        ago: "9h",
        likes: 22,
        reactions: react(["🤯", 4], ["📚", 1]),
        text: "Wait until something gets into his bedroom. He has to stay perfectly still again or he's dead. The box was practice!",
        replies: [
          {
            id: 5,
            who: "j3ckson",
            page: 74,
            ago: "5h",
            likes: 16,
            reactions: react(["😂", 4]),
            text: "Just got there. So that's two times I'd have died, and I owe the old lady an apology.",
          },
        ],
      },
    ],
  },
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
  shelf(3, "Custom", "Started in 2019", "Still going", [BOOKS.mobyDick, BOOKS.lotr, BOOKS.solitude, BOOKS.littleWomen, BOOKS.bellJar, BOOKS.emma]),
];

export const SECRET_BOOKS = [BOOKS.dracula, BOOKS.vampire, BOOKS.twistedLove];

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
      text: [
        "Everyone told me this was a love story. Everyone has some explaining to do.",
        "So far: one ghost at the window, one pack of dogs, and a dinner where nobody passes anybody the bread. Heathcliff has been rude to every living thing on the moor, and I think the moor started it.",
        "I can't stand either of them. I read until two in the morning.",
        "Things to ask the club: is Nelly making half of this up? And would anyone actually survive a weekend in that house?",
      ],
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
      text: [
        "Mum read me this one when I was seven. I'd forgotten that the robin shows her where the key is.",
        "I remembered the garden as enormous. It's only a few pages, really. She mostly pulls up weeds and gets a bit less cross every day, which might be the nicest plot there is.",
        "Rang Mum to tell her about the robin. She hadn't forgotten. She did the voice.",
        "Planted some seeds on the windowsill afterwards. I have no idea what they are. The packet is in the bin.",
      ],
    },
  },
  {
    id: "dune",
    book: BOOKS.dune,
    color: "butter",
    entry: {
      title: "Words I had to look up",
      page: 40,
      when: "Thursday, on the train",
      text: [
        "Gom jabbar. Kwisatz Haderach. Melange, which I thought was a coffee.",
        "A boy has put his hand in a box, and his mother is standing outside the door being very brave about it. I would like everyone to sit down and explain themselves slowly.",
        "There's a glossary at the back. Nobody told me there was a glossary at the back.",
        "Forty pages in, I trust no one except possibly the worms, and I am very, very thirsty.",
      ],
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
      text: [
        "I'm reading this at night.",
        "Rules, from now on: no hallways, no baths, no hedges. If a hotel is suspiciously cheap in winter, there is a reason, and the reason is in room 217. Which is also the page I'm on. I don't love that.",
        "The book now lives in the freezer between chapters. It's a good system.",
        "Saturday, 1:20 AM. Got it back out of the freezer.",
      ],
    },
  },
];

/* ------------------------------------------------------------------ friends */

export const FRIENDS: { name: Reader; bio: string; book: ShelfBookData; page: number; pages: number; read: number; clubs: number }[] = [
  { name: "achu3", bio: "Three books behind in four clubs", book: BOOKS.orient, page: 201, pages: 256, read: 38, clubs: 4 },
  { name: "lionsmane01", bio: "Will lend you anything. Will remember.", book: BOOKS.midnightLibrary, page: 96, pages: 304, read: 52, clubs: 2 },
  { name: "j3ckson", bio: "Skips to the end. Not sorry.", book: BOOKS.mobyDick, page: 610, pages: 635, read: 17, clubs: 1 },
];

/* ------------------------------------------------------------------ the year */

const done = (month: number, title: string, author: string, pages: number, genre: string): FinishedBook => ({ month, title, author, pages, genre });

export const YEAR: FinishedBook[] = [
  done(0, "Circe", "Madeline Miller", 393, "Fantasy"),
  done(0, "The Bell Jar", "Sylvia Plath", 244, "Classics"),
  done(0, "Educated", "Tara Westover", 334, "Memoir"),
  done(1, "Dune", "Frank Herbert", 658, "Science fiction"),
  done(1, "Piranesi", "Susanna Clarke", 245, "Fantasy"),
  done(2, "Rebecca", "Daphne du Maurier", 410, "Classics"),
  done(2, "Normal People", "Sally Rooney", 273, "Romance"),
  done(2, "Six of Crows", "Leigh Bardugo", 465, "Fantasy"),
  done(2, "Gone Girl", "Gillian Flynn", 415, "Mystery"),
  done(3, "The Martian", "Andy Weir", 369, "Science fiction"),
  done(3, "Persuasion", "Jane Austen", 249, "Classics"),
  done(3, "Beach Read", "Emily Henry", 361, "Romance"),
  done(4, "Murder on the Orient Express", "Agatha Christie", 256, "Mystery"),
  done(4, "And Then There Were None", "Agatha Christie", 272, "Mystery"),
  done(4, "Crying in H Mart", "Michelle Zauner", 239, "Memoir"),
  done(5, "The Name of the Wind", "Patrick Rothfuss", 662, "Fantasy"),
  done(5, "The Seven Husbands of Evelyn Hugo", "Taylor Jenkins Reid", 389, "Romance"),
  done(6, "Red, White & Royal Blue", "Casey McQuiston", 421, "Romance"),
  done(6, "The Hobbit", "J.R.R. Tolkien", 310, "Fantasy"),
  done(6, "Emma", "Jane Austen", 474, "Classics"),
  done(6, "The Thursday Murder Club", "Richard Osman", 382, "Mystery"),
  done(6, "Kindred", "Octavia E. Butler", 264, "Science fiction"),
  done(6, "Uprooted", "Naomi Novik", 438, "Fantasy"),
  done(7, "Fourth Wing", "Rebecca Yarros", 517, "Fantasy"),
  done(7, "Project Hail Mary", "Andy Weir", 476, "Science fiction"),
  done(7, "Book Lovers", "Emily Henry", 377, "Romance"),
  done(7, "The Silent Patient", "Alex Michaelides", 325, "Mystery"),
  done(8, "Jane Eyre", "Charlotte Brontë", 532, "Classics"),
  done(8, "Station Eleven", "Emily St. John Mandel", 333, "Science fiction"),
  done(9, "Dracula", "Bram Stoker", 418, "Classics"),
  done(9, "The Haunting of Hill House", "Shirley Jackson", 208, "Mystery"),
  done(9, "Coraline", "Neil Gaiman", 162, "Fantasy"),
  done(9, "Mexican Gothic", "Silvia Moreno-Garcia", 301, "Mystery"),
  done(9, "Frankenstein", "Mary Shelley", 280, "Classics"),
  done(10, "Little Women", "Louisa May Alcott", 449, "Classics"),
  done(10, "The Night Circus", "Erin Morgenstern", 387, "Fantasy"),
  done(10, "Born a Crime", "Trevor Noah", 288, "Memoir"),
  done(11, "A Christmas Carol", "Charles Dickens", 104, "Classics"),
  done(11, "The Song of Achilles", "Madeline Miller", 378, "Fantasy"),
  done(11, "The House in the Cerulean Sea", "TJ Klune", 398, "Fantasy"),
];
