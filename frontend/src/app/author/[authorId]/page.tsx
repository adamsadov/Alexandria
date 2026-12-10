"use client";

/**
 * /author/<author_id>: an author and their works. The page lives in
 * components/author-page (laid out like the book page).
 */
import { useParams } from "next/navigation";
import { AuthorRoute } from "@/components/author-page/AuthorPage";

export default function AuthorPage() {
  const { authorId } = useParams<{ authorId: string }>();
  return <AuthorRoute key={authorId} id={decodeURIComponent(authorId ?? "")} />;
}
