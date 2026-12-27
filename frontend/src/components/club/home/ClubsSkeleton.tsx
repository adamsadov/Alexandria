/** The clubs page while it loads: the same band, then club cards shimmering in place */
import Image from "next/image";
import { Kicker } from "@/components/ui/Kicker";
import page from "./ClubsPage.module.css";
import bones from "@/components/shelves/ShelvesSkeleton.module.css";

function CardBones({ wide = false }: { wide?: boolean }) {
  return (
    <div className={page.card} data-wide={wide || undefined} style={{ pointerEvents: "none" }}>
      <span className={bones.bar} style={{ width: "100%", height: "auto", aspectRatio: "2 / 3", borderRadius: "3px 6px 6px 3px" }} />
      <span className={page.body}>
        <span className={page.nameRow}>
          <span className={bones.bar} style={{ width: wide ? 40 : 34, height: wide ? 40 : 34, borderRadius: 11 }} />
          <span className={bones.bar} style={{ width: "55%", height: 22 }} />
        </span>
        <span className={bones.bar} style={{ width: "70%" }} />
        <span className={bones.bar} style={{ width: "90%" }} />
        <span className={bones.bar} style={{ width: 90 }} />
      </span>
    </div>
  );
}

export function ClubsSkeleton() {
  return (
    <div className={page.page} aria-busy="true" aria-label="Opening the reading rooms">
      <header className={page.band}>
        <Image src="/alexandria-library.jpg" alt="" aria-hidden fill priority sizes="100vw" className={page.bandArt} />
        <div className={page.bandInner}>
          <div>
            <Kicker on="band">The reading rooms</Kicker>
            <h1 className={page.title}>Book clubs</h1>
            <span className={`${bones.bar} ${bones.onDark}`} style={{ width: 260, marginTop: 18 }} />
          </div>
        </div>
      </header>
      <div className={page.rooms}>
        <span className={bones.bar} style={{ width: "min(640px, 100%)", height: 56, borderRadius: 999 }} />
        <div>
          <div className={page.roomHead}>
            <span className={bones.bar} style={{ width: 180, height: 30 }} />
          </div>
          <div className={page.mine}>
            <CardBones wide />
            <CardBones wide />
          </div>
        </div>
        <div>
          <div className={page.roomHead}>
            <span className={bones.bar} style={{ width: 200, height: 30 }} />
          </div>
          <div className={page.open}>
            <CardBones />
            <CardBones />
            <CardBones />
          </div>
        </div>
      </div>
    </div>
  );
}
