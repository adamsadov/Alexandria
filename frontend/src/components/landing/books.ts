/**
 * Real books from the catalogue, for the landing page. Copied from the
 * database (titles, authors, covers, editions) so the page needs no request to
 * draw; every cover links to its own book page. A few authors, years and
 * languages the import got wrong are put right here.
 */
import type { ShelfBookData } from "@/lib/books";

/** Counted on 30 December 2026. They only go up. */
export const CATALOGUE = { books: 353, editions: 13835 };

const book = (id: string, title: string, author: string, year: number | null, cover: number): ShelfBookData => ({
  key: id,
  title,
  author,
  year,
  cover: `https://covers.openlibrary.org/b/id/${cover}-L.jpg`,
  href: `/book/${id}`,
});

export const BOOKS = {
  dune: book("OL893414W", "Dune", "Frank Herbert", 1965, 14637497),
  pride: book("OL66554W", "Pride and Prejudice", "Jane Austen", 1813, 14543311),
  hailMary: book("OL21745884W", "Project Hail Mary", "Andy Weir", 2021, 12455001),
  hobbit: book("OL27482W", "The Hobbit", "J.R.R. Tolkien", 1937, 444682),
  fourthWing: book("OL29226517W", "Fourth Wing", "Rebecca Yarros", 2023, 15113359),
  nineteen84: book("OL1168083W", "Nineteen Eighty-Four", "George Orwell", 1949, 12919048),
  secretGarden: book("OL69612W", "The Secret Garden", "Frances Hodgson Burnett", 1911, 13623921),
  coraline: book("OL679358W", "Coraline", "Neil Gaiman", 2001, 6765692),
  achilles: book("OL16509148W", "The Song of Achilles", "Madeline Miller", 2011, 15160450),
  matilda: book("OL45846W", "Matilda", "Roald Dahl", 1988, 12619351),
  shining: book("OL81633W", "The Shining", "Stephen King", 1977, 7261825),
  littleWomen: book("OL29983W", "Little Women", "Louisa May Alcott", 1868, 13913529),
  sixOfCrows: book("OL17332479W", "Six of Crows", "Leigh Bardugo", 2015, 14813307),
  bookThief: book("OL5819456W", "The Book Thief", "Markus Zusak", 2005, 13645243),
  readyPlayerOne: book("OL15936512W", "Ready Player One", "Ernest Cline", 2011, 8270105),
  emma: book("OL66513W", "Emma", "Jane Austen", 1815, 14552684),
  twilight: book("OL5720023W", "Twilight", "Stephenie Meyer", 2005, 12907445),
  martian: book("OL17091839W", "The Martian", "Andy Weir", 2014, 14641755),
  janeEyre: book("OL1095427W", "Jane Eyre", "Charlotte Brontë", 1847, 11203105),
  midnightLibrary: book("OL20965973W", "The Midnight Library", "Matt Haig", 2020, 10313767),
  charlottesWeb: book("OL483391W", "Charlotte's Web", "E. B. White", 1952, 8139279),
  secretHistory: book("OL4321141W", "The Secret History", "Donna Tartt", 1992, 6609382),
  jurassicPark: book("OL46881W", "Jurassic Park", "Michael Crichton", 1990, 13520114),
  treasureIsland: book("OL24034W", "Treasure Island", "Robert Louis Stevenson", 1883, 14572538),
  normalPeople: book("OL20150260W", "Normal People", "Sally Rooney", 2018, 9158361),
  heartstopper: book("OL20354498W", "Heartstopper, Volume 1", "Alice Oseman", 2018, 15142912),
  lifeOfPi: book("OL2827199W", "Life of Pi", "Yann Martel", 2001, 12840573),
  bellJar: book("OL1865528W", "The Bell Jar", "Sylvia Plath", 1963, 14615338),
  solitude: book("OL274505W", "One Hundred Years of Solitude", "Gabriel García Márquez", 1967, 10114038),
  gatsby: book("OL468431W", "The Great Gatsby", "F. Scott Fitzgerald", 1925, 8249081),
  littlePrince: book("OL10263W", "The Little Prince", "Antoine de Saint-Exupéry", 1943, 15144542),
  dracula: book("OL85892W", "Dracula", "Bram Stoker", 1897, 15266774),
  alice: book("OL138052W", "Alice's Adventures in Wonderland", "Lewis Carroll", 1865, 14546977),
  wuthering: book("OL21177W", "Wuthering Heights", "Emily Brontë", 1847, 14840569),
  mobyDick: book("OL102749W", "Moby Dick", "Herman Melville", 1851, 12022194),
  crawdads: book("OL18766691W", "Where the Crawdads Sing", "Delia Owens", 2018, 10671923),
  mockingbird: book("OL3140822W", "To Kill a Mockingbird", "Harper Lee", 1960, 47148),
  cruelPrince: book("OL17850410W", "The Cruel Prince", "Holly Black", 2018, 13128236),
  nameOfTheWind: book("OL8479867W", "The Name of the Wind", "Patrick Rothfuss", 2007, 13409756),
  eragon: book("OL5819895W", "Eragon", "Christopher Paolini", 2003, 15244834),
  hitchhiker: book("OL2163649W", "The Hitchhiker's Guide to the Galaxy", "Douglas Adams", 1979, 11471296),
  acotar: book("OL17352669W", "A Court of Thorns and Roses", "Sarah J. Maas", 2015, 10300042),
  vampire: book("OL77826W", "Interview With the Vampire", "Anne Rice", 1976, 12452409),
  twistedLove: book("OL24390422W", "Twisted Love", "Ana Huang", 2021, 13179890),
  orient: book("OL471576W", "Murder on the Orient Express", "Agatha Christie", 1933, 836715),
  lotr: book("OL27448W", "The Lord of the Rings", "J.R.R. Tolkien", 1954, 8314545),
  royalBlue: book("OL20090688W", "Red, White & Royal Blue", "Casey McQuiston", 2019, 15252363),
};

export type LandingEdition = { isbn: string; cover: number; format: string | null; language: string; year: number; pages: number | null; publisher: string };

/** Books with a lot of editions, and a few of each to fan out */
export const EDITIONS: { id: string; title: string; author: string; count: number; editions: LandingEdition[] }[] = [
  {
    id: "OL66562W",
    title: "Sense and Sensibility",
    author: "Jane Austen",
    count: 1910,
    editions: [
      { isbn: "9788467944976", cover: 13749543, format: "Paperback", language: "Spanish", year: 2021, pages: 300, publisher: "Norma Editorial" },
      { isbn: "9785170170203", cover: 13818448, format: "Hardcover", language: "Russian", year: 2005, pages: 379, publisher: "AST" },
      { isbn: "9783458345121", cover: 1010809, format: "Paperback", language: "German", year: 2002, pages: 468, publisher: "Insel, Frankfurt" },
      { isbn: "9788544001851", cover: 12394050, format: "Hardcover", language: "Portuguese", year: 2018, pages: 400, publisher: "Martin Claret" },
      {
        isbn: "9781534933699",
        cover: 15177256,
        format: null,
        language: "Dutch",
        year: 2016,
        pages: 198,
        publisher: "CreateSpace Independent Publishing Platform",
      },
      { isbn: "9784480423047", cover: 13282242, format: null, language: "Japanese", year: 2007, pages: 535, publisher: "Chikuma Shobō" },
      { isbn: "9788817150545", cover: 14617937, format: "Paperback", language: "Italian", year: 2007, pages: null, publisher: "BUR" },
      { isbn: "9785389067844", cover: 12801615, format: null, language: "Russian", year: 2014, pages: 383, publisher: "Azbuka" },
      { isbn: "9788415089445", cover: 12856332, format: "Paperback", language: "Spanish", year: 2014, pages: 320, publisher: "Plutón Ediciones" },
    ],
  },
  {
    id: "OL8721462W",
    title: "Great Expectations",
    author: "Charles Dickens",
    count: 1258,
    editions: [
      { isbn: "9788418695216", cover: 14168111, format: "Paperback", language: "Spanish", year: 2022, pages: 184, publisher: "Didacta +" },
      { isbn: "9788610008715", cover: 14844143, format: "Hardcover", language: "Serbian", year: 2014, pages: 416, publisher: "Vulkan izdavaštvo" },
      { isbn: "9786254053979", cover: 12253308, format: "Hardcover", language: "Turkish", year: 2021, pages: 712, publisher: "İş Bankası Kültür Yayınları" },
      { isbn: "9787805675053", cover: 9324482, format: "Paperback", language: "Chinese", year: 1996, pages: 515, publisher: "Yi lin chu ban she" },
      { isbn: "9788806148607", cover: 12691999, format: "Paperback", language: "Italian", year: 1998, pages: 530, publisher: "Einaudi" },
      { isbn: "9782070388301", cover: 3075557, format: null, language: "French", year: 1999, pages: 741, publisher: "Gallimard" },
      { isbn: "9788437605197", cover: 1047471, format: "Paperback", language: "Spanish", year: 2004, pages: 480, publisher: "Ediciones Cátedra" },
      { isbn: "9783150215623", cover: 2196372, format: "Hardcover", language: "German", year: 1993, pages: null, publisher: "Reclam, Ditzingen" },
      { isbn: "9788563560476", cover: 12370634, format: "Paperback", language: "Portuguese", year: 2012, pages: null, publisher: "Penguin-Companhia" },
    ],
  },
  {
    id: "OL893707W",
    title: "Madame Bovary",
    author: "Gustave Flaubert",
    count: 1212,
    editions: [
      { isbn: "9788491056294", cover: 13995590, format: "Hardcover", language: "Spanish", year: 2023, pages: 408, publisher: "Penguin Clásicos" },
      { isbn: "9782013949514", cover: 12993813, format: "Paperback", language: "French", year: 2015, pages: 416, publisher: "Hachette" },
      { isbn: "9787020104499", cover: 10732127, format: "Hardcover", language: "Chinese", year: 2018, pages: 302, publisher: "Ren min wen xue chu ban she" },
      { isbn: "9783150206454", cover: 15233686, format: "Paperback", language: "German", year: 2021, pages: 440, publisher: "Reclam" },
      { isbn: "9786074152760", cover: 7253013, format: "Paperback", language: "Spanish", year: 2011, pages: 379, publisher: "Grupo Editorial Tomo" },
      { isbn: "9787807365914", cover: 15105658, format: "Paperback", language: "Chinese", year: 2009, pages: 157, publisher: "San qin chu ban she" },
      { isbn: "9782038703030", cover: 12993449, format: "Hardcover", language: "French", year: 1989, pages: 399, publisher: "Larousse" },
      { isbn: "0657123072", cover: 8316895, format: "eBook", language: "Yiddish", year: 1928, pages: 495, publisher: "National Yiddish Book Center" },
      { isbn: "9788484035817", cover: 15155137, format: "Hardcover", language: "Spanish", year: 2004, pages: 384, publisher: "Edimat Libros" },
    ],
  },
  {
    id: "OL462007W",
    title: "Peter Pan",
    author: "J. M. Barrie",
    count: 396,
    editions: [
      { isbn: "9781400336111", cover: 14853451, format: "Hardcover", language: "English", year: 2023, pages: 176, publisher: "Harper Muse AU" },
      { isbn: "9783401704913", cover: 15107706, format: "Hardcover", language: "German", year: 2013, pages: 66, publisher: "Arena" },
      { isbn: "9788420470764", cover: 10554981, format: "Hardcover", language: "Spanish", year: 2006, pages: 232, publisher: "Alfaguara" },
      { isbn: "8420602809", cover: 14581461, format: "Paperback", language: "Spanish", year: 1987, pages: 211, publisher: "Alianza" },
      { isbn: "9788537811535", cover: 12370080, format: "Hardcover", language: "Portuguese", year: 2013, pages: null, publisher: "Zahar" },
      { isbn: "9781440615344", cover: 6421249, format: "eBook", language: "English", year: 2008, pages: null, publisher: "Penguin USA, Inc." },
      { isbn: "9789626341025", cover: 1053059, format: "Audiobook", language: "English", year: 1998, pages: null, publisher: "Naxos Audiobooks" },
      { isbn: "9781099568831", cover: 14193301, format: null, language: "English", year: 2019, pages: 130, publisher: "Independently Published" },
    ],
  },
];
