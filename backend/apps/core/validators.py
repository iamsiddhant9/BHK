import os
import uuid
from io import BytesIO

from django.core.exceptions import ValidationError
from PIL import Image, UnidentifiedImageError

ALLOWED_IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}
ALLOWED_PIL_FORMATS = {"JPEG", "PNG", "WEBP"}
MAX_IMAGE_UPLOAD_BYTES = 5 * 1024 * 1024  # 5 MB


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
