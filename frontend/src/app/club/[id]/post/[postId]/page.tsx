import { redirect } from "next/navigation";

/** Old discussion links (/club/3/post/12) open the thread inside the club's Discussions tab. */
export default async function PostRedirect({ params }: { params: Promise<{ id: string; postId: string }> }) {
  const { id, postId } = await params;
  redirect(`/club/${encodeURIComponent(id)}?tab=discussions&post=${encodeURIComponent(postId)}`);
}
