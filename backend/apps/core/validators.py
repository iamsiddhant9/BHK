import os
import uuid
from io import BytesIO

from django.core.exceptions import ValidationError
from PIL import Image, ImageOps, UnidentifiedImageError

ALLOWED_IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}
ALLOWED_PIL_FORMATS = {"JPEG", "PNG", "WEBP"}
MAX_IMAGE_UPLOAD_BYTES = 5 * 1024 * 1024  # 5 MB

ALLOWED_VIDEO_EXTENSIONS = {".mp4", ".mov", ".webm"}
MAX_VIDEO_UPLOAD_BYTES = 25 * 1024 * 1024  # 25 MB


def validate_uploaded_image(uploaded_file) -> str:
    """Validate uploaded image size, extension, and actual decoded image format."""
    if uploaded_file.size > MAX_IMAGE_UPLOAD_BYTES:
        raise ValidationError("Image file size must not exceed 5 MB.")

    ext = os.path.splitext(uploaded_file.name or "")[1].lower()
    if ext not in ALLOWED_IMAGE_EXTENSIONS:
        raise ValidationError("Unsupported image extension. Allowed: JPG, JPEG, PNG, WEBP.")

    raw_bytes = uploaded_file.read()
    uploaded_file.seek(0)

    try:
        with Image.open(BytesIO(raw_bytes)) as img:
            img_format = img.format
            img.verify()
    except (UnidentifiedImageError, OSError) as exc:
        raise ValidationError("Invalid or corrupted image file.") from exc

    if img_format not in ALLOWED_PIL_FORMATS:
        raise ValidationError("Image content format must be JPEG, PNG, or WEBP.")

    safe_ext = ".jpg" if img_format == "JPEG" else f".{img_format.lower()}"
    return f"{uuid.uuid4().hex}{safe_ext}"


def sanitize_uploaded_image(uploaded_file, *, max_dimension: int = 1600) -> tuple[str, bytes]:
    """Validate, EXIF-strip, resize, and WebP-compress an uploaded image."""
    validate_uploaded_image(uploaded_file)
    uploaded_file.seek(0)
    raw_bytes = uploaded_file.read()
    uploaded_file.seek(0)

    try:
        with Image.open(BytesIO(raw_bytes)) as img:
            transposed = ImageOps.exif_transpose(img)
            has_alpha = transposed.mode in {"RGBA", "LA", "PA"} or (
                transposed.mode == "P" and "transparency" in transposed.info
            )
            cleaned = transposed.convert("RGBA" if has_alpha else "RGB")
            if max(cleaned.size) > max_dimension:
                cleaned.thumbnail((max_dimension, max_dimension), Image.Resampling.LANCZOS)
            out = BytesIO()
            cleaned.save(out, format="WEBP", quality=84, method=4)
            return f"{uuid.uuid4().hex}.webp", out.getvalue()
    except (UnidentifiedImageError, OSError) as exc:
        raise ValidationError("Invalid or corrupted image file.") from exc


def validate_uploaded_video(uploaded_file) -> str:
    """Validate uploaded walkthrough video size, extension, and container signature."""
    if uploaded_file.size > MAX_VIDEO_UPLOAD_BYTES:
        raise ValidationError("Video file size must not exceed 25 MB.")

    ext = os.path.splitext(uploaded_file.name or "")[1].lower()
    if ext not in ALLOWED_VIDEO_EXTENSIONS:
        raise ValidationError("Unsupported video extension. Allowed: MP4, MOV, WEBM.")

    header = uploaded_file.read(16)
    uploaded_file.seek(0)
    is_iso_bmff = len(header) >= 8 and header[4:8] == b"ftyp"
    is_webm = header.startswith(b"\x1aE\xdf\xa3")
    if not (is_iso_bmff or is_webm):
        raise ValidationError("Invalid or corrupted video file.")

    return f"{uuid.uuid4().hex}{ext}"
