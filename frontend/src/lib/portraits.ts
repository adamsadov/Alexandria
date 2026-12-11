/**
 * Author portraits. Every place that shows an author's photo goes through
 * authorPhoto(), and falls back to the author's initials when it returns null,
 * the image fails to load, or isBlankPortrait() says it's empty.
 */

/** Hosts that only ever serve stand-in images, never a real photo */
const PLACEHOLDER_HOSTS = ["placeholder.com"];

/**
 * A portrait URL worth loading, or null.
 *
 * Open Library answers a missing author photo with a blank 1x1 image rather
 * than an error. `default=false` makes it send a 404 instead, so the image's
 * onError fires and the initials show.
 */
export function authorPhoto(url: string | null | undefined): string | null {
  if (!url) return null;
  if (PLACEHOLDER_HOSTS.some((host) => url.includes(host))) return null;
  if (url.includes("covers.openlibrary.org/a/") && !url.includes("default=")) {
    return `${url}${url.includes("?") ? "&" : "?"}default=false`;
  }
  return url;
}

/** Some hosts still send a tiny blank image for "no photo"; treat it as missing. */
export function isBlankPortrait(img: HTMLImageElement): boolean {
  return img.naturalWidth < 10;
}

/** "Ursula K. Le Guin" -> "UL" */
export function initials(name: string): string {
  const words = name.split(/\s+/).filter((w) => /^[\p{L}]/u.test(w));
  if (!words.length) return "?";
  const first = words[0][0];
  const last = words.length > 1 ? words[words.length - 1][0] : "";
  return (first + last).toUpperCase();
}
