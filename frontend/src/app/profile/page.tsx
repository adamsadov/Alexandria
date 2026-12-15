"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { ProfileSkeleton } from "@/components/profile/ProfilePage";
import { useSession } from "@/lib/session";

/** /profile -> /profile/<your user id> */
export default function ProfileRedirect() {
  const router = useRouter();
  const { user, isLoaded } = useSession();

  useEffect(() => {
    if (!isLoaded) return;
    if (user) router.replace(`/profile/${user.id}`);
    else router.replace("/auth/sign-in?next=/profile");
  }, [user, isLoaded, router]);

  return (
    <>
      <SiteHeader />
      <ProfileSkeleton />
    </>
  );
}
