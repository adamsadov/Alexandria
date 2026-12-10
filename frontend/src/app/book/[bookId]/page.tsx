"use client";

/**
 * /book/<book_id>: a book as the catalogue sees it (the "discovery" book
 * page). Everything lives in components/book-page; /edition/<isbn> shows the
 * same page for one edition, without the book-club parts.
 */
import { useParams } from "next/navigation";
import { BookRoute } from "@/components/book-page/BookRoute";

export default function BookPage() {
  const { bookId } = useParams<{ bookId: string }>();
  return <BookRoute key={bookId} kind="book" id={decodeURIComponent(bookId ?? "")} />;
}
