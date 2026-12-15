"use client";

import { use } from "react";
import { JournalsRoute } from "@/components/journals/JournalsPage";

/** /journals/by/<user id>: another reader's public journals (your own id shows yours) */
export default function ReaderJournalsPage({ params }: { params: Promise<{ userId: string }> }) {
  const { userId } = use(params);
  return <JournalsRoute readerId={userId} />;
}
