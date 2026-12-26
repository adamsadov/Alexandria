/**
 * The links on a club event (#61): what each one is, read from its address,
 * and where it goes. Products are named in words and their icons are our own:
 * Microsoft and Zoom don't allow their logos without a licence.
 */
type Icon = "doc" | "sheet" | "slides" | "form" | "folder" | "call" | "pdf" | "video" | "link";
export type LinkIconName = Icon;

const KINDS = {
  "google-doc": { icon: "doc", label: "Google Docs" },
  "google-sheet": { icon: "sheet", label: "Google Sheets" },
  "google-slides": { icon: "slides", label: "Google Slides" },
  "google-form": { icon: "form", label: "Google Forms" },
  "google-drive": { icon: "folder", label: "Google Drive" },
  "google-meet": { icon: "call", label: "Google Meet" },
  zoom: { icon: "call", label: "Zoom" },
  teams: { icon: "call", label: "Microsoft Teams" },
  webex: { icon: "call", label: "Webex" },
  word: { icon: "doc", label: "Word document" },
  excel: { icon: "sheet", label: "Excel spreadsheet" },
  powerpoint: { icon: "slides", label: "PowerPoint" },
  "ms-form": { icon: "form", label: "Microsoft Forms" },
  onedrive: { icon: "folder", label: "OneDrive" },
  dropbox: { icon: "folder", label: "Dropbox" },
  youtube: { icon: "video", label: "YouTube" },
  pdf: { icon: "pdf", label: "PDF" },
  link: { icon: "link", label: "Link" },
} satisfies Record<string, { icon: Icon; label: string }>;

export type LinkKind = keyof typeof KINDS;

export const kindIcon = (kind: LinkKind): Icon => KINDS[kind].icon;
export const kindLabel = (kind: LinkKind): string => KINDS[kind].label;

/** A web address as typed ("docs.google.com/…" gets its https://), or null if it isn't one */
export function webAddress(typed: string): string | null {
  const text = typed.trim();
  if (!text) return null;
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:/i.test(text) && !/^[^/]*:\d/.test(text) ? text : `https://${text}`);
    return /^https?:$/.test(url.protocol) && url.hostname.includes(".") ? url.href : null;
  } catch {
    return null;
  }
}

export function linkDomain(address: string): string {
  try {
    return new URL(address).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

export function linkKind(address: string): LinkKind {
  let url: URL;
  try {
    url = new URL(address);
  } catch {
    return "link";
  }
  const { hostname: host, pathname: path } = url;
  const at = (...domains: string[]) => domains.some((d) => host === d || host.endsWith(`.${d}`));

  if (host === "docs.google.com") {
    if (path.startsWith("/document")) return "google-doc";
    if (path.startsWith("/spreadsheets")) return "google-sheet";
    if (path.startsWith("/presentation")) return "google-slides";
    if (path.startsWith("/forms")) return "google-form";
    return "google-drive";
  }
  if (at("forms.gle")) return "google-form";
  if (at("drive.google.com")) return "google-drive";
  if (at("meet.google.com")) return "google-meet";
  if (at("zoom.us", "zoom.com")) return "zoom";
  if (at("teams.microsoft.com", "teams.live.com")) return "teams";
  if (at("webex.com")) return "webex";
  if (at("youtube.com", "youtu.be")) return "youtube";
  if (at("forms.office.com", "forms.cloud.microsoft")) return "ms-form";

  // A file says what it is, wherever it's kept
  if (/\.pdf$/i.test(path)) return "pdf";
  if (/\.docx?$/i.test(path)) return "word";
  if (/\.xlsx?$/i.test(path)) return "excel";
  if (/\.pptx?$/i.test(path)) return "powerpoint";

  // OneDrive and SharePoint share links carry the type: /:w:/ or /w/
  if (at("sharepoint.com", "1drv.ms", "onedrive.live.com")) {
    const type = path.match(/^\/:?([wxpb]):?\//)?.[1];
    return ({ w: "word", x: "excel", p: "powerpoint", b: "pdf" } as const)[type as "w"] ?? "onedrive";
  }
  if (at("dropbox.com")) return "dropbox";
  return "link";
}

export const isCall = (address: string) => kindIcon(linkKind(address)) === "call";
