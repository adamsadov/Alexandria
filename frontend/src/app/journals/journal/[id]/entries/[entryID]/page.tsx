"use client";

import { useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { NotebookSkeleton } from "@/components/journals/JournalsSkeleton";

/** Old entry links open the entry in its notebook */
export default function JournalEntryRedirect() {
  const { id, entryID } = useParams<{ id: string; entryID: string }>();
  const router = useRouter();
  useEffect(() => {
    router.replace(`/journals/journal/${id}?entry=${entryID}`);
  }, [id, entryID, router]);
  return <NotebookSkeleton />;
}
