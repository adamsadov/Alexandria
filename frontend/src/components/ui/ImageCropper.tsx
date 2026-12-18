"use client";

/**
 * Frame a picture before it's uploaded: profile pictures and club pictures.
 * It sits inside the dialog that picked the file, in place of its form:
 *
 *   ┌ crop frame (drag, wheel / pinch, arrows, + −) ┐   previews, at the
 *   └───────────────────────────────────────────────┘   sizes they're shown
 *   [−] ───────●──────── [+]
 *   [Choose another]                    [Cancel] [Use this picture ✓]
 *
 * A profile picture is a square seen through a round mask, previewed at the
 * avatar sizes used around the app. A club picture is 16:9, previewed as the
 * club page's band, a club card and its crest.
 *
 * Nothing is uploaded here: "Use this picture" hands back the crop box (in
 * source pixels) and a small preview; the dialog sends the original file and
 * the box when it saves. usePicturePick() holds that state for a dialog.
 */
import { useCallback, useEffect, useId, useRef, useState } from "react";
import Cropper, { type Area } from "react-easy-crop";
import { Check, ImagePlus, Minus, Plus } from "lucide-react";
import {
  drawCrop,
  PICTURE_ACCEPT,
  PICTURE_ASPECT,
  pictureProblem,
  type CropBox,
  type PictureKind,
} from "@/lib/pictures";
import styles from "./ImageCropper.module.css";

const MAX_ZOOM = 4;
const ZOOM_STEP = 0.1;

export function ImageCropper({
  src,
  kind,
  name,
  initialCrop,
  onDone,
  onCancel,
  onChooseAnother,
  className,
}: {
  /** The dialog's form class, so the cropper sits in the same padding */
  className?: string;
  /** An object URL of the picked file */
  src: string;
  kind: PictureKind;
  /** The club's name, shown on its band and card previews */
  name?: string;
  initialCrop?: CropBox | null;
  onDone: (crop: CropBox, preview: string) => void;
  onCancel: () => void;
  onChooseAnother: () => void;
}) {
  const id = useId();
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [preview, setPreview] = useState("");
  const [failed, setFailed] = useState(false);
  const area = useRef<CropBox | null>(null);
  const image = useRef<HTMLImageElement | null>(null);
  const frame = useRef(0);
  const width = kind === "profile" ? 160 : 520;

  // A copy of the picture to draw the previews from
  useEffect(() => {
    const img = new Image();
    img.onload = () => {
      image.current = img;
      if (area.current) setPreview(drawCrop(img, area.current, width));
    };
    img.onerror = () => setFailed(true);
    img.src = src;
    return () => {
      img.onload = null;
      img.onerror = null;
      cancelAnimationFrame(frame.current);
    };
  }, [src, width]);

  // Redraw the previews at most once a frame while it moves
  const onArea = useCallback(
    (_: Area, pixels: Area) => {
      area.current = pixels;
      cancelAnimationFrame(frame.current);
      frame.current = requestAnimationFrame(() => {
        if (image.current && area.current) setPreview(drawCrop(image.current, area.current, width));
      });
    },
    [width]
  );

  const zoomBy = (step: number) => setZoom((z) => Math.min(MAX_ZOOM, Math.max(1, +(z + step).toFixed(2))));

  function done() {
    if (!area.current) return;
    const { x, y, width: w, height: h } = area.current;
    onDone(
      {
        x: Math.round(x),
        y: Math.round(y),
        width: Math.round(w),
        height: Math.round(h),
      },
      preview
    );
  }

  if (failed) {
    return (
      <div className={[styles.cropper, className].filter(Boolean).join(" ")}>
        <p className={styles.problem} role="alert">
          That picture won&rsquo;t open here. It may be damaged, or a kind of image this browser can&rsquo;t show.
        </p>
        <div className={styles.actions}>
          <button type="button" className={styles.secondary} onClick={onCancel}>
            Cancel
          </button>
          <button type="button" className={styles.primary} onClick={onChooseAnother}>
            <span>Choose another</span>
            <span className={styles.primaryIcon} aria-hidden>
              <ImagePlus />
            </span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={[styles.cropper, className].filter(Boolean).join(" ")} data-kind={kind}>
      <p className={styles.kicker} id={`${id}-hint`}>
        {kind === "profile" ? "Frame your picture" : "Frame the club's picture"}
        <span>Drag to move it. Scroll, pinch or use + and − to zoom; arrow keys nudge it.</span>
      </p>

      <div className={styles.layout}>
        <div
          className={styles.stage}
          onKeyDown={(e) => {
            if (e.key === "+" || e.key === "=") {
              e.preventDefault();
              zoomBy(ZOOM_STEP);
            } else if (e.key === "-" || e.key === "_") {
              e.preventDefault();
              zoomBy(-ZOOM_STEP);
            }
          }}
        >
          <Cropper
            image={src}
            crop={crop}
            zoom={zoom}
            maxZoom={MAX_ZOOM}
            aspect={PICTURE_ASPECT[kind]}
            cropShape={kind === "profile" ? "round" : "rect"}
            showGrid={kind === "club"}
            keyboardStep={12}
            initialCroppedAreaPixels={initialCrop ?? undefined}
            onCropChange={setCrop}
            onZoomChange={setZoom}
            onCropAreaChange={onArea}
            onCropComplete={onArea}
            onMediaLoaded={() => setFailed(false)}
            cropperProps={
              {
                "aria-label": "The crop frame",
                "aria-describedby": `${id}-hint`,
              } as React.HTMLAttributes<HTMLDivElement>
            }
            classes={{
              containerClassName: styles.container,
              cropAreaClassName: styles.cropArea,
              mediaClassName: styles.media,
            }}
          />
        </div>

        <Previews kind={kind} preview={preview} name={name} />
      </div>

      <div className={styles.zoom}>
        <button
          type="button"
          className={styles.zoomButton}
          onClick={() => zoomBy(-ZOOM_STEP * 2)}
          aria-label="Zoom out"
        >
          <Minus aria-hidden />
        </button>
        <input
          type="range"
          className={styles.slider}
          min={1}
          max={MAX_ZOOM}
          step={0.01}
          value={zoom}
          onChange={(e) => setZoom(Number(e.target.value))}
          aria-label="Zoom"
          aria-valuetext={`${Math.round(zoom * 100)}%`}
          style={
            {
              "--fill": `${((zoom - 1) / (MAX_ZOOM - 1)) * 100}%`,
            } as React.CSSProperties
          }
        />
        <button type="button" className={styles.zoomButton} onClick={() => zoomBy(ZOOM_STEP * 2)} aria-label="Zoom in">
          <Plus aria-hidden />
        </button>
      </div>

      <div className={styles.actions}>
        <button type="button" className={styles.another} onClick={onChooseAnother}>
          <ImagePlus aria-hidden />
          Choose another
        </button>
        <button type="button" className={styles.secondary} onClick={onCancel}>
          Cancel
        </button>
        <button type="button" className={styles.primary} onClick={done} disabled={!preview}>
          <span>Use this picture</span>
          <span className={styles.primaryIcon} aria-hidden>
            <Check />
          </span>
        </button>
      </div>
    </div>
  );
}

/** The cropped picture where it will be seen */
function Previews({ kind, preview, name }: { kind: PictureKind; preview: string; name?: string }) {
  // eslint-disable-next-line @next/next/no-img-element -- a local preview drawn on a canvas
  const img = preview ? <img src={preview} alt="" /> : null;
  if (kind === "profile") {
    return (
      <figure className={styles.previews} aria-label="How it will look">
        <span className={styles.avatar} style={{ "--size": "96px" } as React.CSSProperties}>
          {img}
        </span>
        <span className={styles.avatarRow}>
          {[44, 36, 24].map((size) => (
            <span key={size} className={styles.avatar} style={{ "--size": `${size}px` } as React.CSSProperties}>
              {img}
            </span>
          ))}
        </span>
        <figcaption>As others see it</figcaption>
      </figure>
    );
  }
  return (
    <figure className={styles.previews} aria-label="How it will look">
      <span className={styles.band}>
        <span className={styles.bandArt}>{img}</span>
        <span className={styles.bandName}>{name?.trim() || "Your club"}</span>
      </span>
      <span className={styles.clubRow}>
        <span className={styles.card}>
          <span className={styles.cardArt}>{img}</span>
          <span className={styles.cardName}>{name?.trim() || "Your club"}</span>
        </span>
        <span className={styles.crest}>{img}</span>
      </span>
      <figcaption>The club page, a club card and its crest</figcaption>
    </figure>
  );
}

/**
 * The picture a dialog is about to upload: pick a file (checked first), frame
 * it, keep the crop. Render <ImageCropper> while `framing` is set, and the
 * hidden input wherever the dialog keeps it.
 */
export function usePicturePick({ onProblem }: { onProblem?: (problem: string) => void } = {}) {
  const input = useRef<HTMLInputElement>(null);
  const [framing, setFraming] = useState<{ file: File; url: string } | null>(null);
  const [picked, setPicked] = useState<{
    file: File;
    crop: CropBox;
    preview: string;
  } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => () => void (framing && URL.revokeObjectURL(framing.url)), [framing]);

  const choose = useCallback(() => input.current?.click(), []);

  function take(file: File | undefined) {
    if (!file) return;
    const found = pictureProblem(file);
    setProblem(found);
    if (found) return onProblem?.(found);
    setFraming({ file, url: URL.createObjectURL(file) });
  }

  return {
    /** The file being framed (the cropper is open) */
    framing,
    /** The file, crop and preview to upload on save */
    picked,
    /** What was wrong with the last file picked */
    problem,
    /** Reframing the picked picture: start where it was left */
    initialCrop: framing && picked && framing.file === picked.file ? picked.crop : null,
    choose,
    /** Frame the picked picture again */
    reframe: () => picked && setFraming({ file: picked.file, url: URL.createObjectURL(picked.file) }),
    done: (crop: CropBox, preview: string) => {
      if (framing) setPicked({ file: framing.file, crop, preview });
      setFraming(null);
    },
    cancel: () => setFraming(null),
    clear: () => setPicked(null),
    reset: () => {
      setFraming(null);
      setPicked(null);
      setProblem(null);
    },
    inputProps: {
      ref: input,
      type: "file",
      accept: PICTURE_ACCEPT,
      tabIndex: -1,
      "aria-hidden": true,
      onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
        take(e.target.files?.[0]);
        e.target.value = "";
      },
    } as const,
  };
}
