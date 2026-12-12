/** A club's page while it loads: the band, the lectern card and the tabs, shimmering in place */
import Image from "next/image";
import page from "./ClubPage.module.css";
import bones from "@/components/shelves/ShelvesSkeleton.module.css";

export function ClubSkeleton() {
  return (
    <div className={page.page} aria-busy="true" aria-label="Opening the reading room">
      <header className={page.band}>
        <Image src="/alexandria-library.jpg" alt="" aria-hidden fill priority sizes="100vw" className={page.bandArt} />
        <div className={page.bandInner}>
          <span className={`${bones.bar} ${bones.onDark}`} style={{ width: 110, height: 18 }} />
          <div className={page.identity}>
            <span className={`${bones.bar} ${bones.onDark}`} style={{ width: 88, height: 88, borderRadius: 25 }} />
            <div>
              <span className={`${bones.bar} ${bones.onDark}`} style={{ width: "min(420px, 80%)", height: 46 }} />
              <span className={`${bones.bar} ${bones.onDark}`} style={{ width: "min(520px, 95%)", marginTop: 18 }} />
              <span className={`${bones.bar} ${bones.onDark}`} style={{ width: 260, marginTop: 18 }} />
            </div>
          </div>
        </div>
      </header>
      <div className={page.body}>
        <div className={page.lectern} style={{ animation: "none" }}>
          <span className={bones.bar} style={{ width: 88, height: "auto", aspectRatio: "2 / 3", marginTop: -36 }} />
          <div>
            <span className={bones.bar} style={{ width: "60%", height: 28 }} />
            <span className={bones.bar} style={{ width: "35%", marginTop: 10 }} />
            <span className={bones.bar} style={{ width: "50%", marginTop: 14 }} />
          </div>
        </div>
        <div className={page.tabs} style={{ display: "flex", gap: 22 }}>
          {[120, 104, 84, 64, 84, 60].map((w, i) => (
            <span key={i} className={bones.bar} style={{ width: w, height: 20 }} />
          ))}
        </div>
        <span className={bones.bar} style={{ width: "100%", height: 180, marginTop: 32, borderRadius: 14 }} />
      </div>
    </div>
  );
}
