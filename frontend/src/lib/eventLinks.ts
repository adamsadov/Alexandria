/**
 * The links on a club event (#61): what kind each one is, read from its
 * address, and where it goes.
 */
export type LinkKind = "pdf" | "doc" | "sheet" | "slides" | "form" | "drive" | "call" | "link";

export const LINK_KIND_LABEL: Record<LinkKind, string> = {
  pdf: "PDF",
  doc: "Google Doc",
  sheet: "Google Sheet",
  slides: "Google Slides",
  form: "Google Form",
  drive: "Google Drive",
  call: "Video call",
  link: "Link",
};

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

const under = (host: string, domain: string) => host === domain || host.endsWith(`.${domain}`);

export function linkKind(address: string): LinkKind {
  let url: URL;
  try {
    url = new URL(address);
  } catch {
    return "link";
  }
  const { hostname: host, pathname: path } = url;
  if (host === "docs.google.com") {
    if (path.startsWith("/document")) return "doc";
    if (path.startsWith("/spreadsheets")) return "sheet";
    if (path.startsWith("/presentation")) return "slides";
    if (path.startsWith("/forms")) return "form";
    return "drive";
  }
  if (host === "forms.gle") return "form";
  if (host === "drive.google.com") return "drive";
  if (host === "meet.google.com" || host === "teams.microsoft.com" || under(host, "zoom.us")) return "call";
  if (/\.pdf$/i.test(path)) return "pdf";
  return "link";
}
