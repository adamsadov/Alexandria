"use client";

/**
 * The club's discussions.
 *
 *   [Start a discussion]                                    Newest ▾
 *   ┌ p.120 ─ Is Paul the hero? ───────────────────── ♥ 4  💬 12 ┐
 *   │ Ava · 2h ago   "I keep going back and forth on…"           │
 *   └────────────────────────────────────────────────────────────┘
 *   [Load more discussions]
 *
 * Opening one swaps the list for the thread (and puts ?post=<id> in the URL,
 * so it can be shared and Back works):
 *
 *   ← All discussions
 *   Is Paul the hero?                         Ava · 2h · up to p.120
 *   body…                                     ♥ 4   ⚑
 *   ── 12 replies ──────────────── Oldest | Newest | Top
 *   (A) Ava  2h                                       ┐ a thread line runs
 *   │   I think…   ♥ 2  🔥 1  ☺+  Reply  ⚑            │ down from each
 *   ├─(B) Ben ↪ Ava  1h                               │ avatar to its
 *   │     No way…                                     │ replies; hover one
 *   │   └─(A) Ava ↪ Ben                               │ to light its thread
 *   └ Show 4 more replies
 *
 * Every reply says which page it goes up to, no further than the discussion
 * itself. Words tagged with a page past yours are blurred (SpoilerVeil).
 */
import { FormEvent, useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { ArrowLeft, ChevronDown, CornerDownRight, MessageSquare, Minus, PenLine, Pencil, Plus } from "lucide-react";
import {
  ago,
  createComment,
  createPost,
  fetchComments,
  fetchPost,
  fetchPosts,
  fetchReplies,
  setPostLimit,
  type Comment,
  type CommentSort,
  type Post,
} from "@/lib/clubRoom";
import { plural, type ClubDetail } from "@/lib/clubs";
import { LikeButton, Reactions, ReaderAvatar, ReportButton, SpoilerVeil } from "../room/Social";
import { DiscussionsSkeleton, ThreadSkeleton } from "./TabSkeletons";
import styles from "./Discussions.module.css";

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

/** `limit`: how far the open discussion goes; replies can't go past it */
type Viewer = { id: number | null; page: number | null; member: boolean; limit?: number | null };

function readPostParam(): number | null {
  if (typeof window === "undefined") return null;
  const value = Number(new URLSearchParams(window.location.search).get("post"));
  return Number.isInteger(value) && value > 0 ? value : null;
}

function writePostParam(id: number | null) {
  const url = new URL(window.location.href);
  if (id) url.searchParams.set("post", String(id));
  else url.searchParams.delete("post");
  url.searchParams.set("tab", "discussions");
  window.history.pushState(null, "", url);
}

export function DiscussionsTab({ club, viewerId }: { club: ClubDetail; viewerId: number | null }) {
  const [openId, setOpenId] = useState<number | null>(null);
  const viewer: Viewer = { id: viewerId, page: club.viewer_page ?? null, member: !!club.is_user_member };

  useEffect(() => {
    setOpenId(readPostParam());
    const onPop = () => setOpenId(readPostParam());
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const open = (id: number | null) => {
    writePostParam(id);
    setOpenId(id);
    document.getElementById("club-tabs")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return openId ? (
    <ThreadView key={openId} postId={openId} viewer={viewer} onBack={() => open(null)} />
  ) : (
    <DiscussionList club={club} viewer={viewer} onOpen={open} />
  );
}

/* ------------------------------------------------------------------ the list */

function DiscussionList({ club, viewer, onOpen }: { club: ClubDetail; viewer: Viewer; onOpen: (id: number) => void }) {
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [composing, setComposing] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetchPosts(club.id, 1, controller.signal)
      .then((data) => {
        setPosts(data.results);
        setCount(data.count);
        setHasMore(!!data.next);
        setPage(1);
      })
      .catch((err) => !controller.signal.aborted && setError(err.message));
    return () => controller.abort();
  }, [club.id]);

  async function loadMore() {
    setLoadingMore(true);
    try {
      const data = await fetchPosts(club.id, page + 1);
      setPosts((p) => [...(p ?? []), ...data.results.filter((n) => !p?.some((o) => o.id === n.id))]);
      setPage((n) => n + 1);
      setHasMore(!!data.next);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't load more.");
    } finally {
      setLoadingMore(false);
    }
  }

  if (error && !posts) return <p className={styles.error}>{error}</p>;
  if (!posts) return <DiscussionsSkeleton />;

  return (
    <div className={styles.list}>
      <div className={styles.listHead}>
        <div>
          <h2 className={styles.heading}>Discussions</h2>
          <p className={styles.sub}>
            {count
              ? `${plural(count, "conversation")} in the reading room.`
              : "No one has said a word yet. Break the silence."}
          </p>
        </div>
        {viewer.member && !composing && (
          <button data-action="edit" type="button" className={styles.primary} onClick={() => setComposing(true)}>
            <PenLine aria-hidden />
            <span>Start a discussion</span>
          </button>
        )}
      </div>

      {composing && (
        <NewDiscussion
          clubId={club.id}
          viewerPage={viewer.page}
          onCancel={() => setComposing(false)}
          onPosted={(post) => {
            setComposing(false);
            setPosts((p) => [post, ...(p ?? [])]);
            setCount((n) => n + 1);
            onOpen(post.id);
          }}
        />
      )}

      {!viewer.member && (
        <p className={styles.joinNote}>Join the club to start a discussion or reply. Anyone here can read along.</p>
      )}

      {posts.length > 0 ? (
        <ol className={styles.posts}>
          {posts.map((post, i) => (
            <li key={post.id} style={{ "--i": Math.min(i, 8) } as React.CSSProperties}>
              <PostCard post={post} viewer={viewer} onOpen={() => onOpen(post.id)} />
            </li>
          ))}
        </ol>
      ) : (
        !composing && (
          <div className={styles.empty}>
            <MessageSquare aria-hidden />
            <p>The reading room is quiet.</p>
            <span>Ask a question about the book, share a favourite line, or float a theory.</span>
          </div>
        )
      )}

      {hasMore && (
        <button type="button" className={styles.more} onClick={loadMore} disabled={loadingMore}>
          {loadingMore ? "Fetching more from the stacks" : "Load more discussions"}
          <ChevronDown aria-hidden />
        </button>
      )}
    </div>
  );
}

function PostCard({ post, viewer, onOpen }: { post: Post; viewer: Viewer; onOpen: () => void }) {
  return (
    <article className={styles.card}>
      <button type="button" className={styles.cardHit} onClick={onOpen} aria-label={`Open “${post.title}”`} />
      <div className={styles.cardTop}>
        {post.page_num ? <span className={styles.pageTag}>p. {post.page_num}</span> : null}
        <h3 className={styles.cardTitle}>{post.title}</h3>
      </div>
      {post.content && (
        <SpoilerVeil
          id={`post-${post.id}`}
          spoiler={post.spoiler}
          page={post.page_num}
          viewerPage={viewer.page}
          compact
        >
          <p className={styles.excerpt}>{post.content}</p>
        </SpoilerVeil>
      )}
      <div className={styles.cardFoot}>
        <span className={styles.byline}>
          <ReaderAvatar name={post.username} src={post.profile_pic} size={26} />
          <span className={styles.who}>{post.username}</span>
          <span className={styles.when}>{ago(post.created_on)}</span>
        </span>
        <span className={styles.cardStats}>
          <LikeButton kind="post" id={post.id} liked={post.liked} count={post.like_count} size="sm" />
          <span className={styles.replies}>
            <MessageSquare aria-hidden />
            {post.comment_count}
            <span className={styles.srOnly}> replies</span>
          </span>
        </span>
      </div>
    </article>
  );
}

function PageField({ value, onChange, id }: { value: string; onChange: (v: string) => void; id: string }) {
  return (
    <label className={styles.pageField} htmlFor={id}>
      <span>Page limit (optional)</span>
      <input
        id={id}
        type="number"
        inputMode="numeric"
        min={1}
        max={20000}
        placeholder="—"
        value={value}
        aria-describedby={`${id}-h`}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 5))}
      />
      <span className={styles.pageHint} id={`${id}-h`}>
        {value
          ? `Replies can't go past page ${value}. Readers who aren't there yet see your post blurred.`
          : "No limit: replies can be about any page, and nobody sees your post blurred."}
      </span>
    </label>
  );
}

function NewDiscussion({
  clubId,
  viewerPage,
  onCancel,
  onPosted,
}: {
  clubId: number;
  viewerPage: number | null;
  onCancel: () => void;
  onPosted: (post: Post) => void;
}) {
  const id = useId();
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [page, setPage] = useState(viewerPage ? String(viewerPage) : "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) {
      setError("Give it a title.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      onPosted(await createPost(clubId, { title: title.trim(), content: content.trim(), page_num: Number(page) || null }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't start the discussion.");
      setBusy(false);
    }
  }

  return (
    <form className={styles.compose} onSubmit={submit} noValidate>
      <input
        className={styles.composeTitle}
        placeholder="What do you want to talk about?"
        aria-label="Title"
        value={title}
        maxLength={250}
        autoFocus
        onChange={(e) => setTitle(e.target.value)}
      />
      <textarea
        className={styles.composeBody}
        placeholder="Say more (optional)"
        aria-label="What you want to say"
        rows={4}
        maxLength={10000}
        value={content}
        onChange={(e) => setContent(e.target.value)}
      />
      <div className={styles.composeFoot}>
        <PageField id={`${id}-page`} value={page} onChange={setPage} />
        <div className={styles.composeActions}>
          {error && (
            <span className={styles.inlineError} role="alert">
              {error}
            </span>
          )}
          <button type="button" className={styles.secondary} onClick={onCancel} disabled={busy}>
            Cancel
          </button>
          <button type="submit" className={styles.primary} disabled={busy}>
            {busy ? "Posting" : "Post it"}
          </button>
        </div>
      </div>
    </form>
  );
}

/* ------------------------------------------------------------------ one thread */

/** A comment tree that can grow: replies fetched later are spliced into their parent */
function graft(comments: Comment[], parentId: number, more: Comment[]): Comment[] {
  return comments.map((c) =>
    c.id === parentId
      ? {
          ...c,
          children: [...c.children, ...more.filter((m) => !c.children.some((k) => k.id === m.id))],
          more_replies: Math.max(0, c.more_replies - more.length),
        }
      : c.children.length
        ? { ...c, children: graft(c.children, parentId, more) }
        : c
  );
}

function addReply(comments: Comment[], parentId: number, reply: Comment): Comment[] {
  return comments.map((c) =>
    c.id === parentId
      ? { ...c, children: [...c.children, reply], reply_count: c.reply_count + 1 }
      : c.children.length
        ? { ...c, children: addReply(c.children, parentId, reply) }
        : c
  );
}

export function ThreadView({ postId, viewer, onBack }: { postId: number; viewer: Viewer; onBack?: () => void }) {
  const [post, setPost] = useState<Post | null>(null);
  const [comments, setComments] = useState<Comment[] | null>(null);
  const [count, setCount] = useState(0);
  const [nextOffset, setNextOffset] = useState<number | null>(null);
  const [sort, setSort] = useState<CommentSort>("old");
  const [error, setError] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [replyTo, setReplyTo] = useState<number | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchPost(postId, controller.signal)
      .then(setPost)
      .catch((err) => !controller.signal.aborted && setError(err.message));
    return () => controller.abort();
  }, [postId]);

  useEffect(() => {
    const controller = new AbortController();
    setComments(null);
    fetchComments(postId, 0, sort, controller.signal)
      .then((page) => {
        setComments(page.results);
        setCount(page.count);
        setNextOffset(page.next_offset);
      })
      .catch((err) => !controller.signal.aborted && setError(err.message));
    return () => controller.abort();
  }, [postId, sort]);

  async function loadMore() {
    if (nextOffset == null) return;
    setLoadingMore(true);
    try {
      const page = await fetchComments(postId, nextOffset, sort);
      setComments((c) => [...(c ?? []), ...page.results]);
      setNextOffset(page.next_offset);
    } finally {
      setLoadingMore(false);
    }
  }

  const loadReplies = useCallback(async (comment: Comment) => {
    const page = await fetchReplies(comment.id, comment.children.length);
    setComments((c) => (c ? graft(c, comment.id, page.results) : c));
  }, []);

  const posted = useCallback((reply: Comment, parentId: number | null) => {
    setReplyTo(null);
    if (parentId == null) {
      setComments((c) => (sort === "new" ? [reply, ...(c ?? [])] : [...(c ?? []), reply]));
      setCount((n) => n + 1);
    } else {
      setComments((c) => (c ? addReply(c, parentId, reply) : c));
    }
    setPost((p) => (p ? { ...p, comment_count: p.comment_count + 1 } : p));
    window.setTimeout(() => flash(reply.id), 60);
  }, [sort]);

  if (error && !post) return <p className={styles.error}>{error}</p>;
  if (!post) return <ThreadSkeleton />;
  const reader: Viewer = { ...viewer, limit: post.page_num };

  return (
    <div className={styles.thread}>
      {onBack && (
        <button type="button" className={styles.back} onClick={onBack}>
          <ArrowLeft aria-hidden />
          <span>All discussions</span>
        </button>
      )}

      <article className={styles.opening}>
        <header className={styles.openingHead}>
          <h2 className={styles.openingTitle}>{post.title}</h2>
          <div className={styles.openingMeta}>
            <ReaderAvatar name={post.username} src={post.profile_pic} size={30} />
            <span className={styles.who}>{post.username}</span>
            <span className={styles.when}>{ago(post.created_on)}</span>
            {viewer.member && viewer.id === post.user ? (
              <PageLimit post={post} onChanged={setPost} />
            ) : post.page_num ? (
              <span className={styles.pageTag}>up to p. {post.page_num}</span>
            ) : null}
          </div>
        </header>
        {post.content && (
          <SpoilerVeil id={`post-${post.id}`} spoiler={post.spoiler} page={post.page_num} viewerPage={viewer.page}>
            <div className={styles.openingBody}>
              {post.content.split(/\n{2,}/).map((para, i) => (
                <p key={i}>{para}</p>
              ))}
            </div>
          </SpoilerVeil>
        )}
        <div className={styles.openingFoot}>
          <LikeButton kind="post" id={post.id} liked={post.liked} count={post.like_count} />
          <ReportButton kind="post" target={post.id} label />
        </div>
      </article>

      <div className={styles.repliesHead}>
        <h3 className={styles.repliesTitle}>{count ? plural(post.comment_count, "reply", "replies") : "Replies"}</h3>
        <div className={styles.sort} role="radiogroup" aria-label="Order replies">
          {(["old", "new", "top"] as const).map((s) => (
            <button
              key={s}
              type="button"
              role="radio"
              aria-checked={sort === s}
              className={styles.sortOption}
              onClick={() => setSort(s)}
            >
              {{ old: "Oldest", new: "Newest", top: "Most liked" }[s]}
            </button>
          ))}
        </div>
      </div>

      {viewer.member ? (
        <Composer postId={post.id} parent={null} viewer={reader} onPosted={posted} />
      ) : (
        <p className={styles.joinNote}>Join the club to reply.</p>
      )}

      {comments == null ? (
        <ThreadSkeleton repliesOnly />
      ) : comments.length ? (
        <ol className={styles.tree}>
          {comments.map((c) => (
            <CommentNode
              key={c.id}
              comment={c}
              depth={0}
              postId={post.id}
              viewer={reader}
              replyTo={replyTo}
              setReplyTo={setReplyTo}
              onPosted={posted}
              onMore={loadReplies}
            />
          ))}
        </ol>
      ) : (
        <p className={styles.quiet}>No replies yet. Yours could be the first.</p>
      )}

      {nextOffset != null && (
        <button type="button" className={styles.more} onClick={loadMore} disabled={loadingMore}>
          {loadingMore ? "Unrolling more" : `Load more replies (${count - (comments?.length ?? 0)} left)`}
          <ChevronDown aria-hidden />
        </button>
      )}
    </div>
  );
}

/** How far the discussion goes, with a pencil for the reader who started it */
function PageLimit({ post, onChanged }: { post: Post; onChanged: (post: Post) => void }) {
  const id = useId();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const limit = post.page_num ?? null;

  // Closing the form hands the keyboard back to the pencil
  const wasEditing = useRef(false);
  useEffect(() => {
    if (wasEditing.current && !editing) opener.current?.focus();
    wasEditing.current = editing;
  }, [editing]);

  const close = () => setEditing(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const next = Number(value) || null;
    if (next === limit) return close();
    setBusy(true);
    setError(null);
    try {
      onChanged(await setPostLimit(post.id, next));
      close();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't change the limit.");
    } finally {
      setBusy(false);
    }
  }

  if (!editing) {
    return (
      <button
        ref={opener}
        type="button"
        data-action="edit"
        className={cx(styles.pageTag, styles.limitButton)}
        aria-label={limit ? `Up to page ${limit}. Change the page limit` : undefined}
        onClick={() => {
          setValue(limit ? String(limit) : "");
          setError(null);
          setEditing(true);
        }}
      >
        {limit ? `up to p. ${limit}` : "Add a page limit"}
        <Pencil aria-hidden />
      </button>
    );
  }

  return (
    <form
      className={styles.limitForm}
      onSubmit={submit}
      onKeyDown={(e) => e.key === "Escape" && !busy && close()}
      noValidate
    >
      <label className={styles.pageField} htmlFor={id}>
        <span>Page limit</span>
        <input
          id={id}
          inputMode="numeric"
          placeholder="None"
          autoFocus
          value={value}
          aria-describedby={`${id}-h`}
          onChange={(e) => {
            setValue(e.target.value.replace(/\D/g, "").slice(0, 5));
            setError(null);
          }}
        />
      </label>
      <button type="submit" className={styles.primary} disabled={busy}>
        {busy ? "Saving" : "Save"}
      </button>
      <button type="button" className={styles.secondary} onClick={close} disabled={busy}>
        Cancel
      </button>
      {error ? (
        <span className={cx(styles.pageHint, styles.inlineError)} role="alert">
          {error}
        </span>
      ) : (
        <span className={styles.pageHint} id={`${id}-h`}>
          Leave it empty for no limit. Replies already past it stay.
        </span>
      )}
    </form>
  );
}

/** Scroll a comment into view and make it glow for a moment */
function flash(id: number) {
  const el = document.getElementById(`comment-${id}`);
  if (!el) return;
  el.scrollIntoView({ behavior: "smooth", block: "center" });
  el.removeAttribute("data-flash");
  void el.offsetWidth;
  el.setAttribute("data-flash", "");
}

function CommentNode({
  comment,
  depth,
  postId,
  viewer,
  replyTo,
  setReplyTo,
  onPosted,
  onMore,
}: {
  comment: Comment;
  depth: number;
  postId: number;
  viewer: Viewer;
  replyTo: number | null;
  setReplyTo: (id: number | null) => void;
  onPosted: (reply: Comment, parentId: number | null) => void;
  onMore: (comment: Comment) => Promise<void>;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [loading, setLoading] = useState(false);
  const replying = replyTo === comment.id;
  const hasThread = comment.children.length > 0 || comment.more_replies > 0;
  const hidden = useMemo(() => countAll(comment), [comment]);

  async function more() {
    setLoading(true);
    try {
      await onMore(comment);
    } finally {
      setLoading(false);
    }
  }

  return (
    <li
      className={cx(styles.node, styles.item)}
      data-depth={Math.min(depth, 3)}
      data-thread={hasThread || replying || undefined}
      data-collapsed={collapsed || undefined}
    >
      <div className={styles.comment} id={`comment-${comment.id}`}>
        <div className={styles.rail}>
          <ReaderAvatar name={comment.username} src={comment.profile_pic} size={depth ? 30 : 36} />
          {hasThread && (
            <button
              type="button"
              className={styles.collapse}
              onClick={() => setCollapsed((c) => !c)}
              aria-expanded={!collapsed}
              aria-label={collapsed ? `Show ${hidden} hidden replies` : "Hide these replies"}
            >
              {collapsed ? <Plus aria-hidden /> : <Minus aria-hidden />}
            </button>
          )}
        </div>
        <div className={styles.commentMain}>
          <p className={styles.commentHead}>
            <span className={styles.who}>{comment.username}</span>
            {comment.parent_username && depth > 0 && comment.parent != null && (
              <button
                type="button"
                className={styles.replyingTo}
                onClick={() => flash(comment.parent!)}
                title="Go to the reply this answers"
              >
                <CornerDownRight aria-hidden />
                {comment.parent_username}
              </button>
            )}
            <span className={styles.when}>{ago(comment.created_on)}</span>
            {comment.page_num ? <span className={styles.pageTag}>p. {comment.page_num}</span> : null}
          </p>
          <SpoilerVeil
            id={`comment-${comment.id}`}
            spoiler={comment.spoiler}
            page={comment.page_num}
            viewerPage={viewer.page}
            compact
          >
            <div className={styles.commentBody}>
              {comment.content.split(/\n{2,}/).map((para, i) => (
                <p key={i}>{para}</p>
              ))}
            </div>
          </SpoilerVeil>
          <div className={styles.actions}>
            <LikeButton kind="comment" id={comment.id} liked={comment.liked} count={comment.like_count} size="sm" />
            <Reactions commentId={comment.id} initial={comment.reactions} />
            {viewer.member && (
              <button
                type="button"
                className={styles.replyButton}
                data-on={replying || undefined}
                onClick={() => setReplyTo(replying ? null : comment.id)}
              >
                Reply
              </button>
            )}
            <ReportButton kind="comment" target={comment.id} className={styles.quietReport} />
          </div>
          {collapsed && (
            <button type="button" className={styles.hiddenNote} onClick={() => setCollapsed(false)}>
              {plural(hidden, "reply", "replies")} tucked away
            </button>
          )}
        </div>
      </div>

      {!collapsed && (replying || hasThread) && (
        <ol className={styles.children}>
          {replying && (
            <li className={styles.item}>
              <Composer
                postId={postId}
                parent={comment}
                viewer={viewer}
                onPosted={onPosted}
                onCancel={() => setReplyTo(null)}
              />
            </li>
          )}
          {comment.children.map((child) => (
            <CommentNode
              key={child.id}
              comment={child}
              depth={depth + 1}
              postId={postId}
              viewer={viewer}
              replyTo={replyTo}
              setReplyTo={setReplyTo}
              onPosted={onPosted}
              onMore={onMore}
            />
          ))}
          {comment.more_replies > 0 && (
            <li className={styles.item}>
              <button type="button" className={styles.moreReplies} onClick={more} disabled={loading}>
                {loading
                  ? "Fetching"
                  : comment.children.length
                    ? `Show ${plural(comment.more_replies, "more reply", "more replies")}`
                    : `Continue this thread (${plural(comment.more_replies, "reply", "replies")})`}
              </button>
            </li>
          )}
        </ol>
      )}
    </li>
  );
}

function countAll(comment: Comment): number {
  return comment.children.reduce((n, c) => n + 1 + countAll(c), 0) + comment.more_replies;
}

function Composer({
  postId,
  parent,
  viewer,
  onPosted,
  onCancel,
}: {
  postId: number;
  parent: Comment | null;
  viewer: Viewer;
  onPosted: (reply: Comment, parentId: number | null) => void;
  onCancel?: () => void;
}) {
  const id = useId();
  const [text, setText] = useState("");
  const limit = viewer.limit ?? null;
  // Past the discussion already: its last page is the furthest a reply can go
  const ahead = !!limit && !!viewer.page && viewer.page > limit;
  const [page, setPage] = useState(() => (ahead ? String(limit) : viewer.page ? String(viewer.page) : ""));
  // Said as soon as it's typed, not after pressing Post
  const over = !!limit && Number(page) > limit;
  const pageBox = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (parent) box.current?.focus();
  }, [parent]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    const on = Number(page);
    if (over || !on) {
      if (!over) setError("Add the page you're on, so nobody gets spoiled.");
      pageBox.current?.focus();
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const reply = await createComment(postId, {
        content: text.trim(),
        parent: parent?.id ?? null,
        page_num: on,
      });
      setText("");
      onPosted(reply, parent?.id ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't post that.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className={cx(styles.composer, parent && styles.composerReply)} onSubmit={submit} noValidate>
      {parent && (
        <p className={styles.composerTo}>
          <CornerDownRight aria-hidden />
          Replying to <strong>{parent.username}</strong>
        </p>
      )}
      <textarea
        ref={box}
        className={styles.composerBox}
        placeholder={parent ? `Answer ${parent.username}…` : "Add to the discussion…"}
        aria-label={parent ? `Reply to ${parent.username}` : "Reply to the discussion"}
        rows={parent ? 2 : 3}
        maxLength={5000}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void submit(e);
          if (e.key === "Escape" && onCancel) onCancel();
        }}
      />
      <div className={styles.composerFoot}>
        <label className={styles.pageField} data-over={over || undefined} htmlFor={`${id}-p`}>
          <span>I&apos;m on page</span>
          <input
            ref={pageBox}
            id={`${id}-p`}
            inputMode="numeric"
            required
            placeholder="—"
            value={page}
            aria-invalid={!!error || over || undefined}
            aria-describedby={`${id}-ph`}
            onChange={(e) => {
              setPage(e.target.value.replace(/\D/g, "").slice(0, 5));
              setError(null);
            }}
          />
          {limit && <span>of {limit}</span>}
          <span className={styles.pageHint} id={`${id}-ph`} aria-live="polite">
            {over
              ? `This discussion stops at page ${limit}. Change your page to ${limit} or lower.`
              : ahead
                ? `You've read further, but this discussion stops at page ${limit}.`
                : limit
                  ? `This discussion goes up to page ${limit}. Readers behind you see your reply blurred.`
                  : "Readers behind you see your reply blurred."}
          </span>
        </label>
        <div className={styles.composeActions}>
          {error && (
            <span className={styles.inlineError} role="alert">
              {error}
            </span>
          )}
          {onCancel && (
            <button type="button" className={styles.secondary} onClick={onCancel} disabled={busy}>
              Cancel
            </button>
          )}
          <button
            type="submit"
            className={styles.primary}
            data-blocked={over || undefined}
            disabled={busy || over || !text.trim()}
          >
            {busy ? "Posting" : parent ? "Reply" : "Post reply"}
          </button>
        </div>
      </div>
    </form>
  );
}
