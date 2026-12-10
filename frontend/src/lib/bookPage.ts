/**
 * The book page and the edition page show the same thing: one book, as seen
 * from the catalogue (the "discovery" book page). This turns both APIs into
 * one shape, so app/book and app/edition can share every component.
 *
 *   /api/books/<book_id>/   -> fromBookApi
 *   /api/editions/<isbn>/   -> fromEditionApi
 */
import { apiFetch } from "./api";
import type { ShelfBookData } from "./books";

export type PageAuthor = { id: string; name: string; image: string | null };

export type PageEdition = {
  id: number;
  isbn: string;
  kind: string;
  year: number | null;
  publisher: string | null;
  cover: string | null;
};

export type BookPageData = {
  /** "book": /book/<id>; "edition": /edition/<isbn> */
  mode: "book" | "edition";
  /** Open Library work id: reviews, clubs and shelves are keyed on it */
  bookId: string;
  title: string;
  authors: PageAuthor[];
  summary: string;
  averageRating: number | null;
  firstPublished: number | null;
  genres: string[];
  cover: string | null;
  /** The edition the shelf buttons add (the primary one on /book, this one on /edition) */
  edition: PageEdition & {
    pageCount: number | null;
    language: string | null;
    editionNumber: number | null;
    abridged: boolean;
  };
  /** Other editions, ones with a cover first */
  otherEditions: PageEdition[];
  /** Edition page only: the main book's cover, for the link back to it */
  bookCover: string | null;
};

/* eslint-disable @typescript-eslint/no-explicit-any -- API payloads, narrowed here */

function edition(e: any): PageEdition {
  return {
    id: Number(e.id),
    isbn: String(e.isbn ?? ""),
    kind: e.kind || "Edition",
    year: e.publication_year || null,
    publisher: e.publisher_name || null,
    cover: e.cover_image || null,
  };
}

function withCoversFirst(list: PageEdition[]) {
  return [...list].sort((a, b) => Number(!!b.cover) - Number(!!a.cover));
}

function authors(list: any[] | undefined): PageAuthor[] {
  return (list ?? []).map((a) => ({ id: String(a.id), name: a.name || "", image: a.author_image || null }));
}

function rating(value: unknown): number | null {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function fromBookApi(data: any): BookPageData {
  const primary = data.primary_edition ?? {};
  return {
    mode: "book",
    bookId: data.book_id,
    title: data.title || "Untitled",
    authors: authors(data.authors),
    summary: data.summary || "",
    averageRating: rating(data.average_rating),
    firstPublished: data.year_published || null,
    genres: (data.genres ?? []).map((g: any) => g.name).filter(Boolean),
    cover: data.cover_image || primary.cover_image || null,
    edition: {
      ...edition(primary),
      pageCount: primary.page_count || null,
      language: primary.language || data.original_language || null,
      editionNumber: null,
      abridged: false,
    },
    otherEditions: withCoversFirst((data.other_editions ?? []).map(edition)),
    bookCover: null,
  };
}

export function fromEditionApi(data: any): BookPageData {
  const info = data.book_info ?? {};
  return {
    mode: "edition",
    bookId: info.id,
    title: info.title || "Untitled",
    authors: authors(info.authors),
    summary: info.summary || "",
    averageRating: rating(info.average_rating),
    firstPublished: info.year_published || null,
    genres: (info.genres ?? []).map((g: any) => g.name).filter(Boolean),
    cover: data.cover_image || null,
    edition: {
      ...edition(data),
      pageCount: data.page_count || null,
      language: data.language || info.original_language || null,
      editionNumber: data.edition_number || null,
      abridged: !!data.abridged,
    },
    otherEditions: withCoversFirst((data.other_editions ?? []).map(edition)),
    bookCover: info.cover_image || null,
  };
}

/* eslint-enable @typescript-eslint/no-explicit-any */

/** 404 from the API: the page says so instead of "something went wrong" */
export class NotFoundError extends Error {}

export async function fetchBookPage(kind: "book" | "edition", id: string, signal?: AbortSignal) {
  const path = kind === "book" ? `/api/books/${encodeURIComponent(id)}/` : `/api/editions/${encodeURIComponent(id)}/`;
  const response = await apiFetch(path, { signal });
  if (response.status === 404) throw new NotFoundError();
  if (!response.ok) throw new Error(`Couldn't load the book (${response.status})`);
  const data = await response.json();
  return kind === "book" ? fromBookApi(data) : fromEditionApi(data);
}

/** An edition as a book on a shelf (cover, tilt and hover card) */
export function editionAsShelfBook(e: PageEdition, bookTitle: string): ShelfBookData {
  return {
    key: `edition-${e.id}`,
    title: [e.kind, e.year].filter(Boolean).join(", "),
    author: e.publisher || "Publisher unknown",
    cover: e.cover,
    href: e.isbn ? `/edition/${e.isbn}` : null,
    year: null,
    summary: e.isbn ? `${bookTitle}. ISBN ${e.isbn}` : bookTitle,
    genres: [],
  };
}

/* ------------------------------------------------------------ formatting */

const LANGUAGES: Record<string, string> = {
  eng: "en", spa: "es", fre: "fr", fra: "fr", ger: "de", deu: "de", ita: "it", por: "pt",
  rus: "ru", jpn: "ja", chi: "zh", zho: "zh", kor: "ko", ara: "ar", dut: "nl", nld: "nl",
  swe: "sv", nor: "no", dan: "da", fin: "fi", pol: "pl", tur: "tr", gre: "el", ell: "el",
  heb: "he", hin: "hi", cze: "cs", ces: "cs", hun: "hu", rum: "ro", ron: "ro", ukr: "uk",
  cat: "ca", lat: "la", per: "fa", fas: "fa", ind: "id", vie: "vi", tha: "th",
};

/** "eng" / "en" / "English" -> "English" */
export function languageName(code: string | null | undefined): string | null {
  if (!code) return null;
  const tag = LANGUAGES[code.toLowerCase()] ?? code;
  try {
    const name = new Intl.DisplayNames(["en"], { type: "language" }).of(tag);
    if (name && name.toLowerCase() !== tag.toLowerCase()) return name;
  } catch {
    /* not a language code: show as stored */
  }
  return code.length <= 3 ? code.toUpperCase() : code;
}

/** "Other" isn't worth printing as a format */
export function formatLabel(kind: string | null | undefined): string | null {
  if (!kind || kind.toLowerCase() === "other") return null;
  return kind;
}
