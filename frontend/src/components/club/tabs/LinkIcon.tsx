/**
 * What an event's link is, at a glance: a solid tile with a plain white mark,
 * coloured by what it opens (a document, a sheet, a call). Always beside its
 * name in words. They're ours, not the products' logos (see lib/eventLinks).
 */
import { FileText, FolderOpen, Link2, ListChecks, Play, Presentation, Table2, Video } from "lucide-react";
import { kindIcon, type LinkIconName, type LinkKind } from "@/lib/eventLinks";
import styles from "./Events.module.css";

const MARKS: Record<Exclude<LinkIconName, "pdf">, typeof FileText> = {
  doc: FileText,
  sheet: Table2,
  slides: Presentation,
  form: ListChecks,
  folder: FolderOpen,
  call: Video,
  video: Play,
  link: Link2,
};

export function LinkIcon({ kind }: { kind: LinkKind }) {
  const icon = kindIcon(kind);
  const Mark = icon === "pdf" ? null : MARKS[icon];
  return (
    <span className={styles.linkIcon} data-icon={icon} aria-hidden>
      {Mark ? <Mark strokeWidth={2.25} /> : <b>PDF</b>}
    </span>
  );
}
