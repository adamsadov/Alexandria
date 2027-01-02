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
      { isbn: "9788491051688", cover: 7392597, format: null, language: "Spanish", year: 2015, pages: null, publisher: "Penguin" },
      { isbn: "9781435169487", cover: 14534637, format: "Paperback", language: "English", year: 2019, pages: 344, publisher: "Barnes & Noble" },
      { isbn: "9781524861742", cover: 12391090, format: null, language: "English", year: 2021, pages: null, publisher: "Andrews McMeel Publishing" },
      { isbn: "9788417430559", cover: 12329899, format: "Hardcover", language: "Spanish", year: 2020, pages: 448, publisher: "Alma Editorial" },
      { isbn: "9781509896387", cover: 14552664, format: null, language: "English", year: 2018, pages: null, publisher: "Macmillan Popular Classics" },
      { isbn: "9788494326745", cover: 14299993, format: "Paperback", language: "Spanish", year: 2015, pages: 381, publisher: "Biblok" },
      { isbn: "9781847494849", cover: 12616214, format: null, language: "English", year: 2017, pages: 368, publisher: "Alma Classics" },
    ],
  },
  {
    id: "OL28570037W",
    title: "The Wind in the Willows",
    author: "Kenneth Grahame",
    count: 1269,
    editions: [
      { isbn: "9781803380919", cover: 13335486, format: null, language: "English", year: 2023, pages: 32, publisher: "Welbeck" },
      { isbn: "9781684120338", cover: 8878870, format: "Hardcover", language: "English", year: 2017, pages: 200, publisher: "Canterbury Classics" },
      { isbn: "9780368825538", cover: 11207327, format: "Paperback", language: "English", year: 2021, pages: 190, publisher: "Blurb" },
      { isbn: "9781499562262", cover: 13335572, format: null, language: "English", year: 2014, pages: 140, publisher: "CreateSpace" },
      { isbn: "9780571323425", cover: 12656671, format: "eBook", language: "English", year: 2015, pages: 320, publisher: "Faber & Faber" },
      { isbn: "9781788883863", cover: 9202128, format: "Hardcover", language: "English", year: 2018, pages: 256, publisher: "Arcturus" },
      { isbn: "9781631403439", cover: 11472712, format: "Hardcover", language: "English", year: 2017, pages: 256, publisher: "IDW Publishing" },
    ],
  },
  {
    id: "OL66544W",
    title: "Persuasion",
    author: "Jane Austen",
    count: 1121,
    editions: [
      { isbn: "9788413938851", cover: 15259107, format: null, language: "Spanish", year: 2022, pages: null, publisher: "RBA" },
      { isbn: "9782381220482", cover: 10514507, format: "Paperback", language: "French", year: 2020, pages: null, publisher: "Hauteville" },
      { isbn: "9781528706179", cover: 8824448, format: "Paperback", language: "English", year: 2018, pages: 246, publisher: "White Press" },
      { isbn: "9788413374000", cover: 13526638, format: "Paperback", language: "Spanish", year: 2021, pages: 232, publisher: "Editorial Verbum" },
      { isbn: "9781785995064", cover: 12643507, format: null, language: "English", year: 2018, pages: null, publisher: "Arcturus" },
      { isbn: "9786073130172", cover: 10540350, format: "Paperback", language: "Spanish", year: 2015, pages: 248, publisher: "Penguin Clásicos" },
      { isbn: "9781847495709", cover: 12717703, format: null, language: "English", year: 2017, pages: 240, publisher: "Alma Classics" },
    ],
  },
  {
    id: "OL462007W",
    title: "Peter Pan",
    author: "J. M. Barrie",
    count: 396,
    editions: [
      { isbn: "9789750847479", cover: 12298408, format: "Paperback", language: "Turkish", year: 2020, pages: 212, publisher: "Yapı Kredi Yayınları" },
      { isbn: "9788417127046", cover: 12342536, format: "Hardcover", language: "Spanish", year: 2017, pages: 192, publisher: "Gribaudo" },
      { isbn: "9788424667900", cover: 13713811, format: "Paperback", language: "Spanish", year: 2021, pages: 48, publisher: "La Galera" },
      { isbn: "0060554126", cover: 28980, format: null, language: "English", year: 2003, pages: 233, publisher: "HarperFestival" },
      { isbn: "9786050680478", cover: 12199919, format: "Paperback", language: "Turkish", year: 2020, pages: 232, publisher: "İthaki Çocuk Yayınları" },
      { isbn: "9788537808900", cover: 12370051, format: "Hardcover", language: "Portuguese", year: 2012, pages: null, publisher: "Zahar" },
      { isbn: "9786052958902", cover: 12218228, format: "Paperback", language: "Turkish", year: 2019, pages: 192, publisher: "İş Bankası Kültür Yayınları" },
    ],
  },
];
