/**
 * Each club tab's shape while it loads, shimmering in place (the bars come
 * from the shelves skeleton so every page shimmers alike).
 */
import bones from "@/components/shelves/ShelvesSkeleton.module.css";

const bar = (style: React.CSSProperties, key?: number | string) => (
  <span key={key} className={bones.bar} style={style} />
);

function Wrap({ label, children, style }: { label: string; children: React.ReactNode; style?: React.CSSProperties }) {
  return (
    <div aria-busy="true" aria-label={label} style={{ display: "grid", gap: 16, ...style }}>
      {children}
    </div>
  );
}

const card: React.CSSProperties = {
  display: "grid",
  gap: 10,
  padding: "18px 20px",
  border: "1px solid var(--ax-line)",
  borderRadius: 16,
  background: "var(--ax-paper-raised)",
};

export function DiscussionsSkeleton() {
  return (
    <Wrap label="Loading the discussions">
      {bar({ width: 220, height: 32 })}
      {[0, 1, 2, 3].map((i) => (
        <div key={i} style={card}>
          {bar({ width: `${60 - i * 8}%`, height: 22 })}
          {bar({ width: "90%" })}
          <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
            {bar({ width: 26, height: 26, borderRadius: "50%" })}
            {bar({ width: 110 })}
          </div>
        </div>
      ))}
    </Wrap>
  );
}

export function ThreadSkeleton({ repliesOnly = false }: { repliesOnly?: boolean }) {
  const reply = (i: number, indent: number) => (
    <div key={i} style={{ display: "grid", gridTemplateColumns: "36px 1fr", gap: 12, marginLeft: indent }}>
      {bar({ width: 36, height: 36, borderRadius: "50%" })}
      <div style={{ display: "grid", gap: 8 }}>
        {bar({ width: 140 })}
        {bar({ width: "85%" })}
        {bar({ width: "55%" })}
      </div>
    </div>
  );
  return (
    <Wrap label="Loading the conversation" style={{ gap: 22 }}>
      {!repliesOnly && (
        <div style={{ ...card, padding: 28 }}>
          {bar({ width: "55%", height: 34 })}
          {bar({ width: 200 })}
          {bar({ width: "95%", marginTop: 8 })}
          {bar({ width: "88%" })}
          {bar({ width: "60%" })}
        </div>
      )}
      {reply(1, 0)}
      {reply(2, 40)}
      {reply(3, 40)}
      {reply(4, 0)}
    </Wrap>
  );
}

export function NoticesSkeleton() {
  return (
    <Wrap label="Loading the notices">
      {bar({ width: 160, height: 32 })}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: 30 }}>
        {[0, 1].map((i) => (
          <div key={i} style={{ display: "grid", gap: 0 }}>
            {bar({ height: 14, borderRadius: 7, margin: "0 -10px" })}
            <div style={{ ...card, borderRadius: 0, gap: 12, padding: 26 }}>
              {bar({ width: "60%", height: 24 })}
              {bar({ width: "95%" })}
              {bar({ width: "90%" })}
              {bar({ width: "70%" })}
            </div>
            {bar({ height: 14, borderRadius: 7, margin: "0 -10px" })}
          </div>
        ))}
      </div>
    </Wrap>
  );
}

export function ScheduleSkeleton() {
  return (
    <Wrap label="Loading the schedule">
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(240px, 300px)", gap: 24 }}>
        <div style={{ ...card, padding: 22 }}>
          {bar({ width: 220, height: 30 })}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 6, marginTop: 10 }}>
            {Array.from({ length: 35 }, (_, i) => bar({ height: 70, borderRadius: 6 }, i))}
          </div>
        </div>
        <div style={{ ...card, padding: 20, alignContent: "start" }}>
          {bar({ width: "70%", height: 24 })}
          {bar({ width: "90%" })}
          {bar({ width: "80%" })}
          {bar({ width: "60%", marginTop: 12 })}
          {bar({ width: "75%" })}
        </div>
      </div>
    </Wrap>
  );
}

export function BooksSkeleton() {
  return (
    <Wrap label="Loading the club's books" style={{ gap: 40 }}>
      <div style={{ ...card, gridTemplateColumns: "150px 1fr", gap: 32, padding: 32, background: "var(--ax-deep)", border: 0 }}>
        <span className={`${bones.bar} ${bones.onDark}`} style={{ aspectRatio: "2 / 3", height: "auto" }} />
        <div style={{ display: "grid", gap: 12, alignContent: "center" }}>
          <span className={`${bones.bar} ${bones.onDark}`} style={{ width: "50%", height: 38 }} />
          <span className={`${bones.bar} ${bones.onDark}`} style={{ width: "30%" }} />
          <span className={`${bones.bar} ${bones.onDark}`} style={{ width: "80%", marginTop: 10 }} />
        </div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(132px, 1fr))", gap: 28 }}>
        {Array.from({ length: 6 }, (_, i) => bar({ aspectRatio: "2 / 3", height: "auto" }, i))}
      </div>
    </Wrap>
  );
}

export function MembersSkeleton() {
  return (
    <Wrap label="Loading the members">
      <div style={{ ...card, padding: 24 }}>
        {bar({ width: 220, height: 30 })}
        {bar({ height: 4, marginTop: 50 })}
      </div>
      {[0, 1, 2, 3, 4].map((i) => (
        <div key={i} style={{ display: "grid", gridTemplateColumns: "44px 1fr 220px", gap: 16, alignItems: "center", padding: "10px 8px" }}>
          {bar({ width: 44, height: 44, borderRadius: "50%" })}
          <div style={{ display: "grid", gap: 6 }}>
            {bar({ width: 130 })}
            {bar({ width: 90 })}
          </div>
          {bar({ height: 6 })}
        </div>
      ))}
    </Wrap>
  );
}
