/**
 * Picture uploads (profile pictures and club pictures): the rules a file has
 * to meet before the cropper opens, and the crop box sent with it.
 *
 * The server does the real work (backend/library/images.py): it checks the
 * file, turns it upright, applies the crop box, shrinks it, strips its
 * metadata and stores it as WebP. The browser sends the original file plus
 * the box, so nothing is lost to a second compression here.
 */

export type PictureKind = "profile" | "club";

/** A crop in source pixels of the upright image (react-easy-crop's croppedAreaPixels) */
export type CropBox = { x: number; y: number; width: number; height: number };

export const PICTURE_TYPES = ["image/jpeg", "image/png", "image/gif", "image/webp", "image/avif"];
export const PICTURE_ACCEPT = PICTURE_TYPES.join(",");
export const PICTURE_MAX_BYTES = 5 * 1024 * 1024;
export const PICTURE_FORMATS = "JPEG, PNG, GIF, WebP or AVIF";

/** Each kind's shape, matching the server's (width / height) */
export const PICTURE_ASPECT: Record<PictureKind, number> = {
  profile: 1,
  club: 16 / 9,
};

/** The problem with a picked file, or null if the cropper can open it */
export function pictureProblem(file: File): string | null {
  if (!PICTURE_TYPES.includes(file.type)) return `Pick a ${PICTURE_FORMATS} image.`;
  if (file.size > PICTURE_MAX_BYTES) return "That picture is over 5 MB. Try a smaller one.";
  return null;
}

/** Add the crop box to an upload's form, in the fields the server reads */
export function appendCrop(form: FormData, crop: CropBox | null | undefined) {
  if (!crop) return;
  form.append("crop_x", String(crop.x));
  form.append("crop_y", String(crop.y));
  form.append("crop_width", String(crop.width));
  form.append("crop_height", String(crop.height));
}

/**
 * Draw the cropped picture small, for the previews in the cropper and the
 * dialog (the upload itself sends the original and the box).
 */
export function drawCrop(image: HTMLImageElement, crop: CropBox, width: number): string {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width);
  canvas.height = Math.max(1, Math.round((width * crop.height) / crop.width));
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, crop.x, crop.y, crop.width, crop.height, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.86);
}
