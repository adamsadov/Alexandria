"use client";

/**
 * /edition/<isbn>: one edition of a book. The same page as /book/<book_id>
 * (components/book-page), with this edition's cover and details, a link back
 * to the book, and no book-club parts.
 */
import { useParams } from "next/navigation";
import { BookRoute } from "@/components/book-page/BookRoute";

export default function EditionPage() {
  const { isbn } = useParams<{ isbn: string }>();
  return <BookRoute key={isbn} kind="edition" id={decodeURIComponent(isbn ?? "")} />;
}
