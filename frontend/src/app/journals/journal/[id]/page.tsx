"use client";

import { Suspense } from "react";
import { useParams } from "next/navigation";
import { NotebookRoute } from "@/components/journals/NotebookPage";
import { NotebookSkeleton } from "@/components/journals/JournalsSkeleton";

export default function JournalPage() {
  const { id } = useParams<{ id: string }>();
  // The notebook reads ?entry= and ?write= from the URL
  return (
    <Suspense fallback={<NotebookSkeleton />}>
      <NotebookRoute id={id} />
    </Suspense>
  );
}
