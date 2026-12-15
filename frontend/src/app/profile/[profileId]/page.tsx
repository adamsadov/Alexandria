"use client";

import { use } from "react";
import { ProfileRoute } from "@/components/profile/ProfilePage";

export default function ProfilePage({ params }: { params: Promise<{ profileId: string }> }) {
  const { profileId } = use(params);
  return <ProfileRoute id={profileId} />;
}
