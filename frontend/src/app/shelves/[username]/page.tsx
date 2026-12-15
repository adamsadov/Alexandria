"use client";

import { use } from "react";
import { ShelvesRoute } from "@/components/shelves/ShelvesPage";
import { useSession } from "@/lib/session";

/** /shelves/<username>: a reader's public shelves (your own, with all the tools) */
export default function ReaderShelvesPage({ params }: { params: Promise<{ username: string }> }) {
  const username = decodeURIComponent(use(params).username);
  const { user, isLoaded } = useSession();
  if (!isLoaded) return null;
  return user?.username === username ? <ShelvesRoute /> : <ShelvesRoute reader={username} />;
}
