/** A club's page while it loads: the band and its arched window, the lectern card and the tab bar, shimmering in place */
import Image from "next/image";
import page from "./ClubPage.module.css";
import bones from "@/components/shelves/ShelvesSkeleton.module.css";
import { DiscussionsSkeleton } from "../tabs/TabSkeletons";

export function ClubSkeleton() {
  const dark = `${bones.bar} ${bones.onDark}`;
  return (
    <div className={page.page} aria-busy="true" aria-label="Opening the reading room">
      <header className={page.band}>
        <Image src="/landing/library-engraving.jpg" alt="" aria-hidden fill priority sizes="100vw" className={page.bandArt} />
        <div className={page.bandInner}>
          <div className={page.identity}>
            <span className={dark} style={{ width: 110, height: 18 }} />
            <span className={dark} style={{ width: 200, height: 12, marginTop: 56 }} />
            <span className={dark} style={{ width: "min(480px, 85%)", height: 64, marginTop: 14 }} />
            <span className={dark} style={{ width: "min(520px, 95%)", marginTop: 20 }} />
            <span className={dark} style={{ width: 260, marginTop: 18 }} />
            <span className={dark} style={{ width: 300, height: 46, marginTop: 26, borderRadius: 999 }} />
          </div>
          <span className={dark} style={{ aspectRatio: "4 / 5", height: "auto", borderRadius: "999px 999px 18px 18px" }} />
        </div>
      </header>
      <div className={page.body}>
        <div className={page.lectern} style={{ animation: "none" }}>
          <span className={bones.bar} style={{ width: 92, height: "auto", aspectRatio: "2 / 3", marginTop: -40 }} />
          <div>
            <span className={bones.bar} style={{ width: "60%", height: 28 }} />
            <span className={bones.bar} style={{ width: "35%", marginTop: 10 }} />
            <span className={bones.bar} style={{ width: "50%", marginTop: 14 }} />
          </div>
          <div>
            <span className={bones.bar} style={{ width: "80%", height: 36 }} />
            <span className={bones.bar} style={{ width: "100%", height: 8, marginTop: 12 }} />
          </div>
        </div>
        <div className={page.tabBar} style={{ position: "static" }}>
          <span className={bones.bar} style={{ width: "min(640px, 100%)", height: 54, borderRadius: 999 }} />
        </div>
        <div className={page.panel}>
          <DiscussionsSkeleton />
        </div>
      </div>
    </div>
  );
}
