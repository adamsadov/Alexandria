"use client";

import { use } from "react";
import { ClubRoute } from "@/components/club/page/ClubPage";

export default function BookClubPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <ClubRoute id={id} />;
}
