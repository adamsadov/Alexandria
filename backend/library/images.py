"""
Uploaded pictures: check them, turn them upright, crop, resize, strip their
metadata and store them as WebP. Used by the profile picture and club
picture uploads, and by the ``reencode_pictures`` command.

    url = save_picture(upload, PROFILE_PICTURE, crop=crop, replacing=user.profile_pic)

Each kind of picture has a fixed shape (``aspect``) and a largest size. A
crop box from the cropper is in source pixels, measured on the upright
image; without one the picture is cropped to its shape around the middle.
Files are named with a UUID (never the uploaded name) and written through
Django's storage API, so moving to object storage later only changes the
storage setting.
"""
import io
import posixpath
import uuid
import warnings
from dataclasses import dataclass

from django.conf import settings
from django.core.files.base import ContentFile
from django.core.files.storage import default_storage
from PIL import Image, ImageOps, UnidentifiedImageError

MAX_BYTES = 5 * 1024 * 1024
MAX_PIXELS = 40_000_000  # about 7700 × 5200; guards against decompression bombs
ALLOWED_FORMATS = {"JPEG", "PNG", "WEBP", "GIF", "AVIF"}
WEBP_QUALITY = 80

# Pillow refuses (rather than only warns about) anything past our own limit
Image.MAX_IMAGE_PIXELS = MAX_PIXELS


@dataclass(frozen=True)
class PictureKind:
    folder: str
    aspect: float  # width / height
    max_width: int


PROFILE_PICTURE = PictureKind(folder="profile_pics", aspect=1.0, max_width=512)
# Shown in the club page's wide band and on 16:10 cards, so cropped to 16:9
CLUB_PICTURE = PictureKind(folder="club_images", aspect=16 / 9, max_width=1600)


class PictureProblem(ValueError):
    """The upload can't be used; the message is written for the reader."""


@dataclass(frozen=True)
class Crop:
    x: float
    y: float
    width: float
    height: float

    @classmethod
    def from_data(cls, data) -> "Crop | None":
        """Read ``crop_x``, ``crop_y``, ``crop_width``, ``crop_height`` from form data, if sent."""
        keys = ("crop_x", "crop_y", "crop_width", "crop_height")
        if not any(data.get(k) not in (None, "") for k in keys):
            return None
        try:
            x, y, width, height = (float(data.get(k)) for k in keys)
        except (TypeError, ValueError):
            raise PictureProblem("The crop didn't come through. Try framing the picture again.")
        if width <= 0 or height <= 0:
            raise PictureProblem("The crop didn't come through. Try framing the picture again.")
        return cls(x, y, width, height)


def open_upload(upload) -> Image.Image:
    """Open an upload as an upright image, or raise PictureProblem. Don't trust its name or type."""
    if upload.size > MAX_BYTES:
        raise PictureProblem("That picture is over 5 MB. Try a smaller one.")
    try:
        upload.seek(0)
        with warnings.catch_warnings():
            # past MAX_PIXELS we refuse it ourselves, just below
            warnings.simplefilter("ignore", Image.DecompressionBombWarning)
            probe = Image.open(upload)
        with probe:
            fmt = probe.format
            width, height = probe.size
            probe.verify()  # catches truncated and corrupt files
        if fmt not in ALLOWED_FORMATS:
            raise PictureProblem("Pick a JPEG, PNG, GIF, WebP or AVIF image.")
        if width * height > MAX_PIXELS:
            raise PictureProblem("That picture is too large to use. Try one under 40 megapixels.")
        upload.seek(0)
        image = Image.open(upload)
        image.seek(0)  # an animated GIF or WebP: its first frame
        image.load()
    except PictureProblem:
        raise
    except (UnidentifiedImageError, Image.DecompressionBombError, OSError, SyntaxError, ValueError):
        raise PictureProblem("That file isn't a picture we can read. Pick a JPEG, PNG, GIF, WebP or AVIF image.")
    return ImageOps.exif_transpose(image)


def _clamped(crop: Crop, image: Image.Image) -> tuple[int, int, int, int]:
    width, height = image.size
    left = min(max(0, round(crop.x)), width - 1)
    top = min(max(0, round(crop.y)), height - 1)
    right = min(width, max(left + 1, round(crop.x + crop.width)))
    bottom = min(height, max(top + 1, round(crop.y + crop.height)))
    return left, top, right, bottom


def _centred(image: Image.Image, aspect: float) -> tuple[int, int, int, int]:
    width, height = image.size
    if width / height > aspect:
        w = round(height * aspect)
        left = (width - w) // 2
        return left, 0, left + w, height
    h = round(width / aspect)
    top = (height - h) // 2
    return 0, top, width, top + h


def process(image: Image.Image, kind: PictureKind, crop: Crop | None = None) -> Image.Image:
    """Crop (to the box sent, or the kind's shape around the middle), then shrink to fit."""
    box = _clamped(crop, image) if crop else _centred(image, kind.aspect)
    image = image.crop(box)
    if image.width > kind.max_width:
        height = max(1, round(kind.max_width * image.height / image.width))
        image = image.resize((kind.max_width, height), Image.Resampling.LANCZOS)
    # a fresh image with only the pixels: no EXIF (GPS, camera), no other metadata
    mode = "RGBA" if image.mode in ("RGBA", "LA", "PA") or "transparency" in image.info else "RGB"
    clean = Image.new(mode, image.size)
    clean.paste(image.convert(mode))
    return clean


def encode(image: Image.Image) -> bytes:
    out = io.BytesIO()
    image.save(out, format="WEBP", quality=WEBP_QUALITY, method=6)
    return out.getvalue()


def stored_name(url: str | None, kind: PictureKind) -> str | None:
    """The storage name of a picture we stored, from its URL; None for anything else."""
    if not url or not url.startswith(settings.MEDIA_URL):
        return None
    name = posixpath.normpath(url[len(settings.MEDIA_URL):])
    return name if name.startswith(f"{kind.folder}/") else None


def delete_picture(url: str | None, kind: PictureKind) -> None:
    """Remove a picture we stored before (never anything outside its folder)."""
    name = stored_name(url, kind)
    if name and default_storage.exists(name):
        default_storage.delete(name)


def store(image: Image.Image, kind: PictureKind, owner_id: int) -> str:
    name = default_storage.save(f"{kind.folder}/{owner_id}_{uuid.uuid4().hex}.webp", ContentFile(encode(image)))
    return default_storage.url(name)


def save_picture(upload, kind: PictureKind, *, owner_id: int, crop: Crop | None = None,
                 replacing: str | None = None) -> str:
    """Check, process and store an upload; delete the picture it replaces. Returns its URL."""
    url = store(process(open_upload(upload), kind, crop), kind, owner_id)
    if replacing and replacing != url:
        delete_picture(replacing, kind)
    return url
